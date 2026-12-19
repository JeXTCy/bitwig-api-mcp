// Offline plan/handler-route audit only. Not a native collector or authorization.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { withOfflineHostImportGuards } from './check-controlled-host-entry-20261019.mjs';
const root = fileURLToPath(new URL('../', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = bytes => JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/, ''));
export const g0ReadPaths = Object.freeze([
  'project.getRootTrackGroup.exists', 'application.projectName', 'project.getRootTrackGroup.channelId',
  'transport.isPlaying', 'transport.isArrangerRecordEnabled',
  'transport.isArrangerAutomationWriteEnabled', 'transport.isClipLauncherAutomationWriteEnabled',
  'cursorTrack.exists', 'cursorTrack.channelId', 'cursorTrack.mute', 'cursorTrack.arm'
]);
export function controlledG0Requests() {
  const pass = () => g0ReadPaths.map(path => ({ name: 'bitwig_api_read', arguments: { path, mode: 'normalized' } }));
  return [...pass(),
    { name: 'bitwig_get_capabilities', arguments: { area: 'Transport', offset: 0, limit: 8, bindings: { prefix: 'transport', offset: 0, limit: 2 } } },
    { name: 'bitwig_get_track_bank_window', arguments: { scope: 'tracks', includeItems: true, profile: 'track', rowFreshness: 'stableGetters' } },
    { name: 'bitwig_list_actions', arguments: {} }, ...pass()];
}
export function validateControlledG0Plan(plan) {
  const p0 = plan?.priorities?.find(p => p.id === 'P0');
  assert.equal(p0?.group, 'G0', 'G0_GROUP_REQUIRED');
  assert.deepEqual(p0.tools, ['bitwig_get_capabilities', 'bitwig_api_read', 'bitwig_get_track_bank_window', 'bitwig_list_actions'], 'G0_NO_PAGING_TOOL_SET_REQUIRED');
  assert.deepEqual(p0.readOnlyPreparation?.requests, controlledG0Requests(), 'G0_EXACT_READ_SCHEDULE_REQUIRED');
  assert.equal(p0.readOnlyPreparation.maximumTopLevelToolRequests, 25, 'G0_FIXED_REQUEST_BOUND_REQUIRED');
  assert.equal(p0.readOnlyPreparation.nativeCollectorImplemented, false, 'G0_PLAN_IS_NOT_A_COLLECTOR');
  assert.equal(p0.readOnlyPreparation.completeTrackInventoryClaimed, false, 'G0_WINDOW_NOT_FULL_INVENTORY');
  assert.equal(p0.readOnlyPreparation.currentNativeG0Passed, false, 'G0_PREPARATION_NOT_LIVE_EVIDENCE');
  return p0.readOnlyPreparation.requests;
}
export async function checkControlledG0Plan() {
  const plan = json(await readFile(resolve(root, 'docs/MUSIC_MVP_NATIVE_ACCEPTANCE_PLAN_20261018.json')));
  const requests = validateControlledG0Plan(plan);
  const proofBytes = await readFile(resolve(root, 'docs/SCOPE_TERMINAL_FINAL_OFFLINE_VERIFIED_20261019.json'));
  assert.equal(sha(proofBytes), 'f39289b6e5ea39ab24edc60e1fb0bc6850df0e9a10cb22870f9b8af2cc393d3a');
  const proof = json(proofBytes);
  for (const file of proof.sourceTree) assert.equal(sha(await readFile(resolve(root, 'release-candidates/note-preflight-evidence-20261010', file.path))), file.sha256, file.path);
  const { value: routes, attempts } = await withOfflineHostImportGuards(async () => {
    const { definitions } = await import(pathToFileURL(resolve(root, 'release-candidates/note-preflight-evidence-20261010/src/server.mjs')));
    const commands = [];
    // Failed fixture response deliberately cannot prove any target state.
    const service = { bridge: { connected: true }, async call(command) {
      assert.ok(['read', 'capabilities', 'trackBankWindow', 'actions'].includes(command.op), 'G0_MUTATING_OR_UNKNOWN_OPERATION');
      if (command.op === 'trackBankWindow') assert.equal(command.action, 'state');
      commands.push(structuredClone(command));
      return { success: false, verified: false, executed: false, executionUnknown: false, error: { code: 'OFFLINE_FIXTURE_NOT_A_NATIVE_RESULT' } };
    }};
    for (const request of requests) {
      const tool = definitions.find(d => d.name === request.name);
      assert.ok(tool && tool.readOnly === true, 'G0_READ_TOOL_REQUIRED');
      await tool.handler(service, structuredClone(request.arguments));
    }
    assert.equal(commands.length, 25);
    assert.equal(commands.filter(c => c.op === 'read').length, 22);
    assert.deepEqual(commands.find(c => c.op === 'trackBankWindow'), { op: 'trackBankWindow', action: 'state', scope: 'tracks', includeItems: true, profile: 'track', rowFreshness: 'stableGetters' });
    return commands;
  });
  const cases = [];
  for (const [name, mutate] of [
    ['paged list substitution', p => { p.priorities[0].tools[2] = 'bitwig_list_tracks'; }],
    ['scroll injected into window arguments', p => { p.priorities[0].readOnlyPreparation.requests[12].arguments.targetOffset = 16; }],
    ['clip binding substituted', p => { p.priorities[0].readOnlyPreparation.requests[0].name = 'bitwig_bind_note_clip'; }],
    ['second read pass missing', p => { p.priorities[0].readOnlyPreparation.requests.pop(); }],
    ['current G0 falsely passed', p => { p.priorities[0].readOnlyPreparation.currentNativeG0Passed = true; }],
    ['window falsely complete', p => { p.priorities[0].readOnlyPreparation.completeTrackInventoryClaimed = true; }],
    ['request bound expanded', p => { p.priorities[0].readOnlyPreparation.maximumTopLevelToolRequests = 26; }]
  ]) {
    const altered = structuredClone(plan); mutate(altered);
    assert.throws(() => validateControlledG0Plan(altered));
    cases.push({ name, status: 'PASS_REJECTED_OFFLINE' });
  }
  return { timestamp: new Date().toISOString(), status: 'CONTROLLED_G0_OFFLINE_PLAN_AND_HANDLER_ROUTES_VERIFIED',
    plannedRequests: requests.length, actualHandlersInvokedWithFixture: requests.length, fixtureBridgeCommands: routes.length,
    fixtureCommands: routes, rejectedPlanMutationCases: cases, rejectedPlanMutationPass: cases.length,
    currentProductFilesHashVerified: proof.sourceTree.length, guardedEffectAttempts: attempts,
    requestsDispatchedToBitwig: 0, nativeCollectorImplemented: false, humanReadinessGrantedByThisAudit: false,
    nativeG0Passed: false, nativeCalls: 0, hostStarts: 0, completeTrackInventoryVerified: false,
    applicationActionsInvoked: 0, selectionOrPagingCommands: 0, productSourceChanged: false, fullGoalComplete: false };
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  assert.equal(process.argv.length, 2);
  console.log(JSON.stringify(await checkControlledG0Plan()));
}
