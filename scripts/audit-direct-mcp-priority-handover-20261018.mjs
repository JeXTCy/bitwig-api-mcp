import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex');
const read=p=>readFile(resolve(root,p)),j=async p=>JSON.parse((await read(p)).toString().replace(/^\uFEFF/,''));
const final=await j('docs/DEVICE_SOURCE_HANDOFF_FINAL_OFFLINE_VERIFIED_20261018.json'),c=await j('docs/STATUS_WIRE_CLUSTER_CURRENT_CHECKPOINT_20261016.json');
assert.equal(final.nodeTests.tests,3759);assert.equal(final.nodeTests.pass,3759);assert.equal(final.nodeTests.fail,0);
assert.equal(c.candidateBuildId,final.candidateBuildId);assert.equal(c.currentDevelopmentPackageValidationComplete,true);assert.equal(c.validationRunning,false);
assert.equal(c.validationExitCode,0);assert.equal(c.musicGoalMode,'DIRECT_NATIVE_MCP_PRODUCTION');assert.equal(c.secondBrainSynced,false);
const plan=await j('docs/MUSIC_MVP_NATIVE_ACCEPTANCE_PLAN_20261018.json'),contracts=await j('docs/DEVICE_SOURCE_HANDOFF_CONTRACTS_VERIFIED_20261018.json');
assert.equal(plan.goalMode,'DIRECT_NATIVE_MCP_PRODUCTION');assert.equal(plan.userDecision,'KEEP_OPEN_OFFLINE_ONLY');assert.equal(plan.executable,false);assert.equal(plan.nativeActionsAllowed,false);
assert.equal(plan.candidateBuildId,final.candidateBuildId);assert.equal(plan.candidateValidationComplete,true);assert.deepEqual(plan.candidateFrozen,final.frozen);
assert.equal(plan.candidateInstalled,false);assert.equal(plan.candidateNativeAccepted,false);assert.equal(plan.newNativeScope,null);assert.equal(plan.runtimeIdentifiers,null);
assert.equal(plan.complementaryImportPlan.countsAsDirectMcpProductionAcceptance,false);assert.equal(sha(await read(plan.complementaryImportPlan.path)),plan.complementaryImportPlan.sha256);
assert.equal((await j(plan.complementaryImportPlan.path)).candidateBuildId,'c518c163c01464011390b99ec8144d4cbf681d483915632c5ba29f89e1ddb69e');
assert.equal(plan.target.launcherFoundationIsCompleteTimeline,false);assert.equal(plan.target.totalQuarterNoteBeats,128);
let end=0;for(const s of plan.target.sections){assert.equal(s.startBeat,end);end+=s.lengthBeats;}assert.equal(end,128);
for(const phase of plan.priorities)for(const name of phase.tools??[])assert.ok(contracts.tools.some(t=>t.name===name),name);
assert.equal(plan.priorities.find(p=>p.id==='P4').implementationStatus,'MISSING_VERIFIED_TIMELINE_PLACEMENT_PATH');
assert.equal(plan.priorities.find(p=>p.id==='P6').implementationStatus,'MISSING_SPECIALIZED_VERIFIED_MCP_SAVE_WORKFLOW');
assert.equal(plan.safeReleaseConditions.readyForNativeNow,false);
const foundation=await j(plan.directFoundationProof);assert.equal(foundation.steps,84);assert.equal(foundation.noteCount,156);assert.equal(foundation.nativeCalls,0);assert.equal(foundation.bridgeCalls,0);assert.equal(foundation.sourceFileImports,0);
for(const flag of ['nativeProductionVerified','arrangerTimelineVerified','persistenceVerified','audioVerified','fullGoalComplete']){assert.equal(plan[flag],false);assert.equal(foundation[flag],false);}
const evidence=[];for(const d of c.documents){assert.equal(sha(await read(d.path)),d.sha256,d.path);const text=(await read(d.path)).toString();assert.ok(text.includes('Vorrang: direkte Musikproduktion in Bitwig über MCP'));assert.ok(text.includes('Dateien und deren Import bleiben ergänzende Tests'));evidence.push(d);}
assert.equal(evidence.length,15);assert.equal(evidence.filter(d=>d.path.includes('second-brain-pending')).length,4);
assert.equal(sha(await read(c.currentHandover)),c.handoverSha256);evidence.push({path:c.currentHandover,sha256:c.handoverSha256});
const mb=await readFile(join(final.frozen.path,'MANIFEST.json'));assert.equal(sha(mb),final.frozen.manifestSha256);const mf=JSON.parse(mb);
assert.equal(mf.files.length,final.frozen.files);for(const f of mf.files)assert.equal(sha(await readFile(join(final.frozen.path,f.path))),f.sha256,f.path);
for(const f of final.sourceTree)assert.equal(sha(await readFile(f.path)),f.sha256,f.path);
for(const path of ['docs/MUSIC_MVP_DIRECT_NATIVE_READINESS_20261018.md','docs/MUSIC_MVP_NATIVE_ACCEPTANCE_PLAN_20261018.json',plan.directFoundationProof,plan.apiEvidence,'docs/DEVICE_SOURCE_HANDOFF_FINDINGS_20261018.md','docs/BITWIG_SKILL_NATIVE_FINDINGS_20261018.md','docs/MUSIC_MVP_20261025.md'])evidence.push({path,sha256:sha(await read(path))});
const audit={timestamp:new Date().toISOString(),status:'DIRECT_MCP_PRIORITY_FROZEN_CANDIDATE_AND_CURRENT_HANDOVER_READBACK_PASS',candidateBuildId:final.candidateBuildId,
 nodeTests:final.nodeTests,documents:evidence,frozen:final.frozen,actualDirectFoundationSdkCalls:2,foundationSdkCallsAreNotNativeAcceptance:true,
 directNativeGoalExplicit:true,complementaryFilesNotSubstitute:true,arrangerPlacementGapExplicit:true,mcpSaveWorkflowGapExplicit:true,
 nativeActionsAllowed:false,nativeCalls:0,new1Touched:false,candidateInstalled:false,nativeVerified:false,secondBrainSynced:false,fullGoalComplete:false};
await writeFile(join(root,'docs/DIRECT_MCP_PRIORITY_AND_HANDOVER_AUDIT_20261018.json'),JSON.stringify(audit,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:audit.status,documents:evidence.length,frozenFiles:final.frozen.files,nodeTests:final.nodeTests.pass,nativeCalls:0}));
