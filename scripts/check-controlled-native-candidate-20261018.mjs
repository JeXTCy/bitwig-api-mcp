// Read-only preparation for the conditional TEST release. This grants no authorization.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { lstat, readFile, realpath } from 'node:fs/promises';
import { relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

assert.equal(process.argv.length, 2, 'Dieser rein lesende Pruefer akzeptiert keine Optionen.');
const root = fileURLToPath(new URL('../', import.meta.url));
const buildId = '1a3315ab5a0fd30ffe952ddf36749f911531604ab37196775f475db39a1d4e56';
const archiveSha256 = '975e127ab6fdb9ed9dd39054d6cf31c0585133406ab981814b6db8991d379610';
const fallbackSha256 = 'f4263adfe10ca03fe97d7a202b2cf1c4bd26b7e30309f1fec0efd1d4ddadc9d2';
const candidate = resolve(root, 'builds/scope-handoff-candidate-20261018-1a3315ab5a0f');
const development = resolve(root, 'release-candidates/note-preflight-evidence-20261010');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const json = bytes => JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/, ''));

async function checkedFile(path, expectedHash, expectedBytes) {
  const stat = await lstat(path);
  assert.ok(stat.isFile() && !stat.isSymbolicLink(), 'Keine regulaere Datei: ' + relative(root, path));
  assert.equal((await realpath(path)).toLowerCase(), resolve(path).toLowerCase(), 'Umgeleiteter Dateipfad');
  const bytes = await readFile(path);
  assert.equal(hash(bytes), expectedHash, 'Dateihash abweichend: ' + relative(root, path));
  if (expectedBytes !== undefined) assert.equal(bytes.length, expectedBytes, 'Dateigroesse abweichend');
  return bytes;
}

function contained(base, path) {
  const result = resolve(base, path);
  assert.ok(result.toLowerCase().startsWith(base.toLowerCase() + sep), 'Dateipfad ausserhalb des geprueften Baums');
  return result;
}

const proofPath = resolve(root, 'docs/SCOPE_HANDOFF_FINAL_OFFLINE_VERIFIED_20261018.json');
const proof = json(await checkedFile(proofPath, '19e3ec82655e64a8403234255f182042818de11a436d1081852fead0b9020455'));
assert.equal(proof.candidateBuildId, buildId);
assert.equal(proof.archiveSha256, archiveSha256);
assert.equal(proof.fullNodeValidation.status, 'COMPLETE_PASS');
assert.equal(proof.fullNodeValidation.exitCode, 0);
assert.equal(proof.nodeTests.tests, 3943);
assert.equal(proof.nodeTests.pass, proof.nodeTests.tests);
for (const key of ['fail', 'cancelled', 'skipped', 'todo']) assert.equal(proof.nodeTests[key], 0);
assert.equal(proof.frozen.candidateBuildId, buildId);
assert.equal(proof.frozen.archiveSha256, archiveSha256);
assert.equal(resolve(proof.frozen.path), candidate);
assert.equal(proof.frozen.files, 793);
assert.equal(proof.sourceFilesPlusDependencyLock, 409);
await checkedFile(resolve(root, 'docs/SCOPE_HANDOFF_RESUMED_20261018_FULL_NODE.log'), proof.fullNodeLogSha256);
assert.equal(proof.reusedClassCount, 501);
assert.equal(proof.newRegressionNamesConfirmedInFullRun.length, 9);

const manifest = json(await checkedFile(resolve(candidate, 'MANIFEST.json'), proof.frozen.manifestSha256));
assert.equal(manifest.candidateBuildId, buildId);
assert.equal(manifest.archiveSha256, archiveSha256);
assert.equal(manifest.files.length, 793);
assert.equal(new Set(manifest.files.map(file => file.path.toLowerCase())).size, 793);
for (const file of manifest.files) {
  await checkedFile(contained(candidate, file.path), file.sha256, file.bytes);
}
assert.equal(proof.sourceTree.length, 409);
const sourcePaths = new Set();
for (const file of proof.sourceTree) {
  const path = contained(development, file.path);
  sourcePaths.add(path.toLowerCase());
  await checkedFile(path, file.sha256, file.bytes);
}
assert.equal(sourcePaths.size, 409);
const regression = manifest.files.find(file => file.path === 'source/test/batch-inventory-inheritance.test.mjs');
assert.ok(regression, 'Neue Regression fehlt im eingefrorenen Quellstand.');
await checkedFile(resolve(development, 'test/batch-inventory-inheritance.test.mjs'), regression.sha256, regression.bytes);
const archive = resolve(candidate, 'Bitwig-API-MCP.bwextension');
await checkedFile(archive, archiveSha256, 1378309);
const fallback = resolve(root, 'builds/connection-stability-candidate-20261016-13a0428bfbd2/Bitwig-API-MCP.bwextension');
await checkedFile(fallback, fallbackSha256);

