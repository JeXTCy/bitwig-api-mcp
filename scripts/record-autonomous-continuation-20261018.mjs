import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const json=async p=>JSON.parse(await readFile(p,'utf8'));
const hash=async p=>createHash('sha256').update(await readFile(p)).digest('hex');
const seal=await json('docs/DUAL_CURSOR_REGRESSION_NEIGHBOR_HOLD_VERIFIED_20261017.json');
const authorization=await json('docs/DUAL_CURSOR_REGRESSION_TEST_CLOSE_AUTHORIZATION_20261017.json');
const files=[];
for(const f of [authorization.testFile,authorization.sourceBackup,seal.nativeReport,seal.rawJournal]){
 const sha256=await hash(f.path); assert.equal(sha256,f.sha256);files.push({path:f.path,sha256});
}
const followup='C:/Users/JeXTCy-Razer/Downloads/BITWIG_CODEX_AUTONOM_WEITERARBEITEN_20261018.md';
const receipt={timestamp:new Date().toISOString(),clientDate:'2026-10-18',status:'OWN_TEST_CLOSED_WITHOUT_SAVE_NEW1_LEFT_OPEN',
 project:authorization.project,authorization:'docs/DUAL_CURSOR_REGRESSION_TEST_CLOSE_AUTHORIZATION_20261017.json',
 uiEvidence:{windowId:13634560,beforeTitle:'Bitwig Studio - MCP TEST Dual Cursor Regression 20261017',savePromptProject:authorization.project,choice:'Nein',afterTitle:'Bitwig Studio - New 1',onlyNew1TabVisible:true,new1ModifiedAsteriskVisible:true,inputActions:2,activationActions:1},
 testFileAndBackupUnchanged:true,historicalNativeReportAndRawJournalUnchanged:true,files,
 nativeFollowupCommands:0,saveCommands:0,undoCommands:0,rollbackCommands:0,bitwigRestarts:0,extensionSwaps:0,
 historicalNeighborFailurePreserved:true,historicalBroaderEffectUnknownPreserved:true,new1ContentsNotAudited:true,
 updatedWorkAuthorization:{source:'direct_human_message_20261018_and_explicitly_adopted_followup',attachment:followup,sha256:await hash(followup),routineDevelopmentAndOwnNativeTestsAuthorized:true,new1MayOnlyCloseIfNoPersonalUnsavedWorkLost:true,unknownWriteMustNotRetry:true,privacyBoundary:'project_and_own_test_artifacts_only'},
 secondBrainSynced:false,fullGoalComplete:false};
await writeFile('docs/AUTONOMOUS_CONTINUATION_AND_TEST_CLOSE_20261018.json',JSON.stringify(receipt,null,2)+'\n',{flag:'wx'});
const checkpointPath='docs/STATUS_WIRE_CLUSTER_CURRENT_CHECKPOINT_20261016.json';const c=await json(checkpointPath);
c.timestamp=receipt.timestamp;c.status='OWN_REGRESSION_TEST_CLOSED_WITHOUT_SAVE_OFFLINE_DURATION_CLUSTER';c.phase='OFFLINE_DURATION_NEIGHBOR_REPAIR';
c.currentScopeHeld=false;c.currentLiveScopeExists=false;c.heldScopeResolutionDecisionReceived=true;c.heldScopeResolutionRequested=false;
c.historicalNeighborFailure=true;c.historicalBroaderEffectUnknown=true;c.currentProjectBinding=null;c.loadedIdentityCurrentVerified=false;
c.new1OpenLastVisuallyVerified=true;c.new1ContentsNotAudited=true;c.nativeExecutionAllowed=true;c.nativeExecutionConditions='New broad authorization; fresh isolated own test and runtime identity/readback required. Never resume old unknown chain.';
c.closeReceipt='docs/AUTONOMOUS_CONTINUATION_AND_TEST_CLOSE_20261018.json';c.secondBrainSynced=false;
await writeFile(checkpointPath,JSON.stringify(c,null,2)+'\n');
console.log(JSON.stringify({status:receipt.status,filesVerified:files.length,secondBrainSynced:false}));
