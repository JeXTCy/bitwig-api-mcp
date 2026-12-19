// Installed OpenCode/model creates music through the real MCP batch tool.
// A transport gate admits exactly the reviewed intent once; no code tools.
import assert from 'node:assert/strict';import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';import {createHash,randomUUID} from 'node:crypto';
import {spawn} from 'node:child_process';import {createServer} from 'node:http';import {Readable} from 'node:stream';
import {createExactBatchAdmission} from './opencode-exact-batch-policy.mjs';
import {readNativeReceiptLog} from './native-receipt-sink.mjs';
import {validateBatch} from '../release-candidates/note-preflight-evidence-20261010/src/batch.mjs';
import {definitions} from './staged-cc53b7-focus-safe-server.mjs';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex');
const probe=process.argv[2]==='--probe-gateway',attempt2=process.argv.includes('--attempt2');
const suffix=probe?'GATEWAY_PROBE':attempt2?'ATTEMPT2':'RESULT';
const json=async p=>JSON.parse(await readFile(resolve(root,p),'utf8'));
const project='MCP TEST OpenCode Focus Safe 20261020',model='qwen3-bitwig-test-16k:20261020',provider='ollama-local';
const g0=await json('docs/FOCUS_SAFE_NATIVE_G0_ACCEPTANCE_20261020.json');assert.equal(g0.nativeG0Passed,true);assert.equal(g0.hostPid,5360);assert.equal(g0.expectedScope.project,project);
const ref=(step,path)=>({$ref:{step,path}}),target={id:ref('Create','/track/id')};
const instrument=(await json('docs/MUSIC_MVP_INSTRUMENT_GROUP_PREPARED_PLAN_20261018.json')).candidates.Polysynth.source;
assert.equal(sha(await readFile(instrument.path)),instrument.expectedSha256);
const notes=[60,64,67,72].map((pitch,i)=>({channel:0,step:i*4,pitch,velocity:80+i*4,duration:.25}));
const step=(id,tool,args,expect)=>({id,tool,arguments:args,...(expect?{expect}:{})});
const plan={executionId:randomUUID(),expectedScope:g0.expectedScope,confirm:true,steps:[
 step('Create','bitwig_create_track',{type:'instrument',name:'OPENCODE MCP TEST',confirm:true},[{path:'/existingArmChanges',value:[]}]),
 step('Mute','bitwig_set_track_property',{track:target,property:'mute',value:true,confirm:true}),
 step('Disarm','bitwig_set_track_property',{track:target,property:'arm',value:false,confirm:true}),
 step('Instrument','bitwig_insert_device',{track:target,source:instrument,expectedDeviceName:'Polysynth',confirm:true}),
 step('DisarmAfterBinding','bitwig_set_track_property',{track:target,property:'arm',value:false,confirm:true}),
 step('Clip','bitwig_create_note_clip',{track:target,sceneIndex:0,lengthBeats:4,confirm:true}),
 step('DisarmAfterClip','bitwig_set_track_property',{track:target,property:'arm',value:false,confirm:true}),
 step('Notes','bitwig_set_notes',{cursor:'selection',context:ref('Clip','/clipContext'),notes,confirm:true}),
 step('ReadNotes','bitwig_get_notes',{cursor:'selection',channel:0,context:ref('Clip','/clipContext')})
]};
assert.equal(validateBatch(plan.steps,definitions).length,9);
if(process.argv[2]==='--check'){console.log(JSON.stringify({schemaStepsValidated:9,sourceFileHashVerified:true,nativeCalls:0}));process.exit(0);}
assert.deepEqual(process.argv.slice(2),probe?['--probe-gateway']:attempt2?['--run','--attempt2']:['--run']);
if(attempt2){const old=await json('docs/OPENCODE_FOUR_NOTE_PRODUCTION_RESULT_20261020.json');assert.equal(old.nativeRequests,0);assert.equal(old.gateway.consumed,false);}
const baseline=await json('docs/FOCUS_SAFE_REOPEN_VERIFIED_20261020.json');assert.equal(baseline.status,'SAVED_FOUNDATION_REOPEN_BOUNDED_CONTENT_DOUBLE_READBACK_VERIFIED');
assert.ok(!baseline.tracks.some(t=>t.name==='OPENCODE MCP TEST'));
const health=async()=>{const h=await(await fetch('http://127.0.0.1:8875/health',{signal:AbortSignal.timeout(5000)})).json();
 assert.equal(h.bitwigConnected,true);assert.equal(h.state.projectName,project);assert.equal(h.state.extensionInstanceId,g0.expectedScope.extensionInstanceId);
 assert.equal(h.bridgeLifecycle.generation,g0.connectionGeneration);assert.equal(h.bridgeLifecycle.scopeGeneration,g0.scopeGeneration);
 assert.equal(h.pendingCommands,0);assert.equal(h.nativeSafety.quarantined,false);assert.equal(h.nativeSafety.blockedScopeCount,0);};
