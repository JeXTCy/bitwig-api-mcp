// Project-local read-only factory inspection and disconnected SDK plan checks.
import assert from 'node:assert/strict';import {readFile,writeFile} from 'node:fs/promises';import {createHash} from 'node:crypto';
import {Client} from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import {InMemoryTransport} from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/inMemory.js';
import {createMcp,createService} from '../release-candidates/note-preflight-evidence-20261010/src/server.mjs';
import {inspectDeviceSourceFile} from '../release-candidates/note-preflight-evidence-20261010/src/device-insertion.mjs';
const j=async path=>JSON.parse(await readFile(path,'utf8')),sha=b=>createHash('sha256').update(b).digest('hex');
assert.equal(process.argv.length,3);const config=await j(process.argv[2]),p=await j(config.prepared),old=await j(config.previousContracts);
assert.match(config.outputPrefix,/^docs\/[A-Z0-9_]{1,80}$/);
for(const f of p.sourceTree)assert.equal(sha(await readFile(f.path)),f.sha256,f.path);
let calls=0;const bridge={connected:false,state:null,async call(){calls++;assert.fail('No Bitwig bridge entry allowed.');}},mcp=createMcp(createService(bridge)),client=new Client({name:'own-direct-music-host-evidence',version:'20261018'}),[a,b]=InMemoryTransport.createLinkedPair();
let tools,baseResult,invalidResult;const queries=[];
try{
 await Promise.all([mcp.connect(a),client.connect(b)]);tools=JSON.parse(JSON.stringify((await client.listTools()).tools));assert.equal(tools.length,191);
 for(let i=0;i<tools.length;i++)assert.equal(JSON.stringify(tools[i]),JSON.stringify(old.tools[i]),tools[i].name);
 for(const query of ['Polysynth','FM-4','Drum Machine','Sampler']){
  const response=await client.callTool({name:'bitwig_find_device_files',arguments:{query,match:'exact',limit:8}}),r=response.structuredContent;
  assert.equal(response.isError,false);assert.equal(r.files.length,1);
  const candidates=[];for(const file of r.files){const inspected=await inspectDeviceSourceFile(file.source);assert.equal(file.source.expectedSha256,file.sha256);assert.equal(inspected.sha256,file.sha256);assert.equal(inspected.bytes,file.bytes);candidates.push({name:file.name,source:file.source,sha256:file.sha256,bytes:file.bytes});}
  queries.push({query,candidates,nativeInsertionVerified:false});
 }
 const args=await j('docs/MUSIC_MVP_20261025_OFFLINE_TEMPLATE.json');assert.equal(args.dryRun,true);
 baseResult=(await client.callTool({name:'bitwig_build_production',arguments:args})).structuredContent;
 assert.equal(baseResult.success,true);assert.equal(baseResult.executed,false);assert.equal(baseResult.verified,false);assert.equal(baseResult.noteCount,156);assert.equal(baseResult.stepsPlanned,84);assert.equal(baseResult.coverage.tracks,4);assert.equal(baseResult.coverage.clips,20);
 for(const flag of ['arrangerTimelineVerified','persistenceVerified','audioVerified'])assert.equal(baseResult[flag],false);
 const invalid=structuredClone(args);invalid.dryRun=false;invalid.tracks[0].clips[0].notes=[{channel:0,step:0,pitch:60,velocity:90,duration:.625},{channel:0,step:2,pitch:60,velocity:90,duration:.25}];
 invalidResult=(await client.callTool({name:'bitwig_build_production',arguments:invalid})).structuredContent;
 assert.equal(invalidResult.error.code,'INVALID_ARGUMENTS');assert.equal(invalidResult.executed,false);assert.equal(invalidResult.executionUnknown,false);assert.equal(calls,0);
}finally{await client.close();await mcp.close();}
const matrix=await j(old.matrix),contractSha=sha(JSON.stringify(tools));assert.equal(contractSha,old.toolContractsSha256);
Object.assign(matrix,{timestamp:new Date().toISOString(),status:'SAME_191_CONTRACTS_PRODUCTION_LAYOUT_PARITY_OFFLINE_NO_NATIVE_ACCEPTANCE',candidateBuildId:p.candidateBuildId,toolContractsSha256:contractSha,previousSchemaPlan:old.matrix,sourceInventory:config.outputPrefix+'_CONTRACTS.json'});
for(const row of matrix.entries){row.buildId=p.candidateBuildId;row.extensionInstanceId=null;assert.equal(row.status,'NOT_TESTED');assert.equal(row.fullyAccepted,false);assert.deepEqual(row.nativeEvidence,[]);for(const v of row.variants){assert.equal(v.lastNativeStatus,'NOT_TESTED');assert.equal(v.fullyAccepted,false);assert.deepEqual(v.nativeEvidence,[]);}}
assert.equal(matrix.entries.reduce((n,r)=>n+r.variants.length,0),1228);
const matrixPath=config.outputPrefix+'_TOOL_VARIANT_PLAN.json';await writeFile(matrixPath,JSON.stringify(matrix,null,2)+'\n',{flag:'wx'});
const contract={timestamp:new Date().toISOString(),status:'FRESH_SDK_ALL_191_TOOL_CONTRACTS_IDENTICAL',candidateBuildId:p.candidateBuildId,toolCount:191,tools,toolContractsSha256:contractSha,matrix:matrixPath,matrixSha256:sha(await readFile(matrixPath)),finiteVariants:1228,nativeCalls:0,nativeVerified:false};
await writeFile(config.outputPrefix+'_CONTRACTS.json',JSON.stringify(contract,null,2)+'\n',{flag:'wx'});
const host={timestamp:new Date().toISOString(),status:'ACTUAL_FACTORY_FILE_INSPECTION_AND_DIRECT_MCP_LAYOUT_PLAN_VERIFIED_OFFLINE',candidateBuildId:p.candidateBuildId,
 factoryQueries:queries,directFoundation:{template:'docs/MUSIC_MVP_20261025_OFFLINE_TEMPLATE.json',coverage:baseResult.coverage,noteCount:156,steps:84,plan:baseResult.plan,sourceFileImports:0},
 overlapPreflight:{error:invalidResult.error.code,executed:invalidResult.executed,executionUnknown:invalidResult.executionUnknown},
 actualSdkToolCalls:6,bridgeCalls:calls,nativeCalls:0,counts:{PASS_PARTIAL:2,NOT_TESTED:189,passFull:0},
 coverageScope:'Only four actual installed file queries and local pinned source preflight, one actual SDK production dry plan and one rejected overlap; not general native tool coverage.',
 nativeInsertionVerified:false,nativeProductionVerified:false,historicalDurationCauseProven:false,arrangerTimelineVerified:false,persistenceVerified:false,audioVerified:false,fullGoalComplete:false};
await writeFile(config.outputPrefix+'_HOST_EVIDENCE.json',JSON.stringify(host,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:host.status,candidateBuildId:p.candidateBuildId,contractsIdentical:191,finiteVariants:1228,actualSdkToolCalls:6,nativeCalls:0}));
