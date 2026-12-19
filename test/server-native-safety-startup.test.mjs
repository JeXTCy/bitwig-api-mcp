import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { EventEmitter } from 'node:events';
import net from 'node:net';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { definitions, startServer } from '../src/server.mjs';
import { startIsolatedServer } from './fixtures/isolated-server.mjs';
import { Bridge } from '../src/legacy/bridge.mjs';
import { openNativeScopeQuarantineLedger } from '../src/legacy/native-scope-quarantine-ledger.mjs';

async function freeLoopbackPort() {
  const server = net.createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  return port;
}

test('startServer forwards an injected audio library through the MCP HTTP tool without Bridge dispatch', async () => {
  const directory = await mkdtemp(join(process.cwd(), '.full192-server-audio-mcp-'));
  const library = join(directory, 'audio');
  const audioFile = join(library, 'offline-loop.wav');
  const metadataFile = join(directory, 'audio-paths.json');
  const backendFile = join(directory, 'audio-backend.json');
  await mkdir(library);
  await writeFile(audioFile, 'not decoded audio');
  await writeFile(metadataFile, JSON.stringify({roots:[{id:'user',path:library,origin:'test-fixture'}]}));

  class OfflineBridge extends EventEmitter {
    constructor() { super(); this.connected = false; this.compatible = false; this.state = {}; this.calls = 0; }
    async call() { this.calls++; throw new Error('local audio MCP tool must not call the Bridge'); }
  }
  const bridge = new OfflineBridge();
  const port = await freeLoopbackPort();
  let runtime;
  let client;
  try {
    runtime = await startIsolatedServer(startServer, {port,bridge,audioLibraryMetadataFile:metadataFile,audioAnalysisBackendFile:backendFile});
    client = new Client({name:'full192-local-audio-bootstrap',version:'1'});
    await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`)));
    const response = await client.callTool({name:'bitwig_find_audio_files',arguments:{libraryId:'user',query:'offline'}});
    assert.equal(response.isError, false);
    assert.equal(response.structuredContent.success, true);
    assert.equal(response.structuredContent.items.length, 1);
    assert.equal(response.structuredContent.items[0].path, audioFile);
    assert.equal(response.structuredContent.dawCallsIssued, 0);
    assert.equal(runtime.service.audioLibraryMetadataFile, metadataFile);
    assert.equal(runtime.service.audioAnalysisBackendFile, backendFile);
    assert.equal(bridge.calls, 0);
  } finally {
    await client?.close().catch(() => {});
    await runtime?.close();
    await rm(directory,{recursive:true,force:true});
  }
});

test('production Bridge cannot substitute a test ledger opener', async () => {
  let opened = false;
  await assert.rejects(startServer({port:8875,bridge:new Bridge(),testLedgerOpener:()=>{opened=true;}}),/TEST_LEDGER_REQUIRES_INJECTED_BRIDGE_FIXTURE/);
  assert.equal(opened,false);
});

test('test runtime audit and batch paths require an empty private temp directory and injected bridge', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'bitwig-api-mcp-test-'));
  try {
    await assert.rejects(
      startServer({port:8875,bridge:new Bridge(),testRuntimeDirectory:directory}),
      /TEST_RUNTIME_DIRECTORY_REQUIRES_INJECTED_BRIDGE_FIXTURE/
    );
    await assert.rejects(
      startServer({port:8875,bridge:new EventEmitter(),testRuntimeDirectory:resolve(process.cwd(),'logs')}),
      /TEST_RUNTIME_DIRECTORY_OUTSIDE_PRIVATE_TEMP_ROOT/
    );
    class OfflineBridgeWithoutLedger extends Bridge {}
    await assert.rejects(
      startServer({port:8875,bridge:new OfflineBridgeWithoutLedger(),testRuntimeDirectory:directory}),
      /TEST_RUNTIME_DIRECTORY_REQUIRES_INJECTED_LEDGER_FIXTURE/
    );
  } finally {
    await rm(directory,{recursive:true,force:true});
  }
});

test('real server startup replays the durable hold before allowing any native dispatch', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'full192-startup-fixture-'));
  const audioFixture = await mkdtemp(join(process.cwd(), '.full192-server-audio-'));
  const audioLibrary = join(audioFixture, 'audio-library');
  const audioFile = join(audioLibrary, 'offline-loop.wav');
  const audioMetadataFile = join(audioFixture, 'audio-paths.json');
  const audioBackendFile = join(audioFixture, 'audio-backend.json');
  await mkdir(audioLibrary);
  await writeFile(audioFile, 'not decoded audio');
  await writeFile(audioMetadataFile, JSON.stringify({roots:[{id:'user',path:audioLibrary,origin:'test-fixture'}]}));
  const lockPath = join(directory, '.native-scope-quarantine.lock');
  const initial = await openNativeScopeQuarantineLedger(directory, { initialize:true, legacyProcessHold:{
    buildId:'fixture-old-build', extensionInstanceId:'11111111-1111-4111-8111-111111111111',
    projectNameHash:createHash('sha256').update('MCP TEST Old Fixture').digest('hex'),
    apiVersion:25, bitwigVersion:'6.1', blockedScopeCount:1, unidentifiedFailure:false,
    capacityExceeded:false, reasonCode:'LEGACY_PROCESS_QUARANTINE',
  }});
  await initial.close();
  assert.equal(existsSync(lockPath), false, 'pre-existing lock is an operator-owned block and must not be replaced');
  const calls = [];
  class OfflineBridge extends Bridge {
    connect() { this.connectCalled = true; }
    async call(command) { calls.push(command); throw new Error('native bridge call must not run in this offline startup test'); }
  }
  const bridge = new OfflineBridge();
  const port = await freeLoopbackPort();
  let runtime;
  let client;
  try {
    runtime = await startIsolatedServer(startServer, { port, bridge, token: undefined, audioLibraryMetadataFile:audioMetadataFile, audioAnalysisBackendFile:audioBackendFile, testLedgerOpener:()=>openNativeScopeQuarantineLedger(directory) });
    const health = await fetch(`http://127.0.0.1:${port}/health`).then(response => response.json());
    assert.equal(bridge.connectCalled, true);
    assert.equal(health.nativeSafety.quarantined, true);
    assert.equal(health.nativeSafety.blockedScopeCount, 1);
    assert.equal(health.nativeSafety.persistentAcrossServerRestart, true);
    assert.equal(health.nativeScopeQuarantine.legacyProcessHoldPresent, true);
    assert.equal(health.nativeScopeQuarantine.globalUnknown, false);
    assert.equal(health.nativeScopeQuarantine.unresolvedIntentCount, 0);

    client = new Client({ name: 'persistent-quarantine-startup-test', version: '1' });
    const transport = new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`));
    await client.connect(transport);
    const { tools } = await client.listTools();
    assert.equal(tools.length, 192);
    assert.equal(new Set(tools.map(tool => tool.name)).size, 192);
    assert.ok(tools.some(tool => tool.name === 'bitwig_set_absolute_midi_note'));
    assert.equal(runtime.service.audioLibraryMetadataFile, audioMetadataFile);
    assert.equal(runtime.service.audioAnalysisBackendFile, audioBackendFile);
    const audioHandler = definitions.find(definition => definition.name === 'bitwig_find_audio_files')?.handler;
    assert.equal(typeof audioHandler, 'function');
    const audioResult = await audioHandler(runtime.service, {libraryId:'user',query:'offline'});
    assert.equal(audioResult.success, true, JSON.stringify(audioResult));
    assert.equal(audioResult.items.length, 1);
    assert.equal(audioResult.items[0].path, audioFile);
    assert.equal(audioResult.dawCallsIssued, 0);
    const probe = await fetch(`http://127.0.0.1:${port}/safety/test-scope/probe`);
    assert.equal(probe.status, 409, 'offline or unverified Bridge identity must fail closed');
    assert.equal(calls.length, 0, 'server startup, catalog discovery and local audio search must not dispatch to Bitwig');
  } finally {
    await client?.close().catch(() => {});
    await runtime?.close();
    await rm(directory, {recursive:true,force:true});
    await rm(audioFixture, {recursive:true,force:true});
  }
  assert.equal(existsSync(lockPath), false, 'server close must release only its own ledger lock');
});
