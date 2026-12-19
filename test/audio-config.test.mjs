import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createReadStream } from 'node:fs';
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
  constructor() { super(); this.connected = false; this.compatible = false; this.state = {}; this.calls = 0; }
  async call() { this.calls++; throw new Error('local audio configuration test must not call the Bridge'); }
}

test('startServer uses configured audio paths from the environment while explicit service paths keep precedence', async () => {
  const directory = await mkdtemp(join(ROOT, '.full192-audio-env-mcp-'));
  const library = join(directory, 'audio');
  const audioFile = join(library, 'offline-loop.wav');
  const metadataFile = join(directory, 'audio-paths.json');
  const backendFile = join(directory, 'audio-backend.json');
  const envNames = ['BITWIG_MCP_AUDIO_LIBRARY_METADATA_FILE', 'BITWIG_MCP_AUDIO_ANALYSIS_BACKEND_FILE'];
  const previous = new Map(envNames.map(name => [name, Object.hasOwn(process.env, name) ? process.env[name] : undefined]));
  let runtime;
  let client;
  try {
    for (const name of envNames) delete process.env[name];
    const defaults = createService(new OfflineBridge());
    assert.equal(defaults.audioLibraryMetadataFile, resolve(ROOT, 'docs/AUDIO_LIBRARY_PATHS.json'));
    assert.equal(defaults.audioAnalysisBackendFile, resolve(ROOT, 'docs/AUDIO_ANALYSIS_BACKEND.json'));
    await mkdir(library);
    await writeFile(audioFile, 'not decoded audio');
    await writeFile(metadataFile, JSON.stringify({roots:[{id:'user',path:library,origin:'test-fixture'}]}));
    await writeFile(backendFile, JSON.stringify({path:'C:/unused/ffmpeg.exe',sha256:'0'.repeat(64)}));
    process.env.BITWIG_MCP_AUDIO_LIBRARY_METADATA_FILE = relative(ROOT, metadataFile);
    process.env.BITWIG_MCP_AUDIO_ANALYSIS_BACKEND_FILE = relative(ROOT, backendFile);

    const bridge = new OfflineBridge();
    const explicit = createService(bridge, {
      audioLibraryMetadataFile: 'C:/explicit/audio-paths.json',
      audioAnalysisBackendFile: 'C:/explicit/audio-backend.json',
    });
    assert.equal(explicit.audioLibraryMetadataFile, 'C:/explicit/audio-paths.json');
    assert.equal(explicit.audioAnalysisBackendFile, 'C:/explicit/audio-backend.json');

    const port = await freeLoopbackPort();
    runtime = await startIsolatedServer(startServer, {port,bridge});
    assert.equal(runtime.service.audioLibraryMetadataFile, resolve(ROOT, relative(ROOT, metadataFile)));
    assert.equal(runtime.service.audioAnalysisBackendFile, resolve(ROOT, relative(ROOT, backendFile)));
    client = new Client({name:'full192-audio-env-configuration',version:'1'});
    await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`)));
    const response = await client.callTool({name:'bitwig_find_audio_files',arguments:{libraryId:'user',query:'offline'}});
    assert.equal(response.isError, false);
    assert.equal(response.structuredContent.success, true);
    assert.equal(response.structuredContent.items.length, 1);
    assert.equal(response.structuredContent.items[0].path, audioFile);
    assert.equal(response.structuredContent.dawCallsIssued, 0);
    assert.equal(bridge.calls, 0);
  } finally {
    await client?.close().catch(() => {});
    await runtime?.close();
    for (const name of envNames) {
      const value = previous.get(name);
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    await rm(directory,{recursive:true,force:true});
  }
});

test('bitwig_find_audio_files, bitwig_inspect_audio_file and bitwig_analyze_audio_file succeed over MCP HTTP with real configured parsers', {
  skip: !process.env.FULL192_AUDIO_HTTP_FFPROBE || !process.env.FULL192_AUDIO_HTTP_FFMPEG
    ? 'Set FULL192_AUDIO_HTTP_FFPROBE and FULL192_AUDIO_HTTP_FFMPEG to run the optional real-parser smoke.'
    : false,
}, async () => {
  const directory = await mkdtemp(join(ROOT, '.full192-audio-positive-http-'));
  const library = join(directory, 'audio');
  const audioFile = join(library, 'positive-sine.wav');
  const metadataFile = join(directory, 'audio-paths.json');
  const backendFile = join(directory, 'audio-backend.json');
  const ffprobePath = resolve(process.env.FULL192_AUDIO_HTTP_FFPROBE);
  const ffmpegPath = resolve(process.env.FULL192_AUDIO_HTTP_FFMPEG);
  const fileHash = async path => {
    const hash = createHash('sha256');
    for await (const chunk of createReadStream(path)) hash.update(chunk);
    return hash.digest('hex');
  };
  const ffprobeSha256 = await fileHash(ffprobePath);
  const ffmpegSha256 = await fileHash(ffmpegPath);
  const sampleRate = 48000;
  const sampleFrames = sampleRate / 2;
  const wav = Buffer.alloc(44 + sampleFrames * 2);
  wav.write('RIFF',0); wav.writeUInt32LE(wav.length-8,4); wav.write('WAVE',8); wav.write('fmt ',12);
  wav.writeUInt32LE(16,16); wav.writeUInt16LE(1,20); wav.writeUInt16LE(1,22); wav.writeUInt32LE(sampleRate,24);
  wav.writeUInt32LE(sampleRate*2,28); wav.writeUInt16LE(2,32); wav.writeUInt16LE(16,34); wav.write('data',36);
  wav.writeUInt32LE(sampleFrames*2,40);
  for(let i=0;i<sampleFrames;i++) wav.writeInt16LE(Math.round(0.25*32767*Math.sin(2*Math.PI*440*i/sampleRate)),44+i*2);

  await mkdir(library);
  await writeFile(audioFile,wav,{flag:'wx'});
  await writeFile(metadataFile,JSON.stringify({
    roots:[{id:'user',path:library,origin:'positive-http-test-fixture'}],
    probe:{path:ffprobePath,sha256:ffprobeSha256},
  }),{flag:'wx'});
  await writeFile(backendFile,JSON.stringify({path:ffmpegPath,sha256:ffmpegSha256}),{flag:'wx'});

  const bridge = new OfflineBridge();
  const port = await freeLoopbackPort();
  let runtime;
  let client;
  try {
    runtime = await startIsolatedServer(startServer, {port,bridge,audioLibraryMetadataFile:metadataFile,audioAnalysisBackendFile:backendFile});
    client = new Client({name:'full192-audio-positive-http',version:'1'});
    await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`)));

    const foundResponse = await client.callTool({
      name:'bitwig_find_audio_files',
      arguments:{libraryId:'user',query:'positive-sine',format:'wav'},
    });
    assert.equal(foundResponse.isError,false);
    assert.equal(foundResponse.structuredContent.success,true);
    assert.equal(foundResponse.structuredContent.items.length,1);
    const item = foundResponse.structuredContent.items[0];

    const inspectResponse = await client.callTool({
      name:'bitwig_inspect_audio_file',
      arguments:{libraryId:'user',path:item.path,expectedLocationFingerprint:item.locationFingerprint},
    });
    assert.equal(inspectResponse.isError,false,JSON.stringify(inspectResponse));
    assert.equal(inspectResponse.structuredContent.success,true);
    assert.equal(inspectResponse.structuredContent.executed,true);
    assert.equal(inspectResponse.structuredContent.file.stableByteReadVerified,true);
    assert.equal(inspectResponse.structuredContent.metadata.audioStreams[0].sampleRate,sampleRate);
    assert.equal(inspectResponse.structuredContent.metadata.audioStreams[0].channels,1);

    const analyzeResponse = await client.callTool({
      name:'bitwig_analyze_audio_file',
      arguments:{
        libraryId:'user',path:item.path,expectedLocationFingerprint:item.locationFingerprint,
        expectedSha256:inspectResponse.structuredContent.file.sha256,
      },
    });
    assert.equal(analyzeResponse.isError,false);
    assert.equal(analyzeResponse.structuredContent.success,true);
    assert.equal(analyzeResponse.structuredContent.executed,true);
    assert.equal(analyzeResponse.structuredContent.file.stableByteReadVerified,true);
    assert.equal(analyzeResponse.structuredContent.analysis.executableSha256,ffmpegSha256);
    assert.equal(analyzeResponse.structuredContent.measurements.decodedSampleFrames,sampleFrames);
    assert.equal(analyzeResponse.structuredContent.dawCallsIssued,0);
    assert.equal(bridge.calls,0);
  } finally {
    await client?.close().catch(() => {});
    await runtime?.close();
    await rm(directory,{recursive:true,force:true});
  }
});