await health();
const scratch=resolve(root,probe?'logs/opencode-four-note-gateway-probe-20261020':attempt2?'logs/opencode-four-note-production-attempt2-20261020':'logs/opencode-four-note-production-20261020');await mkdir(scratch);await mkdir(resolve(scratch,'.git'));await mkdir(resolve(scratch,'config/opencode'),{recursive:true});
const reportPath=resolve(root,`docs/OPENCODE_FOUR_NOTE_PRODUCTION_${suffix}_20261020.json`);
const report={timestamp:new Date().toISOString(),status:'PREPARED',project,provider,model,agentCanEditCode:false,events:[],musicEndToEndVerified:false};
await writeFile(reportPath,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
await writeFile(resolve(root,`docs/OPENCODE_FOUR_NOTE_PRODUCTION_${suffix}_INTENT_20261020.json`),JSON.stringify(plan,null,2)+'\n',{flag:'wx'});
const policy=createExactBatchAdmission(plan);let gatewayErrors=0;const gatewayMetadata=[];
const gateway=createServer(async(req,res)=>{
 try{
  assert.equal(req.url,'/mcp');assert.ok(['GET','POST','DELETE'].includes(req.method));
  let body='';if(req.method==='POST'){for await(const c of req){body+=c;assert.ok(body.length<=1024*1024);}const rpc=JSON.parse(body);
   gatewayMetadata.push({method:rpc.method});if(!policy.admit(rpc)){res.writeHead(403,{'content-type':'application/json'});res.end(JSON.stringify({jsonrpc:'2.0',id:rpc.id??null,error:{code:-32602,message:'EXACT_REVIEWED_BATCH_ONCE_REQUIRED'}}));return;}}
  const headers={};for(const k of ['content-type','accept','mcp-protocol-version','mcp-session-id','last-event-id'])if(req.headers[k])headers[k]=req.headers[k];
  const response=await fetch('http://127.0.0.1:8875/mcp',{method:req.method,headers,...(req.method==='POST'?{body}:{}),redirect:'error'});
  res.writeHead(response.status,Object.fromEntries([...response.headers].filter(([k])=>['content-type','mcp-session-id','mcp-protocol-version','cache-control'].includes(k))));
  if(response.body){const stream=Readable.fromWeb(response.body);stream.on('error',()=>res.destroy());res.on('close',()=>stream.destroy());stream.pipe(res);}else res.end();
 }catch{gatewayErrors++;if(!res.headersSent)res.writeHead(502);res.end();}
});
await new Promise(done=>gateway.listen(0,'127.0.0.1',done));
const previous=await json('logs/opencode-local-read-20261020/config/opencode/opencode.json');
const tool='bitwig-mcp_bitwig_batch',tools={'*':false,[tool]:true},permission={'*':'deny',[tool]:'allow'};
const config={autoupdate:false,snapshot:false,share:'disabled',enabled_providers:[provider],model:provider+'/'+model,small_model:provider+'/'+model,
 provider:{[provider]:{npm:'@ai-sdk/openai-compatible',name:'Local Bitwig TEST',options:{baseURL:'http://127.0.0.1:11434/v1'},models:{[model]:{name:'Local Qwen 16K',tool_call:true,options:{reasoningEffort:'none'},limit:{context:16384,output:6144}}}}},
 mcp:{...Object.fromEntries(Object.keys(previous.mcp).map(k=>[k,{enabled:false}])), 'bitwig-mcp':{type:'remote',url:`http://127.0.0.1:${gateway.address().port}/mcp`,enabled:true,oauth:false,timeout:120000}},
 tools,permission,agent:{'bitwig-music-test':{mode:'primary',steps:3,reasoningEffort:'none',description:'Only reviewed owned TEST production; no coding',
 prompt:'Du führst genau einen vorbereiteten Musikauftrag über das echte MCP-Tool aus. Keine Dateien, kein Coding, keine weiteren Agenten, keine Wiederholung. Rufe den gegebenen Batch mit exakt den angegebenen JSON-Argumenten einmal auf. Bei Fehler oder UNKNOWN stoppen. Text allein ist kein Ergebnis. /no_think',tools,permission}}};
await writeFile(resolve(scratch,'config/opencode/opencode.json'),JSON.stringify(config,null,2)+'\n',{flag:'wx'});
const env={...process.env};for(const k of Object.keys(env))if(/OPENCODE_CONFIG|TOKEN|API.?KEY|SECRET|PASSWORD|CREDENTIAL/i.test(k))delete env[k];
for(const[k,p]of Object.entries({XDG_CONFIG_HOME:'config',XDG_DATA_HOME:'data',XDG_CACHE_HOME:'cache',XDG_STATE_HOME:'state'}))env[k]=resolve(scratch,p);
env.OPENCODE_CONFIG_CONTENT=JSON.stringify(config);
const journal=resolve(root,'docs/FOCUS_SAFE_NATIVE_BRIDGE_20261020.ndjson'),before=await readNativeReceiptLog(journal);
const instruction='Erstelle OPENCODE MCP TEST mit Polysynth und vier Launcher-Noten. Verwende ausschließlich bitwig-mcp_bitwig_batch genau einmal mit diesen EXAKTEN JSON-Argumenten (auch executionId und $ref unverändert):\n'+JSON.stringify(plan)+'\nWerte nur das tatsächliche Toolresultat aus. Kein Retry. /no_think';
const child=spawn('C:/Users/JeXTCy-Razer/AppData/Roaming/npm/node_modules/opencode-ai/bin/opencode.exe',probe?['mcp','list','--pure']:['run','--pure','--format','json','--agent','bitwig-music-test','--model',provider+'/'+model,'--title','Owned Bitwig four notes',instruction],{cwd:scratch,env,windowsHide:true,stdio:['ignore','pipe','pipe']});
report.status='RUNNING';report.childPid=child.pid;report.startedAt=new Date().toISOString();await writeFile(reportPath,JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({status:'INSTALLED_OPENCODE_MUSIC_MODEL_STARTED',pid:child.pid,model,reviewedSteps:9}));
let pending='',stderrBytes=0,timedOut=false,probeOutput='';
const consume=line=>{try{const e=JSON.parse(line);if(e.type==='tool_use'){
 const p=e.part,state=p?.state;const row={type:e.type,tool:p?.tool,status:state?.status,exactInput:policy.status().consumed};
 if(state?.status==='completed'){
  let r;try{r=JSON.parse(state.output);}catch{}
  row.batchVerified=r?.success===true&&r?.verified===true&&r?.state==='BATCH_TARGETS_VERIFIED';row.completedSteps=r?.completedSteps??null;
  if(r&&policy.status().consumed)report.batchResult=r;
 }report.events.push(row);console.log(JSON.stringify({status:'OPENCODE_MUSIC_TOOL_EVENT',...row}));}
 if(e.type==='error')report.events.push({type:'error',kind:e.error?.name??null});}catch{}};
child.stdout.on('data',c=>{if(probe){probeOutput+=c.toString();return;}pending+=c.toString();const a=pending.split('\n');pending=a.pop();for(const l of a)consume(l);});child.stderr.on('data',c=>{stderrBytes+=c.length;});
const timer=setTimeout(()=>{timedOut=true;child.kill();},600000);
const exitCode=await new Promise((done,reject)=>{child.once('error',reject);child.once('close',done);});clearTimeout(timer);consume(pending);
gateway.closeAllConnections();await new Promise(done=>gateway.close(done));
const after=await readNativeReceiptLog(journal),delta=after.receipts.slice(before.receipts.length).filter(r=>r.request);
Object.assign(report,{finishedAt:new Date().toISOString(),exitCode,timedOut,stderrBytes,gatewayErrors,gateway:policy.status(),nativeRequests:delta.length,
 gatewayMetadata,nativeOwnScopeVerified:delta.length>0&&delta.every(r=>r.ownScopeBefore&&r.ownScopeAfter&&r.resultReceived&&!r.result?.executionUnknown)});
report.status=report.events.some(e=>e.batchVerified&&e.completedSteps===9)&&report.gateway.admitted.length===1&&report.nativeOwnScopeVerified?'OPENCODE_MUSIC_BATCH_COMPLETED_INDEPENDENT_READBACK_REQUIRED':'OPENCODE_MUSIC_BATCH_NOT_VERIFIED';
if(probe){report.mcpConnected=/bitwig-mcp[^\n]*connected|connected[^\n]*bitwig-mcp/i.test(probeOutput);report.status=report.mcpConnected&&delta.length===0&&gatewayErrors===0?'OPENCODE_EXACT_GATEWAY_METADATA_VERIFIED':'OPENCODE_EXACT_GATEWAY_METADATA_FAILED';}
await writeFile(reportPath,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,exitCode,nativeRequests:delta.length,gateway:report.gateway}));
process.exitCode=['OPENCODE_MUSIC_BATCH_COMPLETED_INDEPENDENT_READBACK_REQUIRED','OPENCODE_EXACT_GATEWAY_METADATA_VERIFIED'].includes(report.status)?0:1;
