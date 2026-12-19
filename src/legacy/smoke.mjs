// Eleven separately evidenced stages; injected calls permit failure-path tests.
const ROOT='project.getRootTrackGroup.channelId',VALUE='transport.isMetronomeEnabled';
const FLAGS=['transport.isPlaying','transport.isArrangerRecordEnabled','transport.isArrangerAutomationWriteEnabled','transport.isClipLauncherAutomationWriteEnabled'];
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
class SmokeFailure extends Error { constructor(code){super(code);this.code=code;} }
function requireProof(condition,code){if(!condition)throw new SmokeFailure(code);}
export async function runSmoke({client,health,expectedBuildId,write=false,expectedProject,trackId,evidenceSource='BITWIG_LIVE'}){
 const stages=Array.from({length:11},(_,i)=>({step:i+1,status:'NOT_RUN'}));
 const report={evidenceSource,status:'FAIL',stages,writeRequests:0,restoreRequests:0,writeOutcome:'NOT_SENT',restoration:'NOT_NEEDED',errors:[]};
 let baseline,original,writtenRevision,attempted=false,stage=1;
 const recordError=(error,phase)=>report.errors.push({phase,code:error instanceof SmokeFailure?error.code:'SMOKE_OPERATION_FAILED'});
 const call=async(name,args={})=>{
  const raw=await client.callTool({name,arguments:args});let r=raw.structuredContent;
  if(!r){try{r=JSON.parse(raw.content?.find(c=>c.type==='text')?.text);}catch{throw new SmokeFailure('INVALID_TOOL_RESPONSE');}}
  requireProof(r?.success===true&&!raw.isError,typeof r?.error?.code==='string'&&/^[A-Z_]{1,80}$/.test(r.error.code)?r.error.code:'MCP_TOOL_FAILED');return r;
 };
 const read=async path=>{const r=await call('bitwig_api_read',{path});requireProof(r.verified===true,'READ_NOT_VERIFIED');return r;};
 const getHealth=async()=>{
  const h=await health();requireProof(h?.bitwigConnected===true&&h.buildMatches===true,'EXTENSION_NOT_CONNECTED_OR_BUILD_MISMATCH');
  requireProof(typeof expectedBuildId==='string'&&h.state?.buildId===expectedBuildId,'EXPECTED_BUILD_MISMATCH');
  requireProof(UUID.test(h.state?.extensionInstanceId||''),'EXTENSION_INSTANCE_UNKNOWN');
  requireProof(h.pendingCommands===0&&h.state.pendingCommands===0,'COMMANDS_PENDING');return h;
 };
 const scope=async()=>{
  const h=await getHealth(),root=await read(ROOT),project=await read('application.projectName');
  requireProof(UUID.test(root.value||'')&&Number.isSafeInteger(root.observedRevision)&&root.observedRevision>=0&&typeof root.context==='string','PROJECT_SCOPE_UNKNOWN');
  requireProof(typeof project.value==='string'&&project.value.length>0,'PROJECT_NOT_READY');
  if(expectedProject!==undefined)requireProof(project.value===expectedProject,'PROJECT_MISMATCH');
  const end=await read(ROOT);
  requireProof(root.value===end.value&&root.observedRevision===end.observedRevision&&root.context===end.context,'PROJECT_CHANGED');
  const s={extensionInstanceId:h.state.extensionInstanceId,root:root.value,revision:root.observedRevision,project:project.value};
  if(baseline)requireProof(JSON.stringify(s)===JSON.stringify(baseline),'PROJECT_OR_EXTENSION_CHANGED');return s;
 };
 const stopped=async()=>{const values=[];for(const path of FLAGS){const r=await read(path);requireProof(r.value===false,'TRANSPORT_OR_AUTOMATION_ACTIVE');values.push({path,value:false});}return values;};
 const guardedSet=async(value,expected,restore)=>{
  const flags=await stopped();await scope();const current=await read(VALUE);
  requireProof(typeof current.value==='boolean'&&current.value===expected&&current.context===original.context,'CONCURRENT_CHANGE');
  requireProof(Number.isSafeInteger(current.observedRevision)&&current.observedRevision>=0,'VALUE_REVISION_UNKNOWN');
  if(restore)requireProof(current.observedRevision===writtenRevision,'CONCURRENT_CHANGE');
  const preconditions=[{path:ROOT,value:baseline.root,observedRevision:baseline.revision},{path:'application.projectName',value:baseline.project},{path:VALUE,value:expected,context:original.context,observedRevision:current.observedRevision},...flags];
  if(restore)report.restoreRequests++;else{report.writeRequests++;attempted=true;report.writeOutcome='UNKNOWN';report.restoration='REQUIRED_STATE_UNKNOWN';}
  const result=await call('bitwig_api_set_value',{path:VALUE,value,expectedCurrent:expected,expectedExtensionInstanceId:baseline.extensionInstanceId,preconditions});
  requireProof(result.verified===true&&result.executed===true,'WRITE_NOT_VERIFIED');
  if(!restore){requireProof(Number.isSafeInteger(result.observedRevision)&&result.observedRevision>current.observedRevision,'WRITE_REVISION_NOT_VERIFIED');writtenRevision=result.observedRevision;report.writeOutcome='TARGET_STATE_VERIFIED';}
 };
 const pass=()=>{stages[stage-1].status='PASS';};
 try{
  const tools=await client.listTools();requireProof(Array.isArray(tools.tools)&&tools.tools.length>0,'NO_MCP_TOOLS');pass();
  stage=2;await getHealth();const c=await call('bitwig_get_capabilities',{limit:1});requireProof(c.bitwigConnected===true,'EXTENSION_NOT_CONNECTED');pass();
  stage=3;baseline=await scope();const snap=await call('bitwig_get_session_snapshot',{prefix:'application.'});requireProof(snap.verified===true,'SNAPSHOT_NOT_VERIFIED');pass();
  stage=4;const list=await call('bitwig_list_tracks');requireProof(list.verified===true&&Array.isArray(list.tracks)&&Number.isSafeInteger(list.bankItemCount),'TRACKS_NOT_VERIFIED');pass();
  stage=5;const selection=await call('bitwig_get_track_selection');
  const ids=[...list.tracks,list.master].filter(Boolean).map(t=>t.id);
  requireProof(selection.verified===true&&Array.isArray(selection.tracks)&&selection.tracks.length===list.bankItemCount&&typeof selection.primaryTrackId==='string'&&ids.includes(selection.primaryTrackId),'TRACK_SELECTION_NOT_VERIFIED');pass();
  const track=trackId?list.tracks.find(t=>t.id===trackId):list.tracks.find(t=>t.id===selection.primaryTrackId)||list.master;
  requireProof(track&&ids.includes(track.id),'SMOKE_TRACK_NOT_FOUND');
  stage=6;const devices=await call('bitwig_list_devices',{track:{id:track.id}});requireProof(devices.verified===true&&Array.isArray(devices.devices),'DEVICES_NOT_VERIFIED');pass();
  stage=7;if(!devices.devices.length){stages[6]={step:7,status:'INCOMPLETE',reason:'NO_DEVICE_FOR_PARAMETER_TEST'};throw new SmokeFailure('NO_DEVICE_FOR_PARAMETER_TEST');}
  const params=await call('bitwig_list_device_parameters',{track:{id:track.id},device:{index:devices.devices[0].index}});
  requireProof(params.verified===true&&Array.isArray(params.parameters)&&params.parameters.length>0&&params.parameters.every(p=>typeof p.name==='string'&&Number.isFinite(p.normalized)),'PARAMETERS_NOT_VERIFIED');pass();
  await scope();
  if(!write){for(let i=7;i<11;i++)stages[i]={step:i+1,status:'NOT_REQUESTED',reason:'READ_ONLY_MODE'};report.status='READ_ONLY_PASS_FULL_SMOKE_INCOMPLETE';}
  else{
   requireProof(typeof expectedProject==='string'&&expectedProject.length>0,'WRITE_REQUIRES_EXPLICIT_PROJECT');
   await stopped();original=await read(VALUE);requireProof(typeof original.value==='boolean'&&typeof original.context==='string','METRONOME_STATE_UNKNOWN');
   stage=8;await guardedSet(!original.value,original.value,false);pass();
   stage=9;await scope();const back=await read(VALUE);requireProof(back.value===!original.value&&back.context===original.context,'INDEPENDENT_READBACK_MISMATCH');pass();
  }
 }catch(error){if(stages[stage-1].status==='NOT_RUN')stages[stage-1]={step:stage,status:'FAIL'};recordError(error,'test');}
 // A failed or lost write response still needs a read, never another test write.
 if(attempted){
  stage=10;
  try{
   await scope();await stopped();const current=await read(VALUE);requireProof(current.context===original.context,'CONCURRENT_CHANGE');
   if(current.value===original.value){report.restoration='ORIGINAL_VALUE_ALREADY_OBSERVED';stages[9]={step:10,status:'PASS',operation:'NO_RESTORE_WRITE_NEEDED'};}
   else{requireProof(writtenRevision!==undefined,'RESTORE_BLOCKED_WRITE_OUTCOME_UNKNOWN');requireProof(current.value===!original.value&&current.observedRevision===writtenRevision,'CONCURRENT_CHANGE');await guardedSet(original.value,!original.value,true);stages[9]={step:10,status:'PASS',operation:'GUARDED_RESTORE'};}
   stage=11;await scope();const final=await read(VALUE);requireProof(final.value===original.value&&final.context===original.context,'RESTORE_READBACK_MISMATCH');await scope();
   stages[10]={step:11,status:'PASS'};report.restoration='ORIGINAL_VALUE_INDEPENDENTLY_VERIFIED';
  }catch(error){stages[stage-1]={step:stage,status:'FAIL'};report.restoration='NOT_VERIFIED';recordError(error,'restore');}
 }
 try{if(baseline)await scope();}catch(error){recordError(error,'final_scope');}
 if(write&&stages.every(s=>s.status==='PASS')&&report.errors.length===0)report.status='WRITE_READBACK_RESTORE_PASS';
 else if(report.errors.length||stages.some(s=>s.status==='FAIL'||s.status==='INCOMPLETE'))report.status='INCOMPLETE';
 report.fullSmokeVerified=report.status==='WRITE_READBACK_RESTORE_PASS';report.atomic=false;return report;
}
