import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { sourceIdentity, verifySourceIdentity, CRITICAL_IDENTITY_INPUTS } from '../scripts/full192-source-identity.mjs';

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'full192-identity-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, 'src/legacy'), { recursive: true });
  await mkdir(join(root, 'extension'), { recursive: true });
  await mkdir(join(root, 'test'), { recursive: true });
  await mkdir(join(root, 'scripts'), { recursive: true });
  await mkdir(join(root, 'checks'), { recursive: true });
  await mkdir(join(root, 'docs'), { recursive: true });
  for (const name of CRITICAL_IDENTITY_INPUTS) {
    const path = join(root, name);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, `fixture ${name}\n`);
  }
  await writeFile(join(root, 'src/server.mjs'), 'export const version = 1;\n');
  await writeFile(join(root, 'extension/Definition.java'), 'class Definition {}\n');
  await writeFile(join(root, 'test/offline.test.mjs'), 'export const fixture = 1;\n');
  await writeFile(join(root, 'docs/FULL192_TOOL_COVERAGE_20261102.md'), [
    '# Fixture summary',
    '<!-- full192-tool-matrix:start -->',
    '| bitwig_fixture | NOT_TESTED | SCHEMA_PRESENT | HANDLER:test/offline.test.mjs | NOT_TESTED |',
    '<!-- full192-tool-matrix:end -->',
    'Fixture note.'
  ].join('\n'));
  await writeFile(join(root, 'package-lock.json'), '{}\n');
  return root;
}

test('versioned identity retains the historical hash and binds additional critical helpers', async (t) => {
  const root = await fixture(t);
  const identity = await sourceIdentity(root);
  const legacyDigest = createHash('sha256');
  for (const name of ['src/server.mjs', 'extension/Definition.java']) {
    const path = join(root, name);
    legacyDigest.update(path.slice(root.length));
    legacyDigest.update(await readFile(path));
  }
  legacyDigest.update(await readFile(join(root, 'package-lock.json')));
  assert.equal(identity.legacySourceBuildId, legacyDigest.digest('hex'));
  assert.notEqual(identity.buildId, identity.legacySourceBuildId);
  assert.equal(identity.algorithm, 'full192-source-v3-tested-contracts');
  assert.equal(identity.files.length, 5 + CRITICAL_IDENTITY_INPUTS.length);
});

test('mapped test corpus and the bounded Full192 matrix affect identity, but prose outside the matrix does not', async (t) => {
  const root = await fixture(t);
  const before = await sourceIdentity(root);
  const coveragePath = join(root, 'docs/FULL192_TOOL_COVERAGE_20261102.md');
  const originalCoverage = await readFile(coveragePath, 'utf8');
  await writeFile(coveragePath, originalCoverage.replace('# Fixture summary', '# Updated fixture summary'));
  const proseOnly = await sourceIdentity(root);
  assert.equal(proseOnly.buildId, before.buildId);
  await writeFile(coveragePath, originalCoverage.replace('HANDLER:test/offline.test.mjs', 'HANDLER:test/other-offline.test.mjs'));
  const matrixChanged = await sourceIdentity(root);
  assert.notEqual(matrixChanged.buildId, before.buildId);
  assert.equal(matrixChanged.legacySourceBuildId, before.legacySourceBuildId);
  await writeFile(join(root, 'test/offline.test.mjs'), 'export const fixture = 2;\n');
  const testChanged = await sourceIdentity(root);
  assert.notEqual(testChanged.buildId, matrixChanged.buildId);
  assert.equal(testChanged.legacySourceBuildId, before.legacySourceBuildId);
});

test('the Windows lock helper, lifecycle CLI and build scripts each change the shared identity', async (t) => {
  const root = await fixture(t);
  for (const name of CRITICAL_IDENTITY_INPUTS) {
    const before = await sourceIdentity(root);
    await writeFile(join(root, name), `changed critical helper: ${name}\n`);
    const after = await sourceIdentity(root);
    assert.notEqual(before.buildId, after.buildId, name);
    assert.equal(before.legacySourceBuildId, after.legacySourceBuildId, name);
    assert.equal(before.nodeSourceSha256, after.nodeSourceSha256, name);
  }
});

test('transitive recovery/lifecycle sources change build identity while the entry hash can stay fixed', async (t) => {
  const root = await fixture(t);
  const before = await sourceIdentity(root);
  await writeFile(join(root, 'src/legacy/writer-recovery.mjs'), 'export const exclusive = true;\n');
  const after = await sourceIdentity(root);
  assert.notEqual(before.buildId, after.buildId);
  assert.equal(before.nodeSourceSha256, after.nodeSourceSha256);
  await writeFile(join(root, 'build-info.json'), JSON.stringify({ ...before, nativeExtensionBuildId: before.buildId }));
  await assert.rejects(verifySourceIdentity(root), /SOURCE_CHANGED_OR_BUILD_METADATA_STALE/);
  await writeFile(join(root, 'build-info.json'), JSON.stringify({ ...after, sourceIdentityAlgorithm: after.algorithm, nativeExtensionBuildId: after.buildId }));
  assert.equal((await verifySourceIdentity(root)).buildId, after.buildId);
});

test('source mutations and stale entrypoint metadata fail verification', async (t) => {
  const root = await fixture(t);
  const identity = await sourceIdentity(root);
  await writeFile(join(root, 'build-info.json'), JSON.stringify({ ...identity, nativeExtensionBuildId: identity.buildId, nodeSourceSha256: 'old' }));
  await assert.rejects(verifySourceIdentity(root), /SOURCE_CHANGED_OR_BUILD_METADATA_STALE/);
  await writeFile(join(root, 'build-info.json'), JSON.stringify({ ...identity, sourceIdentityAlgorithm: identity.algorithm, nativeExtensionBuildId: identity.buildId }));
  await writeFile(join(root, 'extension/Definition.java'), 'class Definition { int api = 25; }\n');
  await assert.rejects(verifySourceIdentity(root), /SOURCE_CHANGED_OR_BUILD_METADATA_STALE/);
});
