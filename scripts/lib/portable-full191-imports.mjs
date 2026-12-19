import assert from 'node:assert/strict';

const PROJECT_SOURCE = 'src/';
const RELEASE_ROOT = 'release-candidates/note-preflight-evidence-20261010/';
const RELEASE_SOURCE = `${RELEASE_ROOT}src/`;
const RELEASE_NODE_MODULES = `${RELEASE_ROOT}node_modules/`;

/**
 * Converts the historical absolute file URLs in the frozen 191-tool candidate
 * into imports rooted at this repository. The source checkout prefix comes
 * from the caller's current checkout path; no particular user or drive is
 * assumed, and imports from another checkout fail closed.
 */
export function normalizePortableFull191Imports(input, { expectedCounts, expectedCheckoutRoot } = {}) {
  assert.equal(typeof input, 'string', 'FULL191_IMPORT_SOURCE_REQUIRED');
  assert.ok(expectedCounts && typeof expectedCounts === 'object', 'FULL191_IMPORT_EXPECTED_COUNTS_REQUIRED');
  assert.equal(typeof expectedCheckoutRoot, 'string', 'FULL191_IMPORT_EXPECTED_CHECKOUT_ROOT_REQUIRED');

  let expectedRootUrl;
  try {
    expectedRootUrl = new URL(expectedCheckoutRoot);
  } catch {
    assert.fail('FULL191_IMPORT_EXPECTED_CHECKOUT_ROOT_INVALID');
  }
  assert.equal(expectedRootUrl.protocol, 'file:', 'FULL191_IMPORT_EXPECTED_CHECKOUT_ROOT_NOT_FILE_URL');
  assert.equal(expectedRootUrl.search, '', 'FULL191_IMPORT_EXPECTED_CHECKOUT_ROOT_HAS_QUERY');
  assert.equal(expectedRootUrl.hash, '', 'FULL191_IMPORT_EXPECTED_CHECKOUT_ROOT_HAS_FRAGMENT');
  if (!expectedRootUrl.pathname.endsWith('/')) expectedRootUrl.pathname += '/';
  expectedRootUrl = expectedRootUrl.href;

  const importPattern = /^\s*import\s+.*?\s+from\s+(['"])(file:\/\/\/[^'"]+)\1\s*;?\s*$/gm;
  const imports = [...input.matchAll(importPattern)].map(match => match[2]);
  const counts = { projectSource: 0, releaseSource: 0, releaseNodeModules: 0 };
  const replacements = new Map();
  const roots = new Set();

  for (const specifier of imports) {
    let rootPrefix;
    let suffix;
    let to;
    const releaseNodeModulesMarker = `/${RELEASE_NODE_MODULES}`;
    const releaseSourceMarker = `/${RELEASE_SOURCE}`;
    const projectSourceMarker = `/${PROJECT_SOURCE}`;
    const releaseNodeModulesIndex = specifier.lastIndexOf(releaseNodeModulesMarker);
    const releaseSourceIndex = specifier.lastIndexOf(releaseSourceMarker);
    const projectSourceIndex = specifier.lastIndexOf(projectSourceMarker);
    if (releaseNodeModulesIndex >= 0) {
      counts.releaseNodeModules++;
      rootPrefix = specifier.slice(0, releaseNodeModulesIndex + 1);
      suffix = specifier.slice(releaseNodeModulesIndex + releaseNodeModulesMarker.length);
      to = '../node_modules/';
    } else if (releaseSourceIndex >= 0) {
      counts.releaseSource++;
      rootPrefix = specifier.slice(0, releaseSourceIndex + 1);
      suffix = specifier.slice(releaseSourceIndex + releaseSourceMarker.length);
      to = '../release-candidates/note-preflight-evidence-20261010/src/';
    } else if (projectSourceIndex >= 0) {
      counts.projectSource++;
      rootPrefix = specifier.slice(0, projectSourceIndex + 1);
      suffix = specifier.slice(projectSourceIndex + projectSourceMarker.length);
      to = './';
    } else {
      assert.fail('FULL191_IMPORT_PREFIX_UNSUPPORTED');
    }

    roots.add(rootPrefix);
    const modulePath = suffix;
    assert.ok(modulePath.length > 0, 'FULL191_IMPORT_MODULE_PATH_MISSING');
    assert.ok(modulePath.split('/').every(part => part && part !== '.' && part !== '..'), 'FULL191_IMPORT_MODULE_PATH_INVALID');
    replacements.set(specifier, `${to}${modulePath}`);
  }

  assert.equal(roots.size, 1, 'FULL191_IMPORT_CHECKOUT_ROOT_MISMATCH');
  const [actualRoot] = roots;
  let actualRootUrl;
  try {
    actualRootUrl = new URL(actualRoot).href;
  } catch {
    assert.fail('FULL191_IMPORT_CHECKOUT_ROOT_INVALID');
  }
  assert.equal(actualRootUrl, expectedRootUrl, 'FULL191_IMPORT_CHECKOUT_ROOT_UNEXPECTED');
  for (const key of Object.keys(counts)) assert.equal(counts[key], expectedCounts[key] ?? 0, `FULL191_IMPORT_COUNT_${key.toUpperCase()}_CHANGED`);

  let output = input;
  for (const [absolute, relative] of replacements) output = output.replaceAll(absolute, relative);
  assert.doesNotMatch(output, /file:\/\/\//, 'FULL191_ABSOLUTE_FILE_IMPORT_REMAINS');
  return { source: output, counts };
}
