import { createHash, randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdir, open, readFile, unlink } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const helperPath = fileURLToPath(new URL('../../scripts/native-scope-writer-lock-windows.ps1', import.meta.url));
const files = ['native-scope-quarantine.jsonl', '.native-scope-quarantine.initialized', '.native-scope-quarantine.lock'];
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const error = (code, message) => Object.assign(new Error(message), { code });
const uuidPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
let identityPromise;

// The protocol keeps the OS FileShare.None lock open while JavaScript validates
// the ledger, persists evidence, and decides whether to adopt the existing file.
// No delete/recreate gap is introduced, including for old wx-only writers.
function helperSession(configuration) {
  if (process.platform !== 'win32') throw error('WRITER_OWNER_UNKNOWN', 'Supported writer-lock reconciliation currently requires Windows OS process/handle evidence');
  const child = spawn('pwsh.exe', ['-NoProfile', '-NonInteractive', '-File', helperPath], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
  const finished = new Promise(resolve => child.on('close', resolve));
  const queue = [];
  let pending, output = '', stderr = '', ended = false, terminalError;
  const settle = () => {
    if (!pending) return;
    if (queue.length) { const { resolve } = pending; pending = null; resolve(queue.shift()); }
    else if (ended) { const { reject } = pending; pending = null; reject(terminalError ?? error('WRITER_OWNER_UNKNOWN', `Writer-lock evidence helper ended without a receipt${stderr ? ': ' + stderr.slice(0, 300) : ''}`)); }
  };
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', chunk => {
    output += chunk;
    if (output.length > 64 * 1024 * 1024) { terminalError = error('WRITER_OWNER_UNKNOWN', 'Writer-lock helper output exceeded its bound'); child.kill(); return; }
    let position;
    while ((position = output.indexOf('\n')) >= 0) {
      const line = output.slice(0, position).trim(); output = output.slice(position + 1);
      if (!line) continue;
      try { queue.push(JSON.parse(line)); } catch { terminalError = error('WRITER_OWNER_UNKNOWN', 'Invalid writer-lock helper receipt'); child.kill(); }
    }
    settle();
  });
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', chunk => { stderr = (stderr + chunk).slice(-2000); });
  child.stdin.on('error', cause => { terminalError ??= error('WRITER_OWNER_UNKNOWN', `Writer-lock helper protocol closed: ${cause.code ?? 'IO_ERROR'}`); });
  child.on('error', cause => { terminalError = error('WRITER_OWNER_UNKNOWN', `Writer-lock helper could not start: ${cause.code ?? cause.message}`); ended = true; settle(); });
  child.on('close', () => { ended = true; settle(); });
  const timer = setTimeout(() => { terminalError = error('WRITER_OWNER_UNKNOWN', 'Writer-lock helper timed out; ownership remains fail-closed'); child.kill(); ended = true; settle(); }, 60000);
  child.on('close', () => clearTimeout(timer));
  const send = value => child.stdin.write(Buffer.from(JSON.stringify(value)).toString('base64') + '\n');
  send(configuration);
  return {
    send,
    async next() {
      const value = queue.length ? queue.shift() : await new Promise((resolve, reject) => { pending = { resolve, reject }; settle(); });
      if (value.phase === 'error') throw error(value.code ?? 'WRITER_OWNER_UNKNOWN', value.message ?? 'Writer-lock evidence unavailable');
      return value;
    },
    async close() { child.stdin.end(); await finished; },
  };
}

async function ownIdentity() {
  identityPromise ??= (async () => {
    if (process.platform !== 'win32') {
      // Portable tests/normal locking retain a start identity. Recovery itself
      // remains unsupported without the Windows exclusive-handle adapter.
      return { pid: process.pid, processStart: `node:${process.pid}:${Date.now() - Math.floor(process.uptime() * 1000)}`, executable: process.execPath };
    }
    const session = helperSession({ action: 'identity', pid: process.pid });
    try {
      const result = await session.next();
      if (result.phase !== 'identity' || result.identity?.pid !== process.pid || !result.identity.processStart || !result.identity.executable) throw error('WRITER_OWNER_UNKNOWN', 'OS process identity could not be established');
      return result.identity;
    } finally { await session.close(); }
  })();
  return identityPromise;
}

