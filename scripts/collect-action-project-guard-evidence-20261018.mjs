import assert from 'node:assert/strict';import {readFile,writeFile} from 'node:fs/promises';import {createHash} from 'node:crypto';
import {Client} from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import {InMemoryTransport} from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/inMemory.js';
import {createMcp,createService} from '../release-candidates/note-preflight-evidence-20261010/src/server.mjs';
import {inspectDeviceSourceFile} from '../release-candidates/note-preflight-evidence-20261010/src/device-insertion.mjs';
import {argumentFacts,finiteSelectors} from './tool-input-variants.mjs';
const j=async p=>JSON.parse(await readFile(p,'utf8')),sha=b=>createHash('sha256').update(b).digest('hex');
const p=await j('docs/ACTION_PROJECT_GUARD_PACKAGE_PREPARED_20261018.json'),old=await j('docs/PRODUCTION_MARKERS_20261018_CONTRACTS.json'),extensions=await j('release-candidates/note-preflight-evidence-20261010/test/action-project-guard-contract-extension.json');
for(const f of p.sourceTree)assert.equal(sha(await readFile(f.path)),f.sha256,f.path);
let calls=0;const bridge={connected:false,state:null,async call(){calls++;assert.fail('No Bitwig access permitted.');}},mcp=createMcp(createService(bridge)),client=new Client({name:'own-production-marker-evidence',version:'20261018'}),[a,b]=InMemoryTransport.createLinkedPair();
let tools,foundation,markerResult,invalidResult;const queries=[],changed=[];
try{
 await Promise.all([mcp.connect(a),client.connect(b)]);tools=JSON.parse(JSON.stringify((await client.listTools()).tools));assert.equal(tools.length,191);
 for(const tool of tools){const prior=old.tools.find(t=>t.name===tool.name);assert.ok(prior);const restored=structuredClone(tool),extension=tool.name==='bitwig_invoke_action'?extensions:null;
  if(extension){assert.equal(tool.description,extension.description);assert.deepEqual(tool.inputSchema.properties.projectGuard,extension.projectGuard);assert.ok(!tool.inputSchema.required?.includes('projectGuard'));delete restored.inputSchema.properties.projectGuard;assert.deepEqual(tool.inputSchema.properties.preconditions.items.properties.observedRevision,extension.observedRevision);delete restored.inputSchema.properties.preconditions.items.properties.observedRevision;restored.description=prior.description;changed.push(tool.name);}
  assert.deepEqual(restored,prior,tool.name);
 }
 assert.deepEqual(changed,['bitwig_invoke_action']);
 for(const query of ['Polysynth','FM-4','Drum Machine','Sampler']){
  const response=await client.callTool({name:'bitwig_find_device_files',arguments:{query,match:'exact',limit:8}}),r=response.structuredContent;assert.equal(response.isError,false);assert.equal(r.files.length,1);
  const candidates=[];for(const file of r.files){const inspected=await inspectDeviceSourceFile(file.source);assert.equal(file.source.expectedSha256,file.sha256);assert.equal(inspected.sha256,file.sha256);assert.equal(inspected.bytes,file.bytes);candidates.push({name:file.name,source:file.source,sha256:file.sha256,bytes:file.bytes});}queries.push({query,candidates,nativeInsertionVerified:false});
 }
 const base=await j('docs/MUSIC_MVP_20261025_OFFLINE_TEMPLATE.json'),markers=await j('docs/MUSIC_MVP_20261025_DIRECT_MARKER_TEMPLATE.json');assert.equal(base.dryRun,true);assert.equal(markers.dryRun,true);
 foundation=(await client.callTool({name:'bitwig_build_production',arguments:base})).structuredContent;
 markerResult=(await client.callTool({name:'bitwig_build_production',arguments:markers})).structuredContent;
 for(const r of [foundation,markerResult]){assert.equal(r.success,true);assert.equal(r.executed,false);assert.equal(r.verified,false);assert.equal(r.noteCount,156);assert.equal(r.coverage.tracks,4);assert.equal(r.coverage.clips,20);for(const flag of ['arrangerTimelineVerified','persistenceVerified','audioVerified'])assert.equal(r[flag],false);}
 assert.equal(foundation.stepsPlanned,84);assert.equal(markerResult.stepsPlanned,105);assert.equal(markerResult.cueMarkerCount,5);assert.equal(markerResult.cueMarkerMetadataVerified,false);assert.equal(markerResult.requestedFinalTransportPositionBeats,112);assert.equal(markerResult.transportRestoredAutomatically,false);
 const invalid=structuredClone(markers);delete invalid.cueMarkers.acknowledgeTransportPositionChanges;
 invalidResult=(await client.callTool({name:'bitwig_build_production',arguments:invalid})).structuredContent;
 assert.equal(invalidResult.error.code,'INVALID_ARGUMENTS');assert.equal(invalidResult.executed,false);assert.equal(invalidResult.executionUnknown,false);const guarded=(await client.callTool({name:'bitwig_invoke_action',arguments:{actionId:'EXPLICIT_OFFLINE_CATALOG_PLACEHOLDER',confirm:true,dryRun:true,projectGuard:{expectedScope:{project:'OWN_OFFLINE_FIXTURE',projectRootId:'OFFLINE_NO_ROOT',buildId:'0'.repeat(64),extensionInstanceId:'00000000-0000-4000-8000-000000000000'},expectedAction:{name:'OFFLINE_ONLY',menu:'OFFLINE_ONLY'},requireStopped:true,expectedModified:true}}})).structuredContent;assert.equal(guarded.executed,false);assert.equal(guarded.error.code,'STALE_TARGET');assert.equal(calls,0);
}finally{await client.close();await mcp.close();}
const matrix=await j(old.matrix),contractSha=sha(JSON.stringify(tools));let count=0;
// Independently reproduce the established finite planner against every previous
// row before deriving current rows. No old native acceptance is transferred.
for(const tool of old.tools){const row=matrix.entries.find(r=>r.tool===tool.name);assert.deepEqual(finiteSelectors(tool.inputSchema),row.variants.map(v=>v.selector),tool.name);}
for(const row of matrix.entries){const tool=tools.find(t=>t.name===row.tool),selectors=finiteSelectors(tool.inputSchema);assert.deepEqual(selectors,row.variants.map(v=>v.selector),row.tool);
 row.buildId=p.candidateBuildId;row.extensionInstanceId=null;row.status='NOT_TESTED';row.fullyAccepted=false;row.nativeEvidence=[];row.localEvidence=[];row.schemaSha256=sha(JSON.stringify(tool.inputSchema));row.argumentCoverage=argumentFacts(tool.inputSchema);row.publicAnnotations=tool.annotations;
 for(const variant of row.variants){variant.lastNativeStatus='NOT_TESTED';variant.fullyAccepted=false;variant.nativeEvidence=[];count++;}
}
assert.equal(count,1228);const prefix='docs/ACTION_PROJECT_GUARD_20261018',matrixPath=prefix+'_TOOL_VARIANT_PLAN.json';
Object.assign(matrix,{timestamp:new Date().toISOString(),status:'SCHEMA_DERIVED_OPTIONAL_ACTION_PROJECT_GUARD_NO_NATIVE_ACCEPTANCE',candidateBuildId:p.candidateBuildId,toolContractsSha256:contractSha,sourceInventory:prefix+'_CONTRACTS.json',previousSchemaPlan:old.matrix,contractChange:'Optional invoke_action.projectGuard and preconditions.observedRevision plus one exact description. Other inputs unchanged;1228 finite selectors remain non-exhaustive for names, paths, revisions and state-dependent effects.'});
await writeFile(matrixPath,JSON.stringify(matrix,null,2)+'\n',{flag:'wx'});
const contract={timestamp:new Date().toISOString(),status:'FRESH_SDK_191_CONTRACTS_EXACT_OPTIONAL_ACTION_PROJECT_GUARD',candidateBuildId:p.candidateBuildId,tools,toolCount:191,toolContractsSha256:contractSha,previousToolContractsSha256:old.toolContractsSha256,changedDescriptions:changed,optionalInputAdditions:{bitwig_invoke_action:['projectGuard','preconditions[].observedRevision']},allOtherFieldsIdentical:true,matrix:matrixPath,matrixSha256:sha(await readFile(matrixPath)),finiteVariants:count,nativeCalls:0,nativeVerified:false};
await writeFile(prefix+'_CONTRACTS.json',JSON.stringify(contract,null,2)+'\n',{flag:'wx'});
const host={timestamp:new Date().toISOString(),status:'ACTUAL_FACTORY_PRODUCTION_AND_ACTION_GUARD_SCHEMA_PREFLIGHT_VERIFIED_OFFLINE',candidateBuildId:p.candidateBuildId,
 factoryQueries:queries,directFoundation:{template:'docs/MUSIC_MVP_20261025_OFFLINE_TEMPLATE.json',coverage:foundation.coverage,noteCount:156,steps:84,sourceFileImports:0},
 directMarkerFoundation:{template:'docs/MUSIC_MVP_20261025_DIRECT_MARKER_TEMPLATE.json',templateSha256:sha(await readFile('docs/MUSIC_MVP_20261025_DIRECT_MARKER_TEMPLATE.json')),coverage:markerResult.coverage,noteCount:156,steps:105,cueMarkerCount:5,requestedFinalTransportPositionBeats:112,plan:markerResult.plan,sourceFileImports:0,executable:false},
 acknowledgementPreflight:{error:invalidResult.error.code,executed:invalidResult.executed},actualSdkToolCalls:8,bridgeCalls:calls,nativeCalls:0,
 counts:{PASS_PARTIAL:3,NOT_TESTED:188,passFull:0},coverageScope:'Actual four installed factory file queries/local pinned preflight plus two actual production dry plans and schema rejection. One guarded Action dry request additionally rejected before any native access on a disconnected bridge; this is schema/pre-dispatch evidence only. No native Action/save/Arranger acceptance.',
 nativeInsertionVerified:false,nativeProductionVerified:false,nativeMarkerVerified:false,nativeActionVerified:false,actionProjectGuardScopeReadVerified:false,historicalDurationCauseProven:false,arrangerTimelineVerified:false,persistenceVerified:false,audioVerified:false,fullGoalComplete:false};
await writeFile(prefix+'_HOST_EVIDENCE.json',JSON.stringify(host,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:host.status,toolCount:191,changedDescriptions:changed,finiteVariants:count,steps:105,actualSdkToolCalls:8,nativeCalls:0}));
