import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { lstat, mkdir, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { validateOpenCodeSlimLiveSessionManifest } from '../src/opencode-slim-live-binding.mjs';
import { gateSlimModelStart } from '../src/opencode-slim-resolved-config.mjs';
import {
  createOpenCodeSlimCliEnvironment,
  createOpenCodeSlimLiveCliPlan,
  splitOpenCodeModelId,
  summarizeOpenCodeSlimLiveRun,
  validateOpenCodeFreeToolModel
} from '../src/opencode-slim-live-cli-session.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const CLI = resolve(process.env.APPDATA ?? 'C:/Users/Default/AppData/Roaming', 'npm/node_modules/opencode-ai/bin/opencode.exe');
const PROFILE = resolve(homedir(), '.config/opencode/opencode.json');
const SESSION_DIRECTORY = resolve(ROOT, 'drafts/opencode-dynamic-tool-router-20261021/sessions');
const BUILD_INFO_PATH = resolve(ROOT, 'release-candidates/note-preflight-evidence-20261010/build-info.json');
const RUN_DIRECTORY = resolve(ROOT, 'drafts/opencode-dynamic-tool-router-20261021/runs');
const MODEL_CATALOG_TIMEOUT_MS = 30_000;
const MODEL_RUN_TIMEOUT_MS = 8 * 60_000;
const MAX_OUTPUT_BYTES = 4 * 1024 * 1024;
const UUID_JSON = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.json$/i;
const SHA256 = /^[0-9a-f]{64}$/i;

function safeFailureCode(error) {
  const message = error?.message;
  if (typeof message !== 'string') return 'UNCLASSIFIED';
  const match = message.match(/^(?:AssertionError \[ERR_ASSERTION\]: )?([A-Z][A-Z0-9_]{1,100})(?=:|\s|$)/);
  if (match) return match[1];
  if (error?.name === 'SyntaxError') return 'JSON_PARSE_FAILED';
  if (error?.name === 'TypeError') return 'TYPE_ERROR';
  if (error?.name === 'RangeError') return 'RANGE_ERROR';
  if (error?.name === 'ReferenceError') {
    const missing = typeof message === 'string' ? message.match(/^([A-Za-z_$][A-Za-z0-9_$]*) is not defined$/) : null;
    return missing ? `${missing[1].toUpperCase()}_NOT_DEFINED` : 'REFERENCE_ERROR';
  }
  return 'UNCLASSIFIED';
}

let activeStage = 'STARTUP';

function parseCliArgs(argv) {
  if (argv.includes('--help') || argv.includes('-h')) return { help: true };
  const { values, positionals } = parseArgs({
    args: argv,
    strict: true,
    allowPositionals: false,
    options: {
      manifest: { type: 'string' },
      prompt: { type: 'string' },
      model: { type: 'string' },
      title: { type: 'string' },
      'required-original-tool': { type: 'string', multiple: true },
      'plan-only': { type: 'boolean', default: false }
    }
  });
  assert.equal(positionals.length, 0, 'LIVE_RUN_POSITIONALS_NOT_ALLOWED');
  assert.ok(typeof values.manifest === 'string' && values.manifest.length > 0, 'LIVE_SESSION_MANIFEST_REQUIRED');
  assert.ok(typeof values.prompt === 'string' && values.prompt.trim().length >= 20, 'OPENCODE_LIVE_PROMPT_REQUIRED');
  return {
    manifestPath: values.manifest,
    prompt: values.prompt,
    modelId: values.model,
    title: values.title,
    requiredOriginalTools: values['required-original-tool'] ?? [],
    planOnly: values['plan-only'] === true
  };
}

function extractJsonObject(text, start) {
  const objectStart = text.indexOf('{', start);
  assert.notEqual(objectStart, -1, 'MODEL_METADATA_OBJECT_MISSING');
  let depth = 0;
  let inString = false;
  let escaped = false;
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
  throw new Error('MODEL_METADATA_JSON_INCOMPLETE');
}

async function runOpenCode(args, env, cwd, timeoutMs) {
  const child = spawn(CLI, args, { cwd, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let stdout = Buffer.alloc(0);
  let stderr = Buffer.alloc(0);
  let stdoutBytes = 0;
  let stderrBytes = 0;
  let timedOut = false;
  let outputExceeded = false;
  let spawnError = null;
  const append = (current, chunk, size) => {
    const nextSize = size + chunk.length;
    if (nextSize > MAX_OUTPUT_BYTES) {
      outputExceeded = true;
      child.kill();
      return { buffer: current, size: nextSize };
    }
    return { buffer: Buffer.concat([current, chunk]), size: nextSize };
  };
  child.once('error', error => { spawnError = error?.code ?? 'OPENCODE_SPAWN_FAILED'; });
  child.stdout.on('data', chunk => { const next = append(stdout, chunk, stdoutBytes); stdout = next.buffer; stdoutBytes = next.size; });
  child.stderr.on('data', chunk => { const next = append(stderr, chunk, stderrBytes); stderr = next.buffer; stderrBytes = next.size; });
  const timer = setTimeout(() => { timedOut = true; child.kill(); }, timeoutMs);
  const exitCode = await new Promise(resolveExit => child.once('close', resolveExit)).finally(() => clearTimeout(timer));
  return {
    exitCode,
    stdout: stdout.toString('utf8'),
    stderr: stderr.toString('utf8'),
    stdoutBytes,
    stderrBytes,
    timedOut,
    outputExceeded,
    spawnError
  };
}

async function readRegularJson(path, code) {
  assert.ok(resolve(path) === path, `${code}_PATH_NOT_ABSOLUTE`);
  const info = await lstat(path);
  assert.ok(info.isFile() && !info.isSymbolicLink(), `${code}_NOT_REGULAR_FILE`);
  const bytes = await readFile(path);
  return { bytes, value: JSON.parse(bytes.toString('utf8')) };
}

async function readManifest(manifestPath, backendBuildId) {
  assert.ok(resolve(manifestPath) === manifestPath, 'LIVE_SESSION_MANIFEST_PATH_MUST_BE_ABSOLUTE');
  assert.equal(dirname(manifestPath).toLocaleLowerCase('en-US'), SESSION_DIRECTORY.toLocaleLowerCase('en-US'), 'LIVE_SESSION_MANIFEST_OUTSIDE_SESSION_DIRECTORY');
  assert.match(basename(manifestPath), UUID_JSON, 'LIVE_SESSION_MANIFEST_FILENAME_INVALID');
  const { value } = await readRegularJson(manifestPath, 'LIVE_SESSION_MANIFEST');
  assert.equal(basename(manifestPath).toLowerCase(), `${value.sessionId}.json`.toLowerCase(), 'LIVE_SESSION_MANIFEST_ID_FILENAME_MISMATCH');
  validateOpenCodeSlimLiveSessionManifest(value, { expectedBackendBuildId: backendBuildId });
  return value;
}

async function writeResult(runDirectory, result) {
  const resultPath = resolve(runDirectory, 'MODEL_SESSION_RESULT.json');
  await writeFile(resultPath, `${JSON.stringify(result, null, 2)}\n`, { flag: 'wx' });
  return resultPath;
}

function safeModelMetadata(metadata) {
  return {
    providerID: metadata.providerID,
    id: metadata.id,
    status: metadata.status,
    toolCall: metadata.capabilities?.toolcall === true,
    cost: { input: metadata.cost.input, output: metadata.cost.output },
    limit: { context: metadata.limit.context, output: metadata.limit.output }
  };
}

async function main() {
  activeStage = 'ARGUMENTS';
  const options = parseCliArgs(process.argv.slice(2));
  if (options.help) {
    process.stdout.write('Usage: node scripts/run-opencode-slim-live-session.mjs --manifest <fresh-session.json> --prompt <task> [--model <provider/model>] [--required-original-tool bitwig_name ...] [--plan-only]\n');
    return;
  }

  const runId = `${new Date().toISOString().replace(/[-:.]/g, '')}-${randomUUID().slice(0, 8)}`;
  activeStage = 'RUN_DIRECTORY';
  const runDirectory = resolve(RUN_DIRECTORY, `live-session-${runId}`);
  await mkdir(RUN_DIRECTORY, { recursive: true });
  await mkdir(runDirectory, { recursive: false });
  for (const folder of ['workspace/.git', 'config', 'cache', 'state']) await mkdir(resolve(runDirectory, folder), { recursive: true });
  const workspace = resolve(runDirectory, 'workspace');

  activeStage = 'PROFILE_READ';
  const profileFile = await readRegularJson(PROFILE, 'OPENCODE_PROFILE');
  const profileSha256Before = createHash('sha256').update(profileFile.bytes).digest('hex');
  activeStage = 'BUILD_INFO_READ';
  const buildInfo = await readRegularJson(BUILD_INFO_PATH, 'BACKEND_BUILD_INFO');
  assert.match(buildInfo.value.buildId ?? '', SHA256, 'BACKEND_BUILD_ID_INVALID');
  activeStage = 'MANIFEST_VALIDATION';
  const manifest = await readManifest(options.manifestPath, buildInfo.value.buildId);
  activeStage = 'MODEL_SELECTION';
  const selectedModel = options.modelId ?? profileFile.value.agent?.['slim-router']?.model;
  assert.ok(typeof selectedModel === 'string' && selectedModel.length > 0, 'OPEN_CODE_MODEL_NOT_CONFIGURED');
  const { providerId } = splitOpenCodeModelId(selectedModel);

  activeStage = 'MODEL_CATALOG_REFRESH';
  const catalogEnv = createOpenCodeSlimCliEnvironment(process.env, runDirectory);
  const modelCatalog = await runOpenCode(['models', providerId, '--verbose', '--refresh', '--pure'], catalogEnv, workspace, MODEL_CATALOG_TIMEOUT_MS);
  assert.equal(modelCatalog.exitCode, 0, 'MODEL_CATALOG_REFRESH_FAILED');
  assert.equal(modelCatalog.timedOut, false, 'MODEL_CATALOG_REFRESH_TIMEOUT');
  assert.equal(modelCatalog.outputExceeded, false, 'MODEL_CATALOG_OUTPUT_EXCEEDED');
  assert.equal(modelCatalog.spawnError, null, 'MODEL_CATALOG_SPAWN_FAILED');
  activeStage = 'MODEL_METADATA_PARSE';
  const modelLabel = selectedModel;
  const modelLabelIndex = modelCatalog.stdout.indexOf(modelLabel);
  assert.notEqual(modelLabelIndex, -1, 'MODEL_NOT_LISTED_BY_CURRENT_OPENCODE');
  const modelMetadata = extractJsonObject(modelCatalog.stdout, modelLabelIndex);
  activeStage = 'MODEL_METADATA_VALIDATION';
  const validatedModel = validateOpenCodeFreeToolModel(selectedModel, modelMetadata);
  activeStage = 'CLI_PLAN';
  const plan = createOpenCodeSlimLiveCliPlan({
    profile: profileFile.value,
    manifest,
    manifestPath: options.manifestPath,
    modelId: selectedModel,
    modelMetadata,
    prompt: options.prompt,
    title: options.title,
    repoRoot: ROOT,
    cliPath: CLI,
    requiredOriginalTools: options.requiredOriginalTools
  });

  activeStage = 'PROFILE_INTEGRITY_CHECK';
  const profileBytesAfterCatalog = await readFile(PROFILE);
  assert.equal(createHash('sha256').update(profileBytesAfterCatalog).digest('hex'), profileSha256Before, 'OPENCODE_GLOBAL_PROFILE_CHANGED_DURING_PREFLIGHT');
  const baseReport = {
    schemaVersion: 1,
    runId,
    startedAt: new Date().toISOString(),
    classification: options.planOnly ? 'MODEL_CATALOG_PREFLIGHT_PASS' : 'MODEL_TOOL_CHOICE_INCOMPLETE',
    status: options.planOnly ? 'LIVE_SESSION_PLAN_READY_NO_MODEL_REQUEST' : 'MODEL_TOOL_CHOICE_INCOMPLETE',
    model: selectedModel,
    modelMetadata: safeModelMetadata(modelMetadata),
    modelCatalogRefresh: {
      providerId,
      exitCode: modelCatalog.exitCode,
      stdoutSha256: createHash('sha256').update(modelCatalog.stdout).digest('hex'),
      stderrSha256: createHash('sha256').update(modelCatalog.stderr).digest('hex'),
      rawOutputPersisted: false
    },
    configSha256: plan.configSha256,
    runtimeMcpNames: plan.routerNames,
    runtimeAgentNames: plan.agentNames,
    manifestSessionId: manifest.sessionId,
    approvedOriginalWrites: [...manifest.approval.approvedTools.write],
    requiredOriginalTools: plan.requiredOriginalTools,
    opencodeRunInvocations: 0,
    originalToolCalls: [],
    nativePass: false,
    independentBitwigReadback: false,
    persistencePass: false,
    automaticRetryPerformed: false,
    authSource: 'existing OpenCode data store; credential values not copied or reported',
    rawModelOutputPersisted: false,
    credentialValuesReported: false,
    globalOpenCodeConfigChanged: false
  };

  if (options.planOnly) {
    const resultPath = await writeResult(runDirectory, baseReport);
    process.stdout.write(`${JSON.stringify({ status: baseReport.status, classification: baseReport.classification, model: selectedModel, resultPath })}\n`);
    return;
  }

  const runtimeEnv = createOpenCodeSlimCliEnvironment(process.env, runDirectory, plan.configText);
  activeStage = 'RESOLVED_CONFIG_GATE';
  const resolvedConfigProof = await gateSlimModelStart({
    expectedConfig: plan.config,
    runConfig: () => runOpenCode(['debug', 'config', '--pure'], runtimeEnv, workspace, MODEL_CATALOG_TIMEOUT_MS),
    verifyAuthority: async () => {
      const currentProfile = await readFile(PROFILE);
      assert.equal(createHash('sha256').update(currentProfile).digest('hex'), profileSha256Before, 'OPENCODE_GLOBAL_PROFILE_CHANGED_DURING_PREFLIGHT');
      const currentManifest = await readManifest(options.manifestPath, buildInfo.value.buildId);
      assert.equal(createHash('sha256').update(JSON.stringify(currentManifest)).digest('hex'), createHash('sha256').update(JSON.stringify(manifest)).digest('hex'), 'LIVE_SESSION_MANIFEST_CHANGED_DURING_PREFLIGHT');
    },
    recordProof: async proof => {
      await writeFile(resolve(runDirectory, 'RESOLVED_CONFIG_PROOF.json'), `${JSON.stringify(proof, null, 2)}\n`, { flag: 'wx' });
      return true;
    }
  });
  activeStage = 'MODEL_RUN';
  const modelRun = await runOpenCode(plan.args, runtimeEnv, workspace, MODEL_RUN_TIMEOUT_MS);
  const summary = summarizeOpenCodeSlimLiveRun({
    stdout: modelRun.stdout,
    stderr: modelRun.stderr,
    exitCode: modelRun.exitCode,
    timedOut: modelRun.timedOut,
    outputExceeded: modelRun.outputExceeded,
    requiredOriginalTools: plan.requiredOriginalTools
  });
  activeStage = 'MODEL_RESULT_WRITE';
  const originalToolCalls = summary.toolCalls
    .filter(call => call.name === 'bitwig_catalog_call' && typeof call.originalToolName === 'string')
    .map(call => ({ name: call.originalToolName, status: call.status, outputError: call.outputError }));
  const finalProfileBytes = await readFile(PROFILE);
  const profileSha256After = createHash('sha256').update(finalProfileBytes).digest('hex');
  const profileChanged = profileSha256After !== profileSha256Before;
  const result = {
    ...baseReport,
    resolvedConfigProof,
    status: profileChanged ? 'MODEL_TOOL_CHOICE_INCOMPLETE' : summary.status,
    classification: profileChanged ? 'MODEL_TOOL_CHOICE_INCOMPLETE' : summary.classification,
    modelRun: {
      ...summary.modelRun,
      stdoutBytes: modelRun.stdoutBytes,
      stderrBytes: modelRun.stderrBytes,
      spawnError: modelRun.spawnError
    },
    opencodeRunInvocations: 1,
    originalToolCalls,
    modelToolChoice: {
      toolOrder: summary.toolCalls.map(call => call.name),
      toolCalls: summary.toolCalls,
      searchedNames: summary.searchedNames,
      describedNames: summary.describedNames,
      modelErrors: summary.modelErrors,
      failedTools: summary.failedTools,
      eventIntegrity: summary.eventIntegrity
    },
    profileSha256After,
    profileChanged
  };
  result.rawModelOutputPersisted = false;
  result.credentialValuesReported = false;
  result.nativePass = false;
  result.independentBitwigReadback = false;
  result.persistencePass = false;
  result.automaticRetryPerformed = false;
  const resultPath = await writeResult(runDirectory, result);
  process.stdout.write(`${JSON.stringify({
    status: result.status,
    classification: result.classification,
    model: selectedModel,
    modelRunExitCode: modelRun.exitCode,
    timedOut: modelRun.timedOut,
    outputExceeded: modelRun.outputExceeded,
    originalToolCalls,
    resultPath
  })}\n`);
  if (result.classification !== 'MODEL_TOOL_CHOICE_PASS') process.exitCode = 1;
}

main().catch(error => {
  process.stderr.write(`OPENCODE_SLIM_LIVE_SESSION_FAILED code=${safeFailureCode(error)} stage=${activeStage} type=${error?.name ?? 'Error'}\n`);
  process.exitCode = 1;
});