export function assessNativeScopeWriterOwner(lockBytes, processes, currentPid) {
  let owner;
  const text = lockBytes.toString('utf8');
  if (text.endsWith('\n') && text.length === 37 && uuidPattern.test(text.slice(0, -1))) owner = { kind: 'legacy_uuid' };
  else {
    let record;
    try { record = JSON.parse(text); } catch { throw error('WRITER_OWNER_UNKNOWN', 'Writer-lock owner record is neither a recognized legacy UUID nor valid owner metadata'); }
    const fields = ['version', 'token', 'pid', 'processStart', 'executable'];
    if (!record || typeof record !== 'object' || Array.isArray(record) || Object.keys(record).length !== fields.length || Object.keys(record).some(key => !fields.includes(key)) || record.version !== 2 || typeof record.token !== 'string' || !uuidPattern.test(record.token) || !Number.isSafeInteger(record.pid) || record.pid < 1 || typeof record.processStart !== 'string' || !record.processStart || typeof record.executable !== 'string' || !record.executable || JSON.stringify(record) + '\n' !== text) throw error('WRITER_OWNER_UNKNOWN', 'Writer-lock owner metadata is incomplete or non-canonical');
    owner = { ...record, kind: 'process_identity' };
  }
  if (!Array.isArray(processes) || !processes.length || processes.some(item => !Number.isSafeInteger(item.pid) || item.pid < 0 || typeof item.processStart !== 'string' || !item.processStart)) throw error('WRITER_OWNER_UNKNOWN', 'Complete OS process enumeration is unavailable');
  if (!processes.some(item => item.pid === currentPid)) throw error('WRITER_OWNER_UNKNOWN', 'Recovery process is missing from the OS process census');
  let ownerStatus = 'legacy_no_owner_record';
  if (owner.kind === 'process_identity') {
    const actual = processes.find(item => item.pid === owner.pid);
    if (!actual) ownerStatus = 'owner_pid_absent';
    else {
      if (!actual.executable) throw error('WRITER_OWNER_UNKNOWN', 'Existing owner PID has no independently observed executable');
      if (actual.processStart === owner.processStart) {
        if (actual.executable.toLowerCase() !== owner.executable.toLowerCase()) throw error('WRITER_OWNER_UNKNOWN', 'Existing owner PID identity is contradictory');
        throw error('WRITER_ACTIVE', 'Recorded ledger writer process is still active');
      }
      ownerStatus = 'owner_pid_reused';
    }
  }
  const candidates = [];
  for (const item of processes) {
    if (item.pid === currentPid) continue;
    const executable = item.executable ?? '';
    const node = /(?:^|[\\/])node(?:\.exe)?$/i.test(executable) || /^node(?:\.exe)?$/i.test(item.name ?? '');
    const commandLine = item.commandLine;
    // The supported writer is src/server.mjs. Dynamic Node entrypoints and
    // explicitly ledger-related wrappers are unclassifiable, so remain closed.
    if (node && (!executable || typeof commandLine !== 'string' || !commandLine.trim())) throw error('WRITER_OWNER_UNKNOWN', 'A Node process has an unreadable executable or command line');
    if (node && (/(?:^|\s)(?:-e|--eval|--input-type)(?:[=\s]|$)/i.test(commandLine) || /(?:src[\\/]server\.mjs|native-scope-(?:quarantine|writer-lock)|reconcile.*(?:ledger|lock))/i.test(commandLine))) candidates.push(item.pid);
  }
  if (candidates.length) throw error('WRITER_ACTIVE', 'Another possible server or ledger-writer process exists');
  return Object.freeze({ ownerKind: owner.kind, ownerStatus, processCount: processes.length, possibleWriterCount: 0 });
}

