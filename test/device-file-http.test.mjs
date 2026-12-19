import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import net from 'node:net';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { createService, ROOT, startServer } from '../src/server.mjs';
import { startIsolatedServer } from './fixtures/isolated-server.mjs';

async function freeLoopbackPort() {
  const server = net.createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  return port;
}

class OfflineBridge extends EventEmitter {
  constructor() {
    super();
    this.connected = false;
    this.compatible = false;
    this.state = {};
    this.calls = 0;
  }
  async call() {
    this.calls++;
    throw new Error('device-file discovery must remain local');
  }
}

test('bitwig_find_device_files succeeds over MCP HTTP with rooted trusted metadata and no bridge call', async () => {
  const directory = await mkdtemp(join(ROOT, '.full192-device-file-http-'));
  const devices = join(directory, 'devices');
  const explicitDevices = join(directory, 'explicit-devices');
  const catalogFile = join(directory, 'device-catalog.json');
  const explicitCatalogFile = join(directory, 'explicit-device-catalog.json');
  const expectedPath = join(devices, 'FM-4.bwdevice');
  const bytes = Buffer.from('synthetic Bitwig device fixture');
  const expectedSha256 = createHash('sha256').update(bytes).digest('hex');
  const envName = 'BITWIG_MCP_DEVICE_FILE_CATALOG_METADATA_FILE';
  const previous = Object.hasOwn(process.env, envName) ? process.env[envName] : undefined;
  let runtime;
  let client;

  try {
    delete process.env[envName];
    const defaults = createService(new OfflineBridge());
    assert.equal(defaults.deviceFileCatalogMetadataFile, resolve(ROOT, 'docs/DEVICE_FILE_CATALOG.json'));
    process.env[envName] = 'docs/env-device-catalog.json';
    const explicit = createService(new OfflineBridge(), {deviceFileCatalogMetadataFile: 'C:/explicit/device-catalog.json'});
    assert.equal(explicit.deviceFileCatalogMetadataFile, 'C:/explicit/device-catalog.json');

    await mkdir(devices);
    await mkdir(explicitDevices);
    await writeFile(expectedPath, bytes, {flag: 'wx'});
    await writeFile(join(devices, 'Room Reverb.bwpreset'), 'synthetic preset fixture', {flag: 'wx'});
    await writeFile(join(devices, 'readme.txt'), 'not a device file', {flag: 'wx'});
    await writeFile(join(explicitDevices, 'Explicit FM.bwdevice'), 'explicit synthetic device fixture', {flag: 'wx'});
    await writeFile(catalogFile, JSON.stringify({directory: devices}), {flag: 'wx'});
    await writeFile(explicitCatalogFile, JSON.stringify({directory: explicitDevices}), {flag: 'wx'});
    process.env[envName] = relative(ROOT, catalogFile);

    const bridge = new OfflineBridge();
    const port = await freeLoopbackPort();
    runtime = await startIsolatedServer(startServer, {port, bridge});
    assert.equal(runtime.service.deviceFileCatalogMetadataFile, resolve(ROOT, relative(ROOT, catalogFile)));

    client = new Client({name: 'full192-device-file-http', version: '1'});
    await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`)));
    const response = await client.callTool({
      name: 'bitwig_find_device_files',
      arguments: {query: '', match: 'contains', offset: 0, limit: 8}
    });

    assert.equal(response.isError, false);
    assert.equal(response.structuredContent.success, true);
    assert.equal(response.structuredContent.verified, true);
    assert.equal(response.structuredContent.executed, false);
    assert.equal(response.structuredContent.total, 2);
    assert.deepEqual(response.structuredContent.files.map(file => file.name), ['FM-4', 'Room Reverb']);
    const device = response.structuredContent.files[0];
    assert.equal(device.path, expectedPath);
    assert.equal(device.sha256, expectedSha256);
    assert.equal(device.source.expectedSha256, expectedSha256);
    assert.equal(device.nativeInsertionVerified, false);
    assert.equal(response.structuredContent.dawCallsIssued, 0);
    assert.equal(bridge.calls, 0);

    await client.close();
    client = undefined;
    await runtime.close();
    runtime = undefined;

    const explicitBridge = new OfflineBridge();
    const explicitPort = await freeLoopbackPort();
    runtime = await startIsolatedServer(startServer, {port: explicitPort, bridge: explicitBridge, deviceFileCatalogMetadataFile: explicitCatalogFile});
    assert.equal(runtime.service.deviceFileCatalogMetadataFile, explicitCatalogFile);
    client = new Client({name: 'full192-device-file-http-explicit', version: '1'});
    await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${explicitPort}/mcp`)));
    const explicitResponse = await client.callTool({
      name: 'bitwig_find_device_files',
      arguments: {query: 'Explicit', match: 'contains', offset: 0, limit: 8}
    });
    assert.equal(explicitResponse.isError, false);
    assert.equal(explicitResponse.structuredContent.success, true);
    assert.equal(explicitResponse.structuredContent.total, 1);
    assert.equal(explicitResponse.structuredContent.files[0].name, 'Explicit FM');
    assert.equal(explicitResponse.structuredContent.dawCallsIssued, 0);
    assert.equal(explicitBridge.calls, 0);
  } finally {
    try {
      await client?.close().catch(() => {});
    } finally {
      try {
        await runtime?.close();
      } finally {
        try {
          if (previous === undefined) delete process.env[envName];
          else process.env[envName] = previous;
        } finally {
          await rm(directory, {recursive: true, force: true});
        }
      }
    }
  }
});
