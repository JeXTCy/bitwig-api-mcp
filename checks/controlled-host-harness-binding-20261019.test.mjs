import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { requiredHarnessSources, validateHarnessManifest, auditBoundHostHarness } from '../scripts/check-controlled-host-harness-20261019.mjs';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const manifest = () => ({ candidateBuildId: 'cc53b711f479ddc441e797059aab7adfa6c03869f18a71a1aafa6735be3f5824', candidateArchiveSha256: '2c075c66dc0b3d75942371c7a2aaf93a8a080426c2b99de397dc78cfa8ba896b', sourceFiles: requiredHarnessSources.map(path => ({ path, sha256: 'a'.repeat(64) })) });
test('complete required runtime source list validates without granting authority', () => assert.equal(validateHarnessManifest(manifest()).length, 12));
for (const [name, mutate] of [
  ['missing required source', m => { m.sourceFiles.pop(); }],
  ['duplicate source', m => { m.sourceFiles.push(m.sourceFiles[0]); }],
  ['other build', m => { m.candidateBuildId = 'b'.repeat(64); }],
  ['other archive', m => { m.candidateArchiveSha256 = 'b'.repeat(64); }],
  ['path escape', m => { m.sourceFiles[0].path = '../PRIVATE.txt'; }],
  ['unknown extra source', m => { m.sourceFiles.push({ path: 'scripts/unknown.mjs', sha256: 'a'.repeat(64) }); }],
  ['invalid digest', m => { m.sourceFiles[0].sha256 = 'not-a-hash'; }]
]) test('reject ' + name + ' before file access', () => { const value = manifest(); mutate(value); assert.throws(() => validateHarnessManifest(value)); });

async function fixture(t) {
  const parent = await realpath(tmpdir()), root = await mkdtemp(join(parent, 'bitwig-harness-binding-'));
  t.after(async () => {
    assert.equal(dirname(resolve(root)), parent); assert.ok(basename(root).startsWith('bitwig-harness-binding-'));
    assert.equal(await realpath(root), resolve(root)); await rm(root, { recursive: true });
  });
  await mkdir(join(root, 'scripts')); await mkdir(join(root, 'docs'));
  const value = manifest();
  for (const file of value.sourceFiles) {
    const bytes = Buffer.from('synthetic fixture code, never executed: ' + file.path);
    await writeFile(join(root, file.path), bytes); file.sha256 = hash(bytes);
  }
  const proof = 'docs/CONTROLLED_HOST_START_IMPLEMENTATION_20261019.json', bytes = Buffer.from(JSON.stringify(value));
  await writeFile(join(root, proof), bytes);
  return { root, value, plan: { controlledHostStartImplementation: { proof, sha256: hash(bytes) } } };
}
test('actual temporary source files and proof bytes bind without execution', async t => {
  const f = await fixture(t), result = await auditBoundHostHarness(f.root, f.plan);
  assert.equal(result.requiredRuntimeSourcesVerified, 12); assert.equal(result.filesWritten, 0);
  assert.equal(result.hostStarts, 0); assert.equal(result.authorizationGranted, false);
});
test('changed code rejects even while the proof and plan remain byte-identical', async t => {
  const f = await fixture(t), path = join(f.root, requiredHarnessSources[0]);
  const before = await readFile(join(f.root, f.plan.controlledHostStartImplementation.proof));
  await writeFile(path, 'changed synthetic code');
  await assert.rejects(auditBoundHostHarness(f.root, f.plan), /HARNESS_SOURCE_HASH_CHANGED/);
  assert.deepEqual(await readFile(join(f.root, f.plan.controlledHostStartImplementation.proof)), before);
});
test('changed proof rejects before trusting its modified source digests', async t => {
  const f = await fixture(t); await writeFile(join(f.root, f.plan.controlledHostStartImplementation.proof), '{}');
  await assert.rejects(auditBoundHostHarness(f.root, f.plan), /HARNESS_PROOF_HASH_CHANGED/);
});
test('directory cannot substitute for a declared runtime file', async t => {
  const f = await fixture(t), path = join(f.root, requiredHarnessSources[0]);
  await rm(path); await mkdir(path);
  await assert.rejects(auditBoundHostHarness(f.root, f.plan), /HARNESS_REGULAR_BOUNDED_FILE_REQUIRED/);
});
test('alternate proof path rejects without reading outside fixture', async t => {
  const f = await fixture(t); f.plan.controlledHostStartImplementation.proof = '../PRIVATE.json';
  await assert.rejects(auditBoundHostHarness(f.root, f.plan), /HARNESS_PROOF_PATH_NOT_ALLOWED/);
});
