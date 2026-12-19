import {readFile,writeFile} from 'node:fs/promises';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';
import {Client} from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';import {StreamableHTTPClientTransport} from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/streamableHttp.js';import {ownedSession,ownedTransport} from '../release-candidates/note-preflight-evidence-20261010/scripts/owned-session.mjs';
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,'')),sha=b=>createHash('sha256').update(b).digest('hex'),proof=await json('docs/STATUS_WIRE_CLUSTER_SOURCE_REGISTRY_READBACK_20261016.json'),opened=await json('docs/REMAINING_READ_SURVEY_SETTLED_SCOPE_20261016.json'),p=opened.prep,baseline=await json('docs/NATIVE_REMAINING_READ_SURVEY_SETTLED_20261016.json'),binding={buildId:p.buildId,extensionInstanceId:baseline.extensionInstanceId,actualFile:p.file,expectedProject:p.expectedProject},install={installedHashVerified:true,target:p.installedPath};assert.equal(baseline.unknown,false);assert.equal(baseline.finalBaselineVerified,true);assert.equal(baseline.session.unresolvedRequests,0);assert.equal(sha(await readFile(binding.actualFile.path)),binding.actualFile.sha256);assert.equal(sha(await readFile(install.target)),p.archiveSha256);assert.equal(binding.buildId,proof.candidateBuildId);
const file='docs/NATIVE_REMAINING_G4_SYNTH_EQ_READ_SURVEY_20261016.json',r={timestamp:new Date().toISOString(),status:'NEW_SEND_GUARD_BUILD_CURSOR_PARAMETER_READ_WAVE_STARTED',buildId:p.buildId,extensionInstanceId:binding.extensionInstanceId,expectedScope:{project:binding.expectedProject,projectRootId:'5124bd6a-eca0-4bf5-b7bf-54285d084759',buildId:proof.buildId,extensionInstanceId:binding.extensionInstanceId},expectedFile:binding.actualFile,sourceTrackId:'4435a693-a1b4-4811-b5c8-62a69b7cadbf',secondaryTrackId:'6a911f30-5229-4dff-9793-3a26addc3a97',actions:[],cases:[],unknown:false,writesStarted:0,navigationRequests:0,nativeFixVerified:false,fullGoalComplete:false},save=()=>writeFile(file,JSON.stringify(r,null,2)+'\n');await writeFile(file,JSON.stringify(r,null,2)+'\n',{flag:'wx'});
const client=new Client({name:'remaining-same-instance-synth-eq-read-wave',version:'1'}),transport=ownedTransport(new URL('http://127.0.0.1:8875/mcp')),owned=ownedSession(client,transport),start=Date.now();
async function health(){assert.equal(r.unknown,false);const h=await fetch('http://127.0.0.1:8875/health',{signal:AbortSignal.timeout(5000)}).then(x=>x.json());assert.equal(h.bitwigConnected,true);assert.equal(h.buildMatches,true);assert.equal(h.state.buildId,r.buildId);assert.equal(h.state.extensionInstanceId,r.extensionInstanceId);assert.equal(h.state.projectName,r.expectedScope.project);assert.equal(h.pendingCommands,0);if(h.nativeSafety.quarantined){r.unknown=true;throw Error('QUARANTINED_STOP');}return h;}
async function call(name,args={},allowKnownReadFailure=false){
 const stateBranch=['bitwig_midi','bitwig_parameter_reset'].includes(name)&&args.request?.action==='state';const navigation=name==='bitwig_bind_note_clip';if(navigation)assert.deepEqual(args,{track:{id:r.sourceTrackId},sceneIndex:1,cursor:'selection'});assert.ok(proof.toolContracts.find(t=>t.name===name)?.annotations?.readOnlyHint===true||stateBranch||navigation);await health();const a={name,args,write:false,at:new Date().toISOString()};a.navigation=navigation;r.actions.push(a);if(navigation)r.navigationRequests++;await save();
 try{a.result=(await owned.client.callTool({name,arguments:args},undefined,{timeout:120000})).structuredContent;const v=a.result;r.unknown=!v||v.executed===null||v.executionUnknown===true||v.guardExecutionUnknown===true||v.getterExecutionUnknown===true||v.executionUncertain===true||v.bindingContextReadEvidence?.executionUnknown===true;r.unknown ||= navigation&&v.executed===true&&v.verified!==true;if(v?.success!==true&&/UNKNOWN|STALE|SCOPE|IDENTITY/.test(v?.error?.code??''))r.unknown=true;if(r.unknown)throw Error('UNKNOWN_STOP_NO_FOLLOWUP');
  const caps=name==='bitwig_get_capabilities'&&v?.bitwigConnected===true&&v.runtime?.success===true&&v.runtime?.verified===true;if(v.success!==true||v.verified!==true&&!caps){assert.equal(allowKnownReadFailure,true,v.error?.code);assert.equal(typeof v.error?.code,'string');assert.ok(!/STALE|CONCURRENT|IDENTITY|SCOPE/.test(v.error.code));}return v;
 }catch(e){if(!a.result){r.unknown=true;a.responseLost=true;}throw e;}finally{await save();}
}
const read=async path=>(await call('bitwig_api_read',{path})).value;
async function guard(){assert.equal(await read('application.projectName'),r.expectedScope.project);assert.equal(await read('project.getRootTrackGroup.channelId'),r.expectedScope.projectRootId);assert.equal(await read('project.isModified'),false);assert.equal(await read('tracks.2.channelId'),r.sourceTrackId);assert.equal(await read('tracks.3.channelId'),r.secondaryTrackId);assert.equal(await read('tracks.2.mute'),true);assert.equal(await read('tracks.3.mute'),true);for(const p of ['transport.isPlaying','transport.isArrangerRecordEnabled','transport.isArrangerAutomationWriteEnabled','transport.isClipLauncherAutomationWriteEnabled'])assert.equal(await read(p),false);}
try{
 await client.connect(transport);r.runtimeToolContracts=JSON.parse(JSON.stringify((await client.listTools()).tools));r.runtimeResources=(await client.listResources()).resources;assert.deepEqual(r.runtimeToolContracts,proof.toolContracts);assert.equal(r.runtimeResources.length,2);r.healthBefore=await health();await guard();r.currentCursorTrackId=await read('cursorTrack.channelId');r.secondaryArmBeforeReads=await read('tracks.3.arm');

 r.cursorBeforeNavigation=r.currentCursorTrackId;
 r.noteBinding=await call('bitwig_bind_note_clip',{track:{id:r.sourceTrackId},sceneIndex:1,cursor:'selection'});
 assert.equal(await read('cursorTrack.channelId'),r.sourceTrackId);assert.equal(await read('launcherSelection.track.channelId'),r.sourceTrackId);assert.equal(await read('launcherSelection.slot.sceneIndex'),1);assert.equal(await read('cursorTrack.mute'),true);
 r.currentCursorTrackId=r.sourceTrackId;
 assert.equal(await read('cursorDevice.exists'),true);assert.equal(await read('cursorDevice.channel.channelId'),r.sourceTrackId);
 r.deviceName=await read('cursorDevice.name');assert.ok(['Polysynth','EQ+'].includes(r.deviceName));r.devicePosition=await read('cursorDevice.position');
 async function sample(name,args,scope){const v=await call(name,args,true);r.cases.push({group:'G4',name,args,actionIndex:r.actions.length-1,status:v.success===true&&v.verified===true?'PASS_PARTIAL':'FAIL_CONFIRMED',errorCode:v.error?.code,claimScope:scope});await save();return v;}
 await sample('bitwig_get_cursor_device_state',{},'Current init-bound cursor and probe state only; no device bank type enum, persistent UUID, navigation, insertion or effect parameter write');
 await sample('bitwig_api_inspect',{path:'cursorDevice'},'Metadata for already init-bound public cursor object; no factory invocation');
 r.boundParameters=await sample('bitwig_list_bound_parameters',{path:'cursorDevice'},'Existing direct parameter observer IDs/names/normalized/display dictionary only; values are observed callback data, not independently refreshed physical-unit getters');
 r.directParameterSummary={count:r.boundParameters.data?.parameters?.length??0,normalizedObserved:r.boundParameters.data?.parameters?.filter(x=>Number.isFinite(x.normalized)).length??0,displayObserved:r.boundParameters.data?.parameters?.filter(x=>typeof x.display==='string').length??0};
 assert.equal(await read('devices.0.exists'),true);assert.equal(await read('devices.0.name'),r.deviceName);
 r.remoteHandles=await sample('bitwig_api_list_handles',{prefix:'devices.0.remote'},'Fresh existing remote-control handle inventory; does not query device bank enum');
 const parameter='devices.0.remote.0',value=parameter+'.value';
 if(r.remoteHandles.data.includes(parameter+'.name')&&r.remoteHandles.data.includes(value)){
  r.remoteParameterName=await read(parameter+'.name');
  if(typeof r.remoteParameterName==='string'&&r.remoteParameterName.length>0){
   await sample('bitwig_get_ranged_value',{path:value},'First existing remote parameter normalized/raw/opaque display, subscribed getter frames only; no Hz/dB mapping or setter');
   await sample('bitwig_get_parameter_automation',{path:parameter},'Existing remote parameter automation status only, no automation points');
   await sample('bitwig_sample_parameter_modulation',{path:parameter,sampleCount:4},'Four existing remote parameter later-tick samples only; no modulation depth/source/waveform or audio proof');
  }else r.cases.push({group:'G4',status:'BLOCKED_PREREQUISITE',reason:'First existing remote parameter has no nonempty observed name; no fabricated parameter binding'});
 }else r.cases.push({group:'G4',status:'BLOCKED_PREREQUISITE',reason:'First remote parameter value/name handle not init-bound; no factories or aliases created'});
 assert.equal(await read('cursorDevice.channel.channelId'),r.sourceTrackId);assert.equal(await read('cursorDevice.name'),r.deviceName);assert.equal(await read('cursorDevice.position'),r.devicePosition);

 // Existing EQ+ bank remote controls are independent of the blocked device-type enumeration.
 r.eqRemoteHandles=await sample('bitwig_api_list_handles',{prefix:'devices.1.remote'},'Existing EQ+ remote handles only; no factory, enum lookup or navigation');
 assert.equal(await read('cursorTrack.channelId'),r.sourceTrackId);
 assert.equal(await read('devices.1.exists'),true);assert.equal(await read('devices.1.name'),'EQ+');assert.equal(await read('devices.1.position'),1);
 r.eqRemotePageIndex=await read('devices.1.remote.selectedPageIndex');r.eqParameters=[];
 for(let i=0;i<8;i++){
  const parameter='devices.1.remote.'+i;
  if(!r.eqRemoteHandles.data.includes(parameter+'.name')||!r.eqRemoteHandles.data.includes(parameter+'.value')){r.cases.push({group:'G4',status:'BLOCKED_PREREQUISITE',reason:'EQ remote parameter '+i+' not init-bound'});continue;}
  const exists=await read(parameter+'.exists'),name=await read(parameter+'.name');
  if(!exists||!name){r.eqParameters.push({index:i,exists,name});continue;}
  const ranged=await sample('bitwig_get_ranged_value',{path:parameter+'.value'},'Existing EQ+ remote '+i+' actual public normalized/raw/display getters; no Hz/dB mapping or audio proof');
  const automation=await sample('bitwig_get_parameter_automation',{path:parameter},'Existing EQ+ remote '+i+' automation flags only; no points or lane edit');
  r.eqParameters.push({index:i,name,exists,ranged,automation});
 }
 assert.equal(await read('devices.1.name'),'EQ+');assert.equal(await read('devices.1.position'),1);assert.equal(await read('devices.1.remote.selectedPageIndex'),r.eqRemotePageIndex);
 r.status='G4_EXISTING_SYNTH_AND_EQ_REMOTE_GETTERS_READ_SURVEY_CAPTURED';
 r.secondaryArmAfterReads=await read('tracks.3.arm');r.sourceArmAfterNavigation=await read('tracks.2.arm');

 await guard();assert.equal(await read('cursorTrack.channelId'),r.currentCursorTrackId);assert.equal(sha(await readFile(r.expectedFile.path)),r.expectedFile.sha256);r.fileHashStable=true;r.projectUnmodifiedVerified=true;r.healthAfter=await health();r.status='G4_EXISTING_SYNTH_AND_EQ_REMOTE_GETTERS_READ_SURVEY_CAPTURED';
}catch(e){r.status=r.unknown?'UNKNOWN_PARTIAL_EFFECT_STOPPED':'SEND_GUARD_CORE_READ_KNOWN_STOP';if(e.code==='ERR_ASSERTION')r.unknown=true;r.error={message:e.message};r.status=r.unknown?'UNKNOWN_PARTIAL_EFFECT_STOPPED':r.status;process.exitCode=1;}
finally{if(r.unknown){await client.close();r.session={ownSessionTerminated:false,unknownStopPreserved:true};}else r.session=await owned.close();r.finishedAt=new Date().toISOString();r.elapsedMs=Date.now()-start;await save();console.log(JSON.stringify({status:r.status,actions:r.actions.length,writes:0,unknown:r.unknown,error:r.error,cases:r.cases,session:r.session}));}
