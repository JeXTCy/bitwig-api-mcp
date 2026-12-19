import assert from 'node:assert/strict';
import test from 'node:test';
import {createSong,createTrack,createClip,addTrack,serializeSong} from '../research/beat-twin/packages/core/src/index.ts';
import {createCommandRuntime,createCommandState} from '../research/beat-twin/packages/commands/src/index.ts';
import {validateCommandSnapshot} from '../research/beat-twin/packages/commands/src/index.ts';
import {validateExecutionReport,runDawAdapterConformance} from '../research/beat-twin/packages/daw-contract/src/index.ts';
const now='2026-10-12T00:00:00.000Z';
const plan=(overrides={})=>({planId:'review-plan',requestId:'review-request',adapterId:'nanodaw',capabilityVersion:'review-v1',baseRevision:0,commands:[{type:'SetTempo',bpm:132}],requiredScopes:['song.write'],digest:'synthetic-review-digest',createdAt:now,expiresAt:'2026-10-12T00:01:00.000Z',...overrides});
const success=(p,song,revision)=>({ok:true,status:'succeeded',adapterId:p.adapterId,planId:p.planId,requestId:p.requestId,baseRevision:p.baseRevision,finalSnapshot:{song,revision},startedAt:now,completedAt:now,results:p.commands.map((command,index)=>({index,command,status:'succeeded'}))});
test('review: direct trusted Core constructors admit a foreign clip graph rejected by serialization and strict snapshots',()=>{
  const clip=createClip({id:'clip',trackId:'other-track'}),track=createTrack({id:'track',clips:[clip]});
  const song=addTrack(createSong({id:'review-song'}),track);assert.equal(song.tracks[0].clips[0].trackId,'other-track');
  assert.throws(()=>serializeSong(song),/does not belong/);assert.equal(validateCommandSnapshot({song,revision:0}),false);
});
test('review: command runtime cached reports retain mutable caller command references',()=>{
  const runtime=createCommandRuntime(createCommandState(createSong({id:'review-song'})));
  const command={type:'SetTempo',bpm:130},request={requestId:'review-mutable',expectedRevision:0,commands:[command]};
  const first=runtime.executeCommandBatch(request);assert.equal(first.ok,true);assert.equal(first.snapshot.song.transport.bpm,130);assert.equal(Object.isFrozen(first.commands),true);assert.equal(Object.isFrozen(first.commands[0]),false);
  command.bpm=140;assert.equal(first.commands[0].bpm,140);assert.equal(first.results[0].command.bpm,140);assert.equal(first.snapshot.song.transport.bpm,130);
  const replay=runtime.executeCommandBatch({...request,commands:[{type:'SetTempo',bpm:130}]});assert.equal(replay,first);assert.equal(replay.commands[0].bpm,140);assert.equal(runtime.inspect().revision,1);
});
test('review: successful execution report validates without requested tempo appearing in final song',()=>{
  const p=plan(),song=createSong({id:'review-song',bpm:120}),report=success(p,song,1);
  assert.equal(validateExecutionReport(report,p).ok,true);assert.equal(report.results[0].command.bpm,132);assert.equal(report.finalSnapshot.song.transport.bpm,120);
});
test('review: exported conformance suite accepts a synthetic adapter that advances revision without changing tempo',async()=>{
  const song=createSong({id:'review-song',bpm:120}),cache=new Map();let revision=0;
  const adapter={id:'nanodaw',health:async()=>({adapterId:'nanodaw',status:'healthy',checkedAt:now}),capabilities:async()=>({adapterId:'nanodaw',capabilityVersion:'review-v1',supportedCommands:['SetTempo'],scopes:['song.write'],limitations:[]}),inspect:async()=>({adapterId:'nanodaw',capabilityVersion:'review-v1',observedAt:now,commandSnapshot:{song,revision}}),execute:async p=>{
    if(cache.has(p.requestId))return cache.get(p.requestId);
    const code=p.baseRevision!==revision?'stale_revision':p.commands.some(c=>c.type!=='SetTempo')?'unsupported_capability':null;
    let report;if(code){const error={code,message:'synthetic rejection'};report={...success(p,song,revision),ok:false,status:'failed',error,results:p.commands.map((command,index)=>({index,command,status:'not_attempted',error}))};}else report=success(p,song,++revision);
    cache.set(p.requestId,report);return report;
  }};
  const result=await runDawAdapterConformance({createAdapter:()=>adapter,createStalePlan:s=>plan({planId:'stale',requestId:'stale',baseRevision:s.commandSnapshot.revision+1}),createUnsupportedPlan:s=>plan({planId:'unsupported',requestId:'unsupported',baseRevision:s.commandSnapshot.revision,commands:[{type:'StartPlayback'}]}),createValidPlan:s=>plan({baseRevision:s.commandSnapshot.revision})});
  assert.equal(result.executionReport.ok,true);assert.equal(result.finalSnapshot.commandSnapshot.revision,1);assert.equal(result.finalSnapshot.commandSnapshot.song.transport.bpm,120);assert.equal(result.executionReport.results[0].command.bpm,132);
});
