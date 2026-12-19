import { mkdtemp, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, isAbsolute, join, relative, sep } from 'node:path';

async function removeGeneratedDirectory(directory) {
  const [root, candidate] = await Promise.all([realpath(tmpdir()), realpath(directory)]);
  const rel = relative(root, candidate);
  if (!rel || rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel) || !basename(candidate).startsWith('bitwig-api-mcp-test-')) {
    throw new Error('Refusing to remove a directory outside the generated test temp root.');
  }
  await rm(candidate, { recursive: true, force: true });
}

export async function startIsolatedServer(startServer, options = {}) {
  const directory = await mkdtemp(join(tmpdir(), 'bitwig-api-mcp-test-'));
  let runtime;
  try {
    runtime = await startServer({ ...options, testRuntimeDirectory: directory });
    const closeRuntime = runtime.close.bind(runtime);
    let closing;
    return {
      ...runtime,
      testRuntimeDirectory: directory,
      close() {
        return closing ??= (async () => {
          try {
            await closeRuntime();
          } finally {
            await removeGeneratedDirectory(directory);
          }
        })();
      },
    };
  } catch (error) {
    if (runtime) await runtime.close().catch(() => {});
    await removeGeneratedDirectory(directory).catch(() => {});
    throw error;
  }
}
