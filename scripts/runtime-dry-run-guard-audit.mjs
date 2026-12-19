import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {equivalentContent as same} from '../src/tracks.mjs';
const root=resolve(import.meta.dirname,'..'),client=new Client({name:'bitwig-dry-run-guard-audit',version:'1'}),checks=[],responses=[];
if(process.argv.length!==2)throw Error('Ausschließlich lesende und ausdrücklich dryRun=true Prüfungen; keine Optionen.');
const assert=(v,m)=>{if(!v)throw Error(m);},check=(name,pass,details={})=>checks.push({name,pass:pass===true,...details});
const initialHealth=await fetch('http://127.0.0.1:8875/health').then(r=>r.json()),buildId=initialHealth.state?.buildId;
assert(initialHealth.bitwigConnected&&initialHealth.buildMatches&&initialHealth.state.projectName==='New 1'&&initialHealth.state.playing===false&&initialHealth.pendingCommands===0&&initialHealth.state.pendingCommands===0,'RUNNING_STOPPED_NEW1_MATCHING_BUILD_REQUIRED');
let before,after,fatal;const startedAt=new Date().toISOString();
async function call(name,args={}){
 if(['bitwig_api_set_value','bitwig_transport','bitwig_api_invoke'].includes(name)&&args.dryRun!==true)throw Error('NON_DRY_WRITE_BLOCKED_BY_AUDIT');
 try{const raw=await client.callTool({name,arguments:args},undefined,{timeout:20000});let r=raw.structuredContent;if(!r){try{r=JSON.parse(raw.content?.[0]?.text||'{}');}catch{r={success:false,verified:false,clientInterpretation:'unstructured_mcp_tool_result',error:{code:'CLIENT_UNSTRUCTURED_MCP_TOOL_RESULT'}};}}return {raw,r};}
 catch(error){if(error.code===-32602)return {raw:{isError:true},r:{success:false,error:{code:'MCP_INVALID_PARAMS'}}};throw error;}
}
async function read(path,mode='normalized'){const {r}=await call('bitwig_api_read',{path,mode});assert(r.success===true&&r.verified===true,'BASELINE_READ_UNVERIFIED');return r;}
async function capture(){
 const rootId=(await read('project.getRootTrackGroup.channelId')).value,project=(await read('application.projectName')).value,playing=(await read('transport.isPlaying')).value;
 const volume=await read('tracks.0.volume'),mute=await read('tracks.0.mute'),tempo=await read('transport.tempo','raw');
 const scenes=(await call('bitwig_get_scene_selection')).r,tracks=(await call('bitwig_get_track_selection')).r;
 assert(scenes.verified===true&&scenes.complete===true&&tracks.verified===true&&tracks.complete===true,'SELECTION_BASELINE_UNVERIFIED');
 const state={rootId,project,playing,firstTrackId:(await read('tracks.0.channelId')).value,volume:volume.value,mute:mute.value,tempo:tempo.value,viewport:(await read('scenes.scrollPosition')).value,sceneCount:scenes.totalItems,sceneSelection:scenes.selectedSceneIndices,sceneMetadata:scenes.scenes.map(s=>({index:s.sceneIndex,name:s.name})),primaryTrackId:tracks.primaryTrackId,editorTrackIds:tracks.editorTrackIds,mixerTrackIds:tracks.mixerTrackIds};
 assert((await read('project.getRootTrackGroup.channelId')).value===rootId&&project==='New 1'&&playing===false,'PROJECT_CHANGED_DURING_CAPTURE');return {state,volume,mute,tempo};
}
async function probe(name,tool,args,expect){
 const {raw,r}=await call(tool,args);responses.push({name,tool,args,result:r,isError:raw.isError===true});
 check(name,expect(raw,r),{errorCode:r.error?.code||null,state:r.state||null,success:r.success??null,verified:r.verified??null,executed:r.executed??null});
}
try{
 await client.connect(new StreamableHTTPClientTransport(new URL('http://127.0.0.1:8875/mcp')));before=await capture();
 const desired=before.volume.value<0.99?before.volume.value+0.01:before.volume.value-0.01;
 await probe('Valid volume dry run exposes plan without claiming changed state','bitwig_api_set_value',{path:'tracks.0.volume',value:desired,expectedCurrent:before.volume.value,dryRun:true},(_,r)=>r.success===true&&r.state==='DRY_RUN'&&r.executed===false&&r.verified===false&&same(r.previous,before.volume.value)&&same(r.requested,desired));
 await probe('Natural BPM dry run preserves previous raw tempo','bitwig_transport',{action:'tempo',value:'150 BPM',dryRun:true},(_,r)=>r.success===true&&r.state==='DRY_RUN'&&r.executed===false&&r.verified===false&&same(r.previous,before.tempo.value)&&r.requested===150);
 await probe('Stale compare-and-set rejects even a dry run','bitwig_api_set_value',{path:'tracks.0.volume',value:desired,expectedCurrent:before.volume.value===0?1:0,dryRun:true},(_,r)=>r.success===false&&r.error?.code==='CONCURRENT_CHANGE');
 await probe('Dry run must reject out-of-range normalized value','bitwig_api_set_value',{path:'tracks.0.volume',value:-0.01,dryRun:true},(_,r)=>r.success===false&&r.error?.code==='VALUE_OUT_OF_RANGE');
 await probe('Dry run must reject boolean type mismatch','bitwig_api_set_value',{path:'tracks.0.mute',value:'true',dryRun:true},(_,r)=>r.success===false&&r.error?.code==='INVALID_VALUE');
 await probe('Dry run must reject a read-only public value','bitwig_api_set_value',{path:'application.projectName',value:'New 1 dry-run-only',dryRun:true},(_,r)=>r.success===false&&r.error?.code==='VALUE_READ_ONLY');
 await probe('Getter tool rejects selection command before invoke','bitwig_api_query',{path:'application',method:'selectNone'},(_,r)=>r.success===false&&r.error?.code==='QUERY_NOT_READ_ONLY');
 await probe('Unavailable method is not simulated','bitwig_api_invoke',{path:'application',method:'nonexistentBitwigApiMethodForAudit',confirm:true,dryRun:true},(_,r)=>r.success===false&&r.error?.code==='BITWIG_API_UNSUPPORTED');
 await probe('Schema rejects an unsupported value mode','bitwig_api_set_value',{path:'tracks.0.volume',value:desired,mode:'invalid-audit-mode',dryRun:true},(raw,r)=>raw.isError===true&&r.success!==true);
}catch(error){fatal=String(error.message).slice(0,160);}
finally{
 if(before){try{after=await capture();check('Complete observed immediate baseline unchanged',same(before.state,after.state));}catch(error){check('Complete observed immediate baseline unchanged',false,{error:String(error.message).slice(0,160)});}}
 await client.close();
}
const h=await fetch('http://127.0.0.1:8875/health').then(r=>r.json());check('Same connected idle native/HTTP build after all probes',h.bitwigConnected&&h.buildMatches&&h.state?.buildId===buildId&&h.pendingCommands===0&&h.state.pendingCommands===0);
const report={timestamp:new Date().toISOString(),startedAt,status:!fatal&&checks.length===11&&checks.every(c=>c.pass)?'LIVE_DRY_RUN_GUARD_AUDIT_PASS':'LIVE_DRY_RUN_GUARD_AUDIT_INCOMPLETE',buildId,projectRootId:before?.state.rootId,checks,responses,before:before?.state,after:after?.state,fatal:fatal||null,dryRunWriteToolRequests:responses.filter(p=>['bitwig_api_set_value','bitwig_transport','bitwig_api_invoke'].includes(p.tool)).length,nonDryRunWriteToolRequests:0,observedImmediateBaselineUnchanged:!!before&&!!after&&same(before.state,after.state),candidateInstalled:false,sceneSelectionRestorationAttempted:false,securityChanged:false,goalComplete:false,scope:'Actual installed server; only read tools, prohibited query guard, and explicitly dryRun=true writes. Tests validate negative contracts plus independently observed immediate values/selections/metadata. No old fixture replay, no baseline restoration command, no actual setter acceptance or audio proof.'};
await writeFile(join(root,'docs/RUNTIME_DRY_RUN_GUARD_AUDIT.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,checks:checks.length,passed:checks.filter(c=>c.pass).length,failed:checks.filter(c=>!c.pass),observedImmediateBaselineUnchanged:report.observedImmediateBaselineUnchanged,nonDryRunWriteToolRequests:0,buildId}));if(report.status!=='LIVE_DRY_RUN_GUARD_AUDIT_PASS')process.exitCode=1;
