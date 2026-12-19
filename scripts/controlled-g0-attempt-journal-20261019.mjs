// File-only journal primitive; caller owns consent and the reviewed directory.
import { open, readFile, lstat, realpath } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { resolve, join, isAbsolute, parse } from 'node:path';
import { controlledBuildId } from './controlled-host-scope-20261019.mjs';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const maximumBytes = 64 * 1024 * 1024;
const types = new Set(['request_reserved', 'response_checked', 'sample_accepted', 'held', 'completed']);
async function pathInDirectory(directory) {
  if (typeof directory !== 'string' || !isAbsolute(directory) || /^[/\\]{2}/.test(directory) || directory.includes('\0')) throw Error('G0_JOURNAL_DIRECTORY_INVALID');
  const base = resolve(directory);
  if (base.slice(parse(base).root.length).includes(':')) throw Error('G0_JOURNAL_DIRECTORY_INVALID');
  const s = await lstat(base);
  if (!s.isDirectory() || s.isSymbolicLink() || (await realpath(base)).toLowerCase() !== base.toLowerCase()) throw Error('G0_JOURNAL_DIRECTORY_INVALID');
  return join(base, 'controlled-g0-attempt.jsonl');
}
export async function createControlledG0Journal(directory, metadata) {
  if (metadata?.buildId !== controlledBuildId || typeof metadata.projectName !== 'string' || !/^MCP TEST [^\r\n]{1,200}$/.test(metadata.projectName) ||
      !digest(metadata.planObjectSha256) || !digest(metadata.preparedFileSha256)) throw Error('G0_JOURNAL_METADATA_INVALID');
  const path = await pathInDirectory(directory);
  const file = await open(path, 'ax'); // Existing attempt is never overwritten.
  let index = 0, chain = '0'.repeat(64), bytes = 0, failed = false, closing = false;
  let queue = Promise.resolve();
  async function append(record) {
    const base = { index, previousSha256: chain, record }, recordSha256 = sha(JSON.stringify(base));
    const line = JSON.stringify({ ...base, recordSha256 }) + '\n';
    if (Buffer.byteLength(line) > 8 * 1024 * 1024 || bytes + Buffer.byteLength(line) > maximumBytes) throw Error('G0_JOURNAL_SIZE_LIMIT');
    await file.appendFile(line, 'utf8');
    await file.sync(); // Durable before the collector may enter the next phase.
    bytes += Buffer.byteLength(line); chain = recordSha256; index++;
  }
  const attemptId = randomUUID();
  try {
    await append({ type: 'attempt_reserved', formatVersion: 1, attemptId,
      metadata: { buildId: metadata.buildId, projectName: metadata.projectName, planObjectSha256: metadata.planObjectSha256, preparedFileSha256: metadata.preparedFileSha256 },
      nativeG0Passed: false, writeAuthorizationGranted: false });
  } catch { await file.close(); throw Error('G0_JOURNAL_RESERVATION_FAILED'); }
  return {
    path, attemptId,
    record(record) {
      if (closing || failed) return Promise.reject(Error('G0_JOURNAL_HELD_OR_CLOSED'));
      if (!record || !types.has(record.type)) { failed = true; return Promise.reject(Error('G0_JOURNAL_RECORD_INVALID')); }
      let snapshot;
      try { snapshot = structuredClone(record); } catch { failed = true; return Promise.reject(Error('G0_JOURNAL_RECORD_INVALID')); }
      queue = queue.then(async () => { try { await append(snapshot); } catch { failed = true; throw Error('G0_JOURNAL_WRITE_FAILED'); } });
      return queue;
    },
    async close() { if (closing) return; closing = true; try { await queue; } finally { await file.close(); } }
  };
}
export async function readControlledG0Journal(directory) {
  const path = await pathInDirectory(directory), s = await lstat(path);
  if (!s.isFile() || s.isSymbolicLink() || s.size > maximumBytes || (await realpath(path)).toLowerCase() !== resolve(path).toLowerCase()) throw Error('G0_JOURNAL_FILE_INVALID');
  const bytes = await readFile(path, 'utf8');
  if (!bytes.endsWith('\n')) throw Error('G0_JOURNAL_TRUNCATED');
  const rows = bytes.slice(0, -1).split('\n');
  let chain = '0'.repeat(64); const records = [];
  for (let index = 0; index < rows.length; index++) {
    const r = JSON.parse(rows[index]), base = { index: r.index, previousSha256: r.previousSha256, record: r.record };
    if (r.index !== index || r.previousSha256 !== chain || !digest(r.recordSha256) || r.recordSha256 !== sha(JSON.stringify(base))) throw Error('G0_JOURNAL_CHAIN_INVALID');
    if (index === 0 ? r.record?.type !== 'attempt_reserved' || r.record.formatVersion !== 1 : !types.has(r.record?.type)) throw Error('G0_JOURNAL_RECORD_INVALID');
    records.push(r.record); chain = r.recordSha256;
  }
  return { path, header: records[0], records: records.slice(1), lastSha256: chain };
}
