import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const SOURCE_IDENTITY_ALGORITHM = 'full192-source-v3-tested-contracts';
export const CRITICAL_IDENTITY_INPUTS = [
  'checks/main-full191-http-smoke.mjs',
  'checks/full192-inspect-receipt-production-20261102/InspectApplicationReceiptProductionTest.java',
  'checks/full192-inspect-node-contract-20261102.test.mjs',
  'checks/full192-java-scope-receipt.test.mjs',
  'package.json',
  'scripts/build-full191-main.ps1',
  'scripts/build-info.mjs',
  'scripts/full192-source-identity.mjs',
  'scripts/native-scope-writer-lock-windows.ps1',
  'scripts/reconcile-native-scope-writer-lock.mjs',
  'scripts/server-control.mjs'
];

/** Extend the historical source hash with an explicit versioned helper domain. */
export async function sourceIdentity(root) {
  root = resolve(root);
  const digest = createHash('sha256');
  const files = [];
  async function include(path, includePath = true) {
    const bytes = await readFile(path);
    const relative = path.slice(root.length);
    if (includePath) digest.update(relative);
    digest.update(bytes);
    files.push({ path: relative, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') });
  }
  async function walk(directory) {
    const entries = (await readdir(directory, { withFileTypes: true }))
      .sort((left, right) => left.name.localeCompare(right.name));
    for (const entry of entries) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) await walk(path);
      else if (/\.(java|mjs|json)$/.test(entry.name)) await include(path);
    }
  }
  async function includeCoverageMatrix() {
    const path = join(root, 'docs/FULL192_TOOL_COVERAGE_20261102.md');
    const text = await readFile(path, 'utf8');
    const startMarker = '<!-- full192-tool-matrix:start -->';
    const endMarker = '<!-- full192-tool-matrix:end -->';
    const start = text.indexOf(startMarker);
    const end = start < 0 ? -1 : text.indexOf(endMarker, start + startMarker.length);
    if (start < 0 || end < 0) throw new Error('FULL192_COVERAGE_MATRIX_MISSING');
    const relative = `${path.slice(root.length)}#full192-tool-matrix`;
    const bytes = Buffer.from(text.slice(start, end + endMarker.length), 'utf8');
    digest.update(relative);
    digest.update(bytes);
    files.push({ path: relative, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') });
  }
  await walk(join(root, 'src'));
  await walk(join(root, 'extension'));
  await include(join(root, 'package-lock.json'), false);
  const legacySourceBuildId = digest.copy().digest('hex');
  digest.update(`\0${SOURCE_IDENTITY_ALGORITHM}\0`);
  await walk(join(root, 'test'));
  for (const name of CRITICAL_IDENTITY_INPUTS) await include(join(root, name));
  await includeCoverageMatrix();
  return {
    algorithm: SOURCE_IDENTITY_ALGORITHM,
    buildId: digest.digest('hex'),
    legacySourceBuildId,
    nodeSourceSha256: createHash('sha256').update(await readFile(join(root, 'src/server.mjs'))).digest('hex'),
    files
  };
}

export async function verifySourceIdentity(root) {
  const identity = await sourceIdentity(root);
  const metadata = JSON.parse(await readFile(join(root, 'build-info.json'), 'utf8'));
  if (metadata.sourceIdentityAlgorithm !== identity.algorithm || metadata.buildId !== identity.buildId || metadata.nativeExtensionBuildId !== identity.buildId || metadata.nodeSourceSha256 !== identity.nodeSourceSha256) {
    throw new Error('SOURCE_CHANGED_OR_BUILD_METADATA_STALE');
  }
  return identity;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const root = resolve(import.meta.dirname, '..');
  const identity = process.argv.includes('--verify') ? await verifySourceIdentity(root) : await sourceIdentity(root);
  process.stdout.write(`${JSON.stringify(identity)}\n`);
}
