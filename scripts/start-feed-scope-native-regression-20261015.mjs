import {readFile,writeFile,access} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {startServer} from '../release-candidates/note-preflight-evidence-20261010/src/server.mjs';
import {Bridge} from '../release-candidates/note-preflight-evidence-20261010/src/bridge.mjs';
import {createNativeReceiptSink,wrapBridgeReceiptLogging} from './native-receipt-sink.mjs';
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const proof=await json('docs/FEED_SCOPE_REPAIRED_BUILD_READBACK_20261015.json');
const install=await json('docs/FEED_SCOPE_NATIVE_INSTALLATION_20261015.json');
assert.equal(install.installedHashVerified,true); assert.equal(install.buildId,proof.buildId);
const stopPath='docs/FEED_SCOPE_NATIVE_SERVER_CLOSE_REQUEST_20261015.json';
await access(stopPath).then(()=>{throw Error('STALE_CLOSE_REQUEST_NO_START');},e=>{if(e.code!=='ENOENT')throw e;});
const sink=await createNativeReceiptSink('docs/FEED_SCOPE_NATIVE_BRIDGE_20261015.ndjson',{
 timestamp:new Date().toISOString(),buildId:proof.buildId,project:'Bitwig MCP Native TEST 20261014',
 source:'actual_native_bridge_passive_append_only',automaticFeedDisabledByHarness:false,
 scope:'Grouped repaired-build native regression; default production subscriber gate enabled',nativeBitwigCallsAddedByLogger:0,fullGoalComplete:false});
const bridge=wrapBridgeReceiptLogging(new Bridge(),sink,{project:'Bitwig MCP Native TEST 20261014',buildId:proof.buildId});
let runtime,closing=false;
const originalClose=bridge.close.bind(bridge),closeTrace=[];
bridge.close=(...args)=>{closeTrace.push({at:new Date().toISOString(),serialPending:runtime?.service.serial.pending,feed:runtime?.semanticFeed.status});return originalClose(...args);};
runtime=await startServer({bridge});
const timer=setInterval(async()=>{
 if(closing)return;
 let request;try{request=await json(stopPath);}catch(e){if(e.code==='ENOENT')return;console.error('OWN_CLOSE_REQUEST_INVALID_STOP_REQUIRED');return;}
 assert.equal(request.buildId,proof.buildId);assert.equal(request.expectedExtensionInstanceId,bridge.state?.extensionInstanceId);
 closing=true;clearInterval(timer);
 const before={at:new Date().toISOString(),pending:runtime.service.serial.pending,feed:runtime.semanticFeed.status};
 try{await runtime.close();const metrics=await sink.close();
  await writeFile('docs/FEED_SCOPE_NATIVE_SERVER_CLOSED_20261015.json',JSON.stringify({timestamp:new Date().toISOString(),status:'OWN_NATIVE_REGRESSION_SERVER_GRACEFULLY_CLOSED',buildId:proof.buildId,extensionInstanceId:bridge.state?.extensionInstanceId,before,closeTrace,metrics,fullGoalComplete:false},null,2)+'\n',{flag:'wx'});
  console.log('OWN_NATIVE_REGRESSION_SERVER_GRACEFULLY_CLOSED');process.exit(0);
 }catch(e){console.error('OWN_NATIVE_SERVER_CLOSE_FAILED',e.code??'UNKNOWN');process.exitCode=1;}
},250);
console.log('OWN_NATIVE_REGRESSION_SERVER_READY_PRODUCTION_DEFAULT_FEED_ENABLED');
