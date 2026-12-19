// File-only evidence index. No endpoint, provider, process or project actions.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const hash = b => createHash('sha256').update(b).digest('hex');
const json = async p => JSON.parse(await readFile(p,'utf8'));
const rows = async p => (await readFile(p,'utf8')).trim().split('\n').map(JSON.parse);
const g0 = await json('docs/CC53B7_G0_NATIVE_ACCEPTANCE_20261019.json'); assert.equal(g0.nativeG0Passed,true);
const paths = ['CC53B7_P1_NATIVE_ATTEMPT_20261019.jsonl','CC53B7_P3_INSTRUMENT_NATIVE_ATTEMPT_20261019.jsonl','CC53B7_P3_READONLY_RECONCILIATION_20261019.jsonl',
 'CC53B7_P3_KNOWN_ARM_COMPLETION_20261019.jsonl','CC53B7_P5_MARKERS_NATIVE_ATTEMPT_20261019.jsonl','CC53B7_PRE_SAVE_SNAPSHOT_20261019.jsonl','CC53B7_POST_SAVE_SNAPSHOT_20261019.jsonl',
 'CC53B7_REOPEN_READONLY_NATIVE_ATTEMPT_20261019.jsonl','CC53B7_REOPEN_AFTER_CONTROLLED_HOST_REBIND_20261019.jsonl'];
const cases=[], byTool=new Map(); let requests=25, accepted=25, writeRequests=0;
const add=(tool,args,evidence)=>{const r=byTool.get(tool)??[];r.push({arguments:args,evidence});byTool.set(tool,r);};
const gRows=(await rows(g0.files[0].path)).map(r=>r.record);
for(const r of gRows.filter(r=>r.type==='sample_accepted')) add(r.request.name,r.request.arguments,{journal:g0.files[0].path,ordinal:r.ordinal,
 evidenceKind:r.request.name==='bitwig_get_capabilities'?'ACTUAL_RUNTIME_METADATA_ONLY_TOP_LEVEL_VERIFIED_FALSE':'ACTUAL_ACCEPTED_NATIVE_SAMPLE'});
