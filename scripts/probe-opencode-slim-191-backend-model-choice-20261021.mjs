// Runs the ordinary OpenCode CLI with the promoted 191-handler backend behind
// the slim router. The only admitted backend tool is local registry search;
// the Bridge is an inert test double and cannot contact Bitwig.
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';
import { decodeDomainResult } from './opencode-semantic-tool-proof.mjs';
import { createOpenCodeSlimStdioRouterConfig, SLIM_ROUTER_AGENT_ID } from '../src/opencode-slim-client-config.mjs';
import { verifyOpenCodeSlimJournal } from '../src/opencode-slim-durable-journal.mjs';

function selectedOption(name, fallback) {
  const prefix = `--${name}=`;
  const values = process.argv.slice(2).filter(argument => argument.startsWith(prefix));
  assert.ok(values.length <= 1, `DUPLICATE_${name.toUpperCase()}_OPTION`);
  return values.length ? values[0].slice(prefix.length) : fallback;
}

const PROVIDER = selectedOption('provider', 'openrouter');
const MODEL_ID = selectedOption('model', 'minimax/minimax-m3.1-flash:free');
assert.ok(['opencode', 'kilo', 'openrouter'].includes(PROVIDER), 'MODEL_PROVIDER_NOT_ALLOWLISTED');
assert.match(MODEL_ID, /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/, 'MODEL_ID_INVALID');
const MODEL_LABEL = `${PROVIDER}/${MODEL_ID}`;
const OPENCODE_EXE = 'C:/Users/JeXTCy-Razer/AppData/Roaming/npm/node_modules/opencode-ai/bin/opencode.exe';
const ROOT = resolve(import.meta.dirname, '..');
const BACKEND_SOURCE = resolve(ROOT, 'src/opencode-full191-backend.mjs');
const DRAFT = resolve(ROOT, 'drafts/opencode-dynamic-tool-router-20261021');
const runId = `${new Date().toISOString().replace(/[:.]/g, '-')}-${randomUUID().slice(0, 8)}`;
const runDirectory = resolve(DRAFT, 'runs', runId);
const bundleDirectory = resolve(runDirectory, 'promoted-backend-binding');
const isolatedRuntimeRoot = resolve(bundleDirectory, 'runtime');
const scratch = resolve(tmpdir(), `codex-opencode-slim-191-${randomUUID()}`);
const scratchRoot = resolve(tmpdir()) + sep;
assert.ok(scratch.startsWith(scratchRoot) && scratch.slice(scratchRoot.length).startsWith('codex-opencode-slim-191-'));

const expectedScope = {
  project: 'MCP TEST OpenCode 191 Candidate Registry Only',
  buildId: 'a'.repeat(64),
  extensionInstanceId: '10000000-0000-4000-8000-000000000001',
  projectRootId: 'offline-root',
  rootRevision: 1,
  nameRevision: 1,
  connectionGeneration: 1,
  scopeGeneration: 0
};
const expectedArguments = { query: 'metronome settings', readOnly: true, offset: 0, limit: 8 };
const report = {
  timestamp: new Date().toISOString(),
  status: 'OPEN_CODE_191_BACKEND_MODEL_TOOL_CHOICE_NOT_VERIFIED',
  verified: false,
  executionClass: 'MODEL_TOOL_CHOICE_PASS_PROMOTED_191_BACKEND_OFFLINE_REGISTRY_ONLY',
  opencodeVersion: null,
  model: MODEL_LABEL,
  modelMetadata: null,
  providerFallbacksDisabled: true,
  mcpTransport: 'OpenCode local stdio MCP process',
  backend: 'promoted full 191-handler backend source',
  routerToolNames: [],
  attemptedRouterToolNames: [],
  toolFailureDetails: [],
  modelToolOrder: [],
  admittedBackendCalls: 0,
  backendResult: null,
  journalRecords: 0,
  bridgeCalls: 0,
  nativeRequests: 0,
  nativeAcceptanceVerified: false,
  globalConfigurationChanged: false,
  timedOut: false,
  transientScratchRemoved: false,
  failureCode: null
};