async function persistEvidence(evidenceDirectory, snapshot, assessment) {
  if (typeof evidenceDirectory !== 'string' || !evidenceDirectory) throw error('INVALID_ARGUMENT', 'Writer-lock recovery requires an evidence directory');
  const root = resolve(evidenceDirectory);
  await mkdir(root, { recursive: true });
  const directory = join(root, `writer-lock-recovery-${new Date().toISOString().replace(/[:.]/g, '-')}-${randomUUID()}`);
  await mkdir(directory);
  const save = async (name, bytes) => {
    const handle = await open(join(directory, name), 'wx', 0o600);
    try { await handle.writeFile(bytes); await handle.sync(); } finally { await handle.close(); }
    if (digest(await readFile(join(directory, name))) !== digest(bytes)) throw error('WRITER_EVIDENCE_FAILED', 'Writer-lock recovery evidence readback failed');
  };
  for (const item of snapshot.files) await save(item.name, Buffer.from(item.bytesBase64, 'base64'));
  const manifest = {
    version: 1, capturedAt: new Date().toISOString(), phase: 'BEFORE_LOCK_ADOPTION', assessment,
    files: snapshot.files.map(({ name, sha256, length }) => ({ name, sha256, length })),
    processes: snapshot.processes.map(({ pid, processStart, executable, name, commandLine }) => ({ pid, processStart, executable, name, commandLineSha256: typeof commandLine === 'string' ? digest(Buffer.from(commandLine)) : null })),
  };
  await save('evidence.json', Buffer.from(JSON.stringify(manifest, null, 2) + '\n'));
  return directory;
}

export async function acquireNativeScopeWriterLock(directory, { recovery = null, validateSnapshot } = {}) {
  const lockPath = resolve(directory, files[2]);
  const identity = await ownIdentity();
  const lockToken = JSON.stringify({ version: 2, token: randomUUID(), ...identity }) + '\n';
  let handle, recoveryEvidence = null;
  try {
    handle = await open(lockPath, 'wx', 0o600);
    await handle.writeFile(lockToken, 'utf8');
    await handle.sync();
  } catch (cause) {
    if (handle) { await handle.close().catch(() => {}); throw cause; }
    if (cause?.code !== 'EEXIST') throw cause;
    if (recovery === null) throw error('WRITER_LOCKED', 'ledger writer lock exists; explicit verified reconciliation is required');
    if (typeof recovery !== 'object' || typeof recovery.evidenceDirectory !== 'string' || !recovery.evidenceDirectory || typeof validateSnapshot !== 'function') throw error('INVALID_ARGUMENT', 'Writer-lock recovery requires durable evidence and a ledger snapshot validator');
    const expectedLockSha256 = digest(await readFile(lockPath));
    const session = helperSession({ action: 'reconcile', directory: resolve(directory), expectedLockSha256 });
    try {
      const snapshot = await session.next();
      if (snapshot.phase !== 'locked' || !Array.isArray(snapshot.files) || snapshot.files.length !== files.length || files.some(name => snapshot.files.filter(item => item.name === name).length !== 1)) throw error('WRITER_OWNER_UNKNOWN', 'Incomplete exclusive snapshot');
      for (const item of snapshot.files) {
        const bytes = Buffer.from(item.bytesBase64, 'base64');
        if (digest(bytes) !== item.sha256 || bytes.length !== item.length) throw error('WRITER_EVIDENCE_FAILED', 'Exclusive snapshot hash mismatch');
      }
      const lockBytes = Buffer.from(snapshot.files.find(item => item.name === files[2]).bytesBase64, 'base64');
      if (digest(lockBytes) !== expectedLockSha256) throw error('WRITER_LOCK_CHANGED', 'Writer lock changed before exclusive inspection');
      const assessment = assessNativeScopeWriterOwner(lockBytes, snapshot.processes, process.pid);
      await validateSnapshot(Object.fromEntries(snapshot.files.map(item => [item.name, Buffer.from(item.bytesBase64, 'base64')])));
      recoveryEvidence = await persistEvidence(recovery.evidenceDirectory, snapshot, assessment);
      session.send({ action: 'adopt', lockTokenBase64: Buffer.from(lockToken).toString('base64') });
      const result = await session.next();
      if (result.phase !== 'adopted' || result.lockSha256 !== digest(Buffer.from(lockToken)) || result.ledgerAndMarkerUnchanged !== true) throw error('WRITER_RECOVERY_UNKNOWN', 'Writer-lock adoption was not independently acknowledged; do not retry blindly');
    } finally { await session.close(); }
    handle = await open(lockPath, 'r+');
    if (await readFile(lockPath, 'utf8') !== lockToken) { await handle.close(); throw error('WRITER_LOCK_CHANGED', 'Adopted writer lock changed'); }
  }
  let released = false;
  return {
    recoveryEvidence,
    async release() {
      if (released) return;
      released = true;
      await handle.close().catch(() => {});
      try { if (await readFile(lockPath, 'utf8') === lockToken) await unlink(lockPath); } catch { /* fail closed on uncertain cleanup */ }
    },
  };
}
