import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { lifecycleRequest, stopLifecycle } from '../src/legacy/server-lifecycle.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const action = process.argv[2];
if (!['status', 'stop', 'restart'].includes(action)) throw new Error('Usage: node scripts/server-control.mjs status|stop|restart');
try {
  const receipt = action === 'status' ? await lifecycleRequest(root, { action: 'status' }) : await stopLifecycle(root);
  console.log(JSON.stringify(receipt));
  if (action === 'restart') {
    // Keep the documented npm start entrypoint, in the foreground. No forced
    // termination, alternative ledger, hidden restart, or native action.
    const child = process.platform === 'win32'
      ? spawn(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', 'npm.cmd start'], { cwd: root, stdio: 'inherit' })
      : spawn('npm', ['start'], { cwd: root, stdio: 'inherit' });
    child.once('error', error => { console.error(error.message); process.exitCode = 1; });
    child.once('exit', code => { process.exitCode = code ?? 1; });
  }
} catch (error) {
  console.error(JSON.stringify({ state: 'CONTROL_FAILED', code: error.code ?? error.message, forceKillAttempted: false }));
  process.exitCode = 1;
}
