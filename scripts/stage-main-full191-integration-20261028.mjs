import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const draftRoot = join(repoRoot, 'drafts', 'launcher-four-note-post-runtime-20261021');
const oldReleaseRoot = join(repoRoot, 'release-candidates', 'note-preflight-evidence-20261010');
const newReleaseRoot = join(repoRoot, 'drafts', 'main-full191-integration-20261028');
const currentManifest = JSON.parse(await readFile(join(repoRoot, 'docs', 'CURRENT_RELEASE.json'), 'utf8'));
const currentReleaseRoot = currentManifest.releaseDirectory;
const originalServer = join(draftRoot, 'candidate-node.mjs');
const nativeInfo = JSON.parse(await readFile(join(repoRoot, 'drafts', 'launcher-four-note-runtime-20261021', 'node-runtime', 'build-info.json'), 'utf8'));

async function treeHashes(root, { excludeServer = false } = {}) {
  const result = new Map();
  async function visit(dir) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      if (excludeServer && entry.isFile() && entry.name.toLowerCase() === 'server.mjs') continue;
      const path = join(dir, entry.name);
      if (entry.isDirectory()) await visit(path);
      else if (entry.isFile()) result.set(relative(root, path).split(sep).join('/'), createHash('sha256').update(await readFile(path)).digest('hex'));
    }
  }
  await visit(root);
  return result;
}
function sameTree(left, right) {
  if (left.size !== right.size) return false;
  for (const [path, hash] of left) if (right.get(path) !== hash) return false;
  return true;
}

