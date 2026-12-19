import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { access, mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createOpenCodeSlimStdioRouterConfig } from '../src/opencode-slim-client-config.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const CLI = resolve(process.env.APPDATA ?? 'C:/Users/Default/AppData/Roaming', 'npm/node_modules/opencode-ai/bin/opencode.exe');
const RUN_ID = `${new Date().toISOString().replace(/[-:.]/g, '')}-${randomUUID().slice(0, 8)}`;
const RUN_DIR = resolve(ROOT, 'drafts/opencode-dynamic-tool-router-20261021/runs', `catalog-only-discovery-${RUN_ID}`);

async function runOpenCode(args, env, cwd) {
  const child = spawn(CLI, args, { cwd, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let stdout = '';
  let stderr = '';
  let timedOut = false;
  const append = (target, chunk) => target.length < 32768 ? target + chunk.toString('utf8').slice(0, 32768 - target.length) : target;
  const timer = setTimeout(() => { timedOut = true; child.kill(); }, 30000);
  child.stdout.on('data', chunk => { stdout = append(stdout, chunk); });
  child.stderr.on('data', chunk => { stderr = append(stderr, chunk); });
  const exitCode = await new Promise((resolveExit, rejectExit) => {
    child.once('error', rejectExit);
    child.once('close', resolveExit);
  }).finally(() => clearTimeout(timer));
  return { exitCode, stdout, stderr, timedOut };
}

await access(CLI);
for (const directory of ['workspace/.git', 'config', 'data', 'cache', 'state']) await mkdir(resolve(RUN_DIR, directory), { recursive: true });

const binding = resolve(ROOT, 'src/opencode-slim-router-binding.mjs');
const routerConfig = createOpenCodeSlimStdioRouterConfig({
  command: [process.execPath, resolve(ROOT, 'scripts/run-opencode-slim-router-stdio.mjs'), '--binding', binding],
  cwd: ROOT,
  providerId: 'opencode',
  model: 'mimo-v2.6-flash-free',
  contextLimit: 200_000,
  outputLimit: 32_000
});
const configText = `${JSON.stringify(routerConfig, null, 2)}\n`;
await writeFile(resolve(RUN_DIR, 'config/opencode.json'), configText, { flag: 'wx' });

const env = { ...process.env };
for (const key of Object.keys(env)) {
  if (/OPENCODE_CONFIG|OPENCODE_SLIM_SESSION_MANIFEST|TOKEN|API.?KEY|SECRET|PASSWORD|CREDENTIAL/i.test(key)) delete env[key];
}
for (const [key, subdir] of Object.entries({ XDG_CONFIG_HOME: 'config', XDG_DATA_HOME: 'data', XDG_CACHE_HOME: 'cache', XDG_STATE_HOME: 'state' })) {
  env[key] = resolve(RUN_DIR, subdir);
}
env.OPENCODE_CONFIG_CONTENT = configText;
env.OPENCODE_DISABLE_TELEMETRY = 'true';
env.NO_PROXY = '127.0.0.1,localhost';

const version = await runOpenCode(['--version'], env, resolve(RUN_DIR, 'workspace'));
const mcpList = await runOpenCode(['mcp', 'list', '--pure'], env, resolve(RUN_DIR, 'workspace'));
const output = mcpList.stdout.toLocaleLowerCase('en-US');
const report = {
  schemaVersion: 1,
  runId: RUN_ID,
  status: 'OPENCODE_CATALOG_ONLY_DISCOVERY_PENDING',
  classification: 'DISCOVERY_PASS_PENDING_ASSERTIONS',
  command: 'Installed OpenCode CLI mcp list --pure; isolated local stdio router; no model request',
  opencodeVersion: version.stdout.trim().slice(0, 80),
  configSha256: createHash('sha256').update(configText).digest('hex'),
  configPath: resolve(RUN_DIR, 'config/opencode.json'),
  liveManifestInherited: false,
  savedAuthInherited: false,
  modelRequests: 0,
  nativeRequests: 0,
  backendWrites: 0,
  mcpList: {
    exitCode: mcpList.exitCode,
    timedOut: mcpList.timedOut,
    containsRouter: /bitwig-slim/.test(output),
    connected: /connected/.test(output),
    stdoutBytes: Buffer.byteLength(mcpList.stdout),
    stdoutSha256: createHash('sha256').update(mcpList.stdout).digest('hex'),
    stderrBytes: Buffer.byteLength(mcpList.stderr),
    stderrSha256: createHash('sha256').update(mcpList.stderr).digest('hex')
  },
  rawCliOutputPersisted: false,
  globalOpenCodeConfigChanged: false
};

try {
  assert.equal(version.exitCode, 0, 'OPENCODE_VERSION_FAILED');
  assert.equal(mcpList.exitCode, 0, 'OPENCODE_MCP_LIST_FAILED');
  assert.equal(mcpList.timedOut, false, 'OPENCODE_MCP_LIST_TIMEOUT');
  assert.equal(report.mcpList.containsRouter, true, 'OPENCODE_ROUTER_NOT_LISTED');
  assert.equal(report.mcpList.connected, true, 'OPENCODE_ROUTER_NOT_CONNECTED');
  report.status = 'OPENCODE_STDIO_CATALOG_ONLY_DISCOVERY_PASS';
  report.classification = 'DISCOVERY_PASS';
} catch (error) {
  report.status = 'OPENCODE_STDIO_CATALOG_ONLY_DISCOVERY_FAIL';
  report.classification = 'DISCOVERY_FAIL';
  report.failureCode = /^[A-Z0-9_]+$/.test(error?.message ?? '') ? error.message : 'UNCLASSIFIED';
}

await writeFile(resolve(RUN_DIR, 'RESULT.json'), `${JSON.stringify(report, null, 2)}\n`, { flag: 'wx' });
process.stdout.write(`${JSON.stringify(report)}\n`);
if (report.classification !== 'DISCOVERY_PASS') process.exitCode = 1;
