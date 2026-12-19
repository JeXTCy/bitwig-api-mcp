import test from 'node:test';
import assert from 'node:assert/strict';
import {browserBudgetStage} from '../scripts/browser-budget-native-driver.mjs';
import {requireBrowserAcceptance} from '../scripts/browser-budget-verification-core.mjs';
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {z} from 'zod';

const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const build='a'.repeat(64),archive='b'.repeat(64),candidate={buildId:build,archiveSha256:archive},release={...candidate,localBuildEvidence:'docs/BROWSER_BUDGET_FINAL_CANDIDATE_VERIFICATION.json'};
const health=()=>({bitwigConnected:true,buildMatches:true,pendingCommands:0,state:{buildId:build,projectName:'New 1',extensionInstanceId:id(9),pendingCommands:0}});
const ok=o=>({success:true,verified:true,...o});
const stages=['init','create','protect','open','search','search','names','cancel','delete','arms','selection','finish'];
function fixture(){
 const t=(n,name,type,arm=false)=>({id:id(n),name,type,arm,mute:false,solo:false,volume:.75,pan:.5});
 const original=[t(1,'Inst 1','Instrument',true),t(2,'Audio 2','Audio'),t(3,'FX 1','Effect')];
 const f={tracks:structuredClone(original),master:t(4,'Master','Master'),sel:id(1),browser:false,browserRev:1,focus:id(1),journal:null,saved:[],writes:[],reads:[],clock:0,armRev:1,content:false,devices:0};
 f.persist=async j=>{f.journal=j;f.saved.push(structuredClone(j));};
 f.call=async(name,a={})=>{
  f.reads.push(name);if(f.failure)await f.failure(name,a);
  const byHandle=h=>{const index=Number(h.split('.')[1]);return f.tracks[index];};
  const lookup=path=>{if(path==='application.projectName')return'New 1';if(path==='project.getRootTrackGroup.channelId')return id(4);if(path==='transport.playPosition')return 0;if(path.startsWith('transport.'))return false;if(path==='popupBrowser.exists')return f.browser;if(path==='cursorTrack.channelId')return f.focus;if(path==='selectedTrack.channelId')return f.sel;if(path==='tracks.itemCount')return f.tracks.length+1;if(path==='devices.itemCount')return f.devices;if(path.endsWith('.clipLauncherSlotBank.itemCount'))return 8;if(path.endsWith('.hasContent'))return f.content;const track=byHandle(path),key=path.split('.').at(-1);return key==='channelId'?track?.id:key==='exists'?!!track:track?.[key];};
  if(name==='bitwig_api_read')return ok({value:lookup(a.path),observedRevision:a.path==='popupBrowser.exists'?f.browserRev:a.path.endsWith('.arm')?f.armRev:1,context:'fixture'});
  if(name==='bitwig_list_tracks')return ok({tracks:structuredClone(f.tracks),master:structuredClone(f.master),count:f.tracks.length,bankItemCount:f.tracks.length+1});
  if(name==='bitwig_get_track')return ok({track:{...f.tracks.find(t=>t.id===a.track.id),handle:'tracks.'+f.tracks.findIndex(t=>t.id===a.track.id)}});
  if(name==='bitwig_get_track_selection')return ok({primaryTrackId:f.sel,editorTrackIds:[f.sel],mixerTrackIds:[f.sel]});
  if(name==='bitwig_api_inspect')return ok({data:{context:'fixture',methods:['createAudioTrack','cancel','deleteObject','selectInEditor','selectInMixer'].map(name=>({name,callable:true,parameters:name==='createAudioTrack'?['int']:[]}))}});
  if(name==='bitwig_list_devices'){f.focus=a.track.id;return ok({count:f.devices,devices:f.devices?[{name:'Foreign'}]:[]});}
  if(name==='bitwig_list_clips')return ok({trackId:a.track.id,totalItems:8,offset:a.offset,returned:8,items:Array.from({length:8},(_,sceneIndex)=>({sceneIndex,hasContent:f.content,isPlaying:false,isRecording:false,isPlaybackQueued:false,isRecordingQueued:false,isStopQueued:false}))});
  if(name==='bitwig_browser_search'){
   const end=a.limit===1?a.offset+1:a.offset===0?4:8;f.clock+=a.offset===0&&a.limit>1?16000:80;
   return ok({atomic:false,resultSetIdentityVerified:false,budgetIsSoft:true,budgetMs:15000,elapsedMs:a.limit>1&&a.offset===0?15001:50,requestedRange:{offset:a.offset,limit:a.limit},inspectedRange:{offset:a.offset,endExclusive:end},scannedEntries:end-a.offset,namesRead:end-a.offset,unavailableEntries:0,totalEntries:8,results:Array.from({length:end-a.offset},(_,i)=>({index:a.offset+i,name:'Device '+(a.offset+i)})),nextOffset:end<8?end:null,requestedRangeComplete:end===Math.min(a.offset+a.limit,8),complete:a.offset===0&&end===8,timeBudgetExhausted:a.limit>1&&a.offset===0});
  }
  // Verify a durable checkpoint exists before any simulated write.
  const checkpoint=Object.values(f.saved.at(-1).writes).find(w=>w.status==='PENDING'&&w.name===name&&JSON.stringify(w.args)===JSON.stringify(a));assert.ok(checkpoint,'Checkpoint fehlt vor Dispatch');
  f.writes.push({name,args:a});for(const p of a.preconditions||[])assert.equal(lookup(p.path),p.value,'Fixture prüft native Vorbedingungen');
  if(name==='bitwig_api_set_value'){const t=byHandle(a.path);assert.equal(t[a.path.split('.').at(-1)],a.expectedCurrent);t[a.path.split('.').at(-1)]=a.value;if(a.path.endsWith('.arm'))f.armRev++;return ok({executed:true});}
  if(name==='bitwig_browser_open'){f.focus=a.track.id;f.sel=a.track.id;f.browser=true;f.browserRev++;return ok({executed:true});}
  if(name==='bitwig_api_invoke'){
   if(a.method==='createAudioTrack'){f.tracks[0].arm=false;f.armRev++;f.tracks.push(t(5,'Audio 3','Audio'));f.sel=id(5);}
   if(a.method==='cancel'){f.browser=false;f.browserRev++;}
   if(a.method==='deleteObject'){f.tracks=f.tracks.filter(t=>t.id!==byHandle(a.path).id);f.sel=id(2);}
   if(a.method==='selectInEditor'||a.method==='selectInMixer')f.sel=byHandle(a.path).id;
   return{success:false,verified:false,executed:true,state:'COMMAND_EXECUTED'};
  }throw Error('UNEXPECTED_FIXTURE_TOOL');
 };
 f.run=async(stage,overrides={})=>browserBudgetStage({stage,journal:f.journal,release,candidate,health:async()=>health(),persist:f.persist,call:f.call,now:()=>f.clock,...overrides});
 return f;
}
async function until(f,stage){for(const s of stages){if(s===stage)return;await f.run(s);}}
test('complete isolated driver verifies budget continuation, separate names, guarded deletion and full baseline',async()=>{
 const f=fixture();for(const stage of stages)await f.run(stage);assert.equal(f.journal.phase,'COMPLETE');assert.equal(f.tracks.length,3);assert.equal(f.tracks[0].arm,true);assert.equal(f.sel,id(1));assert.equal(f.browser,false);
 const proof={...f.journal,status:'BROWSER_BUDGET_CURRENT_NATIVE_BROWSER_BUDGET_SCOPE_PASS'};assert.equal(requireBrowserAcceptance(proof,build,id(9)).nativeBudgetExhaustions,1);
 const deletion=f.writes.find(w=>w.args.method==='deleteObject');assert.equal(deletion.args.preconditions.filter(p=>p.path.endsWith('.hasContent')).length,8);assert.ok(deletion.args.preconditions.length<=32);
});
test('lost create response remains UNKNOWN and forbids duplicate create, deletion or adoption',async()=>{
 const f=fixture();await f.run('init');f.failure=async(name,a)=>{if(a.method==='createAudioTrack')throw Error('lost private payload');};await assert.rejects(f.run('create'));assert.equal(f.journal.writes.create.status,'UNKNOWN');f.failure=null;
 const writes=f.writes.length;await assert.rejects(f.run('create'));await assert.rejects(f.run('delete'));assert.equal(f.writes.length,writes);await f.run('diagnose');
});
test('a stored PENDING write after process crash also blocks dispatch',async()=>{
 const f=fixture();await f.run('init');f.journal.writes.crashed={status:'PENDING'};await assert.rejects(f.run('create'));assert.equal(f.writes.length,0);
});
test('failure to persist the checkpoint prevents dispatch entirely',async()=>{
 const f=fixture();await f.run('init');await assert.rejects(f.run('create',{persist:async()=>{throw Error('disk failure');}}));assert.equal(f.writes.length,0);assert.equal(f.journal.writes.create.status,'PENDING');
});
test('ambiguous new track identities are not adopted or deleted',async()=>{
 const f=fixture();await f.run('init');const call=f.call;await assert.rejects(f.run('create',{call:async(n,a={})=>{const r=await call(n,a);if(a.method==='createAudioTrack')f.tracks.push({...f.tracks.at(-1),id:id(6)});return r;}}));assert.equal(f.journal.ownedTrackId,undefined);assert.equal(f.journal.writes.create.status,'RECEIVED');await assert.rejects(f.run('delete'));assert.equal(f.tracks.length,5);
});
test('received execution-unknown response and earlier unresolved session never permit another write',async()=>{
 const f=fixture();await f.run('init');const call=f.call;await assert.rejects(f.run('create',{call:async(n,a={})=>a.method==='createAudioTrack'?{executed:null,state:'EXECUTION_UNKNOWN'}:call(n,a)}));assert.equal(f.journal.writes.create.status,'UNKNOWN');await assert.rejects(f.run('protect'));
 const g=fixture();await g.run('init');g.journal.sessions.push({unresolvedRequests:1,ownSessionTerminated:false});await assert.rejects(g.run('create'));assert.equal(g.writes.length,0);
});
test('foreign clip content or device prevents track deletion',async()=>{
 for(const key of ['content','devices']){const f=fixture();await until(f,'delete');f[key]=key==='devices'?1:true;const count=f.writes.length;await assert.rejects(f.run('delete'));assert.equal(f.writes.length,count);assert.equal(f.tracks.length,4);}
});
test('changed browser generation or cursor refuses search and cancellation',async()=>{
 for(const key of ['browserRev','focus']){const f=fixture();await until(f,'search');f[key]=key==='browserRev'?10:id(2);const count=f.writes.length;await assert.rejects(f.run('search'));await assert.rejects(f.run('cancel'));assert.equal(f.writes.length,count);}
});
test('manual arm or selection changes prevent overwriting the original project',async()=>{
 const f=fixture();await until(f,'arms');f.armRev++;await assert.rejects(f.run('arms'));assert.equal(f.tracks[0].arm,false);
 const g=fixture();await until(g,'selection');g.sel=id(3);const count=g.writes.length;await assert.rejects(g.run('selection'));assert.equal(g.writes.length,count);
});
test('interrupted search can cancel and clean its own track but cannot produce an acceptance PASS',async()=>{
 const f=fixture();await until(f,'search');for(const stage of ['cancel','delete','arms','selection'])await f.run(stage);await assert.rejects(f.run('finish'));assert.equal(f.journal.phase,'SELECTION_RESTORED');assert.equal(f.tracks.length,3);
});
test('wrong build, instance and project fail before any mutation or baseline journal',async()=>{
 for(const change of [h=>h.state.buildId='c'.repeat(64),h=>h.state.projectName='Other',h=>h.pendingCommands=1]){const f=fixture(),h=health();change(h);await assert.rejects(f.run('init',{health:async()=>h}));assert.equal(f.journal,null);assert.equal(f.writes.length,0);}
 const f=fixture();await f.run('init');await assert.rejects(f.run('create',{health:async()=>({...health(),state:{...health().state,extensionInstanceId:id(10)}})}));assert.equal(f.writes.length,0);
});
test('actual isolated SDK HTTP carries every driver stage; simulated DAW is explicitly not native evidence',async()=>{
 const root=resolve(import.meta.dirname,'..'),p=JSON.parse(await readFile(join(root,'docs/BROWSER_BUDGET_CANDIDATE_PREPARATION.json'),'utf8'));
 const {createContractApp,mountProtocolErrorHandler}=await import(pathToFileURL(join(p.directory,'src/error-contract-protocol.mjs'))),{mountMcpSessions}=await import(pathToFileURL(join(p.directory,'src/error-contract-sessions.mjs'))),{ownedSession}=await import(pathToFileURL(join(p.directory,'scripts/owned-session.mjs')));
 const f=fixture(),app=createContractApp({port:8875,audit:()=>{}}),sessions=mountMcpSessions(app,()=>{const server=new McpServer({name:'browser-driver-local-fixture',version:'1'});server.registerTool('fixture_call',{inputSchema:{name:z.string(),args:z.record(z.string(),z.unknown())}},async({name,args})=>{const r=await f.call(name,args);return{structuredContent:r,content:[{type:'text',text:JSON.stringify(r)}]};});return server;});mountProtocolErrorHandler(app);
 const server=await new Promise(r=>{const s=app.listen(0,'127.0.0.1',()=>r(s));}),port=server.address().port;
 // Port0 provides an isolated loopback fixture; no production bridge is used.
 const client=new Client({name:'isolated-driver-test',version:'1'}),transport=new StreamableHTTPClientTransport(new URL('http://127.0.0.1:'+port+'/mcp')),owned=ownedSession(client,transport);
 try{await client.connect(transport);for(const stage of stages)await f.run(stage,{call:async(name,args={})=>(await owned.client.callTool({name:'fixture_call',arguments:{name,args}})).structuredContent});assert.equal(f.journal.phase,'COMPLETE');const lifecycle=await owned.close();assert.equal(lifecycle.ownSessionTerminated,true);assert.equal(lifecycle.unresolvedRequests,0);}finally{await client.close();await sessions.close();await new Promise(r=>server.close(r));}
});
