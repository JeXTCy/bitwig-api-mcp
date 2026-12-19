import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const candidate = join(root, 'release-candidates/note-preflight-evidence-20261010');
const bitwigHome = 'C:/Program Files/Bitwig Studio';
const jdkHome = 'C:/Users/JeXTCy-Razer/.jdks/dragonwell-ex-21.0.10';
const bridgePort = 8877;
const extensionId = randomUUID();
const extensionName = 'Bitwig API MCP OpenCode Test';
const baselineArchive = join(candidate, 'dist/Bitwig-API-MCP.bwextension');
const buildInfoPath = join(candidate, 'build-info.json');
const javaSourcePaths = [
  'extension/src/main/java/de/jextcy/bitwigmcp/Definition.java',
  'extension/src/main/java/de/jextcy/bitwigmcp/Extension.java'
];

const safeTag = new Date().toISOString().replaceAll(':', '-').replaceAll('.', '-');
const buildDir = join(root, `drafts/opencode-dynamic-tool-router-20261021/isolated-test-extension-${safeTag}-${randomUUID().slice(0, 8)}`);
await mkdir(buildDir, { recursive: false });
const sourceRoot = join(buildDir, 'source-overlay');
const classesRoot = join(buildDir, 'classes');
const buildInfoRoot = join(buildDir, 'metadata');
await Promise.all([mkdir(sourceRoot, { recursive: true }), mkdir(classesRoot), mkdir(buildInfoRoot)]);

const definitionPath = join(candidate, javaSourcePaths[0]);
const extensionPath = join(candidate, javaSourcePaths[1]);
const originalDefinition = await readFile(definitionPath, 'utf8');
const originalExtension = await readFile(extensionPath, 'utf8');
assert.equal((originalDefinition.match(/806d1fae-533b-4b2c-9d78-e58d7761f124/g) ?? []).length, 1, 'BASE_DEFINITION_ID_CHANGED');
assert.equal((originalExtension.match(/network\.start\(8876\)/g) ?? []).length, 1, 'BASE_EXTENSION_PORT_CHANGED');
assert.ok(originalExtension.includes('loopback bridge 8876 ready'), 'BASE_EXTENSION_READY_LOG_CHANGED');
assert.ok(originalExtension.includes('bridge bind failed; check port 8876'), 'BASE_EXTENSION_ERROR_LOG_CHANGED');

const definition = originalDefinition
  .replace('"Bitwig API MCP"', `"${extensionName}"`)
  .replace('806d1fae-533b-4b2c-9d78-e58d7761f124', extensionId)
  .replace('return "Bitwig API MCP";', `return "${extensionName}";`);
assert.ok(definition.includes(extensionId), 'TEST_EXTENSION_ID_NOT_WRITTEN');
assert.ok(definition.includes(`return "${extensionName}";`), 'TEST_EXTENSION_NAME_NOT_WRITTEN');

const extensionSource = originalExtension
  .replace('network.start(8876)', `network.start(${bridgePort})`)
  .replace('loopback bridge 8876 ready', `loopback bridge ${bridgePort} ready`)
  .replace('bridge bind failed; check port 8876', `bridge bind failed; check port ${bridgePort}`);
assert.ok(extensionSource.includes(`network.start(${bridgePort})`), 'TEST_EXTENSION_PORT_NOT_WRITTEN');
assert.ok(!extensionSource.includes('8876'), 'LEGACY_PORT_REMAINS_IN_TEST_EXTENSION');

const sourceFiles = new Map([
  [javaSourcePaths[0], Buffer.from(definition)],
  [javaSourcePaths[1], Buffer.from(extensionSource)]
]);
for (let index = 0; index < javaSourcePaths.length; index++) {
  const relativePath = javaSourcePaths[index];
  const destination = join(sourceRoot, relativePath);
  await mkdir(resolve(destination, '..'), { recursive: true });
  await writeFile(destination, sourceFiles.get(relativePath), { flag: 'wx' });
}

