import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { test } from 'node:test';
import { resolve } from 'node:path';
import { getOpenCodeSlimStartupErrorCode } from '../src/opencode-slim-startup-diagnostic.mjs';

const ROOT = resolve(import.meta.dirname, '..');

test('startup diagnostics expose stable router and Node error codes only', () => {
  const manifestAssertion = new Error('LIVE_SESSION_MANIFEST_PATH_REQUIRED\nprivate path must not be copied');
  manifestAssertion.name = 'AssertionError';
  assert.equal(getOpenCodeSlimStartupErrorCode(manifestAssertion), 'LIVE_SESSION_MANIFEST_PATH_REQUIRED');
  assert.equal(getOpenCodeSlimStartupErrorCode(new Error('LIVE_SESSION_BRIDGE_STATE_TIMEOUT')), 'LIVE_SESSION_BRIDGE_STATE_TIMEOUT');
  assert.equal(getOpenCodeSlimStartupErrorCode(Object.assign(new Error('missing C:\\private\\manifest.json'), { code: 'ENOENT' })), 'ENOENT');
  assert.equal(getOpenCodeSlimStartupErrorCode(Object.assign(new Error('credential-value-is-not-a-code'), { code: 'ERR_ASSERTION' })), 'ERR_ASSERTION');
  assert.equal(getOpenCodeSlimStartupErrorCode(Object.assign(new Error('credential-value-is-not-a-code'), { code: 'MCP_CREDENTIAL_VALUE' })), 'UNCLASSIFIED');
  assert.equal(getOpenCodeSlimStartupErrorCode(new Error('LIVE_SESSION_MANIFEST_PATH_REQUIRED')), 'UNCLASSIFIED');
  assert.equal(getOpenCodeSlimStartupErrorCode(new Error('credential-value-is-not-a-code')), 'UNCLASSIFIED');
  assert.equal(getOpenCodeSlimStartupErrorCode(new Error('C:\\private\\manifest.json')), 'UNCLASSIFIED');
});

test('stdio launcher reports missing authorization manifest without touching a host', async () => {
  const runner = resolve(ROOT, 'scripts/run-opencode-slim-router-stdio.mjs');
  const binding = resolve(ROOT, 'src/opencode-slim-live-binding.mjs');
  const env = {};
  for (const key of ['PATH', 'SystemRoot', 'SYSTEMROOT', 'TEMP', 'TMP']) {
    if (process.env[key] !== undefined) env[key] = process.env[key];
  }
  delete env.OPENCODE_SLIM_SESSION_MANIFEST;

  const child = spawn(process.execPath, [runner, '--binding', binding], {
    cwd: ROOT,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true
  });
  let stdout = '';
  let stderr = '';
  child.stdout.setEncoding('utf8').on('data', chunk => { stdout += chunk; });
  child.stderr.setEncoding('utf8').on('data', chunk => { stderr += chunk; });
  const timer = setTimeout(() => child.kill(), 5000);
  let exitCode;
  try {
    const [code] = await once(child, 'close');
    exitCode = code;
  } finally {
    clearTimeout(timer);
  }

  assert.equal(exitCode, 1);
  assert.equal(stdout, '');
  assert.equal(stderr, 'OPENCODE_SLIM_ROUTER_START_FAILED code=LIVE_SESSION_MANIFEST_PATH_REQUIRED\n');
});
