import test from 'node:test';import assert from 'node:assert/strict';
import {withOfflineHostImportGuards} from '../scripts/check-controlled-host-entry-20261019.mjs';
import {checkPreviousHostAbsence} from '../drafts/polysynth-insert-review-20261020/execution/readiness-v2.mjs';
import {checkV2Approval} from '../drafts/polysynth-insert-review-20261020/execution/files-v2.mjs';
const prior={pid:73088,processStartedAt:'2026-10-20T19:59:31.0404040Z'},hash='a'.repeat(64);
const absent=()=>({source:'AGENT_PROCESS_OBSERVATION',previousHostObservedAbsent:true,normalClosureConfirmed:false,terminationCause:'UNKNOWN',hostPid:prior.pid,processStartedAt:prior.processStartedAt,bitwigStopped:false,originalJournalPreserved:true,originalJournalSha256:hash});
test('new v2 actual entry refuses missing distinct consent before effects',async()=>{const r=await withOfflineHostImportGuards(async()=>{const {runNativeInsert}=await import('../drafts/polysynth-insert-review-20261020/execution/run-native-v2.mjs');await assert.rejects(runNativeInsert('0'.repeat(64)),/FRESH_POLYSYNTH_DECISION_REQUIRED/);});assert.deepEqual(r.attempts,[]);});
test('passive prior-host absence remains explicit unknown exit rather than claimed closure',()=>assert.equal(checkPreviousHostAbsence(absent(),prior,hash),true));
test('fabricated normal closure and changed process or journal evidence are rejected',()=>{for(const change of[r=>r.normalClosureConfirmed=true,r=>r.terminationCause='NORMAL_EXIT',r=>r.hostPid++,r=>r.processStartedAt='other',r=>r.originalJournalSha256='b'.repeat(64),r=>r.previousHostObservedAbsent=false]){const r=absent();change(r);assert.throws(()=>checkPreviousHostAbsence(r,prior,hash));}});
test('v2 adds explicit acknowledgement to original exact single-insert approval',()=>{
 const binding={harnessManifestSha256:'a'.repeat(64),reviewPlanSha256:'b'.repeat(64),nodeManifestSha256:'c'.repeat(64)};
 const permissions=Object.fromEntries(['stopPreviousOwnHost','preserveOwnCreateTest','startNewReadOnlyHost','freshOwnTestAndG0','allowOnePolysynthInsert','allowOneGuardedTargetFocus'].map(k=>[k,true]));for(const k of ['installExtension','restartBitwig','reuseHeldScope','createTrack','deleteOrCleanup'])permissions[k]=false;
 const c={review:{timestamp:new Date(Date.now()-1000).toISOString(),nativeActionsAllowed:false,approvalGranted:false},bindings:binding,approval:{source:'DIRECT_HUMAN_MESSAGE_CURRENT_CHAT',approved:true,decision:'DIRECT_USER_APPROVED_ONE_NEW_POLYSYNTH_INSERT_20261020',issuedAt:new Date().toISOString(),...binding,nativeBuildId:'8fe31198ff600d8c3cfc04b0a99f33436d31a09af1bc0b43cef97ed43de98ce1',archiveSha256:'eb68d44b7338c18a20ed1545600847a42313b6789fbd55c2adb3546ee7333512',permissions}};
 assert.throws(()=>checkV2Approval(c),/EXPLICIT_ABSENT_HOST_ACKNOWLEDGEMENT_REQUIRED/);permissions.acceptPreviousHostAlreadyAbsentWithUnknownExit=true;assert.equal(checkV2Approval(c),true);
});
