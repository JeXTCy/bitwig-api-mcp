import assert from 'node:assert/strict';
import { resolve, isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
import { startOpenCodeSlimStdioRouter } from '../src/opencode-slim-stdio.mjs';
import { getOpenCodeSlimStartupErrorCode } from '../src/opencode-slim-startup-diagnostic.mjs';

function bindingModuleArg(argv) {
  const index = argv.indexOf('--binding');
  assert.ok(index >= 0 && argv[index + 1] && !argv[index + 1].startsWith('--'), 'ROUTER_BINDING_MODULE_REQUIRED');
  assert.equal(argv.filter(value => value === '--binding').length, 1, 'ROUTER_BINDING_MODULE_MUST_BE_UNIQUE');
  return argv[index + 1];
}

let session;
let finish;
const finished = new Promise(resolveFinish => { finish = resolveFinish; });
const stop = () => finish();

try {
  const requested = bindingModuleArg(process.argv.slice(2));
  assert.ok(isAbsolute(requested), 'ROUTER_BINDING_MODULE_MUST_BE_ABSOLUTE');
  const moduleUrl = pathToFileURL(resolve(requested));
  const bindingModule = await import(moduleUrl.href);
  assert.equal(typeof bindingModule.createOpenCodeSlimRouterBinding, 'function', 'ROUTER_BINDING_FACTORY_REQUIRED');
  const binding = await bindingModule.createOpenCodeSlimRouterBinding();
  session = await startOpenCodeSlimStdioRouter({ binding });
  process.stdin.once('end', stop);
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  await finished;
} catch (error) {
  process.stderr.write('OPENCODE_SLIM_ROUTER_START_FAILED code=' + getOpenCodeSlimStartupErrorCode(error) + '\n');
  process.exitCode = 1;
} finally {
  process.stdin.off('end', stop);
  process.off('SIGINT', stop);
  process.off('SIGTERM', stop);
  try { await session?.close(); } catch { process.exitCode = 1; }
}
