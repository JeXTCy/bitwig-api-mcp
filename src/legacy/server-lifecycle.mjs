import net from 'node:net';
import { createHash, randomUUID } from 'node:crypto';
import { resolve, join } from 'node:path';

// Local OS IPC only. This is deliberately separate from HTTP/MCP and can
// only drain this exact process; it cannot dispatch native commands or kill.
export function lifecycleEndpoint(root) {
  const canonicalRoot = process.platform === 'win32' ? resolve(root).toLowerCase() : resolve(root);
  const key = createHash('sha256').update(canonicalRoot).digest('hex').slice(0, 32);
  return process.platform === 'win32' ? `\\\\.\\pipe\\bitwig-full192-${key}` : join(resolve(root), 'logs', `.full192-${key}.sock`);
}

export async function lifecycleRequest(root, request, timeoutMs = 5000) {
  return new Promise((resolveResult, reject) => {
    const socket = net.createConnection(lifecycleEndpoint(root));
    let buffer = '';
    const timer = setTimeout(() => socket.destroy(new Error('LIFECYCLE_TIMEOUT_NO_FORCE_KILL')), timeoutMs);
    socket.setEncoding('utf8');
    socket.once('connect', () => socket.write(JSON.stringify(request) + '\n'));
    socket.on('data', chunk => {
      buffer += chunk;
      if (buffer.length > 8192) { socket.destroy(new Error('LIFECYCLE_RESPONSE_TOO_LARGE')); return; }
      if (!buffer.includes('\n')) return;
      try { resolveResult(JSON.parse(buffer.slice(0, buffer.indexOf('\n')))); }
      catch (error) { reject(error); }
      socket.destroy();
    });
    socket.once('error', reject);
    socket.once('close', () => { clearTimeout(timer); if (!buffer.includes('\n')) reject(new Error('LIFECYCLE_CLOSED_WITHOUT_RECEIPT')); });
  });
}

export async function stopLifecycle(root, timeoutMs = 60000) {
  const owner = await lifecycleRequest(root, { action: 'status' });
  if (owner.state !== 'RUNNING' || !Number.isSafeInteger(owner.pid) || typeof owner.instanceId !== 'string') throw new Error('LIFECYCLE_OWNER_UNVERIFIED');
  const receipt = await lifecycleRequest(root, { action: 'stop', expectedPid: owner.pid, expectedInstanceId: owner.instanceId, expectedBuildId: owner.buildId }, timeoutMs);
  if (receipt.state !== 'STOPPED' || receipt.pid !== owner.pid || receipt.instanceId !== owner.instanceId) throw new Error('LIFECYCLE_STOP_UNVERIFIED');
  // A receipt is flushed before the control socket closes. Wait for the OS
  // endpoint to disappear so an immediate restart cannot race its owner.
  const deadline = Date.now() + 5000;
  while (true) {
    try { await lifecycleRequest(root, { action: 'status' }, 1000); }
    catch (error) {
      if (['ENOENT', 'ECONNREFUSED'].includes(error.code)) break;
      // The STOPPED receipt above already proves that the runtime drained.
      // Windows may still accept one final pipe connection and then close it
      // during teardown. These are read-only endpoint probes, never a retry
      // of the stop command. Require actual disappearance before restarting.
      if (!['EPIPE', 'ECONNRESET'].includes(error.code) && error.message !== 'LIFECYCLE_CLOSED_WITHOUT_RECEIPT') throw error;
    }
    if (Date.now() >= deadline) throw new Error('LIFECYCLE_ENDPOINT_STILL_PRESENT');
    await new Promise(resolveWait => setTimeout(resolveWait, 25));
  }
  return receipt;
}

export async function startLifecycleControl({ root, buildId, closeRuntime, onStopped = () => process.exit(0) }) {
  if (typeof buildId !== 'string' || !buildId || typeof closeRuntime !== 'function') throw new Error('LIFECYCLE_INVALID_CONFIGURATION');
  const owner = Object.freeze({ pid: process.pid, instanceId: randomUUID(), buildId, startedAt: new Date().toISOString() });
  let stopping = false;
  const sockets = new Set();
  const server = net.createServer(socket => {
    sockets.add(socket);
    socket.once('close', () => sockets.delete(socket));
    socket.on('error', () => {});
    socket.setTimeout(60000, () => socket.destroy());
    socket.setEncoding('utf8');
    let buffer = '', handled = false;
    const reply = result => socket.end(JSON.stringify(result) + '\n');
    socket.on('data', async chunk => {
      if (handled) return;
      buffer += chunk;
      if (buffer.length > 8192) { handled = true; reply({ state: 'REJECTED' }); return; }
      if (!buffer.includes('\n')) return;
      handled = true;
      let request;
      try { request = JSON.parse(buffer.slice(0, buffer.indexOf('\n'))); }
      catch { reply({ state: 'REJECTED' }); return; }
      if (request?.action === 'status') { reply({ ...owner, state: stopping ? 'STOPPING' : 'RUNNING' }); return; }
      if (stopping || request?.action !== 'stop' || request.expectedPid !== owner.pid || request.expectedInstanceId !== owner.instanceId || request.expectedBuildId !== owner.buildId) {
        reply({ state: 'REJECTED', code: 'LIFECYCLE_OWNER_MISMATCH' }); return;
      }
      stopping = true;
      try { await closeRuntime(); }
      catch { reply({ ...owner, state: 'STOP_FAILED', code: 'RUNTIME_CLOSE_FAILED' }); return; }
      socket.end(JSON.stringify({ ...owner, state: 'STOPPED' }) + '\n', async () => {
        socket.destroy();
        await close();
        onStopped();
      });
    });
  });
  await new Promise((resolveReady, reject) => {
    server.once('error', reject);
    server.listen(lifecycleEndpoint(root), resolveReady);
  });
  let closing;
  function close() {
    return closing ??= new Promise((resolveClosed, reject) => {
      server.close(error => error ? reject(error) : resolveClosed());
      for (const socket of sockets) socket.destroy();
    });
  }
  return { owner, close };
}
