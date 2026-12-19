import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import test from 'node:test';
import { createOpenCodeSlimDurableJournal, verifyOpenCodeSlimJournal } from '../src/opencode-slim-durable-journal.mjs';

async function freshDirectory(t) {
  const parent = await realpath(tmpdir());
  const directory = await mkdtemp(join(parent, 'opencode-slim-journal-'));
  t.after(async () => {
    assert.equal(dirname(resolve(directory)), parent);
    assert.ok(basename(directory).startsWith('opencode-slim-journal-'));
    assert.equal(await realpath(directory), resolve(directory));
    await rm(directory, { recursive: true });
  });
  return directory;
}

test('new session journal fsyncs a hash chain and stores no routed arguments', async t => {
  const directory = await freshDirectory(t);
  const path = join(directory, 'session-audit.jsonl');
  const journal = await createOpenCodeSlimDurableJournal({ path });
  const callId = randomUUID();
  const digest = 'a'.repeat(64);

  const results = await Promise.all([
    journal.record({ type: 'router_reserved', callId, tool: 'bitwig_get_metronome_settings', requestSha256: digest, scopeSha256: digest }),
    journal.record({ type: 'router_returned_verified', callId, tool: 'bitwig_get_metronome_settings', resultSha256: digest, scopeSha256: digest })
  ]);
  assert.deepEqual(results, [true, true]);
  await journal.close();
  assert.equal(await journal.record({ type: 'router_reserved', callId, tool: 'bitwig_get_metronome_settings', requestSha256: digest, scopeSha256: digest }), false);

  const contents = await readFile(path, 'utf8');
  assert.doesNotMatch(contents, /arguments|secret|prompt/i);
  const checked = await verifyOpenCodeSlimJournal(path);
  assert.equal(checked.entries, 2);
  assert.match(checked.finalHash, /^[a-f0-9]{64}$/);
  assert.equal(checked.chainValid, true);
});

test('existing journal paths are rejected without changing the historical file', async t => {
  const directory = await freshDirectory(t);
  const path = join(directory, 'held-session.jsonl');
  const original = Buffer.from('{"historical":"unknown"}\n');
  await writeFile(path, original, { flag: 'wx' });
  await assert.rejects(createOpenCodeSlimDurableJournal({ path }), error => error.code === 'EEXIST');
  assert.deepEqual(await readFile(path), original);
});

test('unknown event fields poison the new journal before any record is accepted', async t => {
  const directory = await freshDirectory(t);
  const path = join(directory, 'invalid-session.jsonl');
  const journal = await createOpenCodeSlimDurableJournal({ path });
  const ok = await journal.record({
    type: 'router_reserved',
    callId: randomUUID(),
    tool: 'bitwig_get_metronome_settings',
    requestSha256: 'b'.repeat(64),
    scopeSha256: 'c'.repeat(64),
    arguments: { secret: 'must-not-be-journaled' }
  });
  assert.equal(ok, false);
  assert.equal(journal.status().failed, true);
  await journal.close();
  assert.equal((await readFile(path)).length, 0);
});

test('unconfirmed routed calls durably retain only safe failure metadata and accept legacy entries', async t => {
  const directory = await freshDirectory(t);
  const path = join(directory, 'unconfirmed-session.jsonl');
  const journal = await createOpenCodeSlimDurableJournal({ path });
  const callId = randomUUID();
  const digest = 'd'.repeat(64);
  assert.equal(await journal.record({ type: 'router_reserved', callId, tool: 'bitwig_list_tracks', requestSha256: digest, scopeSha256: digest }), true);
  assert.equal(await journal.record({ type: 'router_returned_unconfirmed', callId, tool: 'bitwig_list_tracks', requestSha256: digest }), true);
  assert.equal(await journal.record({ type: 'router_reserved', callId: randomUUID(), tool: 'bitwig_list_tracks', requestSha256: digest, scopeSha256: digest }), true);
  assert.equal(await journal.record({
    type: 'router_returned_unconfirmed',
    callId: randomUUID(),
    tool: 'bitwig_list_tracks',
    requestSha256: digest,
    failureClass: 'MCP_ERROR',
    failureCode: -32603
  }), true);
  await journal.close();

  const contents = await readFile(path, 'utf8');
  assert.doesNotMatch(contents, /raw error|secret|arguments|prompt/i);
  const checked = await verifyOpenCodeSlimJournal(path);
  assert.equal(checked.entries, 4);
  assert.equal(checked.chainValid, true);
});

