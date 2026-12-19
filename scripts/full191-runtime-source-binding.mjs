import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { relative, resolve } from 'node:path';

const RUNTIME_SOURCE_ROOTS = Object.freeze([
  'src',
  'release-candidates/note-preflight-evidence-20261010/src'
]);
const RUNTIME_SOURCE_FILES = Object.freeze([
  'release-candidates/note-preflight-evidence-20261010/build-info.json'
]);

async function collectSourceFiles(root, directory, files) {
  for (const entry of (await readdir(directory, { withFileTypes: true })).sort((left, right) => left.name.localeCompare(right.name))) {
    const absolute = resolve(directory, entry.name);
    if (entry.isDirectory()) {
      await collectSourceFiles(root, absolute, files);
    } else if (entry.isFile() && /\.(?:mjs|json)$/i.test(entry.name)) {
      files.push(relative(root, absolute).replaceAll('\\', '/'));
    } else if (entry.isSymbolicLink()) {
      throw new Error('FULL191_RUNTIME_SOURCE_SYMLINK_FORBIDDEN');
    }
  }
}

export async function full191RuntimeSourcePaths(root) {
  const absoluteRoot = resolve(root);
  const files = [...RUNTIME_SOURCE_FILES];
  for (const directory of RUNTIME_SOURCE_ROOTS) {
    await collectSourceFiles(absoluteRoot, resolve(absoluteRoot, directory), files);
  }
  return [...new Set(files)].sort((left, right) => left.localeCompare(right));
}

export async function hashFull191RuntimeSources(root) {
  const absoluteRoot = resolve(root);
  const files = await full191RuntimeSourcePaths(absoluteRoot);
  const hash = createHash('sha256');
  for (const relativePath of files) {
    hash.update(relativePath);
    hash.update('\0');
    hash.update(await readFile(resolve(absoluteRoot, relativePath)));
    hash.update('\0');
  }
  return { files, sha256: hash.digest('hex') };
}
