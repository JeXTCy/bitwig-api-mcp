import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { access, mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createOpenCodeSlimStdioRouterConfig, mergeOpenCodeSlimV1StdioConfig } from '../src/opencode-slim-client-config.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const CLI = resolve(process.env.APPDATA ?? 'C:/Users/Default/AppData/Roaming', 'npm/node_modules/opencode-ai/bin/opencode.exe');
const SESSION_ID = `${new Date().toISOString().replace(/[-:.]/g, '').replace('Z', 'Z')}-${randomUUID().slice(0, 8)}`;
const RUN_DIR = resolve(ROOT, 'drafts/opencode-slim-cli-merge-probe-20261022/runs', SESSION_ID);

async function runOpenCode(args, env, cwd) {
  const child = spawn(CLI, args, { cwd, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let stdout = '';
  let stderr = '';
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    child.kill();
  }, 30000);
  const append = (target, chunk) => {
    if (target.length < 32768) return target + chunk.toString('utf8').slice(0, 32768 - target.length);
    return target;
  };
  child.stdout.on('data', chunk => { stdout = append(stdout, chunk); });
  child.stderr.on('data', chunk => { stderr = append(stderr, chunk); });
  const exitCode = await new Promise((resolveExit, rejectExit) => {
    child.once('error', rejectExit);
    child.once('close', resolveExit);
  }).finally(() => clearTimeout(timer));
  return { exitCode, stdout, stderr, timedOut };
}

await access(CLI);
await mkdir(resolve(RUN_DIR, 'workspace', '.git'), { recursive: true });
await mkdir(resolve(RUN_DIR, 'config'), { recursive: true });
await mkdir(resolve(RUN_DIR, 'data'), { recursive: true });
await mkdir(resolve(RUN_DIR, 'cache'), { recursive: true });
await mkdir(resolve(RUN_DIR, 'state'), { recursive: true });

const existingConfig = {
  model: 'opencode/original-default-model',
  permission: { '*': 'ask' },
  mcp: { 'disabled-fixture': { type: 'local', command: ['node', 'does-not-start.mjs'], enabled: false } },
  agent: { existing: { mode: 'subagent', description: 'unrelated test agent' } },
  provider: {},
  share: 'disabled'
};
const routerConfig = createOpenCodeSlimStdioRouterConfig({
  command: [process.execPath, resolve(ROOT, 'scripts/run-opencode-slim-router-stdio.mjs'), '--binding', resolve(ROOT, 'checks/opencode-slim-stdio-fixture.mjs')],
  cwd: ROOT,
  providerId: 'opencode',
  model: 'big-pickle',
  contextLimit: 16384
});
const mergedConfig = mergeOpenCodeSlimV1StdioConfig(existingConfig, routerConfig);
const configText = `${JSON.stringify(mergedConfig, null, 2)}\n`;
await writeFile(resolve(RUN_DIR, 'config/opencode.json'), configText, { flag: 'wx' });

const env = { ...process.env };
for (const key of Object.keys(env)) {
  if (/OPENCODE_CONFIG|TOKEN|API.?KEY|SECRET|PASSWORD|CREDENTIAL/i.test(key)) delete env[key];
}
for (const [key, subdir] of Object.entries({ XDG_CONFIG_HOME: 'config', XDG_DATA_HOME: 'data', XDG_CACHE_HOME: 'cache', XDG_STATE_HOME: 'state' })) {
  env[key] = resolve(RUN_DIR, subdir);
}
env.OPENCODE_CONFIG_CONTENT = configText;

const mcpList = await runOpenCode(['mcp', 'list', '--pure'], env, resolve(RUN_DIR, 'workspace'));

const report = {
  schemaVersion: 1,
  runId: SESSION_ID,
  status: 'OPEN',
  classification: 'MOCK_PASS_PENDING_ASSERTIONS',
  command: 'Installed OpenCode CLI; synthetic V1 config; local fixture binding only; no model request',
  configSha256: createHash('sha256').update(configText).digest('hex'),
  globalConfigChanged: false,
  credentialsInherited: false,
  modelRequests: 0,
  bitwigBridgeCalls: 0,
  mcpList: { exitCode: mcpList.exitCode, timedOut: mcpList.timedOut, containsRouter: mcpList.stdout.includes('bitwig-slim') },
  rawOutputNotPersisted: true
};

try {
  assert.equal(mcpList.exitCode, 0, 'OPENCODE_MCP_LIST_FAILED');
  assert.equal(mcpList.timedOut, false, 'OPENCODE_MCP_LIST_TIMEOUT');
  assert.equal(report.mcpList.containsRouter, true, 'OPENCODE_ROUTER_MCP_NOT_LISTED');
  assert.match(mcpList.stdout, /connected/i, 'OPENCODE_ROUTER_MCP_NOT_CONNECTED');
  report.status = 'OPENCODE_V1_MERGED_CONFIG_MCP_DISCOVERY_PASS';
  report.classification = 'MOCK_PASS';
} catch (error) {
  report.status = 'OPENCODE_V1_MERGED_CONFIG_MCP_DISCOVERY_FAILED';
  report.classification = 'MOCK_FAIL';
  report.failureCode = /^[A-Z0-9_]+$/.test(error?.message ?? '') ? error.message : 'UNCLASSIFIED';
} finally {
  await writeFile(resolve(RUN_DIR, 'RESULT.json'), `${JSON.stringify(report, null, 2)}\n`, { flag: 'wx' });
}

const outputSummary = {
  ...report,
  outputBytes: {
    mcpList: mcpList.stdout.length,
    mcpStderr: mcpList.stderr.length
  }
};
process.stdout.write(`${JSON.stringify(outputSummary)}\n`);
if (report.status !== 'OPENCODE_V1_MERGED_CONFIG_MCP_DISCOVERY_PASS') process.exitCode = 1;
