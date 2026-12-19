import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {Client} from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import {StreamableHTTPClientTransport} from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/streamableHttp.js';
import {ownedSession} from '../release-candidates/note-preflight-evidence-20261010/scripts/owned-session.mjs';
import {readNativeReceiptLog} from './native-receipt-sink.mjs';
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,'')),sha=b=>createHash('sha256').update(b).digest('hex');
const proof=await json('docs/G5_BUNDLED_BUILD_READBACK_20261015.json'),closed=await json('docs/G5_NATIVE_CLOSED_PROCESS_20261015.json');
const savedBaseline=await json('docs/G5_USER_SAVED_TEST_BASELINE_20261015.json');assert.equal(savedBaseline.humanAuthorized,true);assert.equal(savedBaseline.status,'USER_SAVED_OWN_MAIN_FILE_HASH_BACKUP_CLOSED_HOST_VERIFIED_REOPEN_PENDING');assert.equal(savedBaseline.buildId,proof.buildId);assert.equal(savedBaseline.project.path,proof.project.path);assert.equal(savedBaseline.previousProject.sha256,proof.project.sha256);assert.equal(sha(await readFile(proof.project.postCopy)),proof.project.sha256);assert.equal(sha(await readFile(savedBaseline.project.postCopy)),savedBaseline.project.sha256);assert.equal(savedBaseline.project.sha256,'b6388749cbacfc5934818cb6c28a846d308c97c79b38cb9112b3a0f37a7372f7');proof.project=savedBaseline.project;
assert.equal(closed.processGuard.closedVerified,true);assert.equal(closed.portsFree,true);
const path='docs/NATIVE_G5_EXACT_REOPENED_20261015.json',log='docs/G5_NATIVE_BRIDGE_20261015.ndjson';
const r={timestamp:new Date().toISOString(),status:'G5_BUNDLED_BUILD_OWN_TEST_REOPEN_STARTED',buildId:proof.buildId,
 expectedScope:{project:'Bitwig MCP Native TEST 20261014',projectRootId:'5124bd6a-eca0-4bf5-b7bf-54285d084759'},
 trackId:'4435a693-a1b4-4811-b5c8-62a69b7cadbf',actions:[],unknown:false,semanticWriteRequests:0,navigationRequests:0,
 fullGoalComplete:false,wholeToolAcceptance:false,metrics:{bitwigStarts:1,bitwigRestarts:1,extensionSwaps:1,fullBuildAttempts:2,additionalBuildsForThisTest:0,browserUseCalls:0}};
const save=()=>writeFile(path,JSON.stringify(r,null,2)+'\n');await writeFile(path,JSON.stringify(r,null,2)+'\n',{flag:'wx'});
const client=new Client({name:'g5-bundled-own-test-exact-readonly-reopen',version:'1'}),transport=new StreamableHTTPClientTransport(new URL('http://127.0.0.1:8875/mcp')),owned=ownedSession(client,transport),start=Date.now();
async function health(){assert.equal(r.unknown,false);const h=await fetch('http://127.0.0.1:8875/health',{signal:AbortSignal.timeout(5000)}).then(x=>x.json());
 assert.equal(h.bitwigConnected,true);assert.equal(h.buildMatches,true);assert.equal(h.state.buildId,r.buildId);assert.equal(h.state.projectName,r.expectedScope.project);assert.equal(h.nativeSafety.quarantined,false);
 assert.notEqual(h.state.extensionInstanceId,proof.previousExtensionInstanceId);if(r.extensionInstanceId)assert.equal(h.state.extensionInstanceId,r.extensionInstanceId);else{r.extensionInstanceId=h.state.extensionInstanceId;Object.assign(r.expectedScope,{buildId:r.buildId,extensionInstanceId:r.extensionInstanceId});}return h;}
async function call(name,args={}){await health();const a={name,args,write:false,navigation:name==='bitwig_bind_note_clip',at:new Date().toISOString()};r.actions.push(a);if(a.navigation)r.navigationRequests++;await save();const t=Date.now();
 try{a.result=(await owned.client.callTool({name,arguments:args},undefined,{timeout:120000})).structuredContent;const v=a.result;
 r.unknown=v?.executed===null||v?.executionUnknown===true||v?.guardExecutionUnknown===true||v?.executionUncertain===true||v?.bindingContextReadEvidence?.executionUnknown===true;
 if(r.unknown)throw Error('UNKNOWN_STOP_NO_FOLLOWUP');assert.equal(v?.success,true,v?.error?.code);assert.equal(v?.verified,true,v?.error?.code);return v;
 }catch(e){if(!a.result){r.unknown=true;a.responseLost=true;}throw e;}finally{a.elapsedMs=Date.now()-t;await save();}}
