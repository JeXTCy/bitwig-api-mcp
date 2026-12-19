import assert from 'node:assert/strict';import {readFile,writeFile} from 'node:fs/promises';
import {Client} from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import {InMemoryTransport} from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/inMemory.js';
import {createMcp,createService} from '../release-candidates/note-preflight-evidence-20261010/src/server.mjs';
const build=JSON.parse(await readFile(new URL('../release-candidates/note-preflight-evidence-20261010/build-info.json',import.meta.url),'utf8'));
const scope={project:'Owned synthetic batch fixture',projectRootId:'owned-fixture-root',buildId:build.buildId,extensionInstanceId:'00000000-0000-4000-8000-000000000001'},rows=[];
for(const kind of ['guardExecutionUnknown','bindingContextReadEvidence']){
 const raw={success:false,verified:false,executed:false,executionUnknown:false,state:'GUARD_READ_UNKNOWN',error:{code:'GUARD_READ_UNKNOWN',message:'Own synthetic guard fixture'},noAutomaticRetry:true,...(kind==='guardExecutionUnknown'?{guardExecutionUnknown:true}:{bindingContextReadEvidence:{executionUnknown:true}})};
 let calls=0,targetCalls=0,followupCalls=0;const bridge={connected:true,compatible:true,state:{...scope,projectName:scope.project},async call(command){calls++;if(command.path==='owned-target'){targetCalls++;return structuredClone(raw);}if(command.path==='must-not-run'){followupCalls++;throw Error('Subsequent target must not run');}const values={'application.projectName':scope.project,'project.getRootTrackGroup.channelId':scope.projectRootId,'project.getRootTrackGroup.exists':true};assert.ok(Object.hasOwn(values,command.path));return{success:true,verified:true,executed:false,value:values[command.path],observedRevision:1,context:'own-fixture-context'};}};
 const service=createService(bridge),mcp=createMcp(service),client=new Client({name:'own-mvp-batch-guard-baseline',version:'20261018'}),[a,b]=InMemoryTransport.createLinkedPair();
 try{
  await Promise.all([mcp.connect(a),client.connect(b)]);
  const response=await client.callTool({name:'bitwig_batch',arguments:{expectedScope:scope,confirm:true,dryRun:false,steps:[{id:'guard',tool:'bitwig_api_read',arguments:{path:'owned-target'}},{id:'next',tool:'bitwig_api_read',arguments:{path:'must-not-run'}}]}}),result=response.structuredContent;
  assert.equal(response.isError,true);assert.equal(targetCalls,1);assert.equal(followupCalls,0);assert.equal(service.nativeSafety.status.quarantined,true);
  const before=calls,blocked=(await client.callTool({name:'bitwig_api_read',arguments:{path:'must-not-run'}})).structuredContent;assert.equal(blocked.error.code,'NATIVE_SCOPE_QUARANTINED');assert.equal(calls,before);
  rows.push({kind,result,syntheticReceipt:raw,bridgeStubCalls:calls,targetCalls,followupCalls,scopeQuarantined:true,followupBlocked:true,topLevelGuardUnknownPreserved:result.guardExecutionUnknown===true,topLevelExecutionUnknown:result.executionUnknown,realNativeCalls:0});
 }finally{await client.close();await mcp.close();}
}
const report={timestamp:new Date().toISOString(),status:'ACTUAL_SERVICE_SDK_BATCH_GUARD_AGGREGATION_BASELINE_RECORDED',candidateBuildId:build.buildId,rows,confirmedTopLevelGuardFlagOmissions:rows.filter(r=>!r.topLevelGuardUnknownPreserved).length,quarantineAndNoFollowupVerified:true,scope:'Synthetic guard receipts through actual service, batch implementation and MCP SDK. No real Bitwig or Java fault execution.',productSourceChanged:false,fixed:false,realNativeCalls:0,fullGoalComplete:false};
await writeFile(new URL('../docs/MUSIC_MVP_BATCH_GUARD_AGGREGATION_BASELINE_20261018.json',import.meta.url),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:report.status,cases:rows.length,topLevelGuardFlagOmissions:report.confirmedTopLevelGuardFlagOmissions,quarantineAndNoFollowupVerified:true,realNativeCalls:0}));