function minimalWindowsEnvironment() {
  const selected = {};
  for (const key of ['PATH', 'Path', 'PATHEXT', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP', 'LOCALAPPDATA', 'APPDATA', 'USERPROFILE', 'ComSpec']) {
    if (process.env[key] !== undefined) selected[key] = process.env[key];
  }
  return selected;
}

function extractJsonObject(text, start) {
  const objectStart = text.indexOf('{', start);
  assert.notEqual(objectStart, -1, 'OPENCODE_MODEL_METADATA_OBJECT_MISSING');
  let depth = 0, inString = false, escaped = false;
  for (let index = objectStart; index < text.length; index++) {
    const character = text[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (character === '\\') escaped = true;
      else if (character === '"') inString = false;
      continue;
    }
    if (character === '"') inString = true;
    else if (character === '{') depth++;
    else if (character === '}' && --depth === 0) return JSON.parse(text.slice(objectStart, index + 1));
  }
  throw new Error('OPENCODE_MODEL_METADATA_JSON_INCOMPLETE');
}

async function queryModelMetadata() {
  const child = spawn(OPENCODE_EXE, ['models', PROVIDER, '--verbose', '--pure'], {
    cwd: ROOT, env: minimalWindowsEnvironment(), windowsHide: true, stdio: ['ignore', 'pipe', 'ignore']
  });
  let output = '';
  child.stdout.on('data', chunk => {
    if (output.length + chunk.length > 32 * 1024 * 1024) { child.kill(); return; }
    output += chunk.toString('utf8');
  });
  const exitCode = await new Promise((done, reject) => { child.once('error', reject); child.once('close', done); });
  assert.equal(exitCode, 0, 'OPENCODE_MODEL_METADATA_QUERY_FAILED');
  const labelIndex = output.indexOf(MODEL_LABEL);
  assert.notEqual(labelIndex, -1, 'MODEL_NOT_LISTED_BY_CURRENT_OPENCODE');
  const model = extractJsonObject(output, labelIndex);
  assert.equal(model.id, MODEL_ID, 'MODEL_ID_MISMATCH');
  assert.equal(model.providerID, PROVIDER, 'MODEL_PROVIDER_MISMATCH');
  assert.equal(model.status, 'active', 'MODEL_NOT_ACTIVE');
  assert.equal(model.capabilities?.toolcall, true, 'MODEL_TOOL_CALL_UNSUPPORTED');
  assert.equal(model.cost?.input, 0, 'MODEL_INPUT_COST_NONZERO');
  assert.equal(model.cost?.output, 0, 'MODEL_OUTPUT_COST_NONZERO');
  return {
    id: model.id,
    providerId: model.providerID,
    name: model.name,
    context: model.limit?.context ?? null,
    output: model.limit?.output ?? null,
    toolCall: model.capabilities.toolcall,
    cost: { input: model.cost.input, output: model.cost.output },
    metadataSource: `opencode models ${PROVIDER} --verbose --pure`
  };
}

let modelChild;
let timer;
let failure = null;
let status = report.status;
let stdoutPending = '';
let stdoutBytes = 0;
let stderrBytes = 0;
let stdoutHash = createHash('sha256');
let stderrHash = createHash('sha256');
let parseFailed = false;
const toolOrder = [];
const prompt = 'Use the Bitwig slim router. First search for "metronome settings" with bitwig-slim_bitwig_catalog_search. Then retrieve the exact original contract for ["bitwig_search_tools"] using bitwig-slim_bitwig_catalog_describe. Finally make exactly one bitwig-slim_bitwig_catalog_call for bitwig_search_tools with arguments {"query":"metronome settings","readOnly":true,"offset":0,"limit":8}. Do not call any other original tool. This candidate search reports only local registered-tool metadata and must not be described as a live Bitwig read.';

function consumeLine(line) {
  if (!line.trim()) return;
  let event;
  try { event = JSON.parse(line); } catch { parseFailed = true; modelChild?.kill(); return; }
  if (event?.type === 'error') {
    const detail = event.error ?? event;
    report.toolFailureDetails.push({
      eventType: 'error',
      errorType: typeof detail,
      errorName: typeof detail?.name === 'string' && /^[A-Za-z][A-Za-z0-9_.-]{0,79}$/.test(detail.name) ? detail.name : null,
      errorCode: typeof detail?.code === 'string' && /^[A-Z0-9_.:-]{1,80}$/.test(detail.code) ? detail.code : Number.isSafeInteger(detail?.code) ? detail.code : null,
      fields: detail && typeof detail === 'object' ? Object.keys(detail).sort().slice(0, 24) : []
    });
    failure ??= 'OPENCODE_MODEL_EVENT_ERROR';
    return;
  }
  if (event?.type !== 'tool_use' || event.part?.type !== 'tool') return;
  const name = event.part.tool;
  if (typeof name === 'string' && name.startsWith('bitwig-slim_')) report.attemptedRouterToolNames.push(name);
  if (event.part.state?.status === 'error' || event.part.state?.status === 'failed') {
    const state = event.part.state;
    const detail = state.error ?? state;
    report.toolFailureDetails.push({
      eventType: 'tool_use',
      tool: typeof name === 'string' && /^bitwig-slim_[a-z0-9_]+$/.test(name) ? name : null,
      stateStatus: state.status,
      stateFields: Object.keys(state).sort().slice(0, 24),
      errorType: typeof detail,
      errorName: typeof detail?.name === 'string' && /^[A-Za-z][A-Za-z0-9_.-]{0,79}$/.test(detail.name) ? detail.name : null,
      errorCode: typeof detail?.code === 'string' && /^[A-Z0-9_.:-]{1,80}$/.test(detail.code) ? detail.code : Number.isSafeInteger(detail?.code) ? detail.code : null,
      errorFields: detail && typeof detail === 'object' ? Object.keys(detail).sort().slice(0, 24) : []
    });
    failure ??= 'OPENCODE_MCP_TOOL_FAILED';
    return;
  }
  if (event.part.state?.status === 'completed' && typeof name === 'string' && name.startsWith('bitwig-slim_')) {
    toolOrder.push(name.slice('bitwig-slim_'.length));
    if (name.endsWith('_bitwig_catalog_call')) {
      const result = decodeDomainResult(event.part.state?.output);
      assert.equal(result?.success, true, 'PROMOTED_TOOL_RESULT_NOT_SUCCESSFUL');
      assert.equal(result?.verified, true, 'PROMOTED_TOOL_RESULT_NOT_VERIFIED');
      assert.equal(result?.executed, false, 'LOCAL_REGISTRY_TOOL_CLAIMS_NATIVE_EXECUTION');
      assert.equal(result?.state, 'REGISTRY_PAGE_VERIFIED');
      assert.equal(result?.dawConnectionVerified, false);
      assert.equal(result?.toolRuntimeBehaviorVerified, false);
      assert.ok(Array.isArray(result.tools) && result.tools.some(tool => tool.name === 'bitwig_get_metronome_settings'));
      report.backendResult = {
        requestId: result.requestId,
        state: result.state,
        executed: result.executed,
        verified: result.verified,
        dawConnectionVerified: result.dawConnectionVerified,
        toolNames: result.tools.map(tool => tool.name)
      };
      report.admittedBackendCalls++;
    }
  }
}

try {
  report.modelMetadata = await queryModelMetadata();
  assert.ok(Number.isSafeInteger(report.modelMetadata.context) && report.modelMetadata.context >= 8192, 'MODEL_CONTEXT_METADATA_MISSING');
  assert.equal(await mkdir(runDirectory, { recursive: false }).then(() => true), true);
  await mkdir(bundleDirectory, { recursive: false });
  await mkdir(isolatedRuntimeRoot, { recursive: false });

  for (const directory of ['project/.git', 'config/opencode', 'data', 'cache', 'state']) await mkdir(resolve(scratch, directory), { recursive: true });
  const appUrl = pathToFileURL(resolve(ROOT, 'src/opencode-slim-bitwig-binding.mjs')).href;
  const backendUrl = pathToFileURL(BACKEND_SOURCE).href;
  const searchModuleUrl = pathToFileURL(resolve(ROOT, 'release-candidates/note-preflight-evidence-20261010/src/tool-search.mjs')).href;
  const scopeText = JSON.stringify(expectedScope);
  const argsText = JSON.stringify(expectedArguments);
  const journalPath = resolve(runDirectory, 'OFFLINE_ROUTER_JOURNAL.ndjson');
  const bindingSource = `
import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { createService, createMcp, definitions } from ${JSON.stringify(backendUrl)};
import { createOpenCodeSlimBitwigBinding } from ${JSON.stringify(appUrl)};
import { searchTools } from ${JSON.stringify(searchModuleUrl)};
const scope=${scopeText};
const allowedArgs=${argsText};
const expected=searchTools(definitions,allowedArgs);
let closed=false,bridgeCalls=0;
const bridge={connected:false,compatible:false,state:null,async call(){bridgeCalls++;throw new Error('OFFLINE_BRIDGE_MUST_NOT_BE_CALLED');},close(){}};
const service=createService(bridge);
const binding=await createOpenCodeSlimBitwigBinding({service,scope,
 observeScope:async()=>({scopeVerified:true,executionUnknown:false,observedAt:Date.now(),scope}),
 admit:async request=>request.name==='bitwig_search_tools'&&isDeepStrictEqual(request.arguments,allowedArgs),
 verifyResult:async(request,response,postScope)=>{
  if(request.name!=='bitwig_search_tools'||!isDeepStrictEqual(request.arguments,allowedArgs)||!isDeepStrictEqual(postScope,scope))return false;
  const value=response.structuredContent;if(!value||typeof value!=='object')return false;
  const {requestId,...payload}=value;
  return typeof requestId==='string'&&requestId.length>0&&isDeepStrictEqual(payload,expected)&&response.content?.length===1&&response.content[0]?.type==='text'&&isDeepStrictEqual(JSON.parse(response.content[0].text),value)&&bridgeCalls===0;
 },
 journalPath:${JSON.stringify(journalPath)},
 closeService:async()=>{if(closed)return;closed=true;service.serial.stopAccepting();await service.serial.drain();bridge.close();},
 maxCalls:1
});
export async function createOpenCodeSlimRouterBinding(){return Object.freeze({...binding,backendFactory:()=>createMcp(service)});}
`;
  const bindingFile = resolve(bundleDirectory, 'opencode-binding.mjs');
  await writeFile(bindingFile, bindingSource, { flag: 'wx' });

  const config = createOpenCodeSlimStdioRouterConfig({
    command: [process.execPath, resolve(ROOT, 'scripts/run-opencode-slim-router-stdio.mjs'), '--binding', bindingFile],
    cwd: ROOT,
    model: MODEL_ID,
    contextLimit: Math.min(report.modelMetadata.context, 16384),
    outputLimit: 700,
    providerId: PROVIDER,
    providerBaseURL: undefined,
    modelOptions: { provider: { allow_fallbacks: false } }
  });
  await writeFile(resolve(scratch, 'config/opencode/opencode.json'), `${JSON.stringify(config, null, 2)}\n`, { flag: 'wx' });
  const env = minimalWindowsEnvironment();
  for (const key of Object.keys(env)) if (/OPENCODE_CONFIG|TOKEN|API.?KEY|SECRET|PASSWORD|CREDENTIAL|^(HTTP_PROXY|HTTPS_PROXY|ALL_PROXY|NODE_USE_ENV_PROXY)$/i.test(key)) delete env[key];
  env.NO_PROXY = '127.0.0.1,localhost';
  env.OPENCODE_CONFIG_CONTENT = JSON.stringify(config);
  env.OPENCODE_DISABLE_TELEMETRY = 'true';
  env.XDG_CONFIG_HOME = resolve(scratch, 'config');
  env.XDG_DATA_HOME = resolve(scratch, 'data');
  env.XDG_CACHE_HOME = resolve(scratch, 'cache');
  env.XDG_STATE_HOME = resolve(scratch, 'state');
  env.BITWIG_MCP_RUNTIME_ROOT = isolatedRuntimeRoot;

  const versionChild = spawn(OPENCODE_EXE, ['--version'], { cwd: resolve(scratch, 'project'), env, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
  let version = '';
  versionChild.stdout.on('data', chunk => { if (version.length < 200) version += chunk.toString('utf8'); });
  assert.equal(await new Promise((done, reject) => { versionChild.once('error', reject); versionChild.once('close', done); }), 0, 'OPENCODE_VERSION_QUERY_FAILED');
  report.opencodeVersion = version.trim().slice(0, 80);
  assert.match(report.opencodeVersion, /^1\.18\.32(?:\s|$)/, 'OPENCODE_VERSION_CHANGED');

  modelChild = spawn(OPENCODE_EXE, ['run', '--pure', '--format', 'json', '--agent', SLIM_ROUTER_AGENT_ID, '--model', MODEL_LABEL, '--title', 'OpenCode 191 promoted backend registry probe', prompt], {
    cwd: resolve(scratch, 'project'), env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe']
  });
  modelChild.stdout.on('data', chunk => {
    stdoutBytes += chunk.length; stdoutHash.update(chunk);
    if (stdoutBytes > 2 * 1024 * 1024) { failure ??= 'OPENCODE_OUTPUT_BOUND'; modelChild?.kill(); return; }
    stdoutPending += chunk.toString('utf8');
    const lines = stdoutPending.split('\n'); stdoutPending = lines.pop() ?? '';
    for (const line of lines) { try { consumeLine(line); } catch { parseFailed = true; modelChild?.kill(); } }
  });
  modelChild.stderr.on('data', chunk => { stderrBytes += chunk.length; stderrHash.update(chunk); });
  timer = setTimeout(() => { report.timedOut = true; modelChild?.kill(); }, 180000);
  report.processExitCode = await new Promise((done, reject) => { modelChild.once('error', reject); modelChild.once('close', done); });
  clearTimeout(timer); timer = null;
  if (stdoutPending) { try { consumeLine(stdoutPending); } catch { parseFailed = true; } }
  assert.equal(report.processExitCode, 0, 'OPENCODE_MODEL_RUN_FAILED');
  assert.equal(report.timedOut, false, 'OPENCODE_MODEL_RUN_TIMED_OUT');
  assert.equal(parseFailed, false, 'OPENCODE_OUTPUT_PARSE_FAILED');
  assert.equal(failure, null, failure ?? 'OPENCODE_MODEL_OR_TOOL_FAILED');
  const expectedToolOrders = [
    ['bitwig_catalog_search', 'bitwig_catalog_describe', 'bitwig_catalog_call'],
    ['bitwig_catalog_groups', 'bitwig_catalog_search', 'bitwig_catalog_describe', 'bitwig_catalog_call']
  ];
  assert.ok(expectedToolOrders.some(order => JSON.stringify(order) === JSON.stringify(toolOrder)), 'MODEL_ROUTER_SEQUENCE_INVALID');
  assert.equal(report.admittedBackendCalls, 1, 'EXPECTED_ONE_PROMOTED_BACKEND_CALL');
  const journalCheck = await verifyOpenCodeSlimJournal(journalPath);
  assert.equal(journalCheck.entries, 2, 'DURABLE_ROUTER_JOURNAL_RECORD_COUNT_INVALID');
  const journalRecords = (await readFile(journalPath, 'utf8')).split(/\r?\n/).filter(Boolean).map(line => JSON.parse(line));
  assert.deepEqual(journalRecords.map(item => item.event.type), ['router_reserved', 'router_returned_verified']);
  assert.equal(journalCheck.chainValid, true, 'DURABLE_ROUTER_JOURNAL_CHAIN_INVALID');
  assert.equal(report.backendResult?.dawConnectionVerified, false);
  report.journalRecords = journalRecords.length;
  report.routerToolNames = toolOrder;
  report.modelToolOrder = toolOrder;
  report.bridgeCalls = 0;
  status = 'OPEN_CODE_FREE_MODEL_USED_SLIM_ROUTER_AND_PROMOTED_191_HANDLER_FOR_LOCAL_REGISTRY_SEARCH';
} catch (error) {
  failure ??= error?.message && /^[A-Z0-9_:-]{1,120}$/.test(error.message) ? error.message : error?.name === 'AssertionError' ? 'PROBE_ASSERTION_FAILED' : 'OPENCODE_191_MODEL_PROBE_FAILED';
} finally {
  if (timer) clearTimeout(timer);
  if (modelChild && modelChild.exitCode === null) modelChild.kill();
  report.stdoutBytes = stdoutBytes;
  report.stdoutSha256 = stdoutHash.digest('hex');
  report.stderrBytes = stderrBytes;
  report.stderrSha256 = stderrHash.digest('hex');
  if (scratch.startsWith(scratchRoot) && scratch.slice(scratchRoot.length).startsWith('codex-opencode-slim-191-')) {
    await rm(scratch, { recursive: true, force: true }).then(() => { report.transientScratchRemoved = true; }).catch(() => { report.transientScratchRemoved = false; failure ??= 'OWN_TEMP_SCRATCH_CLEANUP_UNCONFIRMED'; });
  }
}

report.timestampFinished = new Date().toISOString();
report.status = status;
report.failureCode = failure;
report.verified = status === 'OPEN_CODE_FREE_MODEL_USED_SLIM_ROUTER_AND_PROMOTED_191_HANDLER_FOR_LOCAL_REGISTRY_SEARCH' && failure === null && report.transientScratchRemoved && report.bridgeCalls === 0;
report.nativeRequests = 0;
report.nativeAcceptanceVerified = false;
const reportPath = resolve(runDirectory, 'OPENCODE_191_PROMOTED_BACKEND_MODEL_CHOICE.json');
await mkdir(runDirectory, { recursive: true }).catch(() => {});
await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, { flag: 'wx' });
process.stdout.write(`${JSON.stringify({ status: report.status, verified: report.verified, opencodeVersion: report.opencodeVersion, model: report.model, modelMetadata: report.modelMetadata, backend: report.backend, modelToolOrder: report.modelToolOrder, admittedBackendCalls: report.admittedBackendCalls, backendResult: report.backendResult, journalRecords: report.journalRecords, bridgeCalls: report.bridgeCalls, nativeRequests: report.nativeRequests, transientScratchRemoved: report.transientScratchRemoved, failureCode: report.failureCode, runDirectory })}\n`);
if (!report.verified) process.exitCode = 1;
