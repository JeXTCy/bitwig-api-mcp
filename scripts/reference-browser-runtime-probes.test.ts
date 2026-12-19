import {it,expect} from 'vitest';
import {createAgentGatewaySession} from '../research/beat-twin/apps/playground/src/agentGateway.ts';
import {createMcpAudioPort} from '../research/beat-twin/apps/playground/src/mcpAudioPort.ts';
import {createPreviewAudioEngineFromLiveRuntime,buildPreviewAudition} from '../research/beat-twin/apps/playground/src/previewAudio.ts';
import {saveSongToStorage,loadSongFromStorage,clearSongFromStorage,PLAYGROUND_SONG_STORAGE_KEY} from '../research/beat-twin/apps/playground/src/persistence.ts';
import {createCommandState,createCommandRuntime} from '@beat-twin/commands';
import {createSong,createTrack,createClip,createNote,addTrack,addClip,addNote} from '@beat-twin/core';

// Separate diagnostic evidence. No browser, network, hardware, or real audio.
class SocketFixture extends EventTarget {
 static OPEN=1;static CLOSING=2;OPEN=1;readyState=0;
 constructor(){super();queueMicrotask(()=>{this.readyState=1;this.dispatchEvent(new Event('open'));});}
 close(){this.readyState=3;this.dispatchEvent(new Event('close'));}
 send(){}
}
function clientFixture(payloads:unknown[]){return createAgentGatewaySession({baseUrl:'http://127.0.0.1:8787',WebSocketImpl:SocketFixture as unknown as typeof WebSocket,port:{inspect:()=>({song:null,revision:0}),executeCommandBatch:()=>{throw Error('PROBE_WRITE_FORBIDDEN');}},fetchImpl:(async()=>{expect(payloads.length).toBeGreaterThan(0);return Response.json(payloads.shift());}) as typeof fetch});}
function songFixture(){let song=addTrack(createSong({id:'song'}),createTrack({id:'track',name:'Probe'}));song=addClip(song,'track',createClip({id:'clip',trackId:'track',lengthBeats:4}));return addNote(song,'track','clip',createNote({id:'note',pitch:60,startBeat:0,lengthBeats:1}));}

it('reference browser client accepts a structurally valid but inconsistent preview',async()=>{
 const value={runId:'run',dawId:'nanodaw',model:'fake',steps:-1,preview:{summary:['Probe'],commands:[{type:'StopPlayback'}]},plan:{planId:'plan',adapterId:'nanodaw',baseRevision:-1,requiredScopes:['unexpected'],expiresAt:'not-a-date',commands:[{type:'StartPlayback'}]}};
 const session=clientFixture([{token:'fixture-token'},value]);try{await session.connect();const report=await session.run('Probe');expect(report.plan.baseRevision).toBe(-1);expect(report.plan.expiresAt).toBe('not-a-date');expect(report.preview.commands).not.toEqual(report.plan.commands);}finally{session.disconnect();}
});

it('reference browser client accepts ok true together with failed execution status',async()=>{
 const session=clientFixture([{token:'fixture-token'},{confirmationToken:'fixture-confirmation'},{report:{ok:true,status:'failed',planId:'plan',finalSnapshot:{song:null,revision:0}}}]);try{await session.connect();const result=await session.confirmAndExecute('plan');expect(result.report.ok).toBe(true);expect(result.report.status).toBe('failed');}finally{session.disconnect();}
});

it('reference song audio start can fail after a committed document batch without rollback',async()=>{
 const runtime=createCommandRuntime(createCommandState(songFixture()));let commits=0,releases=0,stops=0;
 const engine={initialize(){},reset(){},unlock:async()=>{},scheduleTransitions:async()=>({ok:true}),start(){throw Error('INJECTED_AUDIO_START_FAILED');},stop(){stops++;}};
 const port=createMcpAudioPort({inspect:()=>runtime.inspect(),execute:request=>{commits++;return runtime.executeCommandBatch(request);},acquire:async()=>({owner:'song',release:()=>{releases++;},engine:engine as never})});
 await expect(port.executeCommandBatch({requestId:'probe-start',expectedRevision:0,commands:[{type:'StartPlayback'}]})).rejects.toThrow('INJECTED_AUDIO_START_FAILED');
 expect(commits).toBe(1);expect(runtime.inspect().revision).toBe(1);expect(runtime.inspect().song!.transport.isPlaying).toBe(true);expect(port.isPlaying()).toBe(false);expect(releases).toBe(1);expect(stops).toBe(1);
});

it('reference preview stop exception can leave its shared lease unreleased',async()=>{
 let releases=0,throwStop=false;
 const engine={getSnapshot:()=>({phase:'running'}),initialize(){},reset(){},unlock:async()=>{},scheduleTransitions:async()=>({ok:true}),start(){},stop(){if(throwStop)throw Error('INJECTED_STOP_FAILED');}};
 const preview=createPreviewAudioEngineFromLiveRuntime({acquireLease:async()=>({engine:engine as never,release:()=>{releases++;}})});
 await preview.play(buildPreviewAudition(songFixture(),'track','clip')!);throwStop=true;
 await expect(preview.stop()).rejects.toThrow('INJECTED_STOP_FAILED');expect(releases).toBe(0);await preview.stop();expect(releases).toBe(0);
});

it('reference document persistence roundtrips a fake storage and surfaces malformed data',()=>{
 const entries=new Map<string,string>(),storage={getItem:(key:string)=>entries.get(key)??null,setItem:(key:string,value:string)=>{entries.set(key,value);},removeItem:(key:string)=>{entries.delete(key);}};
 const song=songFixture(),saved=saveSongToStorage(song,storage);expect(entries.get(PLAYGROUND_SONG_STORAGE_KEY)).toBe(saved);expect(loadSongFromStorage(storage)).toEqual(song);expect(JSON.parse(saved).revision).toBeUndefined();clearSongFromStorage(storage);expect(loadSongFromStorage(storage)).toBeNull();entries.set(PLAYGROUND_SONG_STORAGE_KEY,'invalid-json');expect(()=>loadSongFromStorage(storage)).toThrow();
});
