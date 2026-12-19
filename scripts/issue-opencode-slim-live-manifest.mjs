import assert from 'node:assert/strict';
import { lstat, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { basename, isAbsolute, relative, resolve, sep } from 'node:path';
import { issueOpenCodeSlimLiveSessionManifest } from '../src/opencode-slim-live-manifest-issuer.mjs';
import { adaptNarrowLegacyOpenCodeSlimA1Decision } from './opencode-slim-narrow-a1.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const MANIFEST_DIRECTORY = resolve(ROOT, 'drafts/opencode-dynamic-tool-router-20261021/sessions');
const BUILD_INFO_PATH = resolve(ROOT, 'release-candidates/note-preflight-evidence-20261010/build-info.json');

function inputPath(flag, argv, folder, filenamePattern, errorCode) {
  const index = argv.indexOf(flag);
  assert.ok(index >= 0 && typeof argv[index + 1] === 'string', 'LIVE_MANIFEST_ARGUMENTS_REQUIRED');
  const path = resolve(argv[index + 1]);
  const pathFromRoot = relative(ROOT, path);
  assert.ok(isAbsolute(path) && pathFromRoot !== '..' && !pathFromRoot.startsWith(`..${sep}`) && !isAbsolute(pathFromRoot), 'LIVE_MANIFEST_INPUT_OUTSIDE_WORKSPACE');
  assert.equal(pathFromRoot.split(sep)[0], folder, errorCode);
  assert.match(basename(path), filenamePattern, errorCode);
  return path;
}

async function readJsonRegularFile(path) {
  const info = await lstat(path);
  assert.ok(info.isFile() && !info.isSymbolicLink(), 'LIVE_MANIFEST_INPUT_NOT_REGULAR_FILE');
  const contents = await readFile(path);
  return { value: JSON.parse(contents.toString('utf8')), sha256: createHash('sha256').update(contents).digest('hex') };
}

function safeCode(error) {
  if (error instanceof assert.AssertionError && typeof error.message === 'string' && /^[A-Z0-9_]{1,100}$/.test(error.message)) return error.message;
  return 'LIVE_MANIFEST_ISSUE_FAILED';
}

try {
  const argv = process.argv.slice(2);
  assert.equal(argv.length, 4, 'LIVE_MANIFEST_ARGUMENTS_REQUIRED');
  const approvalFile = await readJsonRegularFile(inputPath('--approval', argv, 'docs', /^OPENCODE_NATIVE_A1_DECISION_[A-Z0-9_-]+\.json$/i, 'LIVE_MANIFEST_A1_INPUT_INVALID'));
  const g0 = (await readJsonRegularFile(inputPath('--g0', argv, 'drafts', /^G0_[A-Z0-9_.-]+\.json$/i, 'LIVE_MANIFEST_G0_INPUT_INVALID'))).value;
  const buildInfo = (await readJsonRegularFile(BUILD_INFO_PATH)).value;
  const now = Date.now();
  const { decision, ttlMs } = adaptNarrowLegacyOpenCodeSlimA1Decision(approvalFile.value, {
    sourceSha256: approvalFile.sha256,
    now
  });
  const result = await issueOpenCodeSlimLiveSessionManifest({
    decision,
    g0,
    manifestDirectory: MANIFEST_DIRECTORY,
    now,
    ttlMs,
    expectedBackendBuildId: buildInfo.buildId
  });
  process.stdout.write(JSON.stringify({ status: 'LIVE_MANIFEST_ISSUED', sessionId: result.sessionId, manifestPath: result.manifestPath, sha256: result.sha256 }, null, 2) + '\n');
} catch (error) {
  process.stderr.write(`LIVE_MANIFEST_ISSUE_FAILED code=${safeCode(error)}\n`);
  process.exitCode = 1;
}
