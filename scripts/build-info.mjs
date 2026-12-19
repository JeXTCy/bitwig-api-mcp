import { readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { resolve, join } from 'node:path';
import { sourceIdentity } from './full192-source-identity.mjs';
const root = resolve(import.meta.dirname, '..');
const identity = await sourceIdentity(root);

let commit = null;
try {
  commit = execFileSync('git.exe', ['rev-parse', 'HEAD'], {
    cwd: root,
    stdio: ['ignore', 'pipe', 'ignore']
  }).toString().trim();
} catch {}

const previous = JSON.parse(await readFile(join(root, 'build-info.json'), 'utf8').catch(() => '{}'));
const sdk = JSON.parse(await readFile(join(root, 'node_modules/@modelcontextprotocol/sdk/package.json'), 'utf8'));
const sourceDateEpoch = process.env.SOURCE_DATE_EPOCH;
let buildDate;
if (sourceDateEpoch !== undefined) {
  if (!/^\d+$/.test(sourceDateEpoch)) throw new Error('SOURCE_DATE_EPOCH must be a non-negative integer.');
  const date = new Date(Number(sourceDateEpoch) * 1000);
  if (Number.isNaN(date.getTime())) throw new Error('SOURCE_DATE_EPOCH is outside the supported date range.');
  buildDate = date.toISOString();
} else {
  buildDate = new Date().toISOString();
}

const { buildId, nodeSourceSha256 } = identity;
const info = {
  buildId,
  sourceIdentityAlgorithm: identity.algorithm,
  legacySourceBuildId: identity.legacySourceBuildId,
  buildDate,
  buildCommit: commit,
  sdkVersion: sdk.version,
  version: '0.1.0',
  requiredApiVersion: 25,
  parentBuildId: previous.buildId && previous.buildId !== buildId
    ? previous.buildId
    : previous.parentBuildId ?? null,
  candidatePurpose: 'Main-project Full192 API-25 with persistent scope quarantine, exclusive writer recovery, lifecycle control and honest absolute-MIDI evidence; offline verification only; native acceptance pending',
  nodePatch: 'main-full192-writer-recovery-20261101',
  nodeSourceSha256,
  nativeExtensionBuildId: buildId,
  nodePatchNativeAcceptancePassed: false,
  nodeMetadataPurpose: 'Shared source build identity; runtime handshake and independent Bitwig readback are required for native acceptance',
  mainProjectIntegrationStatus: 'OFFLINE_SOURCE_AND_ARCHIVE_CLASS_VERIFICATION_PENDING_NATIVE_ACCEPTANCE'
};

await writeFile(join(root, 'build-info.json'), `${JSON.stringify(info, null, 2)}\n`);
console.log(JSON.stringify(info));
