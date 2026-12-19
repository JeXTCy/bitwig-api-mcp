import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { resolve } from 'node:path';
import { createOpenCodeSlimCatalogProjection } from '../src/opencode-slim-client-config.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const CLI = resolve(process.env.APPDATA ?? 'C:/Users/Default/AppData/Roaming', 'npm/node_modules/opencode-ai/bin/opencode.exe');
const PROFILE = resolve(homedir(), '.config/opencode/opencode.json');
const RUN_ID = `${new Date().toISOString().replace(/[-:.]/g, '')}-${randomUUID().slice(0, 8)}`;
const RUN_DIR = resolve(ROOT, 'drafts/opencode-installed-profile-discovery-20261023/runs', RUN_ID);
const MCP_ID = 'bitwig-slim';
const AGENT_ID = 'slim-router';
const ROUTER_TOOLS = [
  'bitwig_catalog_groups',
  'bitwig_catalog_search',
  'bitwig_catalog_describe',
  'bitwig_catalog_call'
];
const MAX_OUTPUT_BYTES = 512 * 1024;

function safeFailureCode(error) {
  const message = error?.message;
  if (typeof message !== 'string') return 'UNCLASSIFIED';
  const match = message.match(/^(?:AssertionError \[ERR_ASSERTION\]: )?([A-Z][A-Z0-9_]{1,100})(?=:|\s|$)/);
  return match?.[1] ?? 'UNCLASSIFIED';
}

