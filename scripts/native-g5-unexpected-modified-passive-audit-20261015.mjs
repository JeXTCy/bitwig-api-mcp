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
const path='docs/G5_NATIVE_UNEXPECTED_MODIFIED_AUDIT_20261015.json';
const r={timestamp:new Date().toISOString(),status:'G5_OLD_BUILD_PRECLOSE_READONLY_STARTED',buildId:prior.buildId,extensionInstanceId:prior.extensionInstanceId,project:prior.project,startup:prior.startup,actions:[],writes:0,unknown:false,fullGoalComplete:false};
await writeFile(path,JSON.stringify(r,null,2)+'\n',{flag:'wx'});
const save=()=>writeFile(path,JSON.stringify(r,null,2)+'\n');
const sink=await createNativeReceiptSink('docs/G5_UNEXPECTED_MODIFIED_AUDIT_BRIDGE_20261015.ndjson',{timestamp:r.timestamp,buildId:r.buildId,extensionInstanceId:r.extensionInstanceId,scope:'Only independent current identity and save/stop state before normal own TEST close',nativeBitwigCallsAddedByLogger:0});
const bridge=wrapBridgeReceiptLogging(new Bridge(),sink,{project:'Bitwig MCP Native TEST 20261014',buildId:r.buildId});bridge.expectedBuildId=r.buildId;
const service=createService(bridge),mcp=createMcp(service),client=new Client({name:'g5-unexpected-modified-passive-audit',version:'1'}),[ct,st]=InMemoryTransport.createLinkedPair();
function guard(){assert.equal(r.unknown,false);assert.equal(bridge.connected,true);assert.equal(bridge.compatible,true);assert.equal(bridge.state.buildId,r.buildId);assert.equal(bridge.state.extensionInstanceId,r.extensionInstanceId);assert.equal(bridge.state.projectName,'Bitwig MCP Native TEST 20261014');assert.equal(service.nativeSafety.isBlocked(),false);}
async function read(p){guard();const a={name:'bitwig_api_read',args:{path:p},at:new Date().toISOString()};r.actions.push(a);await save();try{a.result=(await client.callTool({name:a.name,arguments:a.args},undefined,{timeout:120000})).structuredContent;const v=a.result;r.unknown=v?.executed===null||v?.executionUnknown===true||v?.guardExecutionUnknown===true||v?.getterExecutionUnknown===true||v?.executionUncertain===true;if(r.unknown)throw Error('UNKNOWN_STOP');assert.equal(v.success,true,v.error?.code);assert.equal(v.verified,true,v.error?.code);return v.value;}catch(e){if(!a.result)r.unknown=true;throw e;}finally{await save();}}
try{bridge.connect();const until=Date.now()+15000;while(!bridge.connected){assert.ok(Date.now()<until);await new Promise(q=>setTimeout(q,50));}guard();await mcp.connect(st);await client.connect(ct);
 assert.equal(await read('application.projectName'),'Bitwig MCP Native TEST 20261014');assert.equal(await read('project.getRootTrackGroup.channelId'),'5124bd6a-eca0-4bf5-b7bf-54285d084759');assert.equal(await read('cursorTrack.channelId'),'4435a693-a1b4-4811-b5c8-62a69b7cadbf');

 r.currentValues={};for(const p of ['project.isModified','transport.isPlaying','transport.isArrangerRecordEnabled','transport.isArrangerAutomationWriteEnabled','transport.isClipLauncherAutomationWriteEnabled','cursorTrack.mute','cursorTrack.arm','cursorTrack.solo','cursorTrack.name','cursorTrack.volume','cursorTrack.pan','tracks.2.channelId','tracks.2.clips.0.hasContent','tracks.2.clips.1.hasContent','launcherSelection.track.channelId','launcherSelection.slot.sceneIndex','launcherSelection.getLoopLength'])r.currentValues[p]=await read(p);
 assert.equal(r.currentValues['tracks.2.channelId'],'4435a693-a1b4-4811-b5c8-62a69b7cadbf');assert.equal(r.currentValues['launcherSelection.track.channelId'],'4435a693-a1b4-4811-b5c8-62a69b7cadbf');
 const saved=await json('docs/NATIVE_FEED_SCOPE_SAVED_20261015.json'),savedNote=saved.actions.find(a=>a.name==='bitwig_get_notes').result;
 const args={cursor:'selection',context:savedNote.data.context,channel:0,cells:[{step:0,pitch:60},{step:2,pitch:62}]};const a={name:'bitwig_get_notes',args,at:new Date().toISOString()};guard();r.actions.push(a);await save();a.result=(await client.callTool({name:a.name,arguments:args},undefined,{timeout:120000})).structuredContent;
 const n=a.result;r.unknown=n?.executed===null||n?.executionUnknown===true||n?.guardExecutionUnknown===true||n?.getterExecutionUnknown===true;if(r.unknown)throw Error('UNKNOWN_STOP');assert.equal(n.success,true,n.error?.code);assert.equal(n.verified,true,n.error?.code);r.currentCells=n.data.cells;
 r.currentValues['project.isModified.final']=await read('project.isModified');
 for(const f of [prior.project,prior.startup])assert.equal(sha(await readFile(f.path)),f.sha256);
 const mix=await json('docs/NATIVE_FEED_SCOPE_G0_G1_20261015.json');const expected={'project.isModified':false,'transport.isPlaying':false,'transport.isArrangerRecordEnabled':false,'transport.isArrangerAutomationWriteEnabled':false,'transport.isClipLauncherAutomationWriteEnabled':false,'cursorTrack.mute':true,'cursorTrack.arm':false,'cursorTrack.name':'MCP TEST Native Track Verified','cursorTrack.volume':mix.mixBaseline.volume,'cursorTrack.pan':mix.mixBaseline.pan,'tracks.2.clips.0.hasContent':true,'tracks.2.clips.1.hasContent':false,'launcherSelection.slot.sceneIndex':0,'launcherSelection.getLoopLength':4};
 r.changedMeasuredFields=Object.entries(expected).filter(([p,v])=>typeof v==='number'?Math.abs(r.currentValues[p]-v)>1e-6:r.currentValues[p]!==v).map(([p,v])=>({path:p,baseline:v,current:r.currentValues[p]}));
 r.testedCellsMatchSavedBaseline=r.currentCells[0].state==='NoteOn'&&Math.abs(r.currentCells[0].velocity-64/127)<1e-5&&r.currentCells[0].duration===.5&&r.currentCells[1].state==='Empty';r.savedFilesHashUnchanged=true;r.originalModificationCauseConfirmed=false;r.status='UNEXPECTED_OWN_TEST_MODIFICATION_PASSIVE_VALUES_CAPTURED_NO_WRITE_NO_CLOSE';

}catch(e){r.status=r.unknown?'UNKNOWN_STOP_NO_CLOSE':'PRECLOSE_KNOWN_STOP_NO_CLOSE';r.error=e.message;process.exitCode=1;}
finally{await client.close().catch(()=>{});await mcp.close().catch(()=>{});service.serial.stopAccepting();await service.serial.drain();r.finalNativeSafety=service.nativeSafety.status;bridge.close();r.sinkMetrics=await sink.close();r.finishedAt=new Date().toISOString();await save();console.log(JSON.stringify({status:r.status,actions:r.actions.length,writes:0,unknown:r.unknown,arm:r.armObserved,error:r.error,changedMeasuredFields:r.changedMeasuredFields,testedCellsMatchSavedBaseline:r.testedCellsMatchSavedBaseline,savedFilesHashUnchanged:r.savedFilesHashUnchanged}));}