const read=async p=>(await call('bitwig_api_read',{path:p})).value;
try{r.healthBefore=await health();assert.equal(r.healthBefore.pendingCommands,0);r.bridgeReceiptsBefore=(await readNativeReceiptLog(log)).receipts.length;
 const idleBefore=await readFile(log);await new Promise(resolve=>setTimeout(resolve,2000));assert.equal(sha(await readFile(log)),sha(idleBefore));r.defaultFeedNoSubscribersNoRpcMs=2000;
 await client.connect(transport);assert.deepEqual(JSON.parse(JSON.stringify((await client.listTools()).tools)),proof.toolContracts);
 assert.equal(sha(await readFile(proof.project.path)),proof.project.sha256);r.fileBefore=proof.project;assert.equal(proof.project.sha256,'b6388749cbacfc5934818cb6c28a846d308c97c79b38cb9112b3a0f37a7372f7');
 assert.equal(await read('application.projectName'),r.expectedScope.project);assert.equal(await read('project.getRootTrackGroup.channelId'),r.expectedScope.projectRootId);
 r.modifiedBefore=await read('project.isModified');assert.equal(r.modifiedBefore,false);
 for(const p of ['transport.isPlaying','transport.isArrangerRecordEnabled','transport.isArrangerAutomationWriteEnabled','transport.isClipLauncherAutomationWriteEnabled'])assert.equal(await read(p),false);
 r.tracks=await call('bitwig_list_tracks');assert.equal(r.tracks.tracks.find(t=>t.id===r.trackId)?.name,'MCP TEST Native Track Verified');
 r.clips=await call('bitwig_list_clips',{track:{id:r.trackId},offset:0,limit:16});assert.equal(r.clips.complete,true);
 const source=r.clips.items.find(c=>c.sceneIndex===0),empty=r.clips.items.find(c=>c.sceneIndex===1);
 assert.equal(source.hasContent,true);assert.equal(source.name,'');assert.deepEqual(source.color,[1,0,0,1]);assert.equal(empty.hasContent,false);
 for(const c of [source,empty])for(const k of ['isPlaying','isRecording','isPlaybackQueued','isRecordingQueued','isStopQueued'])assert.equal(c[k],false);
 r.binding=await call('bitwig_bind_note_clip',{track:{id:r.trackId},sceneIndex:0,cursor:'selection'});
 assert.equal(await read('launcherSelection.track.channelId'),r.trackId);assert.equal(await read('launcherSelection.slot.sceneIndex'),0);
 assert.equal(await read('launcherSelection.getLoopLength'),4);
 r.notes=await call('bitwig_get_notes',{cursor:'selection',context:r.binding.context,channel:0,cells:[{step:0,pitch:60},{step:2,pitch:62}]});
 assert.equal(r.notes.data.cells[0].state,'NoteOn');assert.ok(Math.abs(r.notes.data.cells[0].velocity-64/127)<=1e-5);assert.equal(r.notes.data.cells[0].duration,.5);assert.equal(r.notes.data.cells[1].state,'Empty');
 assert.equal(await read('cursorTrack.channelId'),r.trackId);assert.equal(await read('cursorTrack.mute'),true);r.armAfterNavigation=await read('cursorTrack.arm');
 assert.equal(await read('project.getRootTrackGroup.channelId'),r.expectedScope.projectRootId);r.modifiedAfterNavigation=await read('project.isModified');
 assert.equal(sha(await readFile(proof.project.path)),proof.project.sha256);
 r.exactFileAndTestedCellsReopenVerified=true;r.scope='Exact saved file hash, own root/track, Scene0 metadata/loop4/tested cells and empty Scene1; no full clip/audio acceptance';
 r.status='G5_BUNDLED_BUILD_EXACT_OWN_TEST_FILE_AND_CELLS_REOPEN_VERIFIED';
}catch(e){r.status=r.unknown?'UNKNOWN_PARTIAL_EFFECT_STOPPED':'G5_BUNDLED_BUILD_REOPEN_KNOWN_STOP';r.error={message:e.message};process.exitCode=1;}
finally{if(r.unknown){await client.close();r.session={ownSessionTerminated:false,unknownStopPreserved:true};}else r.session=await owned.close();r.elapsedMs=Date.now()-start;await save();}
if(!r.unknown&&r.exactFileAndTestedCellsReopenVerified){const before=await readFile(log);await new Promise(resolve=>setTimeout(resolve,2000));assert.equal(sha(await readFile(log)),sha(before));r.afterSessionNoUnrequestedRpcMs=2000;r.healthAfter=await health();assert.equal(r.healthAfter.pendingCommands,0);await save();}
console.log(JSON.stringify({status:r.status,buildId:r.buildId,instance:r.extensionInstanceId,actions:r.actions.length,semanticWrites:0,navigationRequests:r.navigationRequests,arm:r.armAfterNavigation,modified:r.modifiedAfterNavigation,unknown:r.unknown,error:r.error,session:r.session,elapsedMs:r.elapsedMs}));