if (!existsSync(originalServer) || !existsSync(join(oldReleaseRoot, 'src', 'server.mjs'))) {
  throw new Error('Erforderliche Hauptprojektquellen fehlen; keine Kandidatendateien angelegt.');
}
const newSrc = join(newReleaseRoot, 'src');
const legacySrc = join(newSrc, 'legacy');
const mainSrc = join(newSrc, 'main-source');
const compatibilitySrc = join(newSrc, 'src');
const oldSrc = join(oldReleaseRoot, 'src');
const rootSrc = join(repoRoot, 'src');
function normalizeHelperImports(source) {
  let rewrittenImports = 0;
  const normalized = source.replace(/(\bfrom\s*|\bimport\s*\()\s*(['"])(file:\/\/\/[^'"]+)\2/g, (whole, prefix, quote, specifier) => {
    const target = fileURLToPath(new URL(specifier));
    if (!target.toLowerCase().startsWith(oldSrc.toLowerCase() + sep.toLowerCase())) {
      throw new Error(`Wartehelfer importiert eine nicht erlaubte externe Datei: ${specifier}`);
    }
    const rel = relative(oldSrc, target).split(sep).join('/');
    rewrittenImports++;
    return `${prefix}${quote}./legacy/${rel}${quote}`;
  });
  return { source: normalized, rewrittenImports };
}
const originalHelperSource = await readFile(join(draftRoot, 'wait-created-track-count.mjs'), 'utf8');
const { source: normalizedHelperSource, rewrittenImports: helperImportsRewritten } = normalizeHelperImports(originalHelperSource);
if (helperImportsRewritten !== 2 || /file:\/\/\//.test(normalizedHelperSource)) {
  throw new Error(`Wartehelfer-Importnormalisierung unvollständig: ${helperImportsRewritten} ersetzt.`);
}
if (existsSync(newReleaseRoot)) {
  const topEntries = await readdir(newReleaseRoot);
  if (topEntries.length !== 1 || topEntries[0] !== 'src' || existsSync(join(newSrc, 'server.mjs'))) {
    throw new Error('Integrationsziel existiert und ist kein erkennbarer unvollständiger Stage; nichts überschrieben.');
  }
  const expectedMain = new Map();
  for (const name of ['model-object-schema.mjs', 'explicit-object-union.mjs', 'track-focus.mjs']) {
    expectedMain.set(name, createHash('sha256').update(await readFile(join(rootSrc, name))).digest('hex'));
  }
  const expectedCompatibility = new Map();
  for (const name of ['tracks.mjs', 'core.mjs']) {
    expectedCompatibility.set(name, createHash('sha256').update(await readFile(join(rootSrc, name))).digest('hex'));
  }
  const helperHash = createHash('sha256').update(normalizedHelperSource).digest('hex');
  const stagedHelperHash = createHash('sha256').update(await readFile(join(newSrc, 'wait-created-track-count.mjs'))).digest('hex');
  if (!sameTree(await treeHashes(oldSrc, { excludeServer: true }), await treeHashes(legacySrc)) ||
      !sameTree(expectedMain, await treeHashes(mainSrc)) ||
      !sameTree(expectedCompatibility, await treeHashes(compatibilitySrc)) || helperHash !== stagedHelperHash) {
    throw new Error('Unvollständiger Stage stimmt nicht hashgenau mit seinen Quellen überein; nichts überschrieben.');
  }
} else {
  await mkdir(newSrc, { recursive: true });
  await cp(oldSrc, legacySrc, {
    recursive: true,
    filter: (source) => basename(source).toLowerCase() !== 'server.mjs'
  });
  await mkdir(mainSrc, { recursive: true });
  for (const name of ['model-object-schema.mjs', 'explicit-object-union.mjs', 'track-focus.mjs']) {
    await cp(join(rootSrc, name), join(mainSrc, name));
  }
  await mkdir(compatibilitySrc, { recursive: true });
  for (const name of ['tracks.mjs', 'core.mjs']) {
    await cp(join(rootSrc, name), join(compatibilitySrc, name));
  }
  await writeFile(join(newSrc, 'wait-created-track-count.mjs'), normalizedHelperSource, 'utf8');
}

let serverSource = await readFile(originalServer, 'utf8');
const legacyNodeModules = join(oldReleaseRoot, 'node_modules');
const packageImportMap = new Map([
  ['@modelcontextprotocol/sdk/dist/esm/server/mcp.js', '@modelcontextprotocol/sdk/server/mcp.js'],
  ['@modelcontextprotocol/sdk/dist/esm/server/streamableHttp.js', '@modelcontextprotocol/sdk/server/streamableHttp.js'],
  ['@modelcontextprotocol/sdk/dist/esm/types.js', '@modelcontextprotocol/sdk/types.js'],
  ['@modelcontextprotocol/sdk/dist/esm/server/express.js', '@modelcontextprotocol/sdk/server/express.js'],
  ['express/index.js', 'express'],
  ['zod/index.js', 'zod']
]);
let rewrittenImports = 0;
serverSource = serverSource.replace(/(\bfrom\s*|\bimport\s*\()\s*(['"])(file:\/\/\/[^'"]+)\2/g, (whole, prefix, quote, specifier) => {
  const target = fileURLToPath(new URL(specifier));
  let replacement;
  if (target.toLowerCase().startsWith(oldSrc.toLowerCase() + sep.toLowerCase())) {
    const rel = relative(oldSrc, target).split(sep).join('/');
    replacement = `./legacy/${rel}`;
  } else if (target.toLowerCase().startsWith(rootSrc.toLowerCase() + sep.toLowerCase())) {
    const rel = relative(rootSrc, target).split(sep).join('/');
    replacement = `./main-source/${rel}`;
  } else if (target.toLowerCase().startsWith(legacyNodeModules.toLowerCase() + sep.toLowerCase())) {
    const rel = relative(legacyNodeModules, target).split(sep).join('/');
    replacement = packageImportMap.get(rel);
    if (!replacement) throw new Error(`Nicht erkannter Paketimport: ${rel}`);
  } else {
    throw new Error(`Importziel außerhalb der erlaubten Quellen: ${specifier}`);
  }
  rewrittenImports++;
  return `${prefix}${quote}${replacement}${quote}`;
});

if (rewrittenImports !== 123) throw new Error(`Erwartete 123 normalisierte absolute Imports, gefunden: ${rewrittenImports}`);
const rootLine = serverSource.split(/\r?\n/).find((line) => line.startsWith('export const ROOT = '));
if (!rootLine?.includes('launcher-four-note-runtime-20261021') || !rootLine.endsWith('node-runtime";')) {
  throw new Error('Unerwarteter ROOT-Ausgangswert; Kandidat wurde nicht geschrieben.');
}
serverSource = serverSource.replace(
  /export const ROOT = "[^"]+";/,
  "export const ROOT = resolve(import.meta.dirname, '..');"
);
if (/file:\/\/\/|export const ROOT = "[A-Za-z]:\\\\/.test(serverSource)) {
  throw new Error('Absolute Datei- oder ROOT-Pfade sind nach Normalisierung verblieben.');
}
await writeFile(join(newSrc, 'server.mjs'), serverSource, 'utf8');

const oldPackage = JSON.parse(await readFile(join(oldReleaseRoot, 'package.json'), 'utf8'));
oldPackage.scripts = {
  start: 'node src/server.mjs',
  'check:integration': 'node checks/main-full191-http-smoke.mjs'
};
await writeFile(join(newReleaseRoot, 'package.json'), `${JSON.stringify(oldPackage, null, 2)}\n`, 'utf8');
await cp(join(oldReleaseRoot, 'package-lock.json'), join(newReleaseRoot, 'package-lock.json'));
await cp(join(oldReleaseRoot, '.gitignore'), join(newReleaseRoot, '.gitignore'));
await mkdir(join(newReleaseRoot, 'docs'), { recursive: true });
await cp(join(currentReleaseRoot, 'docs', 'api-inventory.json'), join(newReleaseRoot, 'docs', 'api-inventory.json'));
await mkdir(join(newReleaseRoot, 'logs'), { recursive: true });

const integratedSha256 = createHash('sha256').update(serverSource).digest('hex');
const buildInfo = {
  ...nativeInfo,
  nodeSourceSha256: integratedSha256,
  candidatePurpose: 'Main-project integration candidate for the 191-tool MCP server; offline registration checked, native acceptance pending',
  nodePatchNativeAcceptancePassed: false,
  mainProjectIntegrationStatus: 'STAGED_OFFLINE_ONLY_NATIVE_ACCEPTANCE_PENDING'
};
await writeFile(join(newReleaseRoot, 'build-info.json'), `${JSON.stringify(buildInfo, null, 2)}\n`, 'utf8');

const integrationManifest = {
  schemaVersion: 1,
  status: 'STAGED_OFFLINE_ONLY_NATIVE_ACCEPTANCE_PENDING',
  createdAt: new Date().toISOString(),
  sourceCandidate: 'drafts/launcher-four-note-post-runtime-20261021/candidate-node.mjs',
  sourceCandidateSha256: createHash('sha256').update(await readFile(originalServer)).digest('hex'),
  normalizedServerSha256: integratedSha256,
  previousNativeBuildId: nativeInfo.nativeExtensionBuildId,
  currentPinnedReleaseBuildId: currentManifest.buildId,
  currentPinnedToolCount: currentManifest.tools,
  integratedToolCount: 191,
  serverAbsoluteImportsRewritten: rewrittenImports,
  helperAbsoluteImportsRewritten: helperImportsRewritten,
  absoluteImportsRewritten: rewrittenImports + helperImportsRewritten,
  projectLocalSourceCopies: {
    legacyRelease: 'src/legacy from release-candidates/note-preflight-evidence-20261010/src, excluding its server entrypoint',
    currentProjectModules: ['model-object-schema.mjs', 'explicit-object-union.mjs', 'track-focus.mjs'],
    compatibilityModulesForLegacyRelativeImports: ['tracks.mjs', 'core.mjs']
  },
  runtimeRoot: 'candidate directory (resolve(import.meta.dirname, ..))',
  currentReleaseManifestChanged: false,
  bitwigInstalledOrStarted: false,
  nativeActionsAllowed: false,
  nativeAcceptancePassed: false
};
await writeFile(join(newReleaseRoot, 'docs', 'INTEGRATION_STATUS.json'), `${JSON.stringify(integrationManifest, null, 2)}\n`, 'utf8');
await writeFile(join(newReleaseRoot, 'README.md'), `# Full 191 MCP Integrationskandidat\n\nDieser Kandidat liegt im Hauptrepository und normalisiert den vorhandenen 191-Tool-Entwurf auf relative Projektimporte. Der gepinnte Release bleibt unverändert und weiterhin die aktive Auswahl.\n\n## Status\n\n- 191 MCP-Tooldefinitionen aus dem vorhandenen Hauptprojekt-Entwurf.\n- Keine OpenCode-Routerdatei als Entwicklungs- oder Testbasis verwendet.\n- Offline-HTTP- und Vertragsregression sind separat auszuführen.\n- Native Extension-Kompatibilität und Bitwig-Laufzeit sind nicht bestätigt; bis dahin keine Bitwig-Schreibtests.\n- Quelle, Hashes und Grenzen stehen in docs/INTEGRATION_STATUS.json.\n`, 'utf8');

process.stdout.write(`${JSON.stringify({
  status: integrationManifest.status,
  directory: newReleaseRoot,
  rewrittenImports,
  helperImportsRewritten,
  currentPinnedReleaseUnchanged: true,
  nativeActionsAllowed: false,
  nativeAcceptancePassed: false
}, null, 2)}\n`);
