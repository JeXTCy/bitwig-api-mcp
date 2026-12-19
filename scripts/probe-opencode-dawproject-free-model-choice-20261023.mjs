import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { access, mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const CLI = resolve(process.env.APPDATA ?? 'C:/Users/Default/AppData/Roaming', 'npm/node_modules/opencode-ai/bin/opencode.exe');
const PROFILE = resolve(homedir(), '.config/opencode/opencode.json');
const SERVER_ID = 'bitwig-dawproject-arrangement-export';
const TOOL_NAME = 'dawproject_export_arrangement';
const TOOL_PERMISSION = SERVER_ID + '_' + TOOL_NAME;
const AGENT_ID = 'dawproject-arranger';
const MODEL = 'kilo/cohere/north-mini-code:free';
const USE_GLOBAL_AGENT = process.argv.includes('--global-agent');
const RUN_ID = new Date().toISOString().replace(/[-:.]/g, '') + '-' + randomUUID().slice(0, 8);
const RUN_DIR = resolve(ROOT, 'drafts/opencode-dawproject-model-choice-20261023/runs', RUN_ID);
const OUTPUT_ROOT = resolve(ROOT, 'logs/opencode-dawproject');
const MAX_OUTPUT_BYTES = 8 * 1024 * 1024;
const PROMPT = 'Create a compact 16-bar 4/4 Dark Psy MIDI song arrangement at 138 BPM in F# minor. Call exactly once the OpenCode MCP tool bitwig-dawproject-arrangement-export_dawproject_export_arrangement. Use project.name "OpenCode Free Model Arrangement 20261023", totalBars 16, exactly three tracks (Drums type drum channel 10, Bass type bass channel 1, Lead type synth channel 2), and exactly twelve MIDI patterns: one four-bar pattern per track for each section Intro (bar 1), Build (bar 5), Drop (bar 9), and Outro (bar 13). Every one of the twelve patterns must contain exactly four note objects, for exactly 48 notes total; count the notes in every pattern before calling the tool. Each note needs a valid MIDI pitch, local startBeat, positive durationBeats within the four-bar clip, and velocity from 0 to 1. Add those four named sections as section markers. Use unique safe IDs and valid hex colors. Do not call any other tool. Do not claim that Bitwig opened or imported the file.';

function minimalWindowsEnvironment(source = process.env) {
  const selected = {};
  for (const key of ['PATH', 'Path', 'PATHEXT', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP', 'LOCALAPPDATA', 'APPDATA', 'USERPROFILE', 'ComSpec']) {
    if (source[key] !== undefined) selected[key] = source[key];
  }
  return selected;
}

async function runOpenCode(args, env, cwd, timeoutMs = 120000) {
  const child = spawn(CLI, args, { cwd, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let stdout = '';
  let stderr = '';
  let stdoutBytes = 0;
  let stderrBytes = 0;
  let timedOut = false;
  let outputExceeded = false;
  const append = (current, chunk, currentBytes) => {
    const nextBytes = currentBytes + chunk.length;
    if (nextBytes > MAX_OUTPUT_BYTES) {
      outputExceeded = true;
      child.kill();
      return { value: current, bytes: nextBytes };
    }
    return { value: current + chunk.toString('utf8'), bytes: nextBytes };
  };
  const timer = setTimeout(() => { timedOut = true; child.kill(); }, timeoutMs);
  child.stdout.on('data', chunk => { const next = append(stdout, chunk, stdoutBytes); stdout = next.value; stdoutBytes = next.bytes; });
  child.stderr.on('data', chunk => { const next = append(stderr, chunk, stderrBytes); stderr = next.value; stderrBytes = next.bytes; });
  let exitCode;
  try {
    exitCode = await new Promise((resolveExit, rejectExit) => {
      child.once('error', rejectExit);
      child.once('close', resolveExit);
    });
  } finally {
    clearTimeout(timer);
  }
  return { exitCode, stdout, stderr, stdoutBytes, stderrBytes, timedOut, outputExceeded };
}

function parseJsonOutput(stdout, code) {
  const clean = stdout.replace(/^\uFEFF/, '').trim();
  try { return JSON.parse(clean); } catch { throw new Error(code); }
}

async function filesInOutputRoot() {
  try {
    const names = await readdir(OUTPUT_ROOT);
    const files = [];
    for (const name of names) {
      if (!name.toLowerCase().endsWith('.dawproject')) continue;
      const filePath = resolve(OUTPUT_ROOT, name);
      const info = await stat(filePath);
      if (info.isFile()) files.push({ name, filePath, size: info.size, mtimeMs: info.mtimeMs });
    }
    return files;
  } catch (error) {
    if (error?.code === 'ENOENT') return [];
    throw error;
  }
}

function collectStrings(value, target = []) {
  if (typeof value === 'string') target.push(value);
  else if (Array.isArray(value)) for (const item of value) collectStrings(item, target);
  else if (value && typeof value === 'object') for (const item of Object.values(value)) collectStrings(item, target);
  return target;
}

function summarizeProject(input) {
  const project = input?.project;
  if (!project || typeof project !== 'object') return null;
  return {
    name: project.name,
    bpm: project.bpm,
    totalBars: project.totalBars,
    tracks: Array.isArray(project.tracks) ? project.tracks.map(track => track.name) : [],
    patternCount: Array.isArray(project.patterns) ? project.patterns.length : null,
    noteCount: Array.isArray(project.patterns) ? project.patterns.reduce((sum, pattern) => sum + (Array.isArray(pattern.notes) ? pattern.notes.length : 0), 0) : null,
    notesPerPattern: Array.isArray(project.patterns) ? project.patterns.map(pattern => ({
      id: pattern.id,
      trackId: pattern.trackId,
      name: pattern.name,
      noteCount: Array.isArray(pattern.notes) ? pattern.notes.length : 0
    })) : [],
    sections: Array.isArray(project.sections) ? project.sections.map(section => ({ name: section.name, start: section.start, length: section.length })) : []
  };
}

const report = {
  schemaVersion: 1,
  runId: RUN_ID,
  timestamp: new Date().toISOString(),
  status: 'MODEL_TOOL_CHOICE_NOT_VERIFIED',
  classification: 'MODEL_RUN_INCOMPLETE',
  model: MODEL,
  modelCatalogEvidence: 'Previously discovered in OpenCode as active, free, and tool-call capable; no catalog refresh or paid model was used in this run.',
  agentDefinitionSource: USE_GLOBAL_AGENT ? 'global-profile-agent-copied-into-secret-free-isolated-runtime' : 'isolated-test-agent',
  providerFallbacksConfigured: false,
  globalProfilePath: PROFILE,
  globalProfileSha256: null,
  isolatedRuntimeConfigPath: resolve(RUN_DIR, 'opencode-runtime-config.json'),
  disabledMcpServerCount: 0,
  enabledMcpServerIds: [],
  openCodeVersion: null,
  mcpDiscovery: { exitCode: null, connected: false, targetListed: false, outputSha256: null },
  modelRequestCount: 0,
  modelToolOrder: [],
  toolCallStatus: null,
  projectSummary: null,
  exporterResult: null,
  newArtifacts: [],
  artifactIndependentSchemaValidation: 'not_run',
  nativeBitwigImportVerified: false,
  nativeBitwigRequests: 0,
  bridgeCalls: 0,
  rawModelOutputPersisted: false,
  credentialsCopiedOrReported: false
};

let failureCode = null;
let modelRun = null;
let env = null;
let runDirReady = false;

try {
  await access(CLI);
  const profileBytes = await readFile(PROFILE);
  const profile = JSON.parse(profileBytes.toString('utf8'));
  report.globalProfileSha256 = createHash('sha256').update(profileBytes).digest('hex');
  assert.ok(profile?.mcp && typeof profile.mcp === 'object', 'GLOBAL_OPENCODE_MCP_CONFIG_MISSING');
  const exporter = profile.mcp[SERVER_ID];
  assert.ok(exporter && exporter.enabled === true && exporter.type === 'local', 'DAWPROJECT_SERVER_NOT_ENABLED_IN_GLOBAL_PROFILE');
  assert.ok(Array.isArray(exporter.command) && exporter.command.some(value => value.includes('src/opencode-dawproject-server.mjs')), 'GLOBAL_DAWPROJECT_COMMAND_MISMATCH');
  assert.equal(resolve(exporter.cwd), ROOT, 'GLOBAL_DAWPROJECT_CWD_MISMATCH');
  const configuredAgent = profile.agent?.[AGENT_ID];
  if (USE_GLOBAL_AGENT) {
    assert.ok(configuredAgent && typeof configuredAgent === 'object', 'GLOBAL_DAWPROJECT_AGENT_MISSING');
    assert.equal(configuredAgent.mode, 'primary', 'GLOBAL_DAWPROJECT_AGENT_MODE_MISMATCH');
    assert.equal(configuredAgent.model, MODEL, 'GLOBAL_DAWPROJECT_AGENT_MODEL_MISMATCH');
    assert.equal(configuredAgent.permission?.['*'], 'deny', 'GLOBAL_DAWPROJECT_AGENT_WILDCARD_NOT_DENIED');
    assert.equal(configuredAgent.permission?.[TOOL_PERMISSION], 'allow', 'GLOBAL_DAWPROJECT_TOOL_NOT_ALLOWED_IN_GLOBAL_AGENT');
  }
  assert.equal(process.env.OPENCODE_SLIM_SESSION_MANIFEST, undefined, 'LIVE_MANIFEST_ENVIRONMENT_FORBIDDEN');

  await mkdir(resolve(RUN_DIR, 'config'), { recursive: true });
  await mkdir(resolve(RUN_DIR, 'cache'), { recursive: true });
  await mkdir(resolve(RUN_DIR, 'state'), { recursive: true });
  const workDir = resolve(RUN_DIR, 'workspace');
  await mkdir(workDir, { recursive: true });
  runDirReady = true;

  const mcpOverrides = Object.fromEntries(Object.keys(profile.mcp).map(id => {
    if (id === SERVER_ID) {
      assert.equal(Boolean(exporter.environment && Object.keys(exporter.environment).length > 0), false, 'DAWPROJECT_SERVER_UNEXPECTED_ENVIRONMENT');
      return [id, {
        type: 'local',
        command: [...exporter.command],
        cwd: exporter.cwd,
        enabled: true,
        ...(Number.isSafeInteger(exporter.timeout) ? { timeout: exporter.timeout } : {})
      }];
    }
    // OpenCode replaces an MCP entry when a higher-priority config defines the
    // same server key. Use harmless, secret-free disabled stubs so no original
    // Bitwig or third-party command/URL/headers can be started in this run.
    return [id, {
      type: 'local',
      command: [process.execPath, '-e', 'process.exit(0)'],
      enabled: false
    }];
  }));
  const isolatedAgent = USE_GLOBAL_AGENT ? structuredClone(configuredAgent) : {
    mode: 'primary',
    model: MODEL,
    steps: 4,
    description: 'Create and export a MIDI song as a DAWproject file using the isolated export MCP only.',
    prompt: 'Use only the explicitly allowed DAWproject export MCP tool. It writes a new exchange file and reads it back, but does not open or change Bitwig. Never claim native import or Bitwig state changes.',
    permission: { '*': 'deny', [TOOL_PERMISSION]: 'allow' }
  };
  const runtimeConfig = {
    $schema: 'https://opencode.ai/config.json',
    model: MODEL,
    small_model: MODEL,
    enabled_providers: ['kilo'],
    plugin: [],
    mcp: mcpOverrides,
    agent: { [AGENT_ID]: isolatedAgent }
  };
  const runtimeConfigText = JSON.stringify(runtimeConfig, null, 2) + '\n';
  await writeFile(report.isolatedRuntimeConfigPath, runtimeConfigText, { flag: 'wx' });

  env = minimalWindowsEnvironment();
  env.NO_PROXY = '127.0.0.1,localhost';
  env.XDG_CONFIG_HOME = resolve(RUN_DIR, 'config');
  env.XDG_CACHE_HOME = resolve(RUN_DIR, 'cache');
  env.XDG_STATE_HOME = resolve(RUN_DIR, 'state');
  env.OPENCODE_CONFIG_CONTENT = runtimeConfigText;
  env.OPENCODE_DISABLE_TELEMETRY = 'true';

  const version = await runOpenCode(['--version'], env, workDir, 30000);
  assert.equal(version.exitCode, 0, 'OPENCODE_VERSION_FAILED');
  report.openCodeVersion = version.stdout.trim().slice(0, 80);

  const debugConfig = await runOpenCode(['--pure', 'debug', 'config'], env, workDir, 30000);
  assert.equal(debugConfig.exitCode, 0, 'OPENCODE_ISOLATED_CONFIG_RESOLUTION_FAILED');
  assert.equal(debugConfig.timedOut, false, 'OPENCODE_ISOLATED_CONFIG_RESOLUTION_TIMEOUT');
  const resolvedConfig = parseJsonOutput(debugConfig.stdout, 'OPENCODE_ISOLATED_CONFIG_OUTPUT_INVALID');
  const resolvedMcp = resolvedConfig.mcp ?? {};
  const activeServerIds = Object.entries(resolvedMcp).filter(([, entry]) => entry?.enabled !== false).map(([id]) => id).sort();
  assert.deepEqual(activeServerIds, [SERVER_ID], 'UNRELATED_MCP_SERVER_WOULD_BE_ENABLED');
  assert.equal(resolvedConfig.model, MODEL, 'ISOLATED_MODEL_OVERRIDE_MISMATCH');
  assert.equal(resolvedConfig.small_model, MODEL, 'ISOLATED_SMALL_MODEL_OVERRIDE_MISMATCH');
  assert.equal(resolvedConfig.agent?.[AGENT_ID]?.model, MODEL, 'ISOLATED_AGENT_MODEL_MISMATCH');
  assert.equal(resolvedConfig.agent?.[AGENT_ID]?.permission?.['*'], 'deny', 'ISOLATED_AGENT_WILDCARD_NOT_DENIED');
  assert.equal(resolvedConfig.agent?.[AGENT_ID]?.permission?.[TOOL_PERMISSION], 'allow', 'ISOLATED_EXPORT_TOOL_NOT_ALLOWED');
  report.disabledMcpServerCount = Math.max(0, Object.keys(resolvedMcp).length - 1);
  report.enabledMcpServerIds = activeServerIds;

  const beforeArtifacts = new Set((await filesInOutputRoot()).map(file => file.filePath.toLowerCase()));
  const mcpList = await runOpenCode(['mcp', 'list', '--pure'], env, workDir, 30000);
  report.mcpDiscovery.exitCode = mcpList.exitCode;
  report.mcpDiscovery.outputSha256 = createHash('sha256').update(mcpList.stdout).digest('hex');
  report.mcpDiscovery.connected = /connected/i.test(mcpList.stdout);
  report.mcpDiscovery.targetListed = mcpList.stdout.toLowerCase().includes(SERVER_ID.toLowerCase());
  assert.equal(mcpList.exitCode, 0, 'OPENCODE_DAWPROJECT_MCP_DISCOVERY_FAILED');
  assert.equal(mcpList.timedOut, false, 'OPENCODE_DAWPROJECT_MCP_DISCOVERY_TIMEOUT');
  assert.equal(report.mcpDiscovery.connected, true, 'OPENCODE_DAWPROJECT_MCP_NOT_CONNECTED');
  assert.equal(report.mcpDiscovery.targetListed, true, 'OPENCODE_DAWPROJECT_MCP_NOT_LISTED');

  report.modelRequestCount = 1;
  modelRun = await runOpenCode([
    'run', '--pure', '--format', 'json', '--agent', AGENT_ID, '--model', MODEL,
    '--title', 'OpenCode Free Model DAWproject Arrangement 20261023', PROMPT
  ], env, workDir, 180000);
  report.modelRun = {
    exitCode: modelRun.exitCode,
    timedOut: modelRun.timedOut,
    outputExceeded: modelRun.outputExceeded,
    stdoutBytes: modelRun.stdoutBytes,
    stdoutSha256: createHash('sha256').update(modelRun.stdout).digest('hex'),
    stderrBytes: modelRun.stderrBytes,
    stderrSha256: createHash('sha256').update(modelRun.stderr).digest('hex')
  };

  const toolEvents = [];
  for (const line of modelRun.stdout.split(/\r?\n/)) {
    if (!line.trim()) continue;
    let event;
    try { event = JSON.parse(line); } catch { continue; }
    if (event?.type !== 'tool_use' || event.part?.type !== 'tool') continue;
    const tool = event.part.tool;
    if (typeof tool !== 'string') continue;
    report.modelToolOrder.push(tool);
    if (tool === TOOL_PERMISSION) {
      const state = event.part.state ?? {};
      toolEvents.push({ status: state.status ?? null, input: state.input ?? null, output: state.output ?? null });
    }
  }
  report.toolCallStatus = toolEvents.length === 1 ? toolEvents[0].status : 'unexpected_tool_call_count_' + toolEvents.length;
  if (toolEvents.length === 1) {
    report.projectSummary = summarizeProject(toolEvents[0].input);
    const outputStrings = collectStrings(toolEvents[0].output);
    const outputJson = outputStrings.find(value => value.includes('OFFLINE_EXPORT_VERIFIED_NOT_IMPORTED'));
    if (outputJson) {
      try { report.exporterResult = JSON.parse(outputJson); } catch { report.exporterResult = { statusTextFound: true }; }
    }
  }

  const afterArtifacts = await filesInOutputRoot();
  for (const file of afterArtifacts.filter(file => !beforeArtifacts.has(file.filePath.toLowerCase()))) {
    const bytes = await readFile(file.filePath);
    report.newArtifacts.push({ path: file.filePath, bytes: file.size, sha256: createHash('sha256').update(bytes).digest('hex') });
  }

  const toolNameMatches = report.modelToolOrder.filter(name => name === TOOL_PERMISSION).length;
  assert.equal(modelRun.timedOut, false, 'OPEN_CODE_MODEL_RUN_TIMEOUT_NO_RETRY');
  assert.equal(modelRun.outputExceeded, false, 'OPEN_CODE_MODEL_OUTPUT_LIMIT_REACHED_NO_RETRY');
  assert.equal(modelRun.exitCode, 0, 'OPEN_CODE_MODEL_RUN_FAILED_NO_RETRY');
  assert.deepEqual(report.modelToolOrder, [TOOL_PERMISSION], 'MODEL_DID_NOT_SELECT_ONLY_DAWPROJECT_TOOL');
  assert.equal(toolNameMatches, 1, 'MODEL_DAWPROJECT_TOOL_CALL_COUNT_MISMATCH');
  assert.equal(report.toolCallStatus, 'completed', 'MODEL_DAWPROJECT_TOOL_CALL_NOT_COMPLETED');
  assert.ok(report.projectSummary, 'MODEL_TOOL_INPUT_MISSING');
  assert.equal(report.projectSummary.bpm, 138, 'MODEL_BPM_MISMATCH');
  assert.equal(report.projectSummary.totalBars, 16, 'MODEL_BAR_COUNT_MISMATCH');
  assert.deepEqual(report.projectSummary.tracks, ['Drums', 'Bass', 'Lead'], 'MODEL_TRACK_SET_MISMATCH');
  assert.equal(report.projectSummary.patternCount, 12, 'MODEL_PATTERN_COUNT_MISMATCH');
  assert.equal(report.projectSummary.noteCount, 48, 'MODEL_NOTE_COUNT_MISMATCH');
  assert.equal(report.projectSummary.notesPerPattern.length, 12, 'MODEL_PATTERN_NOTE_AUDIT_INCOMPLETE');
  assert.ok(report.projectSummary.notesPerPattern.every(pattern => pattern.noteCount === 4), 'MODEL_PATTERN_NOTE_COUNT_MISMATCH');
  assert.deepEqual(report.projectSummary.sections, [
    { name: 'Intro', start: 1, length: 4 },
    { name: 'Build', start: 5, length: 4 },
    { name: 'Drop', start: 9, length: 4 },
    { name: 'Outro', start: 13, length: 4 }
  ], 'MODEL_SECTION_PLAN_MISMATCH');
  assert.equal(report.exporterResult?.status, 'OFFLINE_EXPORT_VERIFIED_NOT_IMPORTED', 'DAWPROJECT_EXPORT_RESULT_MISSING');
  assert.equal(report.exporterResult?.tracks, 3, 'DAWPROJECT_TRACK_COUNT_MISMATCH');
  assert.equal(report.exporterResult?.clips, 12, 'DAWPROJECT_CLIP_COUNT_MISMATCH');
  assert.equal(report.exporterResult?.notes, 48, 'DAWPROJECT_NOTE_COUNT_MISMATCH');
  assert.equal(report.exporterResult?.sectionMarkers, 4, 'DAWPROJECT_MARKER_COUNT_MISMATCH');
  assert.equal(report.exporterResult?.bitwigImportVerified, false, 'NATIVE_IMPORT_MUST_REMAIN_UNVERIFIED');
  assert.equal(report.newArtifacts.length, 1, 'MODEL_EXPORT_FILE_COUNT_MISMATCH');
  assert.equal(report.newArtifacts[0].path.toLowerCase().endsWith('.dawproject'), true, 'MODEL_EXPORT_FILE_EXTENSION_MISMATCH');
  report.status = 'OPEN_CODE_DAWPROJECT_MODEL_TOOL_CHOICE_PASS';
  report.classification = 'MODEL_TOOL_CHOICE_PASS';
} catch (error) {
  failureCode = error instanceof Error ? error.message : 'MODEL_TOOL_CHOICE_PROBE_FAILED';
  report.failureCode = failureCode;
  if (report.modelToolOrder.length === 1
      && report.modelToolOrder[0] === TOOL_PERMISSION
      && report.toolCallStatus === 'completed') {
    report.status = 'OPEN_CODE_DAWPROJECT_MODEL_CONTENT_FAIL';
    report.classification = 'MODEL_TOOL_CHOICE_CONTENT_FAIL';
  }
} finally {
  report.timestamp = new Date().toISOString();
  if (modelRun) {
    report.modelRequestCount = 1;
    report.nativeBitwigRequests = 0;
    report.bridgeCalls = 0;
  }
  if (runDirReady) {
    await writeFile(resolve(RUN_DIR, 'MODEL_TOOL_CHOICE_RESULT.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
  }
}

process.stdout.write(JSON.stringify({
  status: report.status,
  classification: report.classification,
  runId: report.runId,
  openCodeVersion: report.openCodeVersion,
  model: report.model,
  enabledMcpServerIds: report.enabledMcpServerIds,
  mcpDiscovery: report.mcpDiscovery,
  modelToolOrder: report.modelToolOrder,
  toolCallStatus: report.toolCallStatus,
  projectSummary: report.projectSummary,
  newArtifacts: report.newArtifacts,
  nativeBitwigImportVerified: false,
  failureCode: failureCode ?? undefined,
  reportPath: resolve(RUN_DIR, 'MODEL_TOOL_CHOICE_RESULT.json')
}) + '\n');
if (report.classification !== 'MODEL_TOOL_CHOICE_PASS') process.exitCode = 1;