const buildHash = createHash('sha256');
const parentBuildHash = createHash('sha256');
const nativeHash = createHash('sha256');
const extensionHashFiles = [];
async function walk(directory, inExtension = false) {
  const entries = (await readdir(directory, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const absolutePath = join(directory, entry.name);
    if (entry.isDirectory()) {
      await walk(absolutePath, inExtension);
      continue;
    }
    if (!/\.(java|mjs|json)$/.test(entry.name)) continue;
    const relativePath = absolutePath.slice(candidate.length);
    const replacement = sourceFiles.get(relativePath.replaceAll('\\', '/').replace(/^\//, ''));
    const original = await readFile(absolutePath);
    const contents = replacement ?? original;
    buildHash.update(relativePath);
    buildHash.update(contents);
    parentBuildHash.update(relativePath);
    parentBuildHash.update(original);
    if (inExtension) {
      nativeHash.update(relativePath);
      nativeHash.update(contents);
      extensionHashFiles.push(relativePath);
    }
  }
}

await walk(join(candidate, 'src'));
await walk(join(candidate, 'extension'), true);
const packageLock = await readFile(join(candidate, 'package-lock.json'));
buildHash.update(packageLock);
parentBuildHash.update(packageLock);
const parentBuildId = parentBuildHash.digest('hex');
const bridgeBuildId = buildHash.digest('hex');
const candidateBuildInfo = JSON.parse(await readFile(buildInfoPath, 'utf8'));
assert.match(candidateBuildInfo.buildId, /^[0-9a-f]{64}$/i, 'BASE_BACKEND_BUILD_ID_INVALID');
assert.equal(parentBuildId, candidateBuildInfo.buildId, 'PARENT_SOURCE_HASH_DOES_NOT_MATCH_BUILD_INFO');
const nativeExtensionBuildId = nativeHash.digest('hex');

const buildInfo = {
  ...candidateBuildInfo,
  buildId: bridgeBuildId,
  buildDate: new Date().toISOString(),
  parentBuildId: candidateBuildInfo.buildId,
  candidatePurpose: `Isolated OpenCode Bitwig test extension; loopback port ${bridgePort}; unique controller extension ID`,
  nativeExtensionBuildId
};
await writeFile(join(buildInfoRoot, 'build-info.json'), JSON.stringify(buildInfo, null, 2), { flag: 'wx' });

const archivePath = join(buildDir, 'Bitwig-API-MCP-OpenCode-Test.bwextension');
await copyFile(baselineArchive, archivePath, 1);
const classpath = [
  join(bitwigHome, 'bin/bitwig.jar'),
  join(bitwigHome, 'bin/libs.jar'),
  join(bitwigHome, 'bin'),
  archivePath
].join(';');
const javaSources = javaSourcePaths.map(relativePath => join(sourceRoot, relativePath));
execFileSync(join(jdkHome, 'bin/javac.exe'), [
  '-proc:none', '--release', '21', '-encoding', 'UTF-8', '-classpath', classpath,
  '-d', classesRoot, ...javaSources
], { stdio: 'pipe' });

const jar = join(jdkHome, 'bin/jar.exe');
execFileSync(jar, [
  'uf', archivePath,
  '-C', classesRoot, 'de/jextcy/bitwigmcp/Definition.class',
  '-C', classesRoot, 'de/jextcy/bitwigmcp/Extension.class',
  '-C', buildInfoRoot, 'build-info.json'
], { stdio: 'pipe' });

const definitionBytecode = execFileSync(join(jdkHome, 'bin/javap.exe'), [
  '-v', '-classpath', archivePath, 'de.jextcy.bitwigmcp.Definition'
], { encoding: 'utf8' });
const extensionBytecode = execFileSync(join(jdkHome, 'bin/javap.exe'), [
  '-c', '-classpath', archivePath, 'de.jextcy.bitwigmcp.Extension'
], { encoding: 'utf8' });
assert.ok(definitionBytecode.includes(extensionId), 'PACKAGED_CONTROLLER_ID_MISMATCH');
assert.ok(extensionBytecode.includes(`sipush        ${bridgePort}`), 'PACKAGED_BRIDGE_PORT_MISMATCH');
assert.ok(extensionBytecode.includes(`loopback bridge ${bridgePort} ready`), 'PACKAGED_BRIDGE_READY_MESSAGE_MISMATCH');
assert.equal(extensionBytecode.includes('loopback bridge 8876 ready'), false, 'PACKAGED_EXTENSION_STILL_USES_HELD_PORT');

const archiveBytes = await readFile(archivePath);
const result = {
  status: 'ISOLATED_EXTENSION_BUILT_AND_BYTECODE_VERIFIED',
  extensionName,
  extensionId,
  bridgePort,
  backendBuildId: candidateBuildInfo.buildId,
  extensionBuildId: bridgeBuildId,
  nativeExtensionBuildId,
  baseArchive: baselineArchive,
  baseArchiveSha256: createHash('sha256').update(await readFile(baselineArchive)).digest('hex'),
  archive: archivePath,
  archiveSha256: createHash('sha256').update(archiveBytes).digest('hex'),
  archiveBytes: archiveBytes.byteLength,
  sourceFiles: javaSourcePaths,
  extensionHashFileCount: extensionHashFiles.length,
  installed: false,
  bitwigStarted: false
};
await writeFile(join(buildDir, 'ISOLATED_EXTENSION_BUILD.json'), JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
process.stdout.write(JSON.stringify(result, null, 2) + '\n');
