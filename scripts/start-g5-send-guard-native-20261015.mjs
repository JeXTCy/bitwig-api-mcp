import {readFile,writeFile,access} from 'node:fs/promises';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';
import {startServer} from '../release-candidates/note-preflight-evidence-20261010/src/server.mjs';import {Bridge} from '../release-candidates/note-preflight-evidence-20261010/src/bridge.mjs';
import {createNativeReceiptSink,wrapBridgeReceiptLogging} from './native-receipt-sink.mjs';
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,'')),sha=b=>createHash('sha256').update(b).digest('hex');
const proof=await json('docs/G5_SEND_GUARD_FULL_BUILD_READBACK_20261015.json'),install=await json('docs/G5_SEND_GUARD_INSTALLATION_20261015.json');
assert.equal(proof.completeValidationPassed,true);assert.equal(proof.fullBuildPassed,true);assert.equal(install.installedHashVerified,true);assert.equal(install.buildId,proof.buildId);
assert.equal(sha(await readFile(install.target)),proof.archiveSha256);assert.equal(sha(await readFile(proof.cleanProject.path)),proof.cleanProject.sha256);
const stopPath='docs/G5_SEND_GUARD_NATIVE_SERVER_CLOSE_REQUEST_20261015.json';await access(stopPath).then(()=>{throw Error('STALE_CLOSE_REQUEST_NO_START');},e=>{if(e.code!=='ENOENT')throw e;});
const sink=await createNativeReceiptSink('docs/G5_SEND_GUARD_NATIVE_BRIDGE_20261015.ndjson',{timestamp:new Date().toISOString(),buildId:proof.buildId,source:'actual_native_bridge_passive_append_only',automaticFeedDisabledByHarness:false,expectedProject:'MCP TEST Send Guard Clean Baseline 20261015',cleanBaseline:proof.cleanProject.path,scope:'New isolated file, new build and new instance required; previous native unknown remains historical',nativeBitwigCallsAddedByLogger:0,fullGoalComplete:false});
const bridge=wrapBridgeReceiptLogging(new Bridge(),sink,{project:'MCP TEST Send Guard Clean Baseline 20261015',buildId:proof.buildId});
let runtime,closing=false,lastKnownInstance=null;const closeTrace=[],originalClose=bridge.close.bind(bridge);
bridge.close=(...args)=>{closeTrace.push({at:new Date().toISOString(),serialPending:runtime?.service.serial.pending,feed:runtime?.semanticFeed.status});return originalClose(...args);};
runtime=await startServer({bridge});
const timer=setInterval(async()=>{
 if(closing)return;const currentInstance=bridge.state?.extensionInstanceId??null;if(currentInstance)lastKnownInstance=currentInstance;
 let request;try{request=await json(stopPath);}catch(e){if(e.code==='ENOENT')return;console.error('OWN_CLOSE_REQUEST_INVALID');return;}
 assert.equal(request.buildId,proof.buildId);assert.equal(request.expectedExtensionInstanceId,currentInstance);assert.equal(request.expectedLastKnownInstanceId,lastKnownInstance);
 closing=true;clearInterval(timer);const before={at:new Date().toISOString(),connected:bridge.connected,pending:runtime.service.serial.pending,feed:runtime.semanticFeed.status};
 try{await runtime.close();const metrics=await sink.close();await writeFile('docs/G5_SEND_GUARD_NATIVE_SERVER_CLOSED_20261015.json',JSON.stringify({timestamp:new Date().toISOString(),status:'OWN_SEND_GUARD_NATIVE_SERVER_GRACEFULLY_CLOSED',buildId:proof.buildId,extensionInstanceId:currentInstance,lastKnownInstance,before,closeTrace,metrics,fullGoalComplete:false},null,2)+'\n',{flag:'wx'});console.log('OWN_SEND_GUARD_NATIVE_SERVER_GRACEFULLY_CLOSED');process.exit(0);}catch(e){console.error('OWN_SEND_GUARD_NATIVE_SERVER_CLOSE_FAILED',e.code??'UNKNOWN');process.exitCode=1;}
},250);
console.log('OWN_SEND_GUARD_NATIVE_SERVER_READY_DEFAULT_SUBSCRIBER_GATE_ENABLED');