function minimalWindowsEnvironment(source = process.env) {
  const selected = {};
  for (const key of ['PATH', 'Path', 'PATHEXT', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP', 'LOCALAPPDATA', 'APPDATA', 'USERPROFILE', 'ComSpec']) {
    if (source[key] !== undefined) selected[key] = source[key];
  }
  return selected;
}

function validateInstalledRouter(profile) {
  assert.ok(profile && typeof profile === 'object' && !Array.isArray(profile), 'INSTALLED_PROFILE_INVALID');
  assert.equal(Object.hasOwn(profile, 'agents') || Object.hasOwn(profile, 'providers'), false, 'INSTALLED_PROFILE_NOT_V1');
  const entry = profile.mcp?.[MCP_ID];
  assert.ok(entry && typeof entry === 'object' && !Array.isArray(entry), 'INSTALLED_ROUTER_ENTRY_MISSING');
  assert.equal(entry.type, 'local', 'INSTALLED_ROUTER_NOT_LOCAL_STDIO');
  assert.equal(entry.enabled, true, 'INSTALLED_ROUTER_DISABLED');
  assert.ok(Array.isArray(entry.command) && entry.command.length === 4, 'INSTALLED_ROUTER_COMMAND_INVALID');
  assert.equal(resolve(entry.command[1]).toLocaleLowerCase('en-US'), resolve(ROOT, 'scripts/run-opencode-slim-router-stdio.mjs').toLocaleLowerCase('en-US'), 'INSTALLED_ROUTER_RUNNER_MISMATCH');
  assert.equal(entry.command[2], '--binding', 'INSTALLED_ROUTER_BINDING_FLAG_MISSING');
  assert.equal(resolve(entry.command[3]).toLocaleLowerCase('en-US'), resolve(ROOT, 'src/opencode-slim-router-binding.mjs').toLocaleLowerCase('en-US'), 'INSTALLED_ROUTER_BINDING_MISMATCH');
  assert.equal(resolve(entry.cwd).toLocaleLowerCase('en-US'), ROOT.toLocaleLowerCase('en-US'), 'INSTALLED_ROUTER_CWD_MISMATCH');
  assert.equal(Object.hasOwn(entry.environment ?? {}, 'OPENCODE_SLIM_SESSION_MANIFEST'), false, 'INSTALLED_ROUTER_HAS_LIVE_MANIFEST');

  const agent = profile.agent?.[AGENT_ID];
  assert.ok(agent && agent.permission && typeof agent.permission === 'object', 'INSTALLED_ROUTER_AGENT_MISSING');
  assert.equal(agent.permission['*'], 'deny', 'INSTALLED_ROUTER_AGENT_NOT_FAIL_CLOSED');
  const allowed = Object.entries(agent.permission).filter(([, effect]) => effect === 'allow').map(([name]) => name).sort();
  assert.deepEqual(allowed, ROUTER_TOOLS.map(name => `${MCP_ID}_${name}`).sort(), 'INSTALLED_ROUTER_AGENT_PERMISSION_MISMATCH');
  return { entry, agent, allowed };
}

async function runOpenCode(args, env, cwd) {
  const child = spawn(CLI, args, { cwd, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let stdout = Buffer.alloc(0);
  let stderr = Buffer.alloc(0);
  let timedOut = false;
  let outputExceeded = false;
  const append = (current, chunk) => {
    if (current.length + chunk.length > MAX_OUTPUT_BYTES) {
      outputExceeded = true;
      child.kill();
      return current;
    }
    return Buffer.concat([current, chunk]);
  };
  child.stdout.on('data', chunk => { stdout = append(stdout, chunk); });
  child.stderr.on('data', chunk => { stderr = append(stderr, chunk); });
  const timer = setTimeout(() => { timedOut = true; child.kill(); }, 30000);
  const exitCode = await new Promise((resolveExit, rejectExit) => {
    child.once('error', rejectExit);
    child.once('close', resolveExit);
  }).finally(() => clearTimeout(timer));
  return { exitCode, stdout: stdout.toString('utf8'), stderr: stderr.toString('utf8'), stdoutBytes: stdout.length, stderrBytes: stderr.length, timedOut, outputExceeded };
}

const report = {
  schemaVersion: 1,
  runId: RUN_ID,
  status: 'OPENCODE_INSTALLED_PROFILE_DISCOVERY_NOT_VERIFIED',
  classification: 'DISCOVERY_NOT_VERIFIED',
  command: 'OpenCode CLI mcp list --pure using the installed Bitwig router and agent projection',
  installedProfileSha256Before: null,
  installedProfileSha256After: null,
  installedProfileChanged: 'not_checked',
  installedMcpEntryCount: null,
  projectedMcpEntryCount: 1,
  projectedMcpNames: [MCP_ID],
  allowedRouterTools: [],
  liveManifestInherited: false,
  savedAuthInherited: false,
  modelRequests: 0,
  bridgeCalls: 0,
  originalToolDispatches: 0,
  nativeWrites: 0,
  rawCliOutputPersisted: false,
  globalOpenCodeConfigWritten: false,
  failureCode: null
};

let beforeBytes;
try {
  await mkdir(resolve(RUN_DIR, 'workspace/.git'), { recursive: true });
  for (const folder of ['config', 'data', 'cache', 'state']) await mkdir(resolve(RUN_DIR, folder), { recursive: true });
  const profileBytes = await readFile(PROFILE);
  beforeBytes = profileBytes;
  report.installedProfileSha256Before = createHash('sha256').update(profileBytes).digest('hex');
  const profile = JSON.parse(profileBytes.toString('utf8'));
  report.installedMcpEntryCount = Object.keys(profile.mcp ?? {}).length;
  const { entry, agent, allowed } = validateInstalledRouter(profile);
  report.allowedRouterTools = allowed;

  // Keep the real installed server command and restrictive agent, while omitting
  // every unrelated MCP endpoint and every provider/model setting from this
  // no-model CLI discovery process.
  const runtimeConfig = createOpenCodeSlimCatalogProjection(profile);
  const runtimeText = JSON.stringify(runtimeConfig);
  const env = minimalWindowsEnvironment();
  for (const [key, subdirectory] of Object.entries({ XDG_CONFIG_HOME: 'config', XDG_DATA_HOME: 'data', XDG_CACHE_HOME: 'cache', XDG_STATE_HOME: 'state' })) {
    env[key] = resolve(RUN_DIR, subdirectory);
  }
  env.OPENCODE_CONFIG_CONTENT = runtimeText;
  env.OPENCODE_DISABLE_TELEMETRY = 'true';
  env.NO_PROXY = '127.0.0.1,localhost';
  report.runtimeConfigSha256 = createHash('sha256').update(runtimeText).digest('hex');

  const version = await runOpenCode(['--version'], env, resolve(RUN_DIR, 'workspace'));
  report.opencodeVersion = version.stdout.trim().slice(0, 80);
  assert.equal(version.exitCode, 0, 'OPENCODE_VERSION_FAILED');
  const mcpList = await runOpenCode(['mcp', 'list', '--pure'], env, resolve(RUN_DIR, 'workspace'));
  const cleanOutput = `${mcpList.stdout}\n${mcpList.stderr}`.toLocaleLowerCase('en-US');
  report.mcpList = {
    exitCode: mcpList.exitCode,
    timedOut: mcpList.timedOut,
    outputExceeded: mcpList.outputExceeded,
    containsRouter: cleanOutput.includes(MCP_ID),
    connected: /connected/.test(cleanOutput),
    toolCount: (() => {
      const match = cleanOutput.match(/\b(\d+)\s+tools?\b/);
      return match ? Number(match[1]) : null;
    })(),
    stdoutBytes: mcpList.stdoutBytes,
    stdoutSha256: createHash('sha256').update(mcpList.stdout).digest('hex'),
    stderrBytes: mcpList.stderrBytes,
    stderrSha256: createHash('sha256').update(mcpList.stderr).digest('hex')
  };
  assert.equal(mcpList.exitCode, 0, 'OPENCODE_MCP_LIST_FAILED');
  assert.equal(mcpList.timedOut, false, 'OPENCODE_MCP_LIST_TIMEOUT');
  assert.equal(mcpList.outputExceeded, false, 'OPENCODE_MCP_LIST_OUTPUT_TOO_LARGE');
  assert.equal(report.mcpList.containsRouter, true, 'OPENCODE_ROUTER_NOT_DISCOVERED');
  assert.equal(report.mcpList.connected, true, 'OPENCODE_ROUTER_NOT_CONNECTED');
  if (report.mcpList.toolCount !== null) assert.equal(report.mcpList.toolCount, 4, 'OPENCODE_ROUTER_TOOL_COUNT_MISMATCH');
  report.status = 'OPENCODE_INSTALLED_PROFILE_ROUTER_DISCOVERY_PASS';
  report.classification = 'DISCOVERY_PASS';
} catch (error) {
  report.status = 'OPENCODE_INSTALLED_PROFILE_ROUTER_DISCOVERY_FAIL';
  report.classification = 'DISCOVERY_FAIL';
  report.failureCode = safeFailureCode(error);
} finally {
  if (beforeBytes) {
    try {
      const afterBytes = await readFile(PROFILE);
      report.installedProfileSha256After = createHash('sha256').update(afterBytes).digest('hex');
      report.installedProfileChanged = report.installedProfileSha256After !== report.installedProfileSha256Before;
    } catch {
      report.installedProfileChanged = 'readback_failed';
    }
  }
  report.failureCode ??= null;
  await mkdir(RUN_DIR, { recursive: true });
  await writeFile(resolve(RUN_DIR, 'RESULT.json'), `${JSON.stringify(report, null, 2)}\n`, { flag: 'wx' });
}

process.stdout.write(`${JSON.stringify({ ...report, reportPath: resolve(RUN_DIR, 'RESULT.json') })}\n`);
if (report.classification !== 'DISCOVERY_PASS') process.exitCode = 1;
