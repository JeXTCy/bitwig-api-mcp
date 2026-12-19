import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {join, resolve, dirname} from 'node:path';

const root = resolve(import.meta.dirname, '..');
const ref = join(root, 'research/beat-twin');
const base = join(root, 'builds/beat-twin-playground-validation-20261014');
const workspace = join(base, 'workspace');
const tools = join(base, 'tools');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
assert.ok(base.startsWith(join(root, 'builds') + '\\'));
const catalog = JSON.parse(await readFile(join(root, 'docs/REFERENCE_AGENT_PROVIDER_REVIEW_20261014.json'), 'utf8'));
await mkdir(base);
await mkdir(workspace);
await mkdir(tools);
const files = [];
for (const file of catalog.files) {
  const source = join(ref, file.path), destination = join(workspace, file.path);
  assert.ok(destination.startsWith(workspace + '\\'));
  const bytes = await readFile(source);
  assert.equal(sha(bytes), file.sha256, file.path);
  await mkdir(dirname(destination), {recursive: true});
  await writeFile(destination, bytes, {flag: 'wx'});
  assert.equal(sha(await readFile(destination)), file.sha256);
  files.push({path: file.path, sha256: file.sha256, bytes: bytes.length});
}
const userConfig = join(base, 'empty-user.npmrc'), globalConfig = join(base, 'empty-global.npmrc');
await writeFile(userConfig, '', {flag: 'wx'});
await writeFile(globalConfig, '', {flag: 'wx'});
const env = Object.fromEntries(['Path', 'PATH', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP', 'ComSpec', 'PATHEXT']
  .filter(key => process.env[key]).map(key => [key, process.env[key]]));
Object.assign(env, {NPM_CONFIG_USERCONFIG: userConfig, NPM_CONFIG_GLOBALCONFIG: globalConfig,
  NPM_CONFIG_REGISTRY: 'https://registry.npmjs.org/', NPM_CONFIG_CACHE: join(base, 'npm-cache'),
  XDG_CACHE_HOME: join(base, 'cache'), XDG_DATA_HOME: join(base, 'data'),
  XDG_STATE_HOME: join(base, 'state'), PNPM_HOME: join(base, 'pnpm-home'),
  PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD: '1', CI: '1'});
const report = {status: 'REFERENCE_PLAYGROUND_VALIDATION_PREPARING', timestamp: new Date().toISOString(),
  script: import.meta.filename, scriptSha256: sha(await readFile(import.meta.filename)),
  catalog: 'docs/REFERENCE_AGENT_PROVIDER_REVIEW_20261014.json',
  catalogSha256: sha(await readFile(join(root, 'docs/REFERENCE_AGENT_PROVIDER_REVIEW_20261014.json'))),
  base, workspace, tools, files, steps: [], dependencies: [],
  originalReferenceCheckoutModified: false, copiedSourceFilesChanged: false,
  environmentSecretsInherited: false, userOrGlobalNpmConfigurationRead: false,
  registry: 'https://registry.npmjs.org/', packageLifecycleScriptsAllowed: false,
  browserDownloadAllowed: false, systemWideInstallation: false, productChanged: false,
  nativeVerified: false, providerContactAllowed: false, nativeContactAllowed: false};
const destination = join(root, 'docs/REFERENCE_PLAYGROUND_VALIDATION_SETUP_20261014.json');
await writeFile(destination, JSON.stringify(report, null, 2) + '\n', {flag: 'wx'});
async function persist() {report.timestamp = new Date().toISOString();
  await writeFile(destination, JSON.stringify(report, null, 2) + '\n');}
async function run(phase, args, cwd) {
  const log = join(base, phase + '.log');
  await writeFile(log, '', {flag: 'wx'});
  console.log(JSON.stringify({phase, state: 'started', cwd}));
  let output = '';
  const child = spawn(process.execPath, args, {cwd, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe']});
  for (const stream of [child.stdout, child.stderr]) stream.on('data', bytes => {output += bytes.toString();});
  const exitCode = await new Promise((done, reject) => {child.once('error', reject); child.once('close', done);});
  await writeFile(log, output);
  report.steps.push({phase, exitCode, log, logSha256: sha(output)});
  await persist();
  console.log(JSON.stringify({phase, state: 'completed', exitCode}));
  assert.equal(exitCode, 0, phase + ' failed; inspect its saved log');
  return output.trim();
}
try {
  await run('install-pinned-pnpm', ['C:/Program Files/nodejs/node_modules/npm/bin/npm-cli.js', 'install',
    '--prefix', tools, '--ignore-scripts', '--no-audit', '--no-fund', '--package-lock=false',
    '--registry=https://registry.npmjs.org/', '--userconfig=' + userConfig,
    '--globalconfig=' + globalConfig, 'pnpm@11.10.0'], tools);
  const pnpmManifest = join(tools, 'node_modules/pnpm/package.json');
  const pnpm = join(tools, 'node_modules/pnpm/bin/pnpm.cjs');
  assert.equal(JSON.parse(await readFile(pnpmManifest, 'utf8')).version, '11.10.0');
  const version = await run('pinned-pnpm-version', [pnpm, '--version'], workspace);
  assert.equal(version, '11.10.0');
  report.packageManager = {name: 'pnpm', version, manifest: pnpmManifest,
    manifestSha256: sha(await readFile(pnpmManifest)), executable: pnpm,
    executableSha256: sha(await readFile(pnpm))};
  await run('install-frozen-workspace', [pnpm, 'install', '--frozen-lockfile', '--ignore-scripts',
    '--store-dir', join(base, 'pnpm-store'), '--reporter', 'append-only'], workspace);
  const require = createRequire(join(workspace, 'apps/playground/package.json'));
  for (const name of ['vitest', 'vite', '@playwright/test', 'jsdom', '@testing-library/react', 'typescript', 'midi-file']) {
    const path = require.resolve(name + '/package.json');
    const manifest = JSON.parse(await readFile(path, 'utf8'));
    report.dependencies.push({name, version: manifest.version, path, sha256: sha(await readFile(path))});
  }
  for (const file of files) {
    assert.equal(sha(await readFile(join(ref, file.path))), file.sha256);
    assert.equal(sha(await readFile(join(workspace, file.path))), file.sha256);
  }
  report.status = 'REFERENCE_PLAYGROUND_FROZEN_DEPENDENCIES_INSTALLED_SOURCE_READBACK_PASS';
  report.runtime = process.version;
  await persist();
  console.log(JSON.stringify({status: report.status, copiedSourceFiles: files.length,
    dependencies: report.dependencies.map(({name, version}) => ({name, version})),
    nativeVerified: false, originalReferenceCheckoutModified: false}));
} catch (error) {
  report.status = 'REFERENCE_PLAYGROUND_VALIDATION_SETUP_FAILED';
  report.error = {name: error.name, code: error.code ?? null, message: error.message};
  await persist();
  console.error(JSON.stringify({status: report.status, error: report.error}));
  process.exitCode = 1;
}
