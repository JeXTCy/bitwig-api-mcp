import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { assertLiveReadGate } from './main-full191-live-read-gate.mjs';
import { definitions as sourceDefinitions } from '../src/server.mjs';

const endpoint = process.env.BITWIG_MCP_ENDPOINT ?? 'http://127.0.0.1:8875';
const expectedProject = process.env.BITWIG_MCP_EXPECTED_PROJECT
  ?? 'MCP TEST Full191 c3e76 Native Test 2026-10-30';
const buildInfo = JSON.parse(await readFile(new URL('../build-info.json', import.meta.url), 'utf8'));
const expectedApiVersion = buildInfo.requiredApiVersion;
const runId = randomUUID();
const reportFile = process.env.BITWIG_MCP_LIVE_READ_REPORT
  ? resolve(process.env.BITWIG_MCP_LIVE_READ_REPORT)
  : fileURLToPath(new URL(
    `../docs/MAIN_FULL191_LIVE_READ_SMOKE_${buildInfo.buildId.slice(0, 12)}_${new Date().toISOString().replace(/[:.]/g, '-')}_${runId}.json`,
    import.meta.url
  ));
const getterTools = [
  'bitwig_get_performance_mix',
  'bitwig_get_metronome_settings',
  'bitwig_get_recording_settings',
  'bitwig_get_arranger_loop',
  'bitwig_get_master_recording_state',
  'bitwig_get_time_signature'
];
const baselineTools = [
  'bitwig_list_tracks',
  'bitwig_get_project_mix_state',
  'bitwig_list_scenes',
  'bitwig_get_scene_selection'
];
const omittedOutputKeys = new Set([
  'context', 'scopeAnchor', 'requestId', 'observedRevisions', 'sampleTicks',
  'windows', 'observerWindowRefreshes'
]);

const report = {
  schemaVersion: 1,
  status: 'NOT_RUN',
  startedAtUtc: new Date().toISOString(),
  runId,
  endpoint,
  expectedProject,
  expectedBuildId: buildInfo.buildId,
  expectedApiVersion,
  expectedToolCount: sourceDefinitions.length,
  mcpWriteToolCalls: 0,
  internalReaderPaging: 'not instrumented; list handlers may temporarily page and restore their viewports',
  tools: [],
  invariants: {}
};

function unpack(result) {
  if (result.structuredContent !== undefined) return result.structuredContent;
  const text = result.content?.find(item => item.type === 'text')?.text;
  if (text === undefined) return {};
  return JSON.parse(text);
}

function compact(value) {
  if (Array.isArray(value)) return value.map(compact);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value)
    .filter(([key]) => !omittedOutputKeys.has(key))
    .map(([key, item]) => [key, compact(item)]));
}

function projectBaseline(tracks, mix, scenes, selection) {
  return {
    project: scenes.projectScope?.project,
    projectRootId: scenes.projectScope?.projectRootId,
    tracks: tracks.tracks?.map(track => ({
      id: track.id,
      name: track.name,
      index: track.index,
      arm: track.arm,
      mute: track.mute,
      solo: track.solo
    })),
    master: tracks.master && {
      id: tracks.master.id,
      name: tracks.master.name,
      arm: tracks.master.arm,
      mute: tracks.master.mute,
      solo: tracks.master.solo
    },
    projectMix: {
      hasSoloedTracks: mix.actual?.['project.hasSoloedTracks'],
      hasMutedTracks: mix.actual?.['project.hasMutedTracks'],
      hasArmedTracks: mix.actual?.['project.hasArmedTracks'],
      playing: mix.actual?.['transport.isPlaying'],
      arrangerRecordEnabled: mix.actual?.['transport.isArrangerRecordEnabled'],
      arrangerAutomationWriteEnabled: mix.actual?.['transport.isArrangerAutomationWriteEnabled'],
      clipLauncherAutomationWriteEnabled: mix.actual?.['transport.isClipLauncherAutomationWriteEnabled']
    },
    scenes: scenes.items?.map(scene => ({
      sceneIndex: scene.sceneIndex,
      name: scene.name,
      clipCount: scene.clipCount
    })),
    selectedSceneIndices: selection.selectedSceneIndices
  };
}

