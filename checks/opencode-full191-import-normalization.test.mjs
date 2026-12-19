import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { normalizePortableFull191Imports } from '../scripts/lib/portable-full191-imports.mjs';

const root = resolve(import.meta.dirname, '..');
const checkoutRootUrl = pathToFileURL(`${root}${sep}`).href;

test('the frozen 191-tool candidate is normalized without a hard-coded checkout path', async () => {
  const candidate = await readFile(resolve(root, 'drafts/launcher-four-note-post-runtime-20261021/candidate-node.mjs'), 'utf8');
  const result = normalizePortableFull191Imports(candidate, {
    expectedCheckoutRoot: checkoutRootUrl,
    expectedCounts: { projectSource: 2, releaseSource: 115, releaseNodeModules: 6 }
  });
  assert.match(result.source, /from ["']\.\/track-focus\.mjs["']/);
  assert.match(result.source, /from ["']\.\.\/release-candidates\/note-preflight-evidence-20261010\/src\//);
  assert.match(result.source, /from ["']\.\.\/node_modules\//);
  assert.doesNotMatch(result.source, /file:\/\/\/|C:\\Users\\/);
  assert.deepEqual(result.counts, { projectSource: 2, releaseSource: 115, releaseNodeModules: 6 });
});

test('a cloned checkout path with spaces normalizes to the same portable imports', () => {
  const fixture = [
    'import { z } from "file:///D:/agent%20workspace/bitwig%20repo/release-candidates/note-preflight-evidence-20261010/node_modules/zod/index.mjs";',
    'import { helper } from "file:///D:/agent%20workspace/bitwig%20repo/release-candidates/note-preflight-evidence-20261010/src/helper.mjs";',
    'import { local } from "file:///D:/agent%20workspace/bitwig%20repo/src/local.mjs";'
  ].join('\n');
  const result = normalizePortableFull191Imports(fixture, {
    expectedCheckoutRoot: 'file:///D:/agent%20workspace/bitwig%20repo/',
    expectedCounts: { projectSource: 1, releaseSource: 1, releaseNodeModules: 1 }
  });
  assert.equal(result.source, [
    'import { z } from "../node_modules/zod/index.mjs";',
    'import { helper } from "../release-candidates/note-preflight-evidence-20261010/src/helper.mjs";',
    'import { local } from "./local.mjs";'
  ].join('\n'));
});

test('mixed checkout roots, unknown absolute imports, and changed import counts fail closed', () => {
  const mixedRoots = [
    'import { a } from "file:///C:/one/project/src/a.mjs";',
    'import { b } from "file:///D:/other/project/src/b.mjs";'
  ].join('\n');
  assert.throws(() => normalizePortableFull191Imports(mixedRoots, {
    expectedCheckoutRoot: 'file:///C:/one/project/',
    expectedCounts: { projectSource: 2 }
  }), /FULL191_IMPORT_CHECKOUT_ROOT_MISMATCH/);

  const unknownRootModule = [
    'import { a } from "file:///C:/one/project/src/a.mjs";',
    'import { x } from "file:///C:/one/project/external/x.mjs";'
  ].join('\n');
  assert.throws(() => normalizePortableFull191Imports(unknownRootModule, {
    expectedCheckoutRoot: 'file:///C:/one/project/',
    expectedCounts: { projectSource: 1 }
  }), /FULL191_IMPORT_PREFIX_UNSUPPORTED/);

  const changedCount = [
    'import { a } from "file:///C:/one/project/src/a.mjs";',
    'import { b } from "file:///C:/one/project/src/b.mjs";'
  ].join('\n');
  assert.throws(() => normalizePortableFull191Imports(changedCount, {
    expectedCheckoutRoot: 'file:///C:/one/project/',
    expectedCounts: { projectSource: 3 }
  }), /FULL191_IMPORT_COUNT_PROJECTSOURCE_CHANGED/);
});

test('an otherwise valid common src path outside the active checkout fails closed', () => {
  const foreignCheckout = 'import { helper } from "file:///C:/other/project/src/helper.mjs";';
  assert.throws(() => normalizePortableFull191Imports(foreignCheckout, {
    expectedCheckoutRoot: 'file:///C:/expected/project/',
    expectedCounts: { projectSource: 1 }
  }), /FULL191_IMPORT_CHECKOUT_ROOT_UNEXPECTED/);
});
