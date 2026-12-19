import {readFile,writeFile,access} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {startServer} from '../release-candidates/note-preflight-evidence-20261010/src/server.mjs';
import {Bridge} from '../release-candidates/note-preflight-evidence-20261010/src/bridge.mjs';
import {createNativeReceiptSink,wrapBridgeReceiptLogging} from './native-receipt-sink.mjs';
const j=async p=>JSON.parse(await readFile(p,'utf8')),sha=b=>createHash('sha256').update(b).digest('hex');
const p=await j('docs/CONNECTION_STABILITY_AUTHORIZED_PRESWITCH_20261016.json'),installed=await j('docs/CONNECTION_STABILITY_INSTALLATION_20261016.json');
assert.equal(installed.installedHashVerified,true);assert.equal(sha(await readFile(p.installedPath)),p.archiveSha256);for(const f of [p.file,p.sourceBackup])assert.equal(sha(await readFile(f.path)),f.sha256);
const control='docs/LIFECYCLE_STABILITY_HOST_CONTROL_20261016.json';
await access(control).then(()=>{throw Error('STALE_CONTROL_REQUEST_NO_START');},e=>{if(e.code!=='ENOENT')throw e;});
const sink=await createNativeReceiptSink('docs/LIFECYCLE_STABILITY_NATIVE_BRIDGE_20261016.ndjson',{timestamp:new Date().toISOString(),buildId:p.buildId,expectedProject:p.project,source:'actual_native_read_only_stability',semanticNativeWritesAuthorized:false,automaticFeedDisabledByHarness:false,oldUnknownScopeReused:false,authorization:p.authorization});
const bridge=wrapBridgeReceiptLogging(new Bridge(),sink,{project:p.project,buildId:p.buildId}),runtime=await startServer({bridge});
let handled=0,processing=false;
const timer=setInterval(async()=>{
 if(processing)return;processing=true;
 try{
  let request;try{request=await j(control);}catch(e){if(e.code==='ENOENT')return;throw e;}
  if(request.sequence<=handled)return;
  assert.equal(request.sequence,handled+1);assert.equal(request.buildId,p.buildId);assert.equal(request.extensionInstanceId,bridge.state?.extensionInstanceId);assert.equal(request.project,p.project);assert.equal(bridge.state?.projectName,p.project);assert.equal(runtime.service.serial.pending,0);assert.equal(bridge.pending.size,0);assert.equal(runtime.service.nativeSafety.status.quarantined,false);
  if(request.action!=='disconnect_transport')throw Error('UNSUPPORTED_HOST_CONTROL');
  handled=request.sequence;const before=bridge.lifecycleStatus;bridge.socket.destroy();
  await writeFile('docs/LIFECYCLE_STABILITY_CONTROL_'+handled+'_20261016.json',JSON.stringify({timestamp:new Date().toISOString(),status:'AUTHORIZED_QUIESCENT_TRANSPORT_DISCONNECT_REQUESTED',sequence:handled,buildId:p.buildId,extensionInstanceId:request.extensionInstanceId,project:p.project,before,nativeCommandsDispatched:0,semanticWrites:0,hostRestart:false,extensionReload:false,automaticRetry:false},null,2)+'\n',{flag:'wx'});
 }catch(e){clearInterval(timer);await writeFile('docs/LIFECYCLE_STABILITY_HOST_CONTROL_HELD_20261016.json',JSON.stringify({timestamp:new Date().toISOString(),status:'HOST_CONTROL_HELD_NO_RETRY',reason:e.code??e.message,nativeSafety:runtime.service.nativeSafety.status,pending:runtime.service.serial.pending},null,2)+'\n',{flag:'wx'}).catch(()=>{});}
 finally{processing=false;}
},250);
console.log('OWN_LIFECYCLE_STABILITY_HOST_READY_DEFAULT_SUBSCRIBER_GATE_ENABLED_READ_TEST_SCOPE_ONLY');