let clientConnected = false;
let transport;
const client = new Client({ name: 'main-full191-live-read-smoke', version: '1.0.0' });

async function getHealth() {
  const response = await fetch(`${endpoint}/health`);
  assert.equal(response.ok, true, 'HEALTH_HTTP_FAILED');
  return response.json();
}

async function getVersion() {
  const response = await fetch(`${endpoint}/version`);
  assert.equal(response.ok, true, 'VERSION_HTTP_FAILED');
  return response.json();
}

function summarizeHealth(health) {
  return {
    ok: health.ok,
    bitwigConnected: health.bitwigConnected,
    buildMatches: health.buildMatches,
    apiVersion: health.state?.apiVersion,
    requiredApiVersion: health.state?.requiredApiVersion,
    projectName: health.state?.projectName,
    buildId: health.state?.buildId,
    extensionInstanceId: health.state?.extensionInstanceId,
    pendingCommands: health.pendingCommands,
    nativeSafety: {
      quarantined: health.nativeSafety?.quarantined,
      blockedScopeCount: health.nativeSafety?.blockedScopeCount,
      unidentifiedFailure: health.nativeSafety?.unidentifiedFailure,
      capacityExceeded: health.nativeSafety?.capacityExceeded
    },
    bridgeLifecycle: {
      connected: health.bridgeLifecycle?.connected,
      pending: health.bridgeLifecycle?.pending,
      generation: health.bridgeLifecycle?.generation,
      scopeGeneration: health.bridgeLifecycle?.scopeGeneration
    }
  };
}

function summarizeVersion(version) {
  return {
    buildId: version.buildId,
    nativeExtensionBuildId: version.nativeExtensionBuildId,
    apiVersion: version.apiVersion,
    requiredApiVersion: version.requiredApiVersion,
    nodeSourceSha256: version.nodeSourceSha256
  };
}

async function callTool(name, args = {}) {
  const response = await client.callTool({ name, arguments: args });
  const data = unpack(response);
  assert.notEqual(response.isError, true, `${name}_MCP_ERROR`);
  assert.equal(data.success, true, `${name}_SUCCESS_FALSE`);
  assert.equal(data.verified, true, `${name}_VERIFIED_FALSE`);
  report.tools.push({ name, success: data.success, verified: data.verified, result: compact(data) });
  return data;
}

async function readBaseline() {
  const tracks = await callTool('bitwig_list_tracks');
  const mix = await callTool('bitwig_get_project_mix_state');
  const scenes = await callTool('bitwig_list_scenes');
  const selection = await callTool('bitwig_get_scene_selection');
  assert.equal(scenes.complete, true, 'SCENE_BASELINE_INCOMPLETE');
  assert.equal(selection.complete, true, 'SCENE_SELECTION_BASELINE_INCOMPLETE');
  return projectBaseline(tracks, mix, scenes, selection);
}

