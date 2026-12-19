import {readFile,writeFile,access} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const sha=b=>createHash('sha256').update(b).digest('hex'),json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const proof=await json('docs/G5_BUNDLED_BUILD_READBACK_20261015.json');assert.equal(proof.completeValidationPassed,true);
const corePath='docs/NATIVE_G5_BUNDLED_READ_REGRESSION_20261015.json',core=await json(corePath);assert.equal(core.buildId,proof.buildId);assert.ok(core.extensionInstanceId);assert.notEqual(core.extensionInstanceId,proof.previousExtensionInstanceId);assert.ok(core.finishedAt);
assert.equal(core.runtimeToolContracts.length,191);assert.deepEqual(core.runtimeToolContracts,proof.toolContracts);assert.equal(core.runtimeResources.length,2);
const inventoryPath='docs/G5_NEW_BUILD_NATIVE_RUNTIME_INVENTORY_20261015.json';
const inventory={timestamp:new Date().toISOString(),source:'actual SDK tools/list and resources/list in the new native-bound server',buildId:core.buildId,extensionInstanceId:core.extensionInstanceId,coreReceipt:corePath,coreReceiptSha256:sha(await readFile(corePath)),tools:core.runtimeToolContracts,resources:core.runtimeResources,nativeAcceptanceImpliedByRegistration:false,fullGoalComplete:false};
const existingInventory=await json(inventoryPath);assert.equal(existingInventory.buildId,core.buildId);assert.equal(existingInventory.extensionInstanceId,core.extensionInstanceId);assert.deepEqual(existingInventory.tools,core.runtimeToolContracts);assert.deepEqual(existingInventory.resources,core.runtimeResources);
const risk=await json('docs/G5_LOADED_FAD5_COMBINED_NATIVE_MATRIX_20261015.json');
const entries=structuredClone(risk.entries);assert.equal(entries.length,191);
for(const e of entries){e.status='NOT_TESTED';e.fullyAccepted=false;e.buildId=core.buildId;e.extensionInstanceId=core.extensionInstanceId;e.nativeEvidence=[];delete e.lastNativeEvidence;for(const v of e.variants){v.nativeEvidence=[];v.lastNativeStatus='NOT_TESTED';v.feasibilityStatus=['BLOCKED_API','SKIPPED_UNSAFE','BLOCKED_PREREQUISITE'].includes(v.plannedFeasibilityStatus)?v.plannedFeasibilityStatus:'NOT_TESTED';v.fullyAccepted=false;}}
const index=new Map(entries.map(e=>[e.tool,e])),digests=[];let actions=0,writes=0,navigation=0,unknown=false,unknownActions=0;
for(const path of ['docs/G5_NATIVE_STARTUP_SAVE_READBACK_20261015.json',corePath,'docs/NATIVE_G5_EXACT_REOPENED_20261015.json','docs/NATIVE_G5_NEIGHBOR_READ_SURVEY_20261015.json','docs/NATIVE_G5_NEW_BUILD_G0_G1_20261015.json','docs/NATIVE_G5_G2_G3_PATTERN_20261015.json','docs/NATIVE_G5_MULTITRACK_PATTERN_20261015.json']){
 try{await access(path);}catch(e){if(e.code==='ENOENT')continue;throw e;}
 const j=await json(path);assert.equal(j.buildId,core.buildId);assert.equal(j.extensionInstanceId,core.extensionInstanceId);assert.ok(j.finishedAt??j.session);
 actions+=j.actions.length;writes+=j.writesStarted??j.semanticWriteRequests??0;navigation+=j.navigationRequests??0;unknown||=j.unknown===true;
 digests.push({path,sha256:sha(await readFile(path)),actions:j.actions.length,unknown:j.unknown,status:j.status});
 for(let i=0;i<j.actions.length;i++){
  const a=j.actions[i],e=index.get(a.name);assert.ok(e,a.name);const v=a.result;
  const isUnknown=!v||v.executed===null||v.executionUnknown===true||v.guardExecutionUnknown===true||v.getterExecutionUnknown===true||v.executionUncertain===true;
  if(isUnknown)unknownActions++;const capsSubset=a.name==='bitwig_get_capabilities'&&v?.bitwigConnected===true&&v?.runtime?.success===true&&v?.runtime?.verified===true;
  const status=isUnknown?'UNKNOWN_PARTIAL_EFFECT':v.success===true&&(v.verified===true||capsSubset)?'PASS_PARTIAL':'FAIL_CONFIRMED';
  const evidence={receipt:path,actionIndex:i,arguments:a.args,expectedScope:j.expectedScope??{project:j.expectedProject,projectRootId:j.projectRootId},status,errorCode:v?.error?.code,claimScope:capsSubset?'Only explicitly verified runtime capability subset':'Only exact recorded action and requested/read fields; no full tool contract acceptance',buildId:j.buildId,extensionInstanceId:j.extensionInstanceId};
  e.nativeEvidence.push(evidence);e.status=e.nativeEvidence.some(x=>x.status==='UNKNOWN_PARTIAL_EFFECT')?'UNKNOWN_PARTIAL_EFFECT':e.nativeEvidence.some(x=>x.status==='FAIL_CONFIRMED')?'FAIL_CONFIRMED':'PASS_PARTIAL';
  for(const variant of e.variants){if(Object.entries(variant.selector??{}).every(([k,value])=>Object.hasOwn(a.args??{},k)&&JSON.stringify(a.args[k])===JSON.stringify(value))){variant.nativeEvidence.push(evidence);variant.lastNativeStatus=status;variant.feasibilityStatus=status;}}
 }
}
const counts={};for(const e of entries)counts[e.status]=(counts[e.status]??0)+1;
const report={timestamp:new Date().toISOString(),status:'NEW_G5_BUILD_NATIVE_PARTIAL_MATRIX_ONLY_ACTUAL_NEW_SCOPE_EVIDENCE',buildId:core.buildId,extensionInstanceId:core.extensionInstanceId,sourceInventory:inventoryPath,sourceInventorySha256:sha(await readFile(inventoryPath)),historicalRiskSchemaMatrix:'docs/G5_LOADED_FAD5_COMBINED_NATIVE_MATRIX_20261015.json',oldBuildNativePassesTransferred:false,toolCount:191,variantCount:entries.reduce((n,e)=>n+e.variants.length,0),counts,nativeToolActions:actions,semanticWriteRequests:writes,navigationRequests:navigation,unknowns:unknownActions,unknownScopeDetected:unknown,passFull:0,journalDigests:digests,coveragePolicy:'Only exact current build/instance action evidence; empty selector is one broad variant with partial coverage, never all parameter combinations. Historical API risk blocks retained. No native claims from offline tests.',entries,fullGoalComplete:false,secondBrainSynced:false};
await writeFile('docs/G5_NEW_BUILD_NATIVE_MULTITRACK_WAVE_MATRIX_20261015.json',JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:report.status,buildId:report.buildId,extensionInstanceId:report.extensionInstanceId,tools:191,variants:report.variantCount,counts,actions,writes,navigation,unknown,passFull:0}));
