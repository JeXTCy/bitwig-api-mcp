// Files and in-memory SDK metadata only. No native/HTTP/app/process actions.
import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
import {constants} from 'node:fs';
import {resolve,join} from 'node:path';
import {EventEmitter} from 'node:events';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {withOfflineHostImportGuards} from './check-controlled-host-entry-20261019.mjs';
import {g0SdkRuntimePaths} from './check-controlled-g0-mcp-sources-20261019.mjs';
import {a1BuildId,a1ArchiveSha256} from './a1-native-readiness-20261019.mjs';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex');
const readJson=async p=>JSON.parse((await readFile(resolve(root,p),'utf8')).replace(/^\uFEFF/,''));
const native=await readJson('docs/CC53B7_NATIVE_PRODUCTION_WAVE_20261019.json');
const source=resolve(root,'logs/native-priority-TEST-20261014/post-context-musical-ranged-saved-20261016.bwproject'),baselineSha='b4c4d1e09aced0b8b6afd47ecb542394a1ce89e1f10d1a2d7bdf88abc72170c9';
assert.equal(sha(await readFile(source)),baselineSha);
const name='MCP TEST Save Acceptance a1dedf 20261019',ownDirectory=resolve(root,'logs/native-priority-TEST-20261014',name),file=join(ownDirectory,name+'.bwproject');
await mkdir(ownDirectory);await copyFile(source,file,constants.COPYFILE_EXCL);assert.equal(sha(await readFile(file)),baselineSha);
const directory='logs/a1-native-g0-g7-20261019';await mkdir(resolve(root,directory));
const {value:tools,attempts}=await withOfflineHostImportGuards(async()=>{
 const [{createMcp,createService},{createAssignedProjectSaveFeature},{Client},{InMemoryTransport}]=await Promise.all([
  import('../builds/project-save-integration-workspace-20261019/src/server.mjs'),import('../builds/project-save-integration-workspace-20261019/src/assigned-project-save-feature.mjs'),
  import('../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js'),import('../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/inMemory.js')]);
 const b=new EventEmitter();Object.assign(b,{connected:false,compatible:false,state:null,async call(){throw Error('NO_NATIVE_PROVIDER_ALLOWED');}});const s=createService(b);s.assignedProjectSave=createAssignedProjectSaveFeature(s,{candidate:{buildId:a1BuildId,archiveSha256:a1ArchiveSha256},record:async()=>{}});
 const m=createMcp(s),c=new Client({name:'a1-contract-only',version:'1'}),[a,z]=InMemoryTransport.createLinkedPair();await m.connect(a);await c.connect(z);try{return(await c.listTools()).tools;}finally{await c.close();await m.close();}
});assert.deepEqual(attempts,[]);assert.equal(tools.length,192);
const contractsPath='docs/A1_G0_TOOL_CONTRACTS_20261019.json';await writeFile(resolve(root,contractsPath),JSON.stringify({candidateBuildId:a1BuildId,tools,metadataOnly:true,nativeCalls:0},null,2)+'\n',{flag:'wx'});
const sources=[
 'scripts/a1-native-scope-20261019.mjs','scripts/a1-native-boundary-20261019.mjs','scripts/a1-native-readiness-20261019.mjs','scripts/a1-native-host-control-20261019.mjs','scripts/a1-native-file-checks-20261019.mjs',
 'scripts/run-a1-native-test-host-20261019.mjs','scripts/run-a1-g0-20261019.mjs','scripts/check-a1-native-plan-20261019.mjs','scripts/install-a1-native-candidate-20261019.ps1','scripts/check-a1-g0-sources-20261019.mjs',
 ...['assessment','collector','attempt-journal','journal-readback','session-runner','mcp-adapter'].map(n=>'scripts/a1-g0-'+n+'-20261019.mjs'),
 'scripts/check-controlled-g0-plan-20261019.mjs','scripts/check-controlled-host-entry-20261019.mjs','scripts/cc53b7-reopen-readonly-policy-20261019.mjs','scripts/native-receipt-sink.mjs',
 'scripts/controlled-native-install-io-20261019.ps1','scripts/bitwig-process-guard.ps1',contractsPath,...await g0SdkRuntimePaths()];