test('backend receipt events hash-chain only approved receipt fields and reject nested payloads', async t => {
  const directory = await freshDirectory(t);
  const path = join(directory, 'backend-receipt-session.jsonl');
  const journal = await createOpenCodeSlimDurableJournal({ path });
  const callId = randomUUID();
  const digest = 'a'.repeat(64);
  assert.equal(await journal.record({
    type: 'router_reserved', callId, tool: 'bitwig_set_notes', requestSha256: digest, scopeSha256: digest
  }), true);
  assert.equal(await journal.record({
    type: 'router_backend_receipt_received',
    callId,
    tool: 'bitwig_set_notes',
    requestSha256: digest,
    resultSha256: digest,
    receipt: {
      isError: false,
      structuredContentPresent: true,
      flags: { success: false, verified: false, executed: null, executionUnknown: true, noAutomaticRetry: true },
      nativeCallEvidence: { available: true, entered: 1, returned: 1, effectsTruncated: true, untrackedMutationPossible: false },
      failureCode: 'NATIVE_EFFECTS_TRUNCATED'
    }
  }), true);
  await journal.close();

  const contents = await readFile(path, 'utf8');
  assert.match(contents, /router_backend_receipt_received/);
  assert.doesNotMatch(contents, /raw tool result|private effect payload|note payload|pitch|velocity|duration|effect list/i);
  const checked = await verifyOpenCodeSlimJournal(path);
  assert.equal(checked.entries, 2);
  assert.equal(checked.chainValid, true);

  const invalidPath = join(directory, 'invalid-backend-receipt-session.jsonl');
  const invalidJournal = await createOpenCodeSlimDurableJournal({ path: invalidPath });
  const rejected = await invalidJournal.record({
    type: 'router_backend_receipt_received',
    callId: randomUUID(),
    tool: 'bitwig_set_notes',
    requestSha256: digest,
    resultSha256: digest,
    receipt: { isError: false, structuredContentPresent: true, flags: {}, privatePayload: 'must not be persisted' }
  });
  assert.equal(rejected, false);
  assert.equal(invalidJournal.status().failed, true);
  await invalidJournal.close();
  assert.equal((await readFile(invalidPath)).length, 0);
});

test('pre-dispatch create-track rejections are hash-chained with only their fixed guard code', async t => {
  const directory = await freshDirectory(t);
  const path = join(directory, 'pre-dispatch-session.jsonl');
  const journal = await createOpenCodeSlimDurableJournal({ path });
  const callId = randomUUID();
  const digest = 'e'.repeat(64);
  assert.equal(await journal.record({
    type: 'router_reserved',
    callId,
    tool: 'bitwig_create_track',
    requestSha256: digest,
    scopeSha256: digest
  }), true);
  assert.equal(await journal.record({
    type: 'router_pre_dispatch_rejected',
    callId,
    tool: 'bitwig_create_track',
    requestSha256: digest,
    resultSha256: digest,
    scopeSha256: digest,
    failureCode: 'ARMED_TRACK_PROTECTED'
  }), true);
  await journal.close();
  const contents = await readFile(path, 'utf8');
  assert.doesNotMatch(contents, /message|arguments|prompt/i);
  const checked = await verifyOpenCodeSlimJournal(path);
  assert.equal(checked.entries, 2);
  assert.equal(checked.chainValid, true);
});

test('target-state verification events preserve execution uncertainty without storing note data', async t => {
  const directory = await freshDirectory(t);
  const path = join(directory, 'target-state-session.jsonl');
  const journal = await createOpenCodeSlimDurableJournal({ path });
  const callId = randomUUID();
  const digest = 'f'.repeat(64);
  assert.equal(await journal.record({
    type: 'router_reserved', callId, tool: 'bitwig_set_notes', requestSha256: digest, scopeSha256: digest
  }), true);
  assert.equal(await journal.record({
    type: 'router_target_state_verified',
    callId,
    tool: 'bitwig_set_notes',
    requestSha256: digest,
    resultSha256: digest,
    scopeSha256: digest,
    verificationCode: 'NOTE_TARGET_STATE_TRANSITION_MATCHED',
    executionUnknown: true
  }), true);
  await journal.close();
  const contents = await readFile(path, 'utf8');
  assert.doesNotMatch(contents, /pitch|velocity|duration|arguments|prompt/i);
  assert.match(contents, /"executionUnknown":true/);
  const checked = await verifyOpenCodeSlimJournal(path);
  assert.equal(checked.entries, 2);
  assert.equal(checked.chainValid, true);
});
