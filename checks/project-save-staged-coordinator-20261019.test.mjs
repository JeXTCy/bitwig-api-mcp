import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdtemp, rm, realpath } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, basename, dirname, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { observeAssignedOwnProjectSave } from '../drafts/project-save-20261019/project-save-observer.mjs';
import { withOfflineHostImportGuards } from '../scripts/check-controlled-host-entry-20261019.mjs';
const fixture=JSON.parse(await readFile(new URL('../docs/PROJECT_SAVE_OBSERVATION_COORDINATOR_OFFLINE_FIXTURES_20261019.json',import.meta.url),'utf8'));
const recorded=label=>structuredClone(fixture.receipts.find(r=>r.label===label).result);
const now=Date.parse('2026-10-19T14:00:00Z'),beforeBytes=Buffer.from('SYNTHETIC PROJECT CONTAINER BEFORE; NOT A REAL BWPROJECT'),afterBytes=Buffer.from('SYNTHETIC PROJECT CONTAINER AFTER; NO DAW OR FORMAT VALIDITY CLAIM');
const digest=b=>createHash('sha256').update(b).digest('hex');
const scope={project:'MCP TEST Save Observation Offline',projectRootId:'root-save',buildId:'cc53b711f479ddc441e797059aab7adfa6c03869f18a71a1aafa6735be3f5824',extensionInstanceId:'10000000-0000-4000-8000-000000000001'};
async function input(t, options={}){
  const parent=await realpath(tmpdir()),directory=await mkdtemp(join(parent,'bitwig-staged-save-'));
  t.after(async()=>{assert.equal(dirname(resolve(directory)),parent);assert.ok(basename(directory).startsWith('bitwig-staged-save-'));assert.equal(await realpath(directory),resolve(directory));await rm(directory,{recursive:true});});
  const file=join(directory,'own.bwproject');await writeFile(file,beforeBytes);
  const target={expectedProjectName:scope.project,file,sha256:digest(beforeBytes)};
  const host={status:'OWN_PROCESS_LISTENER_HTTP_BUILD_VERIFIED_NATIVE_G0_PENDING',identityAndHttpVerified:true,candidateBuildId:scope.buildId,pid:12345,processStartedAt:'2026-10-19T13:00:00Z'};
  const admission={currentScopeHeld:false,ownRootDirectory:directory,expectedScope:scope,host,
    plan:{personalWorkReadyConfirmed:true,nativeActionsAllowed:true,userDecision:'CONDITIONAL_NATIVE_RELEASE_READY_CONFIRMED',candidateBuildId:scope.buildId,candidateArchiveSha256:'2c075c66dc0b3d75942371c7a2aaf93a8a080426c2b99de397dc78cfa8ba896b',protectedProjects:['New 1','all personal projects'],controlledHostStartTarget:target},
    witness:{source:'AGENT_COMPUTER_USE_WINDOW_OBSERVATION',decision:'PREPARED_OWN_TEST_ACTIVE_NO_PERSONAL_TABS',observedAt:'2026-10-19T13:59:00Z',
      openDialogFileValue:file,openActionConfirmed:true,observedWindowTitle:'Bitwig Studio - '+scope.project,observedApp:'process:C:\\Program Files\\Bitwig Studio\\bin\\BitwigStudioApp.exe',
      visibleProjectTabs:[scope.project],personalProjectsOpen:false,expectedProjectName:scope.project,file,sha256:target.sha256,hostPid:host.pid,hostStartedAt:host.processStartedAt}};
  let calls=0;const journal=[];
  const args={admission,expectedScope:scope,expectedAction:{id:'Save',name:'Sichern',menu:'Sichern'},confirm:true,now,
    async record(row){journal.push(row);},
    async call(command){calls++;if(command.action==='state')return recorded('paired-state-before-save');assert.equal(command.action,'save');assert.equal(command.expectedAction.id,'Save');
      if(options.throwSave)throw Error('SYNTHETIC_SAVE_TRANSPORT_FAILURE');
      if(options.writeAfter!==false)await writeFile(file,afterBytes);
      return recorded(options.receiptLabel??'two-later-clean-samples');}};
  return{args,file,journal,calls:()=>calls};
}
async function guarded(run){const {value,attempts}=await withOfflineHostImportGuards(run);assert.deepEqual(attempts,[]);return value;}
test('Java staged receipt and two actual independent file-handle digests produce only narrow observed-change evidence',async t=>guarded(async()=>{
  const f=await input(t),r=await observeAssignedOwnProjectSave(f.args);assert.equal(r.success,true,JSON.stringify(r));assert.equal(r.verified,true);assert.equal(f.calls(),2);
  assert.equal(r.file.sha256,digest(afterBytes));assert.equal(r.projectCleanFlagTransitionVerified,true);assert.equal(r.witnessedFileChangedAndStable,true);
  for(const key of ['persistenceVerified','mcpSaveVerified','projectContentVerified','reopenVerified','saveCausationVerified','independentCurrentFileAssociationVerified'])assert.equal(r[key],false,key);
  assert.deepEqual(f.journal.map(x=>x.type),['save_before_known','save_dispatch_reserved','save_receipt_received','save_observation_completed']);
}));
for(const label of ['invoke-unknown','post-save-getter-unknown','root-change-after-save','dirty-timeout','cancel-after-save-return'])test('Java '+label+' stops before any post-action file callback',async t=>guarded(async()=>{
  const f=await input(t,{receiptLabel:label,writeAfter:false});let files=0;
  f.args.inspectFile=async path=>{files++;assert.equal(files,1,'No file read after unconfirmed native receipt');return{path,sha256:digest(beforeBytes),bytes:beforeBytes.length,stableByteReadVerified:true};};
  const r=await observeAssignedOwnProjectSave(f.args);assert.equal(r.success,false);assert.equal(r.nativeScopeHeld,true);assert.equal(f.calls(),2);assert.equal(files,1);
  if(label==='invoke-unknown'){assert.equal(r.executionUnknown,true);assert.equal(r.executed,null);}
  if(label==='post-save-getter-unknown'){assert.equal(r.guardExecutionUnknown,true);assert.equal(r.executionUnknown,false);assert.equal(r.executed,true);}
  assert.equal(f.journal.at(-1).type,'save_observation_held');assert.equal(r.mcpSaveVerified,false);
}));
test('Save transport exception remains UNKNOWN without another call or file read',async t=>guarded(async()=>{
  const f=await input(t,{throwSave:true}),r=await observeAssignedOwnProjectSave(f.args);assert.equal(r.executed,null);assert.equal(r.executionUnknown,true);assert.equal(f.calls(),2);assert.equal(r.nativeScopeHeld,true);
}));
test('unchanged file after known clean transition stays held and does not invoke Save twice',async t=>guarded(async()=>{
  const f=await input(t,{writeAfter:false}),r=await observeAssignedOwnProjectSave(f.args);assert.equal(r.success,false);assert.equal(r.error.code,'SAVE_FILE_CHANGE_UNCONFIRMED');assert.equal(r.knownSaveActionReturned,true);assert.equal(r.executed,true);assert.equal(r.mcpSaveVerified,false);assert.equal(f.calls(),2);
}));
for(const [name,mutate]of[
  ['held scope',f=>{f.args.admission.currentScopeHeld=true;}],['personal tab',f=>{f.args.admission.witness.visibleProjectTabs.push('New 1');}],
  ['wrong root',f=>{f.args.expectedScope={...scope,projectRootId:'other'};}],['Save As',f=>{f.args.expectedAction.id='Save as';}],
  ['future witness',f=>{f.args.admission.witness.observedAt='2026-10-19T14:00:01Z';}],['unconfirmed Open',f=>{f.args.admission.witness.openActionConfirmed=false;}],
  ['wrong own directory',f=>{f.args.admission.ownRootDirectory=join(dirname(f.file),'different-root');}],
  ['cancelled before admission',f=>{f.args.signal=AbortSignal.abort();}]
])test('reject '+name+' before any provider call',async t=>guarded(async()=>{const f=await input(t);mutate(f);const r=await observeAssignedOwnProjectSave(f.args);assert.equal(r.success,false);assert.equal(f.calls(),0);assert.equal(r.executed,false);assert.equal(r.nativeScopeHeld,name==='held scope');}));
test('changed file between UI witness and preflight rejects before any provider call',async t=>guarded(async()=>{
  const f=await input(t);await writeFile(f.file,afterBytes);const r=await observeAssignedOwnProjectSave(f.args);assert.equal(r.success,false);assert.equal(f.calls(),0);
}));
test('journal reservation failure prevents Save dispatch',async t=>guarded(async()=>{
  const f=await input(t);f.args.record=async row=>{if(row.type==='save_dispatch_reserved')throw Error('OFFLINE_JOURNAL_FAILURE');};
  const r=await observeAssignedOwnProjectSave(f.args);assert.equal(r.success,false);assert.equal(f.calls(),1);assert.equal(r.executed,false);
}));
test('journal failure after known action return preserves known execution while denying completion and replay',async t=>guarded(async()=>{
  const f=await input(t);f.args.record=async row=>{if(row.type==='save_receipt_received'||row.type==='save_observation_held')throw Error('OFFLINE_JOURNAL_FAILURE');};
  const r=await observeAssignedOwnProjectSave(f.args);assert.equal(r.success,false);assert.equal(f.calls(),2);assert.equal(r.executed,true);assert.equal(r.mcpSaveVerified,false);assert.equal(r.journalFailure,true);assert.equal(r.noAutomaticRetry,true);
}));
for(const [name,mutate]of[
  ['different binding session',r=>{const c=JSON.parse(r.before.context);c[0]='different-session';r.before.context=JSON.stringify(c);}],
  ['different actual scope anchor',r=>{r.actual.scopeAnchor='different-anchor';}],
  ['missing action entry evidence',r=>{r.nativeCallEvidence.entered=0;}],
  ['missing later readback',r=>{r.getterPasses=1;}]
])test('reject '+name+' even when Save response claims success',async t=>guarded(async()=>{
  const f=await input(t,{writeAfter:false}),call=f.args.call;let files=0;
  f.args.inspectFile=async path=>{files++;return{path,sha256:digest(beforeBytes),bytes:beforeBytes.length,stableByteReadVerified:true};};
  f.args.call=async c=>{const r=await call(c);if(c.action==='save')mutate(r);return r;};
  const r=await observeAssignedOwnProjectSave(f.args);assert.equal(r.success,false);assert.equal(r.knownSaveActionReturned,true);assert.equal(files,1);assert.equal(f.calls(),2);
}));
test('foreign callback exception code and text are not copied into returned receipt or journal',async t=>guarded(async()=>{
  const f=await input(t);f.args.call=async()=>{throw Object.assign(Error('PRIVATE_SAVE_TEXT'),{code:'PRIVATE_SAVE_CODE'});};
  const r=await observeAssignedOwnProjectSave(f.args);assert.equal(r.success,false);assert.equal(r.error.code,'SAVE_OBSERVATION_UNCONFIRMED');
  assert.equal(r.guardExecutionUnknown,true);assert.equal(r.executionUnknown,false);assert.equal(r.executed,false);
  assert.equal(JSON.stringify({r,journal:f.journal}).includes('PRIVATE_SAVE'),false);
}));
test('post-save independent file read failure holds known action without provider retry',async t=>guarded(async()=>{
  const f=await input(t),read=f.args.inspectFile;let files=0;
  f.args.inspectFile=async(path,options)=>{files++;if(files>1)throw Error('PRIVATE_LOCAL_FILE_ERROR');return{path,sha256:digest(beforeBytes),bytes:beforeBytes.length,stableByteReadVerified:true};};
  const r=await observeAssignedOwnProjectSave(f.args);assert.equal(r.success,false);assert.equal(r.executed,true);assert.equal(r.knownSaveActionReturned,true);assert.equal(r.persistenceVerified,false);assert.equal(files,2);assert.equal(f.calls(),2);
}));
