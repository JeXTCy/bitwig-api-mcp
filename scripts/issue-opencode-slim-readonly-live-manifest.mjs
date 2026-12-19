import assert from 'node:assert/strict';
import { lstat, readFile } from 'node:fs/promises';
import { basename, isAbsolute, relative, resolve, sep } from 'node:path';
import { issueOpenCodeSlimLiveSessionManifest } from '../src/opencode-slim-live-manifest-issuer.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const MANIFEST_DIRECTORY = resolve(ROOT, 'drafts/opencode-dynamic-tool-router-20261021/sessions');
const BUILD_INFO_PATH = resolve(ROOT, 'release-candidates/note-preflight-evidence-20261010/build-info.json');
const MAX_A0_TTL_MS = 5 * 60 * 1000;
const READ_ONLY_CALL_BUDGET = 24;

function inputPath(flag, argv, folder, filenamePattern, code) {
  const index = argv.indexOf(flag);
  assert.ok(index >= 0 && typeof argv[index + 1] === 'string', 'LIVE_A0_ARGUMENTS_REQUIRED');
  const path = resolve(argv[index + 1]);
  const pathFromRoot = relative(ROOT, path);
  assert.ok(isAbsolute(path) && pathFromRoot !== '..' && !pathFromRoot.startsWith(`..${sep}`)
    && !isAbsolute(pathFromRoot), 'LIVE_A0_INPUT_OUTSIDE_WORKSPACE');
  assert.equal(pathFromRoot.split(sep)[0], folder, code);
  assert.match(basename(path), filenamePattern, code);
  return path;
}

async function readJson(path) {
  const info = await lstat(path);
  assert.ok(info.isFile() && !info.isSymbolicLink(), 'LIVE_A0_INPUT_NOT_REGULAR_FILE');
  return JSON.parse(await readFile(path, 'utf8'));
}

function safeCode(error) {
  if (error instanceof assert.AssertionError && typeof error.message === 'string'
    && /^[A-Z0-9_]{1,100}$/.test(error.message)) return error.message;
  return 'LIVE_A0_ISSUE_FAILED';
}

try {
  const argv = process.argv.slice(2);
  assert.equal(argv.length, 4, 'LIVE_A0_ARGUMENTS_REQUIRED');
  const authorization = await readJson(inputPath('--authorization', argv, 'docs',
    /^OPENCODE_NATIVE_A0_DECISION_[A-Z0-9_-]+\.json$/i, 'LIVE_A0_AUTHORIZATION_PATH_INVALID'));
  const g0 = await readJson(inputPath('--g0', argv, 'drafts',
    /^G0_FULL191_SCOPE_VERIFIED_READ_ONLY_[A-Z0-9_.-]+\.json$/i, 'LIVE_A0_G0_PATH_INVALID'));
  assert.equal(authorization.status, 'A0_READ_ONLY_USER_AUTHORIZED', 'LIVE_A0_NOT_AUTHORIZED');
  assert.deepEqual(authorization.approvedTools?.write, [], 'LIVE_A0_WRITE_SCOPE_NOT_EMPTY');
  const expiresAt = Date.parse(authorization.executionStatus?.authorizationFreshnessExpiresAt);
  const authorizedAt = Date.parse(authorization.approvalRecordedAt);
  const now = Date.now();
  assert.ok(Number.isFinite(expiresAt) && expiresAt > now, 'LIVE_A0_AUTHORIZATION_EXPIRED');
  assert.ok(Number.isFinite(authorizedAt) && expiresAt <= authorizedAt + MAX_A0_TTL_MS,
    'LIVE_A0_AUTHORIZATION_TTL_INVALID');
  const ttlMs = Math.min(MAX_A0_TTL_MS, expiresAt - now);
  assert.ok(ttlMs >= 60_000, 'LIVE_A0_AUTHORIZATION_WINDOW_TOO_SHORT');
  const buildInfo = await readJson(BUILD_INFO_PATH);
  const result = await issueOpenCodeSlimLiveSessionManifest({
    decision: authorization,
    g0,
    manifestDirectory: MANIFEST_DIRECTORY,
    now,
    expectedBackendBuildId: buildInfo.buildId,
    ttlMs,
    maxRoutedCalls: READ_ONLY_CALL_BUDGET
  });
  process.stdout.write(JSON.stringify({
    status: 'READ_ONLY_LIVE_MANIFEST_ISSUED',
    sessionId: result.sessionId,
    manifestPath: result.manifestPath,
    manifestSha256: result.sha256,
    approvedWrites: result.manifest.approval.approvedTools.write.length,
    approvedReads: result.manifest.approval.approvedTools.read.length,
    maxRoutedCalls: result.manifest.approval.maxRoutedCalls,
    expiresAt: result.manifest.expiresAt
  }, null, 2) + '\n');
} catch (error) {
  process.stderr.write(`READ_ONLY_LIVE_MANIFEST_ISSUE_FAILED code=${safeCode(error)}\n`);
  process.exitCode = 1;
}
