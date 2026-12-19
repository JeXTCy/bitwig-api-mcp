// Same requested music workflow, current semantic tools, one model call per step.
// Each stage admits exactly one reviewed real MCP request; no simulated outputs.
import assert from 'node:assert/strict';import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';import {createHash} from 'node:crypto';import {spawn} from 'node:child_process';
import {createServer} from 'node:http';import {Readable} from 'node:stream';
import {explicitDeviceDiscoveryBody} from './explicit-device-catalog.mjs';
import {completedSemanticToolProof} from './opencode-semantic-tool-proof.mjs';
import {createExactToolAdmission} from './opencode-exact-batch-policy.mjs';
import {readNativeReceiptLog} from './native-receipt-sink.mjs';
const root=resolve(import.meta.dirname,'..'),json=async p=>JSON.parse(await readFile(resolve(root,p),'utf8'));
const old=await json('docs/OPENCODE_FOUR_NOTE_PRODUCTION_RESULT_20261020.json');assert.equal(old.nativeRequests,0);assert.equal(old.gateway.consumed,false);
const auditOnly=process.argv[2]==='--audit-schema';assert.deepEqual(process.argv.slice(2),[auditOnly?'--audit-schema':'--run']);
const previousInsert=await json('docs/OPENCODE_STEPWISE_9B_PRODUCTION_RESULT_20261020.json');assert.equal(previousInsert.nativeRequests,0);assert.equal(previousInsert.stages[0].admission.consumed,false);
if(!auditOnly){const audit=await json('docs/OPENCODE_EXPLICIT_OBJECT_SCHEMA_AUDIT_20261020.json');assert.equal(audit.schemaReachedModel,true);assert.equal(audit.nativeRequests,0);}
const g0=await json('docs/FOCUS_SAFE_NATIVE_G0_ACCEPTANCE_20261020.json');assert.equal(g0.nativeG0Passed,true);assert.equal(g0.hostPid,5360);
const project=g0.expectedScope.project,provider='ollama-local',model='qwen35-bitwig-test-16k:20261020';
const foundation=await json('docs/FOCUS_SAFE_REOPEN_VERIFIED_20261020.json');assert.ok(!foundation.tracks.some(t=>t.name==='OPENCODE MCP TEST'));
const originalInstrument=(await json('docs/MUSIC_MVP_INSTRUMENT_GROUP_PREPARED_PLAN_20261018.json')).candidates.Polysynth.source;
const instrument={...originalInstrument,path:resolve(originalInstrument.path)};
assert.equal(createHash('sha256').update(await readFile(instrument.path)).digest('hex'),instrument.expectedSha256);
const scratch=resolve(root,auditOnly?'logs/opencode-explicit-object-audit-20261020':'logs/opencode-explicit-object-production-20261020');await mkdir(scratch);await mkdir(resolve(scratch,'.git'));await mkdir(resolve(scratch,'config/opencode'),{recursive:true});
const reportPath=resolve(root,auditOnly?'docs/OPENCODE_EXPLICIT_OBJECT_SCHEMA_AUDIT_20261020.json':'docs/OPENCODE_EXPLICIT_OBJECT_PRODUCTION_RESULT_20261020.json');
const report={timestamp:new Date().toISOString(),status:'RUNNING',model,scope:g0.expectedScope,stages:[],musicE2EVerified:false};
await writeFile(reportPath,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
const persist=()=>writeFile(reportPath,JSON.stringify(report,null,2)+'\n');
const health=async()=>{const h=await(await fetch('http://127.0.0.1:8875/health',{signal:AbortSignal.timeout(5000)})).json();
 assert.equal(h.bitwigConnected,true);for(const[k,v]of Object.entries({projectName:project,extensionInstanceId:g0.expectedScope.extensionInstanceId,buildId:g0.expectedScope.buildId}))assert.equal(h.state[k],v);
 assert.equal(h.bridgeLifecycle.generation,g0.connectionGeneration);assert.equal(h.bridgeLifecycle.scopeGeneration,g0.scopeGeneration);assert.equal(h.pendingCommands,0);assert.equal(h.nativeSafety.quarantined,false);assert.equal(h.nativeSafety.blockedScopeCount,0);};
let policy,metadataCount=0,gatewayErrors=0,decoratedCatalogs=0;
const modelRequests=[];
const modelAudit=createServer(async(req,res)=>{let b='';for await(const c of req){b+=c;assert.ok(b.length<2000000);}const data=JSON.parse(b);const source=data.tools?.find(t=>t.function?.name==='bitwig-mcp_bitwig_insert_device')?.function?.parameters?.properties?.source;if(source)modelRequests.push({model:data.model,sourceSchema:source,reasoning_effort:data.reasoning_effort});res.writeHead(400,{'content-type':'application/json'});res.end(JSON.stringify({error:{message:'INTENTIONAL_SCHEMA_AUDIT_NO_INFERENCE',type:'invalid_request_error'}}));});
if(auditOnly)await new Promise(done=>modelAudit.listen(0,'127.0.0.1',done));
const gateway=createServer(async(req,res)=>{try{
 assert.equal(req.url,'/mcp');assert.ok(['POST','GET','DELETE'].includes(req.method));let body='',rpc;
 if(req.method==='POST'){for await(const c of req){body+=c;assert.ok(body.length<1048576);}rpc=JSON.parse(body);if(rpc.method!=='tools/call')metadataCount++;
  if((auditOnly&&rpc.method==='tools/call')||!policy?.admit(rpc)){res.writeHead(403,{'content-type':'application/json'});res.end(JSON.stringify({jsonrpc:'2.0',id:rpc.id??null,error:{code:-32602,message:'EXACT_REVIEWED_STAGE_ONCE_REQUIRED'}}));return;}}
 const headers={};for(const k of ['content-type','accept','mcp-protocol-version','mcp-session-id'])if(req.headers[k])headers[k]=req.headers[k];
 const upstream=await fetch('http://127.0.0.1:8875/mcp',{method:req.method,headers,...(req.method==='POST'?{body}:{}),redirect:'error'});
 if(rpc?.method==='tools/list'&&upstream.ok){const transformed=explicitDeviceDiscoveryBody(await upstream.text(),upstream.headers.get('content-type')??'');decoratedCatalogs++;res.writeHead(upstream.status,{'content-type':upstream.headers.get('content-type')});res.end(transformed);return;}
 res.writeHead(upstream.status,Object.fromEntries([...upstream.headers].filter(([k])=>['content-type','mcp-session-id','cache-control'].includes(k))));
 if(upstream.body){const s=Readable.fromWeb(upstream.body);s.on('error',()=>res.destroy());res.on('close',()=>s.destroy());s.pipe(res);}else res.end();
}catch{gatewayErrors++;if(!res.headersSent)res.writeHead(502);res.end();}});
await new Promise(done=>gateway.listen(0,'127.0.0.1',done));
const inherited=await json('logs/opencode-local-read-20261020/config/opencode/opencode.json');
function objects(v,depth=0){if(depth>10||v==null)return[];if(typeof v==='string'){try{return objects(JSON.parse(v),depth+1);}catch{return[];}}if(Array.isArray(v))return v.flatMap(x=>objects(x,depth+1));if(typeof v!=='object')return[];return[v,...Object.values(v).flatMap(x=>objects(x,depth+1))];}
async function stage(label,tool,args){
 await health();policy=createExactToolAdmission(tool,args);
 const fullTool='bitwig-mcp_'+tool,tools={'*':false,[fullTool]:true},permission={'*':'deny',[fullTool]:'allow'};
 const config={autoupdate:false,snapshot:false,share:'disabled',enabled_providers:[provider],model:provider+'/'+model,small_model:provider+'/'+model,
 provider:{[provider]:{npm:'@ai-sdk/openai-compatible',name:'Local Bitwig TEST',options:{baseURL:auditOnly?`http://127.0.0.1:${modelAudit.address().port}/v1`:'http://127.0.0.1:11434/v1'},models:{[model]:{name:'Local Qwen 16K',tool_call:true,options:{reasoningEffort:'none'},limit:{context:16384,output:2048}}}}},
 mcp:{...Object.fromEntries(Object.keys(inherited.mcp).map(k=>[k,{enabled:false}])), 'bitwig-mcp':{type:'remote',url:`http://127.0.0.1:${gateway.address().port}/mcp`,enabled:true,oauth:false,timeout:120000}},tools,permission,
 agent:{'bitwig-step-test':{mode:'primary',steps:2,reasoningEffort:'none',description:'One real Bitwig tool call; no coding',prompt:'Use the real available tool exactly once. Never substitute a textual explanation or JSON text for the tool call. Do not call any tool twice. No coding. /no_think',tools,permission}}};
 await writeFile(resolve(scratch,'config/opencode/opencode.json'),JSON.stringify(config,null,2)+'\n');
 const env={...process.env};for(const k of Object.keys(env))if(/OPENCODE_CONFIG|TOKEN|API.?KEY|SECRET|PASSWORD|CREDENTIAL/i.test(k))delete env[k];
 for(const[k,p]of Object.entries({XDG_CONFIG_HOME:'config',XDG_DATA_HOME:'data',XDG_CACHE_HOME:'cache',XDG_STATE_HOME:'state'}))env[k]=resolve(scratch,p);env.OPENCODE_CONFIG_CONTENT=JSON.stringify(config);
 const item={label,tool,args,status:'RESERVED',events:[]};report.stages.push(item);await persist();
 const child=spawn('C:/Users/JeXTCy-Razer/AppData/Roaming/npm/node_modules/opencode-ai/bin/opencode.exe',['run','--pure','--format','json','--agent','bitwig-step-test','--model',provider+'/'+model,'--title','Bitwig '+label,
  'Call the available tool '+fullTool+' once now. Use exactly these arguments: '+JSON.stringify(args)+'. Execute the actual tool, do not print its arguments. Stop after its result. /no_think'],{cwd:scratch,env,windowsHide:true,stdio:['ignore','pipe','pipe']});
 item.childPid=child.pid;item.startedAt=new Date().toISOString();await persist();console.log(JSON.stringify({status:'OPENCODE_SEMANTIC_STEP_STARTED',label,tool,pid:child.pid}));
 let pending='',result;let stderrBytes=0,timedOut=false;
 const line=s=>{try{const e=JSON.parse(s),p=e.part;if(e.type==='tool_use'){
  const completed=p?.type==='tool'&&p.tool===fullTool&&p.state?.status==='completed';
  const proof=completedSemanticToolProof(p,tool);const r=completed&&proof.confirmed?proof.result:null;
  item.events.push({tool:p?.tool,completed,verified:Boolean(r)});if(r)result=r;
  console.log(JSON.stringify({status:'OPENCODE_SEMANTIC_TOOL_EVENT',label,tool:p?.tool,completed,verified:Boolean(r)}));
 }}catch{}};
 child.stdout.on('data',c=>{pending+=c.toString();const a=pending.split('\n');pending=a.pop();for(const x of a)line(x);});child.stderr.on('data',c=>{stderrBytes+=c.length;});
 const timer=setTimeout(()=>{timedOut=true;child.kill();},300000);const exit=await new Promise((done,reject)=>{child.once('error',reject);child.once('close',done);});clearTimeout(timer);line(pending);
 Object.assign(item,{finishedAt:new Date().toISOString(),exit,timedOut,stderrBytes,admission:policy.status()});await persist();
 if(auditOnly){assert.ok(modelRequests.length>0);assert.ok(modelRequests.every(r=>r.sourceSchema.type==='object'&&r.sourceSchema.properties.path.type==='string'));assert.equal(policy.status().consumed,false);assert.ok(decoratedCatalogs>0);report.schemaReachedModel=true;report.modelRequestMetadata=modelRequests;item.status='SCHEMA_METADATA_ONLY_VERIFIED';return {};}
 assert.equal(exit,0);assert.equal(timedOut,false);assert.equal(item.admission.admitted.length,1,'MODEL_DID_NOT_CALL_EXACT_TOOL');
 assert.ok(result&&item.events.some(e=>e.completed&&e.verified),'ACTUAL_COMPLETED_TOOL_EVENT_REQUIRED');
 await health();item.status='ACTUAL_MODEL_TOOL_RESULT_VERIFIED';item.result=result;await persist();return result;
}
let error;
const before=await readNativeReceiptLog(resolve(root,'docs/FOCUS_SAFE_NATIVE_BRIDGE_20261020.ndjson'));
try{
 const predecessor=await json('docs/OPENCODE_STEPWISE_PRODUCTION_RESULT_20261020.json');
 assert.equal(predecessor.status,'OPENCODE_SEMANTIC_STEP_HELD');assert.equal(predecessor.stages.length,4);assert.equal(predecessor.stages[3].admission.consumed,false);assert.equal(predecessor.stages[3].events.length,0);
 const audit=(await readFile(resolve(root,'docs/OPENCODE_THREE_STEPS_INDEPENDENT_20261020.jsonl'),'utf8')).trim().split('\n').map(JSON.parse).at(-1);assert.equal(audit.type,'completed');
 const track={id:predecessor.ownTrackId};assert.equal(track.id,'19cd0ca0-7bec-48b0-87d9-3db675005ab8');report.ownTrackId=track.id;report.previousThreeVerifiedModelSteps='docs/OPENCODE_STEPWISE_PRODUCTION_RESULT_20261020.json';
 if(auditOnly){await stage('PolysynthSchemaAudit','bitwig_insert_device',{track,source:instrument,expectedDeviceName:'Polysynth',confirm:true});report.status='EXPLICIT_OBJECT_SCHEMA_REACHED_REAL_OPENCODE_MODEL_REQUEST_NO_INFERENCE';}
 else {
 const loaded=await stage('Polysynth','bitwig_insert_device',{track,source:instrument,expectedDeviceName:'Polysynth',confirm:true});assert.equal(loaded.device.name,'Polysynth');
 await stage('DisarmAfterBinding','bitwig_set_track_property',{track,property:'arm',value:false,confirm:true});
 const clip=await stage('LauncherClip','bitwig_create_note_clip',{track,sceneIndex:0,lengthBeats:4,confirm:true});assert.equal(clip.cursor,'selection');report.context=clip.clipContext;
 await stage('DisarmAfterClip','bitwig_set_track_property',{track,property:'arm',value:false,confirm:true});
 const notes=[60,64,67,72].map((pitch,i)=>({channel:0,step:i*4,pitch,velocity:80+i*4,duration:.25}));report.requestedNotes=notes;
 await stage('FourNotes','bitwig_set_notes',{cursor:'selection',context:clip.clipContext,notes,confirm:true});
 const readback=await stage('ReadFourNotes','bitwig_get_notes',{cursor:'selection',context:clip.clipContext,channel:0});assert.equal(readback.data.notes.length,4);report.context=readback.data.context;
 report.status='OPENCODE_SEMANTIC_MUSIC_STEPS_VERIFIED_INDEPENDENT_AUDIT_REQUIRED';
 }
}catch(e){error=e;report.status='OPENCODE_SEMANTIC_STEP_HELD';report.errorCode=e.code??'ASSERTION';report.noAutomaticRetry=true;report.noCleanup=true;}
const after=await readNativeReceiptLog(resolve(root,'docs/FOCUS_SAFE_NATIVE_BRIDGE_20261020.ndjson'));
const delta=after.receipts.slice(before.receipts.length).filter(r=>r.request);report.nativeRequests=delta.length;report.gatewayErrors=gatewayErrors;report.metadataCount=metadataCount;
report.nativeOwnScopeVerified=delta.length>0&&delta.every(r=>r.ownScopeBefore&&r.ownScopeAfter&&r.resultReceived&&!r.result?.executionUnknown);
report.decoratedCatalogs=decoratedCatalogs;report.inferenceForwarded=!auditOnly;report.finishedAt=new Date().toISOString();await persist();if(auditOnly)await new Promise(done=>modelAudit.close(done));gateway.closeAllConnections();await new Promise(done=>gateway.close(done));
console.log(JSON.stringify({status:report.status,stages:report.stages.length,nativeRequests:delta.length,errorCode:report.errorCode}));if(error)process.exitCode=1;