try {
  const beforeHealth = await getHealth();
  const beforeVersion = await getVersion();
  report.beforeHealth = summarizeHealth(beforeHealth);
  report.beforeVersion = summarizeVersion(beforeVersion);
  report.beforeGate = assertLiveReadGate({
    health: beforeHealth,
    version: beforeVersion,
    buildInfo,
    expectedProject,
    phase: 'before'
  });
  report.version = report.beforeVersion;

  transport = new StreamableHTTPClientTransport(new URL(`${endpoint}/mcp`));
  await client.connect(transport);
  clientConnected = true;
  const listed = await client.listTools();
  report.toolCount = listed.tools.length;
  const sourceToolNames = sourceDefinitions.map(tool => tool.name);
  const runtimeToolNames = listed.tools.map(tool => tool.name);
  assert.equal(new Set(sourceToolNames).size, sourceToolNames.length, 'SOURCE_TOOL_NAME_DUPLICATE');
  assert.equal(listed.tools.length, sourceDefinitions.length, `EXPECTED_${sourceDefinitions.length}_TOOLS`);
  assert.equal(new Set(runtimeToolNames).size, runtimeToolNames.length, 'RUNTIME_TOOL_NAME_DUPLICATE');
  assert.deepEqual(
    [...runtimeToolNames].sort(),
    [...sourceToolNames].sort(),
    'RUNTIME_TOOL_CATALOG_MISMATCH'
  );
  for (const name of getterTools) {
    const definition = listed.tools.find(tool => tool.name === name);
    assert.ok(definition, `${name}_NOT_REGISTERED`);
    assert.equal(definition.annotations?.readOnlyHint, true, `${name}_NOT_READ_ONLY`);
    assert.deepEqual(definition.inputSchema?.required ?? [], [], `${name}_REQUIRES_INPUT`);
  }
  for (const name of baselineTools) {
    const definition = listed.tools.find(tool => tool.name === name);
    assert.ok(definition, `${name}_NOT_REGISTERED`);
    assert.equal(definition.annotations?.readOnlyHint, true, `${name}_NOT_READ_ONLY`);
  }

  const before = await readBaseline();
  assert.equal(before.project, expectedProject, 'BASELINE_PROJECT_SCOPE_MISMATCH');
  report.baselineBefore = before;

  for (const name of getterTools) await callTool(name);

  const after = await readBaseline();
  report.baselineAfter = after;
  report.invariants = {
    projectAndRootUnchanged: before.project === after.project && before.projectRootId === after.projectRootId,
    tracksAndArmMuteSoloUnchanged: isDeepStrictEqual(before.tracks, after.tracks) && isDeepStrictEqual(before.master, after.master),
    mixAndTransportUnchanged: isDeepStrictEqual(before.projectMix, after.projectMix),
    sceneInventoryUnchanged: isDeepStrictEqual(before.scenes, after.scenes),
    sceneSelectionUnchanged: isDeepStrictEqual(before.selectedSceneIndices, after.selectedSceneIndices)
  };
  assert.ok(Object.values(report.invariants).every(Boolean), 'READ_ONLY_GROUP_CHANGED_BASELINE');

  const afterHealth = await getHealth();
  const afterVersion = await getVersion();
  report.afterHealth = summarizeHealth(afterHealth);
  report.afterVersion = summarizeVersion(afterVersion);
  report.afterGate = assertLiveReadGate({
    health: afterHealth,
    version: afterVersion,
    buildInfo,
    expectedProject,
    phase: 'after'
  });
  report.status = 'LIVE_READ_ONLY_GROUP_PASS';
} catch (error) {
  report.status = 'LIVE_READ_ONLY_GROUP_FAIL';
  report.error = error?.message ?? String(error);
} finally {
  if (clientConnected && transport) await transport.terminateSession().catch(() => {});
  await client.close().catch(() => {});
}

report.finishedAtUtc = new Date().toISOString();
let reportWritten = false;
let reportWriteError;
try {
  await writeFile(reportFile, `${JSON.stringify(report, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' });
  reportWritten = true;
} catch (error) {
  reportWriteError = error?.message ?? String(error);
}

process.stdout.write(`${JSON.stringify({
  schemaVersion: report.schemaVersion,
  status: report.status,
  reportFile,
  reportWritten,
  reportWriteError,
  startedAtUtc: report.startedAtUtc,
  finishedAtUtc: report.finishedAtUtc,
  endpoint: report.endpoint,
  expectedProject: report.expectedProject,
  expectedBuildId: report.expectedBuildId,
  expectedApiVersion: report.expectedApiVersion,
  expectedToolCount: report.expectedToolCount,
  mcpWriteToolCalls: report.mcpWriteToolCalls,
  internalReaderPaging: report.internalReaderPaging,
  toolCount: report.toolCount,
  tools: report.tools.map(tool => ({ name: tool.name, success: tool.success, verified: tool.verified })),
  invariants: report.invariants,
  beforeHealth: report.beforeHealth,
  afterHealth: report.afterHealth,
  error: report.error
}, null, 2)}\n`);
if (report.status !== 'LIVE_READ_ONLY_GROUP_PASS' || !reportWritten) process.exitCode = 1;
