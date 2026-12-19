// Offline review of the pinned reference; no dependency installation or DAW access.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const reference = resolve(root, 'research/beat-twin');
const json = text => JSON.parse(text.replace(/^\uFEFF/, ''));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const catalog = json(await readFile(resolve(root, 'docs/REFERENCE_REPOSITORY_REVIEW_CATALOG_20261012.json'), 'utf8'));
assert.equal(catalog.commit, '360cca5eebd0d898b79e3bfc3a8ef0503b059f34');
const entries = new Map(catalog.files.map(file => [file.path, file]));

// Each of these files was read in full for this review. A hash check is not a semantic review.
const reviewedPaths = [
  'docs/BITWIG_MCP_PERSISTENCE.md', 'docs/BITWIG_LIVE_ACCEPTANCE.md',
  'docs/BITWIG_CONTROLLER_API_COVERAGE.md', 'README.md',
  'docs/RTX_BITWIG_PREVIEW_RUNTIME.md', 'package.json', '.github/workflows/ci.yml',
  'LICENSE', '.nvmrc', '.node-version', '.tool-versions',
  'pnpm-workspace.yaml', 'tsconfig.base.json',
  'scripts/check-runtime-docs.js', 'tests/runtime-docs.test.js'
];
const texts = new Map();
const reviewedFiles = [];
for (const path of reviewedPaths) {
  const entry = entries.get(path);
  assert.ok(entry, 'Datei fehlt im gepinnten Katalog: ' + path);
  const bytes = await readFile(resolve(reference, path));
  assert.equal(sha(bytes), entry.sha256, 'Referenzdatei hat sich geaendert: ' + path);
  texts.set(path, bytes.toString('utf8'));
  reviewedFiles.push({ ...entry, reviewStatusThisBatch: 'COMPLETE_CONTENT_REVIEW_FOR_THIS_FILE' });
}

// The module's inspected entry guard prevents its CLI from running on import.
const { validateRuntimeDocs } = await import(new URL('../research/beat-twin/scripts/check-runtime-docs.js', import.meta.url));
const packageJson = json(texts.get('package.json'));
const engine = /^>=(\d+)\.(\d+)\.(\d+)$/.exec(packageJson.engines.node);
assert.ok(engine);
const minimumMajor = Number(engine[1]);
const originalCheckerErrors = validateRuntimeDocs({
  packageJsonText: texts.get('package.json'), readmeText: texts.get('README.md'),
  runtimeGuideText: texts.get('docs/RTX_BITWIG_PREVIEW_RUNTIME.md'),
  ciText: texts.get('.github/workflows/ci.yml')
});
assert.deepEqual(originalCheckerErrors, []);
const pins = ['.nvmrc', '.node-version', '.tool-versions'].map(path => {
  const text = texts.get(path).trim();
  const version = path === '.tool-versions' ? /^nodejs\s+(\d+\.\d+\.\d+)$/m.exec(text)?.[1] : text;
  assert.match(version ?? '', /^\d+\.\d+\.\d+$/);
  return { path, version, major: Number(version.split('.')[0]), belowDeclaredFloor: Number(version.split('.')[0]) < minimumMajor };
});
assert.equal(minimumMajor, 26);
assert.ok(pins.every(pin => pin.version === '24.18.0' && pin.belowDeclaredFloor));
const newlyReviewedFiles = reviewedFiles.filter(file => file.sourceReviewStatus === 'CATALOGUED_NOT_FULLY_REVIEWED');
console.log(JSON.stringify({
  timestamp: new Date().toISOString(),
  status: 'REFERENCE_NODE_PINS_BELOW_DECLARED_ENGINE_DESPITE_DOC_CHECK_PASS',
  referenceCommit: catalog.commit, referenceFilesHashCheckedThisBatch: reviewedFiles.length,
  reviewedFiles, newlyReviewedFileCount: newlyReviewedFiles.length,
  referenceRepositoryFullReviewComplete: false, referenceSemanticParityVerified: false,
  engine: packageJson.engines.node, packageManager: packageJson.packageManager,
  installedNodeUsedForAudit: process.version, originalCheckerErrors, runtimePins: pins,
  originalCheckerScope: ['package.json', 'README.md', 'docs/RTX_BITWIG_PREVIEW_RUNTIME.md', '.github/workflows/ci.yml'],
  omittedVersionFiles: pins.map(pin => pin.path),
  implication: 'Use an explicitly verified Node26+ for reference checks. Passing the original docs checker does not validate version-manager pins.',
  originalReferenceFilesChanged: false, ownProductFilesChanged: false,
  newProductTests: 0, productBuilds: 0, nativeCalls: 0, dependenciesInstalled: 0,
  historicalSaveWitness: {
    source: 'docs/BITWIG_MCP_PERSISTENCE.md', classification: 'REFERENCE_AUTHOR_REPORTED_BOUNDED_HISTORICAL_LIVE_WITNESS',
    authorReportedDate: '2026-09-28', independentlyReproducedHere: false,
    rawArtifactsPublished: false, ownSaveWorkflowVerified: false,
    usefulMethod: 'Compare saved musical contents after exact-file reopen and absence of a deliberately unsaved note; exclude volatile instance/selection counters.',
    doesNotPermitPostUnknownActions: true
  }
}));