const journals=[];
for(const name of paths){
 const path='docs/'+name, bytes=await readFile(path), r=await rows(path);const req=r.filter(x=>x.type==='request_reserved');const responses=r.filter(x=>x.type==='response_received');
 requests+=req.length; accepted+=responses.length;writeRequests+=req.filter(x=>x.semanticWrite).length;
 for(const q of req){const a=responses.find(x=>x.ordinal===q.ordinal);if(!a)continue;assert.equal(a.result.success,true);assert.equal(a.result.verified,true);
  add(q.tool,q.arguments,{journal:path,ordinal:q.ordinal});
  if(q.tool==='bitwig_batch')for(let i=0;i<q.arguments.steps.length;i++){const step=q.arguments.steps[i],receipt=a.result.receipts[i];assert.equal(receipt.result.verified,true);add(step.tool,step.arguments,{journal:path,ordinal:q.ordinal,childStep:step.id});}
 }
 journals.push({path,sha256:hash(bytes),records:r.length,requests:req.length,accepted:responses.length,semanticToolWrites:req.filter(x=>x.semanticWrite).length,terminal:r.at(-1)});
}
assert.equal(writeRequests,16); assert.equal(requests,352); assert.equal(accepted,350);
const p1=journals.find(x=>x.path.includes('P1_NATIVE')).terminal;
const p3=journals.find(x=>x.path.includes('KNOWN_ARM_COMPLETION')).terminal;
const p5=journals.find(x=>x.path.includes('P5_MARKERS')).terminal;
const saved=journals.find(x=>x.path.includes('POST_SAVE')).terminal;
assert.equal(p1.type,'completed');assert.equal(p3.type,'completed');assert.equal(p5.type,'completed');assert.equal(saved.modified,false);
const current=journals.at(-1);assert.equal(current.terminal.type,'held');
const ownFile='logs/native-priority-TEST-20261014/MCP TEST Native Production cc53b7 20261019/MCP TEST Native Production cc53b7 20261019.bwproject';
assert.equal(hash(await readFile(ownFile)),saved.fileSha256);
const matrix=await json('docs/SCOPE_TERMINAL_20261019_TOOL_VARIANT_PLAN.json');
for(const entry of matrix.entries){
 const observed=byTool.get(entry.tool)??[];
 if(observed.length){entry.status='PASS_PARTIAL';entry.fullyAccepted=false;entry.extensionInstanceId=g0.expectedScope.extensionInstanceId;entry.nativeEvidence=observed;
  const aggregate=entry.variants.find(v=>Object.keys(v.selector).length===0);if(aggregate){aggregate.lastNativeStatus='PASS_PARTIAL';aggregate.feasibilityStatus='PASS_PARTIAL';aggregate.fullyAccepted=false;aggregate.nativeEvidence=observed;aggregate.notes.push('Actual cc53b7 bounded own-TEST points only. Aggregate partial evidence does not accept all selector variants, values or complete clips.');}
 }
 if(entry.tool==='bitwig_list_clips')entry.currentHarnessFailure={status:'FAIL_CONFIRMED_READ_ONLY_REOPEN_ADAPTER',journal:current.path,ordinal:10,executionUnknownPreserved:true,notAReclassificationOfPriorSuccessfulOwnClipReads:true};
}
matrix.timestamp=new Date().toISOString();matrix.status='CURRENT_CC53B7_NATIVE_PARTIAL_PRODUCTION_REOPEN_ADAPTER_HELD';
matrix.counts={NOT_TESTED:matrix.entries.filter(e=>e.status==='NOT_TESTED').length,PASS_PARTIAL:matrix.entries.filter(e=>e.status==='PASS_PARTIAL').length,FAIL_CONFIRMED:0};
matrix.passFull=0;matrix.fullGoalComplete=false;matrix.secondBrainSynced=false;
matrix.currentNativeWaveEvidence='docs/CC53B7_NATIVE_PRODUCTION_WAVE_20261019.json';
await writeFile('docs/CC53B7_CURRENT_NATIVE_TOOL_MATRIX_20261019.json',JSON.stringify(matrix,null,2)+'\n');
const result={timestamp:new Date().toISOString(),status:'NATIVE_PRODUCTION_PARTIAL_P1_P3_P5_GUI_SAVE_VERIFIED_REOPEN_HELD',buildId:g0.expectedScope.buildId,
 priorAcceptedScope:g0.expectedScope,priorNativeG0Passed:true,currentNativeG0Passed:false,currentScopeHeld:true,
 currentHost:{pid:47188,mode:'READ_ONLY_REOPEN_V1',held:true,replacementProof:'docs/CC53B7_REOPEN_READONLY_HOST_REPLACEMENT_20261019.jsonl'},
 topLevelToolRequests:requests,acceptedToolResponses:accepted,semanticToolWriteRequests:writeRequests,
 acceptedResponseMeaning:'G0 includes one capability-metadata response with top-level verified=false and actual runtime.verified=true. Accepted samples are not350 fully accepted tools or complete variant proofs.',
 nativeAcceptedTools:[...byTool.keys()].sort(),toolMatrixCounts:matrix.counts,passFull:0,toolCount:191,variantCount:1228,
 ownTestFile:ownFile,ownTestFileSha256:saved.fileSha256,baselineSourcePreserved:true,
 verified:{nativeG0BeforeClose:true,instrumentTrackCreated:1,midiLauncherClipsCreated:1,notesWritten:2,velocityOnlyEdit:true,
  instrumentInserted:'Polysynth',instrumentClassification:true,parameterReads:true,namedCueMarkers:p5.markers,
  ownTrackMutedAndDisarmedAfterLastWrite:true,guiSave:true,projectModifiedFalseDoubleReadBeforeClose:true,savedStableChangedFile:true,nativeContentDoubleReadAfterSaveBeforeClose:true},
 notVerified:{mcpSave:true,fullReopenContent:true,arrangerPlacement:true,audio:true,full191ToolAcceptance:true,historicalNeighborDurationCause:true},
 currentHold:{tool:'bitwig_list_clips',internalOp:'master',error:'REOPEN_HOST_READ_ONLY_COMMAND_DENIED',reportedExecutionUnknown:true,
  nativeSemanticWritesDuringReopen:0,explanation:'Read-only adapter omitted master; gate inside lifecycle wrapper recorded a local denial as uncertain delegate failure. Historical UNKNOWN retained. No native RPC/cleanup after this hold.',
  offlineV2Prepared:true,offlineV2Loaded:false,oldHeldScopeCleared:false},
 offlineTargetedRegression:{before:{tests:6,pass:3,fail:3},after:{tests:45,pass:45,fail:0},initialHostPolicyRun:{tests:47,pass:47,fail:0},
  changedG0Runner:{tests:24,pass:24},actualEntryGates:{tests:2,pass:2},priorFullProductTests:3952,fullProductSuiteRepeated:false},
 lifecycle:{controlledInstallations:1,initialHostStarts:1,controlledOwnHostReplacements:1,bitwigRestarts:0,ownProjectSaveUiActions:1,ownSavedCloseUiActions:1,ownSavedReopenUiActions:1,personalProjectActions:0,globalSettingsChanges:0},
 secondBrainSynced:false,journals,fullGoalComplete:false};
await writeFile('docs/CC53B7_NATIVE_PRODUCTION_WAVE_20261019.json',JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({status:result.status,requests,accepted,semanticToolWriteRequests:writeRequests,counts:matrix.counts,nativeTools:result.nativeAcceptedTools}));
