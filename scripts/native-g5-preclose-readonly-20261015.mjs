import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {Client} from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import {InMemoryTransport} from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/inMemory.js';
import {createMcp,createService} from '../release-candidates/note-preflight-evidence-20261010/src/server.mjs';
import {Bridge} from '../release-candidates/note-preflight-evidence-20261010/src/bridge.mjs';
import {createNativeReceiptSink,wrapBridgeReceiptLogging} from './native-receipt-sink.mjs';
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const sha=b=>createHash('sha256').update(b).digest('hex');
const prior=await json('docs/FEED_SCOPE_NATIVE_CURRENT_EVIDENCE_20261015.json');
const build=await json('docs/G5_BUNDLED_BUILD_READBACK_20261015.json');
assert.equal(build.completeValidationPassed,true);assert.equal(build.terminal.exitCode,0);
assert.equal(sha(await readFile(build.installed.path)),build.installed.sha256);
for(const f of [prior.project,prior.startup])assert.equal(sha(await readFile(f.path)),f.sha256);
const path='docs/G5_NATIVE_PRECLOSE_READONLY_20261015.json';
const r={timestamp:new Date().toISOString(),status:'G5_OLD_BUILD_PRECLOSE_READONLY_STARTED',buildId:prior.buildId,extensionInstanceId:prior.extensionInstanceId,project:prior.project,startup:prior.startup,actions:[],writes:0,unknown:false,fullGoalComplete:false};
await writeFile(path,JSON.stringify(r,null,2)+'\n',{flag:'wx'});
const save=()=>writeFile(path,JSON.stringify(r,null,2)+'\n');
const sink=await createNativeReceiptSink('docs/G5_PRECLOSE_BRIDGE_20261015.ndjson',{timestamp:r.timestamp,buildId:r.buildId,extensionInstanceId:r.extensionInstanceId,scope:'Only independent current identity and save/stop state before normal own TEST close',nativeBitwigCallsAddedByLogger:0});
const bridge=wrapBridgeReceiptLogging(new Bridge(),sink,{project:'Bitwig MCP Native TEST 20261014',buildId:r.buildId});bridge.expectedBuildId=r.buildId;
const service=createService(bridge),mcp=createMcp(service),client=new Client({name:'g5-preclose-readonly',version:'1'}),[ct,st]=InMemoryTransport.createLinkedPair();
function guard(){assert.equal(r.unknown,false);assert.equal(bridge.connected,true);assert.equal(bridge.compatible,true);assert.equal(bridge.state.buildId,r.buildId);assert.equal(bridge.state.extensionInstanceId,r.extensionInstanceId);assert.equal(bridge.state.projectName,'Bitwig MCP Native TEST 20261014');assert.equal(service.nativeSafety.isBlocked(),false);}
async function read(p){guard();const a={name:'bitwig_api_read',args:{path:p},at:new Date().toISOString()};r.actions.push(a);await save();try{a.result=(await client.callTool({name:a.name,arguments:a.args},undefined,{timeout:120000})).structuredContent;const v=a.result;r.unknown=v?.executed===null||v?.executionUnknown===true||v?.guardExecutionUnknown===true||v?.getterExecutionUnknown===true||v?.executionUncertain===true;if(r.unknown)throw Error('UNKNOWN_STOP');assert.equal(v.success,true,v.error?.code);assert.equal(v.verified,true,v.error?.code);return v.value;}catch(e){if(!a.result)r.unknown=true;throw e;}finally{await save();}}
try{bridge.connect();const until=Date.now()+15000;while(!bridge.connected){assert.ok(Date.now()<until);await new Promise(q=>setTimeout(q,50));}guard();await mcp.connect(st);await client.connect(ct);
 assert.equal(await read('application.projectName'),'Bitwig MCP Native TEST 20261014');assert.equal(await read('project.getRootTrackGroup.channelId'),'5124bd6a-eca0-4bf5-b7bf-54285d084759');assert.equal(await read('cursorTrack.channelId'),'4435a693-a1b4-4811-b5c8-62a69b7cadbf');
 for(const p of ['project.isModified','transport.isPlaying','transport.isArrangerRecordEnabled','transport.isArrangerAutomationWriteEnabled','transport.isClipLauncherAutomationWriteEnabled'])assert.equal(await read(p),false);
 assert.equal(await read('cursorTrack.mute'),true);r.armObserved=await read('cursorTrack.arm');
 for(const f of [prior.project,prior.startup])assert.equal(sha(await readFile(f.path)),f.sha256);
 r.safeSavedStoppedOwnCurrentProjectVerified=true;r.status='G5_PRECLOSE_CURRENT_OWN_PROJECT_SAVED_STOPPED_HASH_VERIFIED';
}catch(e){r.status=r.unknown?'UNKNOWN_STOP_NO_CLOSE':'PRECLOSE_KNOWN_STOP_NO_CLOSE';r.error=e.message;process.exitCode=1;}
finally{await client.close().catch(()=>{});await mcp.close().catch(()=>{});service.serial.stopAccepting();await service.serial.drain();r.finalNativeSafety=service.nativeSafety.status;bridge.close();r.sinkMetrics=await sink.close();r.finishedAt=new Date().toISOString();await save();console.log(JSON.stringify({status:r.status,actions:r.actions.length,writes:0,unknown:r.unknown,arm:r.armObserved,error:r.error,scopeVerified:r.safeSavedStoppedOwnCurrentProjectVerified}));}
