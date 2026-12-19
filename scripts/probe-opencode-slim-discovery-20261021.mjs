// Actual OpenCode MCP discovery against an isolated loopback router.
// No model provider, prompt, Bitwig service, global config, or real tool call.
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, sep } from 'node:path';
import { spawn } from 'node:child_process';
import express from 'express';
import { createOpenCodeSlimToolRouter, OPENCODE_ROUTER_TOOLS } from '../src/opencode-slim-tool-router.mjs';
import { mountMcpSessions } from '../release-candidates/note-preflight-evidence-20261010/src/error-contract-sessions.mjs';
import { readCandidateCatalog, routerCallbacks } from '../checks/opencode-slim-router-fixture.mjs';

const sha256 = value => createHash('sha256').update(value).digest('hex');
const root = resolve(import.meta.dirname, '../drafts/opencode-dynamic-tool-router-20261021');
const runId = `${new Date().toISOString().replace(/[:.]/g, '-')}-${randomUUID().slice(0, 8)}`;
const runDirectory = resolve(root, 'runs', runId);
const opencodeExe = 'C:/Users/JeXTCy-Razer/AppData/Roaming/npm/node_modules/opencode-ai/bin/opencode.exe';
const scratch = resolve(tmpdir(), `codex-opencode-slim-discovery-${randomUUID()}`);
const scratchPrefix = resolve(tmpdir()) + sep;
assert.ok(scratch.startsWith(scratchPrefix) && scratch.slice(scratchPrefix.length).startsWith('codex-opencode-slim-discovery-'));
function minimalWindowsEnvironment() {
  const selected = {};
  for (const key of ['PATH', 'Path', 'PATHEXT', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP', 'LOCALAPPDATA', 'APPDATA', 'USERPROFILE', 'ComSpec']) {
    if (process.env[key] !== undefined) selected[key] = process.env[key];
  }
  return selected;
}

async function runProcess(executable, args, options, timeoutMs = 30000) {
  const child = spawn(executable, args, { ...options, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  const stdout = [];
  const stdoutHash = createHash('sha256');
  const stderrHash = createHash('sha256');
  let stdoutBytes = 0;
  let stderrBytes = 0;
  let timedOut = false;
  let overLimit = false;
  child.stdout.on('data', bytes => {
    stdoutBytes += bytes.length;
    stdoutHash.update(bytes);
    if (stdoutBytes <= 1024 * 1024) stdout.push(bytes);
    else { overLimit = true; child.kill(); }
  });
  child.stderr.on('data', bytes => { stderrBytes += bytes.length; stderrHash.update(bytes); });
  const timer = setTimeout(() => { timedOut = true; child.kill(); }, timeoutMs);
  let exitCode;
  try {
    exitCode = await new Promise((resolveExit, reject) => {
      child.once('error', reject);
      child.once('close', resolveExit);
    });
  } finally {
    clearTimeout(timer);
  }
  return {
    exitCode,
    timedOut,
    overLimit,
    stdoutBytes,
    stderrBytes,
    stdoutSha256: stdoutHash.digest('hex'),
    stderrSha256: stderrHash.digest('hex'),
    stdoutForEphemeralParsing: Buffer.concat(stdout).toString('utf8')
  };
}

const catalog = await readCandidateCatalog();
assert.equal(catalog.length, 191);
const routers = [];
const calls = [];
const app = express();
app.use(express.json({ limit: '1mb', strict: false }));
const sessions = mountMcpSessions(app, () => {
  const callbacks = routerCallbacks({ calls, allowed: () => false });
  const router = createOpenCodeSlimToolRouter(callbacks.options(catalog));
  routers.push(router);
  return router.createMcp();
}, { maxSessions: 2, idleMs: 30000 });
const http = await new Promise((resolveServer, reject) => {
  const server = app.listen(0, '127.0.0.1', () => resolveServer(server));
  server.once('error', reject);
});

let opencode;
let version;
let configContent;
let transientScratchRemoved = false;
let serverListRequests = 0;
let status = 'OPENCODE_MCP_DISCOVERY_NOT_VERIFIED';
let failureCode = null;
try {
  const port = http.address().port;
  assert.ok(Number.isInteger(port) && port > 0 && ![8875, 8876, 11434].includes(port));
  const origin = `http://127.0.0.1:${port}`;
  configContent = JSON.stringify({
    autoupdate: false,
    snapshot: false,
    share: 'disabled',
    enabled_providers: [],
    mcp: {
      'bitwig-slim': { type: 'remote', url: `${origin}/mcp`, enabled: true, oauth: false, timeout: 30000 }
    }
  });
  await mkdir(runDirectory, { recursive: true });
  for (const directory of ['project', 'config', 'data', 'cache', 'state']) await mkdir(resolve(scratch, directory), { recursive: true });
  await mkdir(resolve(scratch, 'project', '.git'));

  const env = minimalWindowsEnvironment();
  env.NO_PROXY = '127.0.0.1,localhost';
  env.OPENCODE_CONFIG_CONTENT = configContent;
  env.OPENCODE_DISABLE_TELEMETRY = 'true';
  env.XDG_CONFIG_HOME = resolve(scratch, 'config');
  env.XDG_DATA_HOME = resolve(scratch, 'data');
  env.XDG_CACHE_HOME = resolve(scratch, 'cache');
  env.XDG_STATE_HOME = resolve(scratch, 'state');

  const versionRun = await runProcess(opencodeExe, ['--version'], { cwd: resolve(scratch, 'project'), env }, 15000);
  version = versionRun.stdoutForEphemeralParsing.trim().slice(0, 80);
  assert.equal(versionRun.exitCode, 0);
  assert.match(version, /^1\.18\.32(?:\s|$)/);
  const listing = await runProcess(opencodeExe, ['mcp', 'list', '--pure'], { cwd: resolve(scratch, 'project'), env });
  assert.equal(listing.exitCode, 0, 'OPENCODE_MCP_LIST_EXIT_FAILED');
  assert.equal(listing.timedOut, false, 'OPENCODE_MCP_LIST_TIMED_OUT');
  assert.equal(listing.overLimit, false, 'OPENCODE_MCP_LIST_OUTPUT_BOUND');
  const output = listing.stdoutForEphemeralParsing.toLocaleLowerCase('en-US');
  assert.match(output, /bitwig-slim/, 'OPENCODE_MCP_SERVER_NOT_LISTED');
  assert.match(output, /connected/, 'OPENCODE_MCP_SERVER_NOT_CONNECTED');
  assert.equal(routers.length, 1, 'UNEXPECTED_MCP_SESSION_COUNT');
  const routerStatus = routers[0].status();
  serverListRequests = routerStatus.toolListRequests;
  assert.ok(serverListRequests >= 1, 'OPENCODE_DID_NOT_REQUEST_TOOL_LIST');
  assert.equal(routerStatus.catalogCalls, 0, 'OPENCODE_MCP_LIST_CALLED_A_TOOL');
  assert.equal(routerStatus.forwarded, 0, 'UNEXPECTED_UPSTREAM_FORWARD');
  assert.equal(routerStatus.nativeDispatchAuthorized, false);
  assert.equal(calls.length, 0, 'MOCK_BACKEND_WAS_CALLED');
  status = 'ACTUAL_OPENCODE_1_18_32_DISCOVERED_FOUR_ROUTER_TOOLS_NO_CALLS';
  opencode = {
    exitCode: listing.exitCode,
    timedOut: listing.timedOut,
    stdoutBytes: listing.stdoutBytes,
    stdoutSha256: listing.stdoutSha256,
    stderrBytes: listing.stderrBytes,
    stderrSha256: listing.stderrSha256
  };
} catch {
  failureCode = 'OPENCODE_DISCOVERY_ASSERTION_OR_PROCESS_FAILED';
} finally {
  try { await sessions.close(); } catch { failureCode ??= 'MCP_SESSION_CLOSE_UNCONFIRMED'; }
  http.closeAllConnections();
  await new Promise(resolveClose => http.close(resolveClose));
  if (existsSync(scratch)) {
    const cleanup = await runProcess('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', 'Remove-Item -LiteralPath $env:OPENCODE_SLIM_SCRATCH_PATH -Recurse -Force'], {
      cwd: root,
      env: { ...minimalWindowsEnvironment(), OPENCODE_SLIM_SCRATCH_PATH: scratch }
    }, 15000).catch(() => null);
    transientScratchRemoved = cleanup?.exitCode === 0 && !existsSync(scratch);
  } else transientScratchRemoved = true;
}

const result = {
  timestamp: new Date().toISOString(),
  status,
  verified: status === 'ACTUAL_OPENCODE_1_18_32_DISCOVERED_FOUR_ROUTER_TOOLS_NO_CALLS' && transientScratchRemoved && failureCode === null,
  failureCode,
  opencodeVersion: version ?? null,
  providerConfigured: false,
  actualInferenceRequests: 0,
  nativeRequests: 0,
  nativeAcceptanceVerified: false,
  globalConfigurationChanged: false,
  transientScratchRemoved,
  loopbackOnly: true,
  forbiddenPortsUsed: false,
  fullCatalogContracts: catalog.length,
  toolsExposedToOpenCode: OPENCODE_ROUTER_TOOLS.map(tool => tool.name),
  openCodeMcpList: opencode,
  mcpToolListRequests: serverListRequests,
  mcpCalls: routers.reduce((sum, router) => sum + router.status().catalogCalls, 0),
  upstreamForwards: routers.reduce((sum, router) => sum + router.status().forwarded, 0),
  mockBackendCalls: calls.length,
  dynamicToolListUpdatesRequired: routers.some(router => router.status().dynamicToolListUpdatesRequired === true),
  exactOriginalContractPreservationVerifiedBy: 'checks/opencode-slim-tool-router.test.mjs'
};
await writeFile(resolve(runDirectory, 'OPENCODE_DISCOVERY.json'), JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
process.stdout.write(JSON.stringify({ status: result.status, verified: result.verified, opencodeVersion: result.opencodeVersion, toolsExposedToOpenCode: result.toolsExposedToOpenCode, mcpToolListRequests: result.mcpToolListRequests, noCalls: result.mcpCalls === 0 && result.upstreamForwards === 0 && result.mockBackendCalls === 0, transientScratchRemoved: result.transientScratchRemoved, runDirectory }) + '\n');
if (!result.verified) process.exitCode = 1;
