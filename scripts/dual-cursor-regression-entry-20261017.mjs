// Exact opt-in entry points. Importing this file performs no network or writes.
import assert from 'node:assert/strict';
import {readFile,writeFile,access} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {validateRegressionAuthorization,bindRegressionIdentity,createNativeRegressionBudget} from './dual-cursor-regression-guard-20261017.mjs';
import {runDualCursorGroup} from './bounded-dual-cursor-g2-g3-20261016.mjs';
import {classifyNativeReceipt} from './ranged-native-receipt-guard-20261016.mjs';
import {dualCursorBudgetPlan} from './dual-cursor-setter-budget-20261016.mjs';
const planPath='docs/DUAL_CURSOR_REGRESSION_PREPARED_PLAN_20261017.json',sha=b=>createHash('sha256').update(b).digest('hex'),j=async p=>JSON.parse(await readFile(p,'utf8'));
async function authorized(){const bytes=await readFile(planPath),plan=JSON.parse(bytes),auth=await j(plan.authorizationPath);validateRegressionAuthorization(auth,plan,sha(bytes));const cost=dualCursorBudgetPlan(plan);assert.equal(sha(await readFile(cost.copySource)),cost.copySourceSha256);const proof=await j('docs/CONNECTION_STABILITY_ARTIFACTS_VERIFIED_FINAL_20261016.json');assert.equal(proof.candidateBuildId,plan.buildId);assert.equal(proof.archiveSha256,plan.archiveSha256);for(const f of proof.sourceFiles)assert.equal(sha(await readFile(f.path)),f.sha256,'FROZEN_PRODUCT_SOURCE_CHANGED');for(const f of [plan.file,plan.sourceBackup])assert.equal(sha(await readFile(f.path)),f.sha256);assert.equal(sha(await readFile('C:/Users/JeXTCy-Razer/Documents/Bitwig Studio/Extensions/Bitwig-API-MCP.bwextension')),plan.archiveSha256);return {plan,auth,planHash:sha(bytes)};}
async function absent(path){try{await access(path);}catch(e){if(e.code==='ENOENT')return;throw e;}throw Error('EXISTING_EXCLUSIVE_ARTIFACT_NO_REEXECUTION '+path);}
export async function startRegressionHost(){
 const {plan,auth,planHash}=await authorized();await absent(plan.bridgePath);
 // Old owned host stop and fresh project opening require separately authorized UI/process steps.
 // This command never stops a process or opens/restarts Bitwig.
 const [{startServer},{Bridge},{createNativeReceiptSink,wrapBridgeReceiptLogging}]=await Promise.all([import('../release-candidates/note-preflight-evidence-20261010/src/server.mjs'),import('../release-candidates/note-preflight-evidence-20261010/src/bridge.mjs'),import('./native-receipt-sink.mjs')]);
 const sink=await createNativeReceiptSink(plan.bridgePath,{timestamp:new Date().toISOString(),planHash,project:plan.project,build:plan.buildId,authorization:plan.authorizationPath,maximumTotalSetterRequests:13,maximumNativeClipBindingsIncludingRename:4});
 const bridge=new Bridge(),budget=createNativeRegressionBudget(plan),logged=wrapBridgeReceiptLogging(bridge,sink,{project:plan.project,buildId:plan.buildId}),call=logged.call.bind(logged);
 logged.call=async(command,...rest)=>{
  // Strictly read-only host startup outside the authorized own TEST.
  assert.equal(logged.state?.projectName,plan.project,'NON_TEST_NATIVE_OPERATION_FORBIDDEN');
  let reservation;try{assert.equal(logged.state.buildId,plan.buildId);reservation=budget.before(command);const result=await call(command,...rest);budget.after(reservation,result);return result;}catch(e){budget.hold();throw e;}
 };
 await startServer({bridge:logged});console.log('EXPLICITLY_AUTHORIZED_REGRESSION_HOST_READY_RAW_BUDGET_13');
}
export async function executeRegression(){
 const {plan,auth,planHash}=await authorized();await absent(plan.reportPath);await access(plan.bridgePath);
 const header=JSON.parse((await readFile(plan.bridgePath,'utf8')).split('\n')[0]);assert.equal(header.metadata.planHash,planHash);assert.equal(header.metadata.maximumTotalSetterRequests,13);
 const [{Client},{ownedSession,ownedTransport}]=await Promise.all([import('../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js'),import('../release-candidates/note-preflight-evidence-20261010/scripts/owned-session.mjs')]);
 const readHealth=()=>fetch('http://127.0.0.1:8875/health',{signal:AbortSignal.timeout(3000)}).then(x=>x.json()),h1=await readHealth(),h2=await readHealth(),binding=bindRegressionIdentity(plan,[h1,h2]),{generation,scopeGeneration,...scope}=binding;
 const client=new Client({name:'explicit-dual-cursor-regression13',version:'1'}),transport=ownedTransport(new URL('http://127.0.0.1:8875/mcp')),owned=ownedSession(client,transport),proof=await j('docs/CONNECTION_STABILITY_ARTIFACTS_VERIFIED_FINAL_20261016.json'),fixture=(await j('docs/NATIVE_BB38_LOOP_MIXER_TRANSPORT_SAVED_REOPENED_20261016.json')).importedPattern.notes.data.cells;
 const r={timestamp:new Date().toISOString(),status:'AUTHORIZED_REGRESSION_RUNNING',planHash,authorization:auth,initialBinding:binding,health:[],preparation:[],preparationBindings:0,group:null,unknown:false,fullGoalComplete:false,secondBrainSynced:false};await writeFile(plan.reportPath,JSON.stringify(r,null,2)+'\n',{flag:'wx'});const save=()=>writeFile(plan.reportPath,JSON.stringify(r,null,2)+'\n');
 const io={async health(){assert.equal(r.unknown,false);const h=await readHealth();const b=bindRegressionIdentity(plan,[h,h]);assert.deepEqual(b,binding,'LIVE_IDENTITY_CHANGED_NO_FOLLOWUP');r.health.push({at:new Date().toISOString(),binding:b,pending:h.pendingCommands,quarantined:h.nativeSafety.quarantined});},async files(){for(const f of [plan.file,plan.sourceBackup])assert.equal(sha(await readFile(f.path)),f.sha256);assert.equal(sha(await readFile('C:/Users/JeXTCy-Razer/Documents/Bitwig Studio/Extensions/Bitwig-API-MCP.bwextension')),plan.archiveSha256);},async tool(name,args){assert.equal(r.unknown,false);return owned.client.callTool({name,arguments:args},undefined,{timeout:120000});},async save(group){r.group=group;await save();}};
 async function prep(name,args){await io.health();const a={index:r.preparation.length,name,args};r.preparation.push(a);await save();try{const response=await io.tool(name,args);a.result=response.structuredContent;assert.equal(classifyNativeReceipt(a.result).stop,false);assert.notEqual(response.transportEvidence?.correlatedRpcError,true);await io.health();return a.result;}catch(e){r.unknown=true;throw e;}finally{await save();}}
 const read=async path=>(await prep('bitwig_api_read',{path})).value;
 try{
  await client.connect(transport);assert.equal(sha(JSON.stringify((await client.listTools()).tools)),proof.toolContractsSha256);await io.files();
  for(const [path,wanted]of Object.entries({'application.projectName':plan.project,'project.getRootTrackGroup.channelId':plan.projectRootId,'tracks.3.channelId':plan.ownTargetTrackId,'tracks.2.channelId':plan.sourceTrackId,'tracks.3.mute':true,'tracks.2.mute':true,'transport.isPlaying':false,'transport.isArrangerRecordEnabled':false,'transport.isArrangerAutomationWriteEnabled':false,'transport.isClipLauncherAutomationWriteEnabled':false,'application.hasActiveEngine':false,'project.isModified':false,'tracks.itemCount':6}))assert.deepEqual(await read(path),wanted);
  for(const i of [0,1,2,4,5])assert.equal(await read('tracks.'+i+'.arm'),false);
  const assignments={cursorTrackId:await read('cursorTrack.channelId'),trackId:await read('clip.track.channelId'),trackScene:await read('clip.clipLauncherSlot.sceneIndex'),selectionTrackId:await read('launcherSelection.track.channelId'),selectionScene:await read('launcherSelection.slot.sceneIndex')};r.initialAssignments=assignments;
  if(assignments.cursorTrackId!==plan.ownTargetTrackId||assignments.trackId!==plan.ownTargetTrackId||assignments.trackScene!==1||assignments.selectionTrackId!==plan.ownTargetTrackId||assignments.selectionScene!==1){r.preparationBindings=1;await prep('bitwig_bind_note_clip',{track:{id:plan.ownTargetTrackId},sceneIndex:1,cursor:'selection'});}
  const bank=await read('tracks.3.arm'),cursor=await read('cursorTrack.arm');assert.equal(typeof bank,'boolean');assert.equal(bank,cursor);assert.equal(await read('cursorTrack.channelId'),plan.ownTargetTrackId);
  const groupPlan={...plan,expectedScope:scope,currentObservedOwnArm:bank};
  // The cost model reserves an initial Disarm even when the observed state is false.
  r.group=await runDualCursorGroup(io,groupPlan,fixture);r.unknown=r.group.unknown;r.status=r.group.status;assert.ok(r.group.bindings+r.preparationBindings<=3);assert.ok(r.group.totalChargedSetters<=13);
 }catch(e){r.unknown=true;r.status='REGRESSION_SCOPE_HELD_NO_FOLLOWUP';r.error={code:e.code??null,message:String(e.message).slice(0,800)};process.exitCode=1;}
 finally{if(r.unknown){await client.close();r.session={ownSessionTerminated:false,unknownStopPreserved:true};process.exitCode=1;}else r.session=await owned.close();r.finishedAt=new Date().toISOString();await save();console.log(JSON.stringify({status:r.status,unknown:r.unknown,preparationBindings:r.preparationBindings,groupCharged:r.group?.totalChargedSetters,groupFunctional:r.group?.functionalWrites,session:r.session}));}
}
if(import.meta.url===pathToFileURL(process.argv[1]??'').href){
 if(process.argv.length!==3||!['--start-explicitly-authorized-regression-host','--execute-explicitly-authorized-regression'].includes(process.argv[2])){console.error('NEW_REGRESSION_PLAN_AND_EXPLICIT_AUTHORIZATION_REQUIRED_NO_IO');process.exitCode=2;}
 else if(process.argv[2]==='--start-explicitly-authorized-regression-host')await startRegressionHost();else await executeRegression();
}