const oldPointer = json(await readFile(resolve(root, 'docs/CURRENT_RELEASE.json')));
assert.notEqual(oldPointer.buildId, buildId, 'Allgemeiner Releasezeiger geaendert; Installationsplan neu pruefen.');
const acceptancePlan = json(await readFile(resolve(root, 'docs/MUSIC_MVP_NATIVE_ACCEPTANCE_PLAN_20261018.json')));
assert.equal(acceptancePlan.goalMode, 'DIRECT_NATIVE_MCP_PRODUCTION');
assert.equal(acceptancePlan.candidateBuildId, buildId, 'Gesamtplan ist an einen anderen Kandidaten gebunden.');
assert.equal(acceptancePlan.candidateArchiveSha256, archiveSha256);
assert.ok(acceptancePlan.protectedProjects.includes('New 1'));
assert.ok(acceptancePlan.protectedProjects.includes('all personal projects'));
const instrumentPlanPath = resolve(root, 'docs/MUSIC_MVP_INSTRUMENT_GROUP_PREPARED_PLAN_20261018.json');
const instrumentBytes = await readFile(instrumentPlanPath);
const instrumentPlan = json(instrumentBytes);
assert.equal(instrumentPlan.candidateBuildId, buildId, 'Instrumentenplan ist an einen anderen Kandidaten gebunden.');
assert.equal(acceptancePlan.instrumentGroupCurrentPreparation.planSha256, hash(instrumentBytes), 'Instrumentenplan seit Vorbereitung veraendert.');
assert.equal(instrumentPlan.sourceEvidenceIsHistorical, true);
assert.equal(instrumentPlan.sourceEvidenceCandidateBuildId, instrumentPlan.previousPlanBinding.candidateBuildId);
assert.notEqual(instrumentPlan.sourceEvidenceCandidateBuildId, buildId, 'Historischen SDK-Beleg nicht umetikettieren.');
await checkedFile(resolve(root, instrumentPlan.sourceEvidence), instrumentPlan.sourceEvidenceSha256);
if (acceptancePlan.userDecision === 'CONDITIONAL_NATIVE_RELEASE_PENDING_READY_CONFIRMATION') {
  assert.equal(acceptancePlan.executable, false);
  assert.equal(acceptancePlan.nativeActionsAllowed, false);
  assert.equal(acceptancePlan.newNativeScope, null);
  assert.equal(acceptancePlan.runtimeIdentifiers, null);
  assert.equal(instrumentPlan.executable, false);
  assert.equal(instrumentPlan.nativeActionsAllowed, false);
  assert.equal(instrumentPlan.scope, null);
  for (const role of instrumentPlan.roles) assert.equal(role.trackId, null, 'Keine historische Track-ID als frische Bindung zulassen.');
}
console.log(JSON.stringify({
  timestamp: new Date().toISOString(),
  status: 'EXACT_CONTROLLED_TEST_CANDIDATE_FILES_VERIFIED_NO_NATIVE_ACTIONS',
  buildId, archive, archiveSha256, archiveBytes: 1378309,
  frozenManifestFilesVerified: 793, currentProductFilesVerified: 409,
  fallback, fallbackSha256, fullBuildLogHashVerified: true,
  previousOfflineTestPasses: 3943, productTestsRepeated: 0,
  generalReleasePointer: { buildId: oldPointer.buildId, tools: oldPointer.tools, matchesCandidate: false },
  genericInstallerSafeForThisCandidate: false,
  currentAcceptanceAndInstrumentPlanBindingsVerified: true,
  historicalSdkEvidenceKeptHistorical: true,
  acceptancePlanExecutable: acceptancePlan.executable,
  runtimeScopeBound: acceptancePlan.newNativeScope !== null,
  authorizationGrantedByThisCheck: false, personalWorkReadyConfirmedByThisCheck: false,
  processOrProjectStateInspected: false, installedExtensionInspected: false,
  filesWritten: 0, nativeCalls: 0, hostStarts: 0, installations: 0,
  nativeVerified: false
}));
