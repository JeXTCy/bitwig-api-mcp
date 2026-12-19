import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { access, copyFile, lstat, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { hashFull191RuntimeSources } from './full191-runtime-source-binding.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const CANDIDATE_ROOT = resolve(ROOT, 'drafts/opencode-dynamic-tool-router-20261021');
const DEFAULT_SOURCE_METADATA = resolve(CANDIDATE_ROOT,
  'full191-isolated-test-20261023T162521228Z-7fa33096/ISOLATED_FULL191_EXTENSION_BUILD.json');
const DEFAULT_INSTALLED_ARCHIVE = resolve(process.env.USERPROFILE ?? '',
  'Documents/Bitwig Studio/Extensions/Bitwig-API-MCP-OpenCode-Full191-Test.bwextension');
const CANDIDATE_STATUS = 'OFFLINE_FULL191_EXTENSION_CANDIDATE_BUILT_AND_BYTECODE_VERIFIED';

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

function resolveCandidateChild(candidateDirectory, relativePath, code) {
  assert.equal(typeof relativePath, 'string', code);
  const absolute = resolve(ROOT, relativePath);
  const fromCandidate = relative(candidateDirectory, absolute);
  assert.ok(fromCandidate && fromCandidate !== '..' && !fromCandidate.startsWith(`..${sep}`)
    && !isAbsolute(fromCandidate), code);
  return absolute;
}

async function readRegularFile(path, code) {
  const info = await lstat(path);
  assert.ok(info.isFile() && !info.isSymbolicLink(), code);
  return readFile(path);
}

const sourceMetadataPath = resolve(process.argv[2] ?? DEFAULT_SOURCE_METADATA);
const installedArchivePath = resolve(process.argv[3] ?? DEFAULT_INSTALLED_ARCHIVE);
const sourceCandidateDirectory = dirname(sourceMetadataPath);
const sourceRelative = relative(CANDIDATE_ROOT, sourceMetadataPath);
assert.ok(sourceRelative && sourceRelative !== '..' && !sourceRelative.startsWith(`..${sep}`)
  && !isAbsolute(sourceRelative), 'SOURCE_CANDIDATE_PATH_INVALID');
const sourceMetadata = JSON.parse(await readFile(sourceMetadataPath, 'utf8'));
assert.equal(sourceMetadata.status, CANDIDATE_STATUS, 'SOURCE_EXTENSION_CANDIDATE_NOT_VERIFIED');

const sourceArchivePath = resolveCandidateChild(sourceCandidateDirectory, sourceMetadata.archive, 'SOURCE_CANDIDATE_ARCHIVE_PATH_INVALID');
const sourceArchive = await readRegularFile(sourceArchivePath, 'SOURCE_CANDIDATE_ARCHIVE_NOT_REGULAR_FILE');
assert.equal(sha256(sourceArchive), sourceMetadata.archiveSha256, 'SOURCE_CANDIDATE_ARCHIVE_HASH_MISMATCH');
const sourceBuildInfoPath = resolveCandidateChild(sourceCandidateDirectory, sourceMetadata.buildInfo, 'SOURCE_BUILD_INFO_PATH_INVALID');
const sourceBuildInfo = JSON.parse((await readRegularFile(sourceBuildInfoPath, 'SOURCE_BUILD_INFO_NOT_REGULAR_FILE')).toString('utf8'));
assert.equal(sourceBuildInfo.extensionId, sourceMetadata.extensionId, 'SOURCE_BUILD_INFO_EXTENSION_ID_MISMATCH');
assert.equal(sourceBuildInfo.buildId, sourceMetadata.extensionBuildId, 'SOURCE_BUILD_INFO_EXTENSION_BUILD_MISMATCH');
assert.equal(sourceBuildInfo.extensionName, sourceMetadata.extensionName, 'SOURCE_BUILD_INFO_EXTENSION_NAME_MISMATCH');
assert.equal(sourceBuildInfo.bridgePort, sourceMetadata.bridgePort, 'SOURCE_BUILD_INFO_PORT_MISMATCH');

const installedArchive = await readRegularFile(installedArchivePath, 'INSTALLED_ARCHIVE_NOT_REGULAR_FILE');
assert.equal(sha256(installedArchive), sourceMetadata.archiveSha256, 'INSTALLED_ARCHIVE_HASH_MISMATCH');

const runtimeSources = await hashFull191RuntimeSources(ROOT);
const createdAt = new Date().toISOString();
const buildTag = createdAt.replaceAll('-', '').replaceAll(':', '').replaceAll('.', '').replace('T', 'T').replace('Z', 'Z');
const buildDirectory = resolve(CANDIDATE_ROOT, `full191-isolated-test-${buildTag}-runtime-${randomUUID().slice(0, 8)}`);
assert.ok(buildDirectory.startsWith(CANDIDATE_ROOT + sep), 'OUTPUT_CANDIDATE_PATH_OUTSIDE_DRAFTS');
await mkdir(buildDirectory, { recursive: false });
const metadataDirectory = join(buildDirectory, 'metadata');
await mkdir(metadataDirectory, { recursive: false });

const archiveName = 'Bitwig-API-MCP-OpenCode-Full191-Test.bwextension';
const archivePath = join(buildDirectory, archiveName);
await copyFile(sourceArchivePath, archivePath, 1);
const buildInfoPath = join(metadataDirectory, 'extension-build-info.json');
await writeFile(buildInfoPath, JSON.stringify(sourceBuildInfo, null, 2) + '\n', { flag: 'wx' });

const runtimeBinding = {
  schemaVersion: 1,
  status: 'OFFLINE_RUNTIME_BINDING_PASS',
  bindingKind: 'REUSED_BYTECODE_VERIFIED_EXTENSION_WITH_CURRENT_RUNTIME_SOURCES',
  capturedAt: createdAt,
  sourceCandidateMetadata: relative(ROOT, sourceMetadataPath).replaceAll('\\', '/'),
  extensionName: sourceMetadata.extensionName,
  extensionId: sourceMetadata.extensionId,
  extensionBuildId: sourceMetadata.extensionBuildId,
  bridgePort: sourceMetadata.bridgePort,
  extensionArchiveSha256: sourceMetadata.archiveSha256,
  archivedBuildInfoLiveBackendSha256: sourceBuildInfo.liveBackendSha256,
  liveBackendSha256: runtimeSources.sha256,
  sourceFiles: runtimeSources.files
};
const runtimeBindingPath = join(metadataDirectory, 'live-backend-binding.json');
await writeFile(runtimeBindingPath, JSON.stringify(runtimeBinding, null, 2) + '\n', { flag: 'wx' });

const candidateMetadata = {
  ...sourceMetadata,
  classification: 'OFFLINE_PASS',
  archive: relative(ROOT, archivePath).replaceAll('\\', '/'),
  archiveSha256: sha256(await readFile(archivePath)),
  archiveBytes: (await lstat(archivePath)).size,
  buildInfo: relative(ROOT, buildInfoPath).replaceAll('\\', '/'),
  liveBackendSha256: runtimeSources.sha256,
  runtimeBindingStatus: runtimeBinding.status,
  runtimeBinding: relative(ROOT, runtimeBindingPath).replaceAll('\\', '/'),
  runtimeSourceFileCount: runtimeSources.files.length,
  extensionArtifactReusedFrom: relative(ROOT, sourceMetadataPath).replaceAll('\\', '/')
};
const outputMetadataPath = join(buildDirectory, 'ISOLATED_FULL191_EXTENSION_BUILD.json');
await writeFile(outputMetadataPath, JSON.stringify(candidateMetadata, null, 2) + '\n', { flag: 'wx' });

const readbackMetadata = JSON.parse(await readFile(outputMetadataPath, 'utf8'));
const readbackBinding = JSON.parse(await readFile(runtimeBindingPath, 'utf8'));
assert.equal(readbackMetadata.extensionId, sourceMetadata.extensionId, 'OUTPUT_EXTENSION_ID_CHANGED');
assert.equal(readbackMetadata.extensionBuildId, sourceMetadata.extensionBuildId, 'OUTPUT_EXTENSION_BUILD_CHANGED');
assert.equal(readbackMetadata.bridgePort, sourceMetadata.bridgePort, 'OUTPUT_BRIDGE_PORT_CHANGED');
assert.equal(readbackMetadata.archiveSha256, sourceMetadata.archiveSha256, 'OUTPUT_ARCHIVE_HASH_CHANGED');
assert.equal(sha256(await readFile(archivePath)), sourceMetadata.archiveSha256, 'OUTPUT_ARCHIVE_READBACK_HASH_MISMATCH');
assert.equal(readbackBinding.liveBackendSha256, runtimeSources.sha256, 'OUTPUT_RUNTIME_BINDING_HASH_MISMATCH');
assert.equal(readbackBinding.archivedBuildInfoLiveBackendSha256, sourceBuildInfo.liveBackendSha256,
  'ARCHIVED_BUILD_INFO_HASH_WAS_NOT_PRESERVED');

process.stdout.write(JSON.stringify({
  status: 'OFFLINE_PASS',
  candidateMetadata: relative(ROOT, outputMetadataPath).replaceAll('\\', '/'),
  runtimeBinding: relative(ROOT, runtimeBindingPath).replaceAll('\\', '/'),
  extensionId: sourceMetadata.extensionId,
  extensionBuildId: sourceMetadata.extensionBuildId,
  bridgePort: sourceMetadata.bridgePort,
  archiveSha256: sourceMetadata.archiveSha256,
  archivedBuildInfoLiveBackendSha256: sourceBuildInfo.liveBackendSha256,
  currentRuntimeBackendSha256: runtimeSources.sha256,
  runtimeSourceFileCount: runtimeSources.files.length,
  extensionArtifactReused: true,
  installedArchiveVerified: true
}, null, 2) + '\n');
