import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import net from 'node:net';
import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js';
import {requireNativeCandidate,requireSnapshotPage,requireProtocolAuditRow,verifyProtocolAudit,requireBrowserAcceptance} from '../scripts/browser-budget-verification-core.mjs';
const root=resolve(import.meta.dirname,'..'),prepared=JSON.parse(await readFile(join(root,'docs/BROWSER_BUDGET_CANDIDATE_PREPARATION.json'),'utf8'));
const {createAuditWriter}=await import(pathToFileURL(join(prepared.directory,'src/error-contract-logger.mjs'))),{createContractApp,mountProtocolErrorHandler}=await import(pathToFileURL(join(prepared.directory,'src/error-contract-protocol.mjs'))),{mountMcpSessions}=await import(pathToFileURL(join(prepared.directory,'src/error-contract-sessions.mjs')));
const build='c'.repeat(64),archive='a'.repeat(64),instance='00000000-0000-4000-8000-000000000001',requestId='00000000-0000-4000-8000-000000000002';
const release={localBuildEvidence:'docs/BROWSER_BUDGET_FINAL_CANDIDATE_VERIFICATION.json',buildId:build,archiveSha256:archive},candidate={buildId:build,archiveSha256:archive};
const health=()=>({bitwigConnected:true,buildMatches:true,pendingCommands:0,state:{buildId:build,extensionInstanceId:instance,projectName:'New 1',pendingCommands:0}});
const row=()=>({timestamp:new Date().toISOString(),requestId,tool:'mcp_protocol',error:'INVALID_JSON',executed:false,verified:false,durationMs:1});
test('native candidate guard rejects wrong profile, archive and HTTP/native build before protocol POST',async()=>{
 for(const [r,c,h] of [[{...release,localBuildEvidence:'docs/SESSION_SNAPSHOT_CANDIDATE_VERIFICATION.json'},candidate,health()],[{...release,buildId:'d'.repeat(64)},candidate,health()],[release,{...candidate,archiveSha256:'e'.repeat(64)},health()],[release,candidate,{...health(),buildMatches:false}],[release,candidate,{...health(),state:{...health().state,buildId:'d'.repeat(64)}}]]){
  let posts=0;await assert.rejects(verifyProtocolAudit({release:r,candidate:c,health:async()=>h,post:async()=>{posts++;},readAuditRows:async()=>[]}));assert.equal(posts,0);
 }
});
test('native candidate guard refuses unavailable host, wrong project, unknown instance and both queues',()=>{
 for(const h of [{...health(),bitwigConnected:false},{...health(),pendingCommands:1},{...health(),state:{...health().state,projectName:'Other'}},{...health(),state:{...health().state,extensionInstanceId:'unknown'}},{...health(),state:{...health().state,pendingCommands:1}}])assert.throws(()=>requireNativeCandidate(release,candidate,h));
 assert.deepEqual(requireNativeCandidate(release,candidate,health()),{buildId:build,extensionInstanceId:instance});
});
test('native audit verification exercises actual candidate HTTP middleware and file writer with injected native identity',async()=>{
 const directory=await mkdtemp(join(tmpdir(),'bitwig-native-probe-local-')),reservation=net.createServer();await new Promise(r=>reservation.listen(0,'127.0.0.1',r));const port=reservation.address().port;await new Promise(r=>reservation.close(r));
 const app=createContractApp({port,audit:createAuditWriter(directory)});let dawCommands=0;
 const sessions=mountMcpSessions(app,()=>{dawCommands++;return new McpServer({name:'own-native-probe-fixture',version:'1'});});mountProtocolErrorHandler(app);
 const server=await new Promise(r=>{const s=app.listen(port,'127.0.0.1',()=>r(s));}),endpoint=new URL('http://127.0.0.1:'+port+'/mcp');
 try{
  const result=await verifyProtocolAudit({release,candidate,health:async()=>health(),post:async body=>{const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json, text/event-stream'},body});return{status:response.status,body:await response.json()};},readAuditRows:async id=>(await readFile(join(directory,'audit.jsonl'),'utf8')).trim().split('\n').map(JSON.parse).filter(r=>r.requestId===id)});
  assert.equal(result.actualProtocolHttpChecks,2);assert.equal(dawCommands,0);assert.equal(result.dawCommands,0);assert.equal(result.fullGoalComplete,false);
  assert.deepEqual(result.checks.map(c=>c.code),['INVALID_JSON','MCP_SESSION_REQUIRED']);assert.equal(result.ownSessionsCreated,0);
 }finally{await sessions.close();await new Promise(r=>server.close(r));}
});
test('native audit verification refuses an audit-write failure rather than trusting HTTP400',async()=>{
 let posts=0;await assert.rejects(verifyProtocolAudit({release,candidate,health:async()=>health(),post:async()=>{posts++;return{status:400,body:{error:{data:{requestId,executed:false,verified:false,auditError:'AUDIT_WRITE_FAILED',error:{code:'INVALID_JSON'}}}}};},readAuditRows:async()=>[row()]}));assert.equal(posts,1);
});
test('native audit verification rejects missing or duplicate stored request correlation',async()=>{
 for(const rows of [[],[row(),row()]])await assert.rejects(verifyProtocolAudit({release,candidate,health:async()=>health(),post:async()=>({status:400,body:{error:{data:{requestId,executed:false,verified:false,error:{code:'INVALID_JSON'}}}}}),readAuditRows:async()=>rows}));
});
test('native file audit proof rejects payloads, caller strings and fabricated execution success',()=>{
 for(const value of [{...row(),headers:{private:'payload'}},{...row(),actual:{nested:1}},{...row(),actual:'private-value'},{...row(),requested:NaN},{...row(),executed:true},{...row(),requestId:instance},{...row(),targetHash:'private-path'},{...row(),durationMs:Infinity},{...row(),timestamp:'private-text'}])assert.throws(()=>requireProtocolAuditRow(value,requestId,'INVALID_JSON'));
 requireProtocolAuditRow(row(),requestId,'INVALID_JSON');
});
const identity={project:'New 1',projectRootId:instance};
function page(){const sample={value:false};return{executed:false,atomic:false,selectionChanged:false,bankPagingChanged:false,projectIdentity:identity,success:true,verified:true,data:{'transport.isPlaying':sample},entries:[{target:'transport.isPlaying',verified:true,state:'OBSERVED_VALUE_READ',sample,observedRevision:1}],coverage:{prefix:'transport.',offset:0,limit:7,completeProjectState:false,crossPageAtomic:false,returnedEntries:1,valuesRead:1,failedValues:0,unavailableTargets:0}};}
const options={prefix:'transport.',offset:0,limit:7,identity};
test('native snapshot page validation requires explicit scope, observed values and preserved navigation',()=>{
 assert.deepEqual(requireSnapshotPage(page(),options),['transport.isPlaying']);
 for(const p of [{...page(),atomic:true},{...page(),projectIdentity:{...identity,projectRootId:requestId}},{...page(),selectionChanged:true},{...page(),coverage:{...page().coverage,completeProjectState:true}},{...page(),entries:[{...page().entries[0],observedRevision:0}]},{...page(),entries:[...page().entries,...page().entries],coverage:{...page().coverage,returnedEntries:2,valuesRead:2}}])assert.throws(()=>requireSnapshotPage(p,options));
});
test('snapshot missing observation must remain an explicit partial error without a fake confirmed value',()=>{
 const p=page();p.success=false;p.verified=false;p.error={code:'SNAPSHOT_INCOMPLETE'};p.data={};p.entries=[{target:'transport.isPlaying',verified:false,state:'VALUE_NOT_VERIFIED',error:{code:'OBSERVATION_NOT_READY'}}];p.coverage.valuesRead=0;p.coverage.failedValues=1;requireSnapshotPage(p,options);
 assert.throws(()=>requireSnapshotPage({...p,success:true},options));assert.throws(()=>requireSnapshotPage({...p,data:{'transport.isPlaying':{value:false}}},options));
});
function browserProof(){
 const search=(offset,end)=>({arguments:{query:'',offset,limit:1024-offset},clientDurationMs:16000,result:{success:true,verified:true,atomic:false,resultSetIdentityVerified:false,budgetIsSoft:true,budgetMs:15000,elapsedMs:offset===0?15001:50,requestedRange:{offset,limit:1024-offset},inspectedRange:{offset,endExclusive:end},scannedEntries:end-offset,unavailableEntries:0,namesRead:end-offset,totalEntries:8,results:Array.from({length:end-offset},(_,i)=>({index:offset+i,name:'Device '+(offset+i)})),nextOffset:end<8?end:null,requestedRangeComplete:end===8,complete:false,timeBudgetExhausted:end<8}});
 return{status:'BROWSER_BUDGET_CURRENT_NATIVE_BROWSER_BUDGET_SCOPE_PASS',buildId:build,extensionInstanceId:instance,ownedTrackId:requestId,ownedTrackRemoved:true,baselineRestored:true,browserClosed:true,searches:[search(0,4),search(4,8)],independentNameChecks:[0,7].map(index=>({index,name:'Device '+index,result:{success:true,verified:true,inspectedRange:{offset:index,endExclusive:index+1},results:[{index,name:'Device '+index}],totalEntries:8}}))};
}
test('browser evidence validation uses actual contiguous results and independent names rather than only a PASS label',()=>{
 assert.deepEqual(requireBrowserAcceptance(browserProof(),build,instance),{scannedEntries:8,totalEntries:8,nativeBudgetExhaustions:1,completeGlobalCatalog:true});
});
test('browser acceptance rejects timeout, unmeasured budget and missing progress or skipped indices',()=>{
 for(const change of [p=>{p.searches[0].clientDurationMs=60000;},p=>{p.searches[0].result.elapsedMs=14;},p=>{p.searches[0].result.scannedEntries=0;},p=>{p.searches[1].arguments.offset=5;},p=>{p.searches[0].result.results[1].index=2;},p=>{p.searches[0].result.resultSetIdentityVerified=true;},p=>{p.searches[0].result.unavailableEntries=1;}]){const p=browserProof();change(p);assert.throws(()=>requireBrowserAcceptance(p,build,instance));}
});
test('browser acceptance rejects changed independent names and duplicate probes of one index',()=>{
 for(const change of [p=>{p.independentNameChecks[1].name='Changed';p.independentNameChecks[1].result.results[0].name='Changed';},p=>{p.independentNameChecks=[p.independentNameChecks[0],p.independentNameChecks[0]];}]){const p=browserProof();change(p);assert.throws(()=>requireBrowserAcceptance(p,build,instance));}
});
test('browser acceptance rejects stale native instance or missing own cleanup and baseline restoration',()=>{
 for(const change of [p=>{p.extensionInstanceId=requestId;},p=>{p.buildId='d'.repeat(64);},p=>{p.ownedTrackRemoved=false;},p=>{p.baselineRestored=false;},p=>{p.browserClosed=false;}]){const p=browserProof();change(p);assert.throws(()=>requireBrowserAcceptance(p,build,instance));}
});
