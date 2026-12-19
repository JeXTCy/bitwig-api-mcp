// Controlled source-level reproduction. All project/track state below is synthetic.
import assert from 'node:assert/strict';
import { access, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { executeBatch } from '../release-candidates/note-preflight-evidence-20261010/src/batch.mjs';
import { definitions } from '../release-candidates/note-preflight-evidence-20261010/src/server.mjs';
import { DomainError } from '../release-candidates/note-preflight-evidence-20261010/src/core.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = resolve(root, 'docs/DEVICE_INSERTION_SCOPE_HANDOFF_BASELINE_20261018.json');
await access(output).then(() => { throw Error('EVIDENCE_ALREADY_EXISTS'); }, error => {
  if (error.code !== 'ENOENT') throw error;
});
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const proof = JSON.parse(await readFile(resolve(root, 'docs/CONTROLLER_SCRIPT_ONLY_FINAL_OFFLINE_VERIFIED_20261018.json'), 'utf8'));
const relevant = proof.sourceTree.filter(file => /[\\/](?:batch|inventory-scope|device-insertion|server)\.mjs$/.test(file.path));
assert.equal(relevant.length, 4);
for (const file of relevant) assert.equal(hash(await readFile(file.path)), file.sha256);

const expectedScope = { project: 'SYNTHETIC_DUPLICATE_NAME', projectRootId: 'OWN_ROOT',
  buildId: 'a'.repeat(64), extensionInstanceId: '10000000-0000-4000-8000-000000000001' };
const args = { expectedScope, confirm: true, dryRun: false, steps: [{ id: 'insert', tool: 'bitwig_insert_device',
  arguments: { track: { id: 'SHARED_SYNTHETIC_TRACK_ID' }, source: { kind: 'bitwig', id: '10000000-0000-4000-8000-000000000002' },
    expectedDeviceName: 'Expected synthetic device', confirm: true } }] };

function fixture({ initiallyOther = false, switchAfterRead = 0 } = {}) {
  const state = { root: initiallyOther ? 'OTHER_ROOT' : 'OWN_ROOT', reads: 0, events: [],
    chains: { OWN_ROOT: [], OTHER_ROOT: [] } };
  const service = {
    bridge: { connected: true, compatible: true, state: { buildId: expectedScope.buildId, extensionInstanceId: expectedScope.extensionInstanceId } },
    async read(path) {
      const value = path === 'project.getRootTrackGroup.channelId' ? state.root : path.endsWith('.exists') ? true : expectedScope.project;
      state.reads++;
      if (state.reads === switchAfterRead) {
        assert.equal(path, 'project.getRootTrackGroup.channelId');
        state.root = 'OTHER_ROOT';
        state.events.push({ type: 'synthetic_project_switch_after_returned_read', afterRead: state.reads });
      }
      return { success: true, verified: true, executed: true, executionUnknown: false, value, observedRevision: 1 };
    },
    async focusTrack() {
      state.events.push({ type: 'synthetic_focus', root: state.root });
      return { id: 'SHARED_SYNTHETIC_TRACK_ID', name: 'Synthetic track' };
    },
    async listDevices() { return { count: state.chains[state.root].length, devices: structuredClone(state.chains[state.root]) }; },
    async call(command) {
      if (command.op === 'inspect') return { success: true, verified: true, executed: false, data: { context: state.root } };
      assert.equal(command.op, 'invoke');
      assert.equal(command.method, 'insertBitwigDevice');
      // The simulated native target really enforces the project's supplied guard.
      const rootGuard = command.preconditions.find(condition => condition.path === 'project.getRootTrackGroup.channelId');
      if (rootGuard.value !== state.root || command.context !== state.root) throw new DomainError('STALE_TARGET', 'Synthetic native root guard rejected');
      state.events.push({ type: 'synthetic_insertion', root: state.root, suppliedRootGuard: rootGuard.value });
      state.chains[state.root].push({ id: 'SYNTHETIC_NEW_DEVICE', name: args.steps[0].arguments.expectedDeviceName, type: 'Instrument' });
      return { success: true, verified: false, executed: true, executionUnknown: false, state: 'COMMAND_EXECUTED' };
    }
  };
  return { state, service };
}

const cases = [];
for (const [name, options] of [
  ['stable_owned_scope', {}], ['wrong_scope_before_batch', { initiallyOther: true }],
  ['scope_switch_between_batch_guard_and_insertion_anchor', { switchAfterRead: 8 }]
]) {
  const f = fixture(options);
  const result = await executeBatch(f.service, args, definitions);
  const inserts = f.state.events.filter(event => event.type === 'synthetic_insertion');
  if (name === 'stable_owned_scope') { assert.equal(result.success, true); assert.equal(inserts.length, 1); assert.equal(inserts[0].root, 'OWN_ROOT'); }
  if (name === 'wrong_scope_before_batch') { assert.equal(result.success, false); assert.equal(inserts.length, 0); assert.equal(f.state.events.length, 0); }
  if (name.startsWith('scope_switch')) {
    assert.equal(result.success, false);
    assert.equal(result.error.code, 'STALE_TARGET');
    assert.equal(inserts.length, 1);
    assert.equal(inserts[0].root, 'OTHER_ROOT');
    assert.equal(inserts[0].suppliedRootGuard, 'OTHER_ROOT');
    assert.equal(result.receipts[0].result.verified, true);
  }
  cases.push({ name, events: f.state.events, result, onlySyntheticStateChanged: true });
}
const report = { timestamp: new Date().toISOString(), status: 'SOURCE_SCOPE_HANDOFF_GAP_REPRODUCED_OFFLINE',
  sourceCandidateBuildId: proof.candidateBuildId, sourceFiles: relevant, cases,
  conclusion: 'A child insertion can adopt the switched root after the parent batch check; its native guard then protects that new root, and the parent detects the mismatch only after the simulated insertion.',
  limitation: 'Real batch/insertion functions and actual exported tool definition; synthetic service/navigation/native target. No native Bitwig reproduction or personal-project mutation.',
  syntheticCases: 3, syntheticWrongRootInsertions: 1, nativeCalls: 0, hostStarts: 0,
  productSourceChanged: false, causeOfHistoricalDurationNeighborBugProven: false, fullGoalComplete: false };
await writeFile(output, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
console.log(JSON.stringify({ status: report.status, syntheticCases: 3, syntheticWrongRootInsertions: 1, nativeCalls: 0, output }));
