import {durationGrowthProbeArguments} from './duration-growth-probe-plan-20261018.mjs';
// Narrow Node-only diagnostic on the unchanged, hash-verified Java extension.
// Separate source identity prevents presenting this patch as the frozen 13a host.
import assert from 'node:assert/strict';import {readFile,writeFile,access} from 'node:fs/promises';import {createHash} from 'node:crypto';import {pathToFileURL} from 'node:url';
import {sameNotes,fields,expectedCopiedSlot} from './bounded-dual-cursor-g2-g3-20261016.mjs';
import {validateCompleteLauncherInventory} from './native-lifecycle-g2-g3-four-writes-20261016.mjs';
import {verifiedNoteContext} from './native-note-context-20261016.mjs';
import {planNoteEdits} from '../release-candidates/note-preflight-evidence-20261010/src/musical-note-edits.mjs';
const j=async p=>JSON.parse(await readFile(p,'utf8')),sha=b=>createHash('sha256').update(b).digest('hex'),planPath='docs/DURATION_NEIGHBOR_NATIVE_PLAN_20261018.json';
async function absent(p){try{await access(p);}catch(e){if(e.code==='ENOENT')return;throw e;}throw Error('EXCLUSIVE_ARTIFACT_ALREADY_EXISTS_NO_REEXECUTION '+p);}
async function verify(){const p=await j(planPath);for(const f of [...p.nodePatch.changed,p.nodePatch.added])assert.equal(sha(await readFile(f.path)),f.sha256);for(const file of [p.file,p.sourceBackup])assert.equal(sha(await readFile(file)),p.baselineSha256);assert.equal(sha(await readFile('C:/Users/JeXTCy-Razer/Documents/Bitwig Studio/Extensions/Bitwig-API-MCP.bwextension')),p.extensionArchiveSha256);return p;}
export async function host(){
 const p=await verify();await absent(p.rawJournal);
 const [{startServer},{Bridge},{createNativeReceiptSink,wrapBridgeReceiptLogging}]=await Promise.all([import('../release-candidates/note-preflight-evidence-20261010/src/server.mjs'),import('../release-candidates/note-preflight-evidence-20261010/src/bridge.mjs'),import('./native-receipt-sink.mjs')]);
 const sink=await createNativeReceiptSink(p.rawJournal,{project:p.project,extensionBuildId:p.extensionBuildId,nodePatchSha256:p.nodePatchSha256,planSha256:sha(await readFile(planPath))});
 const b=wrapBridgeReceiptLogging(new Bridge(),sink,{project:p.project,buildId:p.extensionBuildId}),call=b.call.bind(b);let dispatches=0,sets=0,edits=0,copies=0,bindings=0,terminal=false;
 b.call=async(q,...rest)=>{
  assert.equal(terminal,false,'TERMINAL_DIAGNOSTIC_SCOPE');assert.equal(b.state?.projectName,p.project,'ONLY_OWN_TEST_NATIVE_COMMANDS');assert.equal(b.state?.buildId,p.extensionBuildId);assert.ok(++dispatches<=p.maximumNativeDispatches);
  if(q.op==='set'){assert.ok(['tracks.3.arm','launcherSource.track.isPinned','launcherTarget.track.isPinned','launcherSource.bank.scrollPosition','launcherTarget.bank.scrollPosition'].includes(q.path));assert.ok(++sets<=8);if(q.path==='tracks.3.arm')assert.equal(q.value,false);else if(q.path.endsWith('.isPinned'))assert.equal(q.value,true);else assert.equal(q.value,q.path.includes('launcherSource')?1:2);}
  else if(q.op==='bindNoteCursor'){assert.equal(q.trackId,p.targetTrackId);assert.ok(++bindings<=3);assert.equal(q.sceneIndex,q.cursor==='track'?1:2);assert.ok(['track','selection'].includes(q.cursor));}
  else if(q.op==='mutateLauncherClip'){assert.equal(++copies,1);assert.equal(q.action,'copy');for(const k of ['beforeSource','beforeTarget'])assert.equal(q[k].trackId,p.targetTrackId);assert.equal(q.beforeSource.sceneIndex,1);assert.equal(q.beforeTarget.sceneIndex,2);}
  else if(['editNotes','moveNoteOnsets'].includes(q.op)){assert.ok(++edits<=4);assert.equal(q.cursor,'selection');assert.equal(q.notes.length,1);const n=q.notes[0];assert.equal(n.channel,0);assert.ok(n.step===0&&n.pitch===60||n.step===12&&n.pitch===67);if(q.op==='editNotes'){assert.deepEqual(Object.keys(n.changes),['duration']);assert.ok(n.changes.duration>0&&n.changes.duration<=.6250000001);}else{assert.equal(q.action,'durationTargets');assert.equal(n.targetDuration,.25);assert.equal(n.dx,0);assert.equal(n.dy,0);}}
  else assert.ok(['read','inspect','notes','trackBankWindow','tracks','master','launcherWindow','launcherItems','targetTrack','launcherBindTrack','launcherSlotState'].includes(q.op),'UNREVIEWED_NATIVE_OPERATION '+q.op);
  try{const r=await call(q,...rest);if(r.success!==true||r.executed===null||r.executionUnknown||r.guardExecutionUnknown)terminal=true;return r;}catch(e){terminal=true;throw e;}
 };
 const runtime=await startServer({bridge:b});console.log(JSON.stringify({status:'DURATION_NEIGHBOR_NODE_PATCH_HOST_READY',nodePatchSha256:p.nodePatchSha256,extensionBuildId:p.extensionBuildId,pid:process.pid}));
 for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>runtime.close().then(()=>sink.close()).then(()=>process.exit(0)));
}
export async function run(){
 const p=await verify();await absent(p.report);const [{Client},{ownedSession,ownedTransport}]=await Promise.all([import('../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js'),import('../release-candidates/note-preflight-evidence-20261010/scripts/owned-session.mjs')]);
 const client=new Client({name:'duration-neighbor-node-patch-regression',version:'20261018'}),transport=ownedTransport(new URL('http://127.0.0.1:8875/mcp')),owned=ownedSession(client,transport);
 const r={timestamp:new Date().toISOString(),clientDate:'2026-10-18',project:p.project,nodePatchSha256:p.nodePatchSha256,extensionBuildId:p.extensionBuildId,actions:[],health:[],cases:[],held:false,fullGoalComplete:false,secondBrainSynced:false};await writeFile(p.report,JSON.stringify(r,null,2)+'\n',{flag:'wx'});const save=()=>writeFile(p.report,JSON.stringify(r,null,2)+'\n');let binding,scope,arm,original,expected,slotsBefore,copyExists=false,context;
 const passive=()=>fetch('http://127.0.0.1:8875/health',{signal:AbortSignal.timeout(3000)}).then(x=>x.json());
 async function health(){assert.equal(r.held,false);const h=await passive();assert.equal(h.bitwigConnected,true);assert.equal(h.buildMatches,true);assert.equal(h.pendingCommands,0);assert.equal(h.nativeSafety.quarantined,false);assert.equal(h.state.projectName,p.project);assert.equal(h.state.buildId,p.extensionBuildId);assert.ok(Date.now()-h.state.observedAt<3000);const now={buildId:h.state.buildId,extensionInstanceId:h.state.extensionInstanceId,project:p.project,generation:h.bridgeLifecycle.generation,scopeGeneration:h.bridgeLifecycle.scopeGeneration};if(binding)assert.deepEqual(now,binding);else{binding=now;scope={project:p.project,projectRootId:p.projectRootId,buildId:now.buildId,extensionInstanceId:now.extensionInstanceId};r.binding=now;}r.health.push({at:new Date().toISOString(),...now,pending:0,quarantined:false});}
 async function tool(name,args){assert.equal(r.held,false);await health();const a={index:r.actions.length,name,args,at:new Date().toISOString()};r.actions.push(a);await save();try{const reply=await owned.client.callTool({name,arguments:args},undefined,{timeout:120000});a.result=reply.structuredContent;await save();if(reply.transportEvidence?.correlatedRpcError||a.result?.success!==true||a.result.verified!==true||a.result.executed===null||a.result.executionUnknown||a.result.guardExecutionUnknown){r.held=true;throw Error('TOOL_NOT_VERIFIED_STOP_NO_FOLLOWUP '+name);}await health();return a.result;}catch(e){r.held=true;throw e;}}
 const raw=path=>tool('bitwig_api_read',{path}),read=async path=>(await raw(path)).value;
 async function guards(){
  for(const [path,wanted]of Object.entries({'application.projectName':p.project,'project.getRootTrackGroup.channelId':p.projectRootId,'tracks.2.channelId':p.sourceTrackId,'tracks.3.channelId':p.targetTrackId,'tracks.2.mute':true,'tracks.3.mute':true,'transport.isPlaying':false,'transport.isArrangerRecordEnabled':false,'transport.isArrangerAutomationWriteEnabled':false,'transport.isClipLauncherAutomationWriteEnabled':false,'tracks.itemCount':6}))assert.deepEqual(await read(path),wanted,'GUARD '+path);
  for(const i of [0,1,2,4,5])assert.equal(await read('tracks.'+i+'.arm'),false);
  for(const file of [p.file,p.sourceBackup])assert.equal(sha(await readFile(file)),p.baselineSha256);
 }
 async function inventory(){const all={};for(const id of [p.sourceTrackId,p.targetTrackId]){const v=await tool('bitwig_list_clips',{track:{id},offset:0,limit:16});validateCompleteLauncherInventory(v);assert.equal(v.trackId,id);all[id]=v.items.map(({isSelected,...v})=>v);}return all;}
 const slot=(all,scene)=>all[p.targetTrackId].find(v=>v.sceneIndex===scene);
 async function sample(cursor){
  if(cursor==='track'){assert.equal(await read('clip.isPinned'),true);assert.equal(await read('clip.track.channelId'),p.targetTrackId);assert.equal(await read('clip.clipLauncherSlot.sceneIndex'),1);}else{assert.equal(await read('launcherSelection.track.channelId'),p.targetTrackId);assert.equal(await read('launcherSelection.slot.sceneIndex'),copyExists?2:1);}
  const v=await tool('bitwig_get_notes',{cursor,channel:0});context=cursor==='selection'?verifiedNoteContext(v,cursor):context;assert.equal(v.data.completeCursorWindow,true);assert.equal(v.data.windowSteps,128);return v.data.notes.map(fields);
 }
 async function proofs(id){let actualCopy;for(let pass=0;pass<2;pass++){sameNotes(await sample('track'),original);if(copyExists){const actual=await sample('selection');sameNotes(actual,expected);if(actualCopy)sameNotes(actual,actualCopy);actualCopy=actual;}assert.deepEqual(await inventory(),slotsBefore);}if(actualCopy)expected=actualCopy;await guards();r.cases.push({id,status:'PASS_PARTIAL',independentOriginalAndCopyReads:2,fullVisibleNoteWindow:true,independentSlotInventories:2});await save();}
 async function disarm(reason){
  assert.equal(await read('cursorTrack.channelId'),p.targetTrackId);const bank=await read('tracks.3.arm'),cursor=await read('cursorTrack.arm');assert.equal(bank,cursor);assert.equal(typeof bank,'boolean');arm=bank;if(!arm)return;
  await guards();const preconditions=[];for(const path of ['project.getRootTrackGroup.channelId','application.projectName','tracks.3.channelId','tracks.3.arm','transport.isPlaying','transport.isArrangerRecordEnabled','transport.isArrangerAutomationWriteEnabled','transport.isClipLauncherAutomationWriteEnabled']){const v=await raw(path);preconditions.push({path,value:v.value,context:v.context,observedRevision:v.observedRevision});}
  await tool('bitwig_api_set_value',{path:'tracks.3.arm',value:false,expectedCurrent:true,expectedExtensionInstanceId:scope.extensionInstanceId,preconditions});arm=false;for(let pass=0;pass<2;pass++){assert.equal(await read('tracks.3.arm'),false);assert.equal(await read('cursorTrack.arm'),false);}await proofs('own_disarm_'+reason);
 }
 const noteArgs=n=>({expectedScope:scope,cursor:'selection',context,channel:0,notes:[{step:n.step,pitch:n.pitch,expectedCurrent:n}],confirm:true});
 async function write(name,args,changes,id){await guards();assert.equal(await read('tracks.3.arm'),false);assert.equal(await read('cursorTrack.arm'),false);const v=await tool(name,args);assert.equal(v.executed,true);assert.equal(v.neighborReadbackVerified,true);expected=expected.map(n=>n.step===args.notes[0].step&&n.pitch===args.notes[0].pitch?{...n,...changes}:n);await proofs(id);}
 try{
  await client.connect(transport);assert.equal((await client.listTools()).tools.length,191);await health();await guards();assert.equal(await read('project.isModified'),false);
  slotsBefore=await inventory();assert.equal(slot(slotsBefore,1).hasContent,true);assert.equal(slot(slotsBefore,2).hasContent,false);
  await tool('bitwig_bind_note_clip',{track:{id:p.targetTrackId},sceneIndex:1,cursor:'track'});original=await sample('track');const historical=(await j('docs/NATIVE_BB38_LOOP_MIXER_TRANSPORT_SAVED_REOPENED_20261016.json')).importedPattern.notes.data.cells.map(fields);sameNotes(original,historical);await disarm('source_pin');await proofs('source_pin_baseline');
  await guards();const source=slot(slotsBefore,1),destination=slot(slotsBefore,2);await tool('bitwig_copy_clip',{track:{id:p.targetTrackId},sceneIndex:1,expectedName:source.name,destination:{track:{id:p.targetTrackId},sceneIndex:2},confirm:true});
  slotsBefore[p.targetTrackId][slotsBefore[p.targetTrackId].findIndex(v=>v.sceneIndex===2)]=expectedCopiedSlot(source,destination);copyExists=true;expected=structuredClone(original);
  assert.deepEqual(await inventory(),slotsBefore);await tool('bitwig_bind_note_clip',{track:{id:p.targetTrackId},sceneIndex:2,cursor:'selection'});await disarm('copy_selection');await proofs('copy');
  let n=expected.find(n=>n.step===0&&n.pitch===60),a={...noteArgs(n),seed:0,velocitySpread:0,durationSpreadBeats:.05},planned;
  for(;a.seed<100;a.seed++){planned=planNoteEdits('humanize',a,[n]);if(planned[0]?.changes.duration<n.duration)break;}assert.ok(a.seed<100);await write('bitwig_humanize_notes',a,planned[0].changes,'humanize_shorter_neighbor_preserved');
  n=expected.find(n=>n.step===0&&n.pitch===60);a={...noteArgs(n),acknowledgeRelativeGrid:true,divisionBeats:.25,rounding:'shorter',ties:'shorter'};await write('bitwig_quantize_note_durations',a,{duration:.25},'duration_quantize_shorter_neighbor_preserved');
  n=expected.find(n=>n.step===12&&n.pitch===67);a={...noteArgs(n),acknowledgeRelativeGrid:true,stepSizeBeats:.25,voice:'pitch',gapBeats:0,lastNoteLengthBeats:.25};await write('bitwig_legato_notes',a,{duration:.25},'legato_isolated_last_neighbor_preserved');
  // Last probe is a fresh, different duration-only request, never the old
  // humanize retry. A negative guard result immediately ends this entire scope.
  n=expected.find(n=>n.step===0&&n.pitch===60);const growth=durationGrowthProbeArguments(noteArgs(n),n);a=growth.args;planned=growth.plan;
  await write('bitwig_humanize_notes',a,planned[0].changes,'duration_growth_probe_neighbor_preserved');r.status='DURATION_CLUSTER_NATIVE_TARGETED_REGRESSION_VERIFIED';
 }catch(e){r.held=true;r.status='DURATION_CLUSTER_NATIVE_STOP_NO_FOLLOWUP';r.error={code:e.code??null,message:String(e.message).slice(0,500)};process.exitCode=1;}
 finally{
  if(r.held){await client.close();r.session={ownSessionTerminated:false,noFollowupAfterStop:true};try{const h=await passive();r.finalPassiveHealth={bitwigConnected:h.bitwigConnected,quarantined:h.nativeSafety.quarantined,pending:h.pendingCommands,state:h.state,lifecycle:h.bridgeLifecycle};}catch{r.finalPassiveHealthUnavailable=true;}}
  else r.session=await owned.close();r.finishedAt=new Date().toISOString();r.testFileUnchanged=sha(await readFile(p.file))===p.baselineSha256;r.sourceBackupUnchanged=sha(await readFile(p.sourceBackup))===p.baselineSha256;await save();console.log(JSON.stringify({status:r.status,held:r.held,cases:r.cases.map(c=>c.id),actions:r.actions.length,lastTool:r.actions.at(-1)?.name,lastError:r.actions.at(-1)?.result?.error??r.error}));
 }
}
if(import.meta.url===pathToFileURL(process.argv[1]??'').href){if(process.argv.length!==3||!['--host','--run'].includes(process.argv[2])){console.error('EXACT_DIAGNOSTIC_MODE_REQUIRED_NO_IO');process.exitCode=2;}else if(process.argv[2]==='--host')await host();else await run();}
