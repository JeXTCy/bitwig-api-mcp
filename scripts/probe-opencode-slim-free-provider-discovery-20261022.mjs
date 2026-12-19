import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import {
  createOpenCodeSlimStdioRouterConfig,
  mergeOpenCodeSlimV1StdioConfig
} from '../src/opencode-slim-client-config.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const CLI = resolve(process.env.APPDATA ?? 'C:/Users/Default/AppData/Roaming', 'npm/node_modules/opencode-ai/bin/opencode.exe');
const CATALOG_PATH = process.argv[2] ? resolve(ROOT, process.argv[2]) : null;
const RUN_ID = `${new Date().toISOString().replace(/[-:.]/g, '')}-${randomUUID().slice(0, 8)}`;
const RUN_DIR = resolve(ROOT, 'drafts/opencode-free-provider-discovery-20261022/runs', RUN_ID);
const EXPECTED = [
  { providerId: 'opencode', modelId: 'deepseek-v4.1-flash-free' },
  { providerId: 'kilo', modelId: 'cohere/north-mini-code:free' }
];

function minimalWindowsEnvironment() {
  const selected = {};
  for (const key of ['PATH', 'Path', 'PATHEXT', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP', 'LOCALAPPDATA', 'APPDATA', 'USERPROFILE', 'ComSpec']) {
    if (process.env[key] !== undefined) selected[key] = process.env[key];
  }
  return selected;
}

async function runOpenCode(args, env, cwd) {
  const child = spawn(CLI, args, { cwd, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  const outHash = createHash('sha256');
  const errHash = createHash('sha256');
  let outBytes = 0;
  let errBytes = 0;
  let timedOut = false;
  let exceededLimit = false;
  let stdout = '';
  const timeout = setTimeout(() => { timedOut = true; child.kill(); }, 30000);
  child.stdout.on('data', chunk => {
    outBytes += chunk.length;
    outHash.update(chunk);
    if (outBytes > 1024 * 1024) { exceededLimit = true; child.kill(); return; }
    stdout += chunk.toString('utf8');
  });
  child.stderr.on('data', chunk => {
    errBytes += chunk.length;
    errHash.update(chunk);
  });
  const exitCode = await new Promise((done, reject) => {
    child.once('error', reject);
    child.once('close', done);
  }).finally(() => clearTimeout(timeout));
  return {
    exitCode,
    timedOut,
    exceededLimit,
    containsRouter: stdout.includes('bitwig-slim'),
    connected: /connected/i.test(stdout),
    stdoutBytes: outBytes,
    stderrBytes: errBytes,
    stdoutSha256: outHash.digest('hex'),
    stderrSha256: errHash.digest('hex')
  };
}

const report = {
  schemaVersion: 1,
  runId: RUN_ID,
  status: 'OPENCODE_FREE_PROVIDER_CONFIG_DISCOVERY_NOT_VERIFIED',
  classification: 'MOCK_RUN_INCOMPLETE',
  opencodeCli: '1.18.32',
  catalogPath: CATALOG_PATH,
  providers: [],
  modelRequests: 0,
  credentialsInherited: false,
  otherMcpServersConfigured: 0,
  bitwigBridgeCalls: 0,
  nativeRequests: 0,
  rawCliOutputPersisted: false,
  globalConfigChanged: false,
  failureCode: null
};

let failureCode = null;
try {
  assert.ok(CATALOG_PATH, 'CURRENT_FREE_MODEL_CATALOG_REQUIRED');
  await access(CLI);
  const catalog = JSON.parse(await readFile(CATALOG_PATH, 'utf8'));
  assert.equal(catalog.inferenceRequests, 0, 'MODEL_CATALOG_REPORT_HAS_INFERENCE');
  const modelsByProvider = new Map(catalog.providers.map(provider => [
    provider.providerId,
    new Map(provider.freeToolCallingModels.map(model => [model.id, model]))
  ]));
  for (const expected of EXPECTED) {
    const model = modelsByProvider.get(expected.providerId)?.get(expected.modelId);
    assert.ok(model, `CURRENT_FREE_MODEL_MISSING:${expected.providerId}/${expected.modelId}`);
    assert.equal(model.toolCall, true, `MODEL_NOT_TOOLCALL_CAPABLE:${expected.providerId}/${expected.modelId}`);
    assert.equal(model.cost?.input, 0, `MODEL_INPUT_COST_NOT_ZERO:${expected.providerId}/${expected.modelId}`);
    assert.equal(model.cost?.output, 0, `MODEL_OUTPUT_COST_NOT_ZERO:${expected.providerId}/${expected.modelId}`);
    const providerRun = {
      providerId: expected.providerId,
      modelId: expected.modelId,
      cost: model.cost,
      toolCall: model.toolCall,
      configSha256: null,
      mcpList: null
    };
    report.providers.push(providerRun);

    const providerRunDir = resolve(RUN_DIR, expected.providerId);
    for (const subdir of ['workspace/.git', 'config', 'data', 'cache', 'state']) {
      await mkdir(resolve(providerRunDir, subdir), { recursive: true });
    }
    const routerConfig = createOpenCodeSlimStdioRouterConfig({
      command: [process.execPath, resolve(ROOT, 'scripts/run-opencode-slim-router-stdio.mjs'), '--binding', resolve(ROOT, 'checks/opencode-slim-stdio-fixture.mjs')],
      cwd: ROOT,
      providerId: expected.providerId,
      model: expected.modelId,
      contextLimit: model.context,
      outputLimit: model.output
    });
    const existingConfig = {
      model: routerConfig.model,
      small_model: routerConfig.small_model,
      enabled_providers: [expected.providerId],
      permission: routerConfig.permission,
      mcp: {},
      agent: {},
      provider: {},
      share: 'disabled',
      autoupdate: false,
      snapshot: false
    };
    const config = mergeOpenCodeSlimV1StdioConfig(existingConfig, routerConfig);
    const configText = `${JSON.stringify(config, null, 2)}\n`;
    providerRun.configSha256 = createHash('sha256').update(configText).digest('hex');
    await writeFile(resolve(providerRunDir, 'config/opencode.json'), configText, { flag: 'wx' });

    const env = minimalWindowsEnvironment();
    for (const [key, subdir] of Object.entries({ XDG_CONFIG_HOME: 'config', XDG_DATA_HOME: 'data', XDG_CACHE_HOME: 'cache', XDG_STATE_HOME: 'state' })) {
      env[key] = resolve(providerRunDir, subdir);
    }
    env.OPENCODE_CONFIG_CONTENT = configText;
    env.OPENCODE_DISABLE_TELEMETRY = 'true';
    env.NO_PROXY = '127.0.0.1,localhost';
    const result = await runOpenCode(['mcp', 'list', '--pure'], env, resolve(providerRunDir, 'workspace'));
    providerRun.mcpList = result;
    assert.equal(result.exitCode, 0, `MCP_DISCOVERY_EXIT_NONZERO:${expected.providerId}`);
    assert.equal(result.timedOut, false, `MCP_DISCOVERY_TIMEOUT:${expected.providerId}`);
    assert.equal(result.exceededLimit, false, `MCP_DISCOVERY_OUTPUT_LIMIT:${expected.providerId}`);
    assert.equal(result.containsRouter, true, `ROUTER_MISSING_FROM_MCP_LIST:${expected.providerId}`);
    assert.equal(result.connected, true, `ROUTER_NOT_CONNECTED:${expected.providerId}`);
  }
  report.status = 'OPENCODE_FREE_PROVIDER_CONFIG_DISCOVERY_PASS';
  report.classification = 'MOCK_PASS';
} catch (error) {
  failureCode = error?.name === 'AssertionError' && /^[A-Z0-9_:/.\-]+$/.test(error.message)
    ? error.message
    : 'PROVIDER_CONFIG_DISCOVERY_FAILED';
  report.status = 'OPENCODE_FREE_PROVIDER_CONFIG_DISCOVERY_FAILED';
  report.classification = 'MOCK_FAIL';
} finally {
  report.failureCode = failureCode;
  await mkdir(resolve(ROOT, 'drafts/opencode-free-provider-discovery-20261022/runs'), { recursive: true });
  await mkdir(RUN_DIR, { recursive: true });
  await writeFile(resolve(RUN_DIR, 'RESULT.json'), `${JSON.stringify(report, null, 2)}\n`, { flag: 'wx' });
}

process.stdout.write(`${JSON.stringify({
  status: report.status,
  classification: report.classification,
  providers: report.providers.map(provider => ({
    providerId: provider.providerId,
    modelId: provider.modelId,
    cost: provider.cost,
    toolCall: provider.toolCall,
    routerDiscovered: provider.mcpList?.containsRouter ?? false,
    routerConnected: provider.mcpList?.connected ?? false,
    cliExitCode: provider.mcpList?.exitCode ?? null
  })),
  modelRequests: report.modelRequests,
  credentialsInherited: report.credentialsInherited,
  nativeRequests: report.nativeRequests,
  failureCode: report.failureCode,
  reportPath: resolve(RUN_DIR, 'RESULT.json')
})}\n`);
if (report.status !== 'OPENCODE_FREE_PROVIDER_CONFIG_DISCOVERY_PASS') process.exitCode = 1;
