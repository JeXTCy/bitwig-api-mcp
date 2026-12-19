import {readFile,writeFile} from 'node:fs/promises';
import {equivalentContent as same} from '../src/tracks.mjs';
import {sceneStopMatch} from '../src/scene-stop.mjs';
const j=JSON.parse(await readFile('logs/scene-stop-journal.json','utf8'));
const stage=j.stages.playback,kick=j.ownedTracks.find(t=>t.name==='Kick'),bass=j.ownedTracks.find(t=>t.name==='Bass');
const baseline=JSON.parse(await readFile('docs/FINAL_SCENE_STOP_BASELINE.json','utf8').catch(()=>'null'));
if(!j.stages.fixture?.completed||!stage?.completed||!kick||!bass)throw Error('Vollständiges Scene-Stopp-Abnahmejournal fehlt.');
const checks={...stage.checks,
 sameProjectRoot:stage.foreignBefore.identity.projectRootId===j.before.identity.projectRootId&&stage.afterMulti.identity.projectRootId===j.before.identity.projectRootId,
 dryNativeReceipts:j.actions.filter(a=>a.name==='bitwig_stop_scene'&&a.args.dryRun).every(a=>a.result.executed===false&&a.result.verified===false&&a.result.receipts.every(r=>r.result.executed===false)),
 targetScopeReceipts:[stage.singleReceipt,stage.bassReceipt,stage.multiReceipt].every(r=>r.scope==='coordinated_whole_track_launcher_stop'&&r.apiCall==='Track.stop'&&r.atomicGlobalExclusion===false&&r.contentVerified===false&&r.transportStopIssued===false),
 singleNativeStop:stage.singleReceipt.receipts.length===1&&stage.singleReceipt.receipts[0].trackId===kick.id&&stage.singleReceipt.receipts[0].result.executed===true,
 bassNativeStop:stage.bassReceipt.receipts.length===1&&stage.bassReceipt.receipts[0].trackId===bass.id&&stage.bassReceipt.receipts[0].result.executed===true,
 foreignActivityIndependent:stage.foreignBefore.clips[bass.id][18].isPlaying===true&&stage.afterSingle.clips[bass.id][18].isPlaying===true&&sceneStopMatch(stage.foreignBefore,stage.afterSingle,[kick.id]),
 noopIndependent:sceneStopMatch(stage.afterSingle,stage.afterNoop,[])&&stage.afterNoop.clips[bass.id][18].isPlaying===true,
 multiActivityIndependent:sceneStopMatch(stage.multiBefore,stage.afterMulti,[kick.id,bass.id]),
 allNativeStopReceiptsKnown:[stage.singleReceipt,stage.bassReceipt,stage.multiReceipt].flatMap(r=>r.receipts).length===4&&[stage.singleReceipt,stage.bassReceipt,stage.multiReceipt].flatMap(r=>r.receipts).every(r=>r.result.executed===true&&!r.result.executionUnknown),
 originalScenesIndependent:same(stage.afterMulti.scenes.slice(0,8),j.before.scenes)
};
const scope=`New 1 mit frischer Root-ID ${j.before.identity.projectRootId}: eigene stumme Instrument-Kick/Bass-Tracks, leere4-Beat-MIDI-Clips in globaler Scene17 und Bass18, insgesamt19 Scenes. Scene17 nurKick über einen Track.stop gestoppt, unabhängig rückgelesen während Bass18 weiterläuft. Dry/Stale/no-op ohne Stop-Setter; Bass18 eigenerStop; danach beideScene17-Tracks koordiniert über zwei Track.stop-Aufrufe gestoppt. Vier bekannte native Track.stop-Receipts und getrennte volle Matrix-/Track.isStopped-Reads. Zeitlich beobachtet, kein atomarer Ausschluss; keine Noten/Devices/Audio-/Group-/Recording-/echteQueue-Abnahme.`;
const report={timestamp:new Date().toISOString(),status:Object.values(checks).every(v=>v===true)?'LIVE_SCENE_STOP_SCOPED_PASS':'LIVE_SCENE_STOP_INCOMPLETE',testedBuildId:j.testedBuildId,scope,checks,journal:'logs/scene-stop-journal.json',freshBaseline:'docs/SCENE_STOP_START_BASELINE.json',historicalProjectScopeChanged:j.historicalScopeChanged,cleanupComplete:baseline?.cleanupComplete===true,baselineComplete:baseline?.status==='FINAL_SCENE_STOP_BASELINE_PASS',baselineChecks:baseline?.checks??null,finalBaseline:'docs/FINAL_SCENE_STOP_BASELINE.json',contentVerified:false,audioQualityVerified:false,atomicGlobalExclusion:false,verifiedMethods:[{type:'Track',method:'stop',signatureStartsWith:'void stop()',scope},{type:'Track',method:'isStopped',signatureStartsWith:'BooleanValue isStopped()',scope:'Getrennter öffentlicher Track.isStopped-Getter nach Kick-Einzelstop: Kicktrue/Bassfalse; nach Zwei-Track-Stop beideOwnTrackstrue und isQueuedForStopfalse.'}],evidence:{single:stage.singleReceipt,bass:stage.bassReceipt,multi:stage.multiReceipt,afterSingleTrackModes:stage.afterSingleTrackModes,afterMultiTrackModes:stage.afterMultiTrackModes}};
await writeFile('docs/RUNTIME_SCENE_STOP.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({status:report.status,testedBuildId:j.testedBuildId,checks,baselineComplete:report.baselineComplete,cleanupComplete:report.cleanupComplete}));if(report.status!=='LIVE_SCENE_STOP_SCOPED_PASS')process.exitCode=1;
