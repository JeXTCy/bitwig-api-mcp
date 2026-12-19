import test from 'node:test';
import assert from 'node:assert/strict';
import {createLiveAudioEngine,createBuiltInInstrumentVoiceFactory,midiPitchToInstrumentNoteName,midiPitchToNoteName} from '@beat-twin/audio-tone';
import {createPerformanceState,reducePerformanceState} from '../research/beat-twin/apps/playground/src/performanceRuntime.ts';

// Pure fake-port diagnostics for the pinned reference; no audio or DAW contact.
function fixture(){let next=0;const scheduled=[],callbacks=new Map();const port={unlock:async()=>{},setBpm(){},currentBeat:()=>0,scheduleAtBeat:(beat,callback)=>{const id=++next;scheduled.push({id,beat});callbacks.set(id,callback);return id;},scheduleRepeatAtBeat:()=>++next,cancel:id=>{callbacks.delete(id);},start(){},suspend(){},resume(){},stop(){},reset(){},createTrackBus:trackId=>({trackId,dispose(){}}),dispose(){}};const engine=createLiveAudioEngine({port,prepareMaterial:async material=>({...material,events:[],trigger(){},releaseAll(){},dispose(){}})});engine.initialize(120);return{engine,scheduled,callbacks};}

test('reference audio engine accepts the same stop ID with a different target without rescheduling',()=>{
 const f=fixture();assert.equal(f.engine.scheduleTransportStop({transitionId:'stop',targetBeat:4}).ok,true);assert.equal(f.engine.scheduleTransportStop({transitionId:'stop',targetBeat:8}).ok,true);assert.deepEqual(f.scheduled.map(s=>s.beat),[4]);f.engine.dispose();
});

test('reference audio boundary observation can report the target while injected port clock remains earlier',async()=>{
 const f=fixture(),observed=[];f.engine.subscribe(value=>observed.push(value));
 const result=await f.engine.scheduleTransitions([{kind:'launch',transitionId:'launch',groupId:null,trackId:'track',targetBeat:4,material:{kind:'midi',materialId:'material',version:1,clipId:'clip',lengthBeats:4}}]);assert.equal(result.ok,true);
 f.callbacks.get(f.scheduled[0].id)(2);assert.equal(f.engine.getSnapshot().currentBeat,0);assert.equal(observed[0].observedAtBeat,4);assert.equal(f.engine.getSnapshot().activeMaterialByTrack.track,'material');f.engine.dispose();
});

test('reference monophonic voices keep first simultaneous note and drums use four-lane pitch mapping',()=>{
 const calls=[];class Synth{triggerAttackRelease(note,duration,time,velocity){calls.push({note,time});}toDestination(){return this;}}
 const voice=createBuiltInInstrumentVoiceFactory({Synth})('lead','track');voice.triggerAttackRelease('C4',1,1,1);voice.triggerAttackRelease('E4',1,1,1);voice.triggerAttackRelease('G4',1,2,1);assert.deepEqual(calls,[{note:'C4',time:1},{note:'G4',time:2}]);assert.equal(midiPitchToNoteName(40),'E2');assert.equal(midiPitchToInstrumentNoteName('drums',40),'C2');
});

test('reference performance record keys can inherit prototype names instead of track defaults',()=>{
 const state=reducePerformanceState(createPerformanceState(),{type:'StartTransport'});assert.equal(Object.hasOwn(state.transitionIds,'toString'),false);
 assert.throws(()=>reducePerformanceState(state,{type:'LaunchClip',transitionId:'toString',trackId:'track',clipId:'clip',requestedAtBeat:0}),/already in use/);
 const next=reducePerformanceState(state,{type:'SetTrackLevel',trackId:'toString',level:0.5});assert.equal(next.tracks.toString.level,0.5);assert.equal(next.tracks.toString.activeClipId,undefined);assert.equal(next.tracks.toString.muted,undefined);
});
