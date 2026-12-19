import test from 'node:test';import assert from 'node:assert/strict';
import {comparePolysynthAppend,createOfflineInsertCommandReview} from '../drafts/polysynth-insert-review-20261020/insert-review.mjs';
function fixture(){
 const scope={project:'MCP TEST synthetic insert',projectRootId:'synthetic-root',rootRevision:2,nameRevision:3,buildId:'a'.repeat(64),extensionInstanceId:'synthetic-instance',connectionGeneration:1,scopeGeneration:0};
 const expected={scope,track:{id:'synthetic-own-track',name:'OPENCODE MCP TEST'},source:{kind:'file',path:'C:\\synthetic\\Polysynth.bwdevice',expectedSha256:'b'.repeat(64)}};
 const trackRows=[{id:'synthetic-own-track',name:'OPENCODE MCP TEST',arm:true,mute:false,isMaster:false,bankIndex:0},{id:'synthetic-other-track',name:'Keep',arm:false,mute:true,isMaster:false,bankIndex:1},{id:'synthetic-master',name:'Master',arm:false,mute:false,isMaster:true,bankIndex:2}];
 const snapshot=count=>({tracks:{verified:true,scope:structuredClone(scope),count:3,offset:0,tracks:structuredClone(trackRows)},devices:{verified:true,scope:structuredClone(scope),trackId:expected.track.id,cursorTrackId:expected.track.id,count,offset:0,devices:count?[{id:expected.track.id+'/device/0',name:'Polysynth',type:'instrument',bankIndex:0,position:0}]:[]}});
 const command={op:'invoke',path:'cursorTrack.endOfDeviceChainInsertionPoint',method:'insertFile',args:[expected.source.path],context:'synthetic-native-context',confirm:true,dryRun:false,preconditions:[{path:'application.projectName',value:scope.project},{path:'project.getRootTrackGroup.channelId',value:scope.projectRootId,observedRevision:scope.rootRevision},{path:'cursorTrack.channelId',value:expected.track.id},{path:'cursorTrack.exists',value:true},{path:'cursorTrack.name',value:expected.track.name},{path:'devices.itemCount',value:0}]};
 return{expected,before:snapshot(0),after:[snapshot(1),snapshot(1)],command};
}
test('two complete supplied samples prove comparison only, never native insertion or sound',()=>{
 const f=fixture(),r=comparePolysynthAppend(f);assert.equal(r.suppliedComparisonPassed,true);for(const k of ['independentNativeReadbackVerified','nativeProvenanceVerified','audioVerified','pluginStateVerified','persistenceVerified'])assert.equal(r[k],false);
});
for(const [name,change]of Object.entries({
 'sparse tracks':f=>{delete f.after[1].tracks.tracks[1];},
 'sparse devices':f=>{delete f.after[0].devices.devices[0];},
 'sparse outer samples':f=>{delete f.after[1];},
 'duplicate track id':f=>{f.after[1].tracks.tracks[1].id=f.expected.track.id;},
 'another armed track changed':f=>{f.after[1].tracks.tracks[1].arm=true;},
 'mute changed':f=>{f.after[0].tracks.tracks[0].mute=true;},
 'old name changed':f=>{f.after[1].tracks.tracks[1].name='Renamed';},
 'track order changed':f=>{f.after[1].tracks.tracks.reverse();},
 'owner changed':f=>{f.after[0].devices.cursorTrackId='synthetic-other-track';},
 'root ABA':f=>{f.after[1].devices.scope.rootRevision+=2;},
 'same text new connection':f=>{f.after[1].tracks.scope.connectionGeneration++;},
 'unknown nested evidence':f=>{f.after[1].devices.receipt={getterExecutionUnknown:true};},
 'uncertainty null':f=>{f.after[0].devices.executionUnknown=null;},
 'unconfirmed device receipt':f=>{f.after[0].devices.verified=false;},
 'already populated before':f=>{f.before.devices.count=1;},
 'wrong instrument type':f=>{f.after[1].devices.devices[0].type='Audio effect';},
 'display label instead of public enum id':f=>{f.after[1].devices.devices[0].type='Instrument';},
 'wrong device position':f=>{f.after[0].devices.devices[0].position=1;},
 'only one sample':f=>{f.after.pop();}
}))test('supplied insert comparison rejects '+name,()=>{const f=fixture();change(f);assert.throws(()=>comparePolysynthAppend(f));});
test('exact insert command review is one-shot but never grants native dispatch',()=>{
 const f=fixture(),gate=createOfflineInsertCommandReview(f.expected),r=gate.review(f.command);assert.equal(r.offlineProposalMatched,true);assert.equal(r.nativeDispatchAuthorized,false);assert.throws(()=>gate.review(f.command),/INSERT_REVIEW_ALREADY_CONSUMED_OR_HELD/);assert.equal(gate.status().held,true);
});
for(const [name,change]of Object.entries({
 'delete':c=>{c.method='deleteObject';},
 'another file':c=>{c.args[0]='C:\\synthetic\\Other.bwdevice';},
 'wrong target':c=>{c.preconditions[2].value='synthetic-other-track';},
 'missing precondition':c=>{c.preconditions.pop();},
 'duplicate precondition':c=>{c.preconditions[5]=structuredClone(c.preconditions[0]);},
 'missing root revision':c=>{delete c.preconditions[1].observedRevision;},
 'changed root revision':c=>{c.preconditions[1].observedRevision++;},
 'populated chain':c=>{c.preconditions[5].value=1;},
 'string confirmation':c=>{c.confirm='true';},
 'dry-run':c=>{c.dryRun=true;},
 'unknown dispatch':c=>{c.executionUnknown=true;}
}))test('command review holds immediately on '+name+' and cannot retry',()=>{
 const f=fixture(),gate=createOfflineInsertCommandReview(f.expected),bad=structuredClone(f.command);change(bad);assert.throws(()=>gate.review(bad));assert.equal(gate.status().held,true);assert.throws(()=>gate.review(f.command),/INSERT_REVIEW_ALREADY_CONSUMED_OR_HELD/);
});
test('caller changes cannot rewrite the captured target after review construction',()=>{
 const f=fixture(),gate=createOfflineInsertCommandReview(f.expected);f.expected.track.id='rewritten';f.expected.scope.rootRevision++;assert.equal(gate.review(f.command).offlineProposalMatched,true);
});
