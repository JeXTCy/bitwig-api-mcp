import {readFile,writeFile} from 'node:fs/promises';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';
import {Client} from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';import {StreamableHTTPClientTransport} from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/streamableHttp.js';import {ownedSession} from '../release-candidates/note-preflight-evidence-20261010/scripts/owned-session.mjs';
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,'')),sha=b=>createHash('sha256').update(b).digest('hex'),proof=await json('docs/G5_SEND_GUARD_FULL_BUILD_READBACK_20261015.json'),binding=await json('docs/G5_SEND_GUARD_OPENED_CLEAN_FILE_BINDING_20261015.json'),install=await json('docs/G5_SEND_GUARD_INSTALLATION_20261015.json');
assert.equal(proof.fullBuildPassed,true);assert.equal(install.installedHashVerified,true);assert.equal(binding.buildId,proof.buildId);assert.equal(sha(await readFile(binding.actualFile.path)),binding.actualFile.sha256);assert.equal(sha(await readFile(install.target)),proof.archiveSha256);
const file='docs/NATIVE_G5_SEND_GUARD_TRANSPORT_WORKSPACE_READ_WAVE_20261015.json',r={timestamp:new Date().toISOString(),status:'NEW_SEND_GUARD_BUILD_TRANSPORT_WORKSPACE_READ_WAVE_STARTED',buildId:proof.buildId,extensionInstanceId:binding.extensionInstanceId,expectedScope:{project:binding.expectedProject,projectRootId:'5124bd6a-eca0-4bf5-b7bf-54285d084759',buildId:proof.buildId,extensionInstanceId:binding.extensionInstanceId},expectedFile:binding.actualFile,sourceTrackId:'4435a693-a1b4-4811-b5c8-62a69b7cadbf',secondaryTrackId:'6a911f30-5229-4dff-9793-3a26addc3a97',actions:[],cases:[],unknown:false,writesStarted:0,navigationRequests:0,nativeFixVerified:false,fullGoalComplete:false},save=()=>writeFile(file,JSON.stringify(r,null,2)+'\n');await writeFile(file,JSON.stringify(r,null,2)+'\n',{flag:'wx'});
const client=new Client({name:'new-send-guard-build-core-native-read-wave',version:'1'}),transport=new StreamableHTTPClientTransport(new URL('http://127.0.0.1:8875/mcp')),owned=ownedSession(client,transport),start=Date.now();
async function health(){assert.equal(r.unknown,false);const h=await fetch('http://127.0.0.1:8875/health',{signal:AbortSignal.timeout(5000)}).then(x=>x.json());assert.equal(h.bitwigConnected,true);assert.equal(h.buildMatches,true);assert.equal(h.state.buildId,r.buildId);assert.equal(h.state.extensionInstanceId,r.extensionInstanceId);assert.equal(h.state.projectName,r.expectedScope.project);assert.equal(h.pendingCommands,0);if(h.nativeSafety.quarantined){r.unknown=true;throw Error('QUARANTINED_STOP');}return h;}
async function call(name,args={},allowKnownReadFailure=false){
 const stateBranch=['bitwig_midi','bitwig_parameter_reset'].includes(name)&&args.request?.action==='state';assert.ok(proof.toolContracts.find(t=>t.name===name)?.annotations?.readOnlyHint===true||stateBranch);await health();const a={name,args,write:false,at:new Date().toISOString()};r.actions.push(a);await save();
 try{a.result=(await owned.client.callTool({name,arguments:args},undefined,{timeout:120000})).structuredContent;const v=a.result;r.unknown=!v||v.executed===null||v.executionUnknown===true||v.guardExecutionUnknown===true||v.getterExecutionUnknown===true||v.executionUncertain===true||v.bindingContextReadEvidence?.executionUnknown===true;if(r.unknown)throw Error('UNKNOWN_STOP_NO_FOLLOWUP');
  const caps=name==='bitwig_get_capabilities'&&v?.bitwigConnected===true&&v.runtime?.success===true&&v.runtime?.verified===true;if(v.success!==true||v.verified!==true&&!caps){assert.equal(allowKnownReadFailure,true,v.error?.code);assert.equal(typeof v.error?.code,'string');assert.ok(!/STALE|CONCURRENT|IDENTITY|SCOPE/.test(v.error.code));}return v;
 }catch(e){if(!a.result){r.unknown=true;a.responseLost=true;}throw e;}finally{await save();}
}
const read=async path=>(await call('bitwig_api_read',{path})).value;
async function guard(){assert.equal(await read('application.projectName'),r.expectedScope.project);assert.equal(await read('project.getRootTrackGroup.channelId'),r.expectedScope.projectRootId);assert.equal(await read('project.isModified'),false);assert.equal(await read('tracks.2.channelId'),r.sourceTrackId);assert.equal(await read('tracks.3.channelId'),r.secondaryTrackId);assert.equal(await read('tracks.2.mute'),true);assert.equal(await read('tracks.3.mute'),true);for(const p of ['transport.isPlaying','transport.isArrangerRecordEnabled','transport.isArrangerAutomationWriteEnabled','transport.isClipLauncherAutomationWriteEnabled'])assert.equal(await read(p),false);}
try{
 await client.connect(transport);r.runtimeToolContracts=JSON.parse(JSON.stringify((await client.listTools()).tools));r.runtimeResources=(await client.listResources()).resources;assert.deepEqual(r.runtimeToolContracts,proof.toolContracts);assert.equal(r.runtimeResources.length,2);r.healthBefore=await health();await guard();r.currentCursorTrackId=await read('cursorTrack.channelId');r.secondaryArmBeforeReads=await read('tracks.3.arm');
 const plan=[
  [
    "G6",
    "bitwig_get_time_signature",
    {}
  ],
  [
    "G6",
    "bitwig_get_metronome_settings",
    {}
  ],
  [
    "G6",
    "bitwig_get_recording_settings",
    {}
  ],
  [
    "G6",
    "bitwig_get_arranger_loop",
    {}
  ],
  [
    "G6",
    "bitwig_get_master_recording_state",
    {}
  ],
  [
    "G1",
    "bitwig_get_workspace_state",
    {}
  ],
  [
    "G0",
    "bitwig_list_actions",
    {}
  ],
  [
    "G0",
    "bitwig_api_inspect",
    {
      "path": "transport"
    }
  ],
  [
    "G0",
    "bitwig_api_list_handles",
    {
      "prefix": "transport"
    }
  ]
]
 for(const [group,name,args]of plan){const v=await call(name,args,true),metadata=name==='bitwig_get_capabilities'&&v.runtime?.success===true&&v.runtime?.verified===true;r.cases.push({group,name,args,actionIndex:r.actions.length-1,status:v.success===true&&(v.verified===true||metadata)?'PASS_PARTIAL':'FAIL_CONFIRMED',errorCode:v.error?.code,claimScope:'Only exact pure read on this new build/instance and clean project file; no transferred old pass, setter, routing target identity or audio proof'});await save();}
 await guard();assert.equal(await read('tracks.3.arm'),r.secondaryArmBeforeReads);assert.equal(await read('cursorTrack.channelId'),r.currentCursorTrackId);assert.equal(sha(await readFile(r.expectedFile.path)),r.expectedFile.sha256);r.fileHashStable=true;r.projectUnmodifiedVerified=true;r.healthAfter=await health();r.status='NEW_SEND_GUARD_BUILD_TRANSPORT_WORKSPACE_READ_WAVE_KNOWN_RESULTS_CAPTURED';
}catch(e){r.status=r.unknown?'UNKNOWN_PARTIAL_EFFECT_STOPPED':'SEND_GUARD_CORE_READ_KNOWN_STOP';r.error={message:e.message};process.exitCode=1;}
finally{if(r.unknown){await client.close();r.session={ownSessionTerminated:false,unknownStopPreserved:true};}else r.session=await owned.close();r.finishedAt=new Date().toISOString();r.elapsedMs=Date.now()-start;await save();console.log(JSON.stringify({status:r.status,actions:r.actions.length,writes:0,unknown:r.unknown,error:r.error,cases:r.cases,session:r.session}));}