const records=await Promise.all(sources.map(async path=>({path,sha256:sha(await readFile(resolve(root,path)))})));
const original=await readJson('docs/MUSIC_MVP_NATIVE_ACCEPTANCE_PLAN_20261018.json');
const target={expectedProjectName:name,file,sha256:baselineSha};
const plan={timestamp:new Date().toISOString(),status:'A1_CONTROLLED_NATIVE_TRANSITION_PREPARED_NOT_AUTHORIZED',decision:'A1_EXPLICIT_NATIVE_DECISION_PENDING',executable:false,nativeActionsAllowed:false,
 candidateBuildId:a1BuildId,candidateArchiveSha256:a1ArchiveSha256,personalWorkReadyConfirmed:true,userDecision:'CONDITIONAL_NATIVE_RELEASE_READY_CONFIRMED',
 protectedProjects:['New 1','all personal projects'],personalProjectActionsAllowed:false,
 target,controlledHostStartTarget:target,fixture:{source,sourceSha256:baselineSha,newIndependentCopyPrepared:true,oldUnsafeTargetReused:false},
 markerName:'MCP TEST Save Probe a1dedf 20261019',
 bounds:{markerCreate:1,markerRename:1,saveAction:1,transportPositionWrites:0,playback:0,recording:0,globalSettings:0,initialExtensionSwaps:1,bitwigRestarts:1,initialOwnHostReplacement:1},
 holdResolution:{authorized:false,completed:false,historicalUnknownPreserved:true,historicalResult:'EXECUTION_UNKNOWN',reference:'docs/CC53B7_REOPEN_AFTER_CONTROLLED_HOST_REBIND_20261019.jsonl',
   allowedOnlyAfterExplicitDecision:'Close only fully identified own TEST tabs without saving and stop the exact own quarantined host; no personal project actions, no unknown write repeat/undo/reset.'},
 preservedInstalledBaseline:{path:'builds/scope-terminal-candidate-20261019-cc53b711f479/Bitwig-API-MCP.bwextension',sha256:'2c075c66dc0b3d75942371c7a2aaf93a8a080426c2b99de397dc78cfa8ba896b',reuseAsBackup:true},
 priorities:[original.priorities.find(p=>p.id==='P0')],controlledG0McpAdapterPreparation:{path:contractsPath,sha256:sha(await readFile(resolve(root,contractsPath)))},
 run:{directory,bridgeJournal:directory+'/bridge.ndjson',g0Journal:directory+'/controlled-g0-attempt.jsonl',g0ContextFile:directory+'/g0-context.json',g0ResultFile:directory+'/g0-result.json',admissionFile:directory+'/trusted-admission.json'},
 sources:records,historicalEvidence:[...native.journals.map(({path,sha256})=>({path,sha256})),{path:native.ownTestFile,sha256:native.ownTestFileSha256},{path:source,sha256:baselineSha}],
 phases:['Explicit transition decision and evidence-preserving held-scope resolution','Close Bitwig only if every affected tab is proven own TEST and no personal work is affected','Install exact A1 archive with retained cc53b7 fallback, once; no process stops by installer','Controlled Bitwig launch; open exact fresh own TEST copy and independently observe identity','Own A1 host starts G0-only; exact25 read schedule, fresh UI/OS receipts and durable journal replay','Only after accepted G0: one marker at the already observed free current position, then own created-row rename; independent double reads','One private host-issued Save admission; exact Save action once, later flag and changed-file reads; stop on UNKNOWN','Reopen/content acceptance is a later separately prepared safe read-only phase; never reopen the held historical chain'],
 nativeG0Passed:false,mcpSaveVerified:false,reopenVerified:false,installationPerformed:false,fullGoalComplete:false};
await writeFile(resolve(root,'docs/A1_NATIVE_G0_G7_PREPARED_PLAN_20261019.json'),JSON.stringify(plan,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:plan.status,metadataTools:tools.length,sources:records.length,ownFile:file,nativeActions:0,executable:false}));
