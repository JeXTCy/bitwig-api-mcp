// Replay archived actual Java dispatcher-proxy receipts through the new Node
// composition. The subsequent rename is synthetic; no Bitwig/native execution.
import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
import {createCueMarker,projectMarkerRows} from '../release-candidates/note-preflight-evidence-20261010/src/cue-marker-workflow.mjs';
const rows=JSON.parse(await readFile(new URL('../release-candidates/note-preflight-evidence-20261010/docs/cue-structure-fixtures.json',import.meta.url),'utf8'));
for(const label of ['create','empty-edge-create','new-label-restarts-frames','dry-create','silent','no-echo','wrong-other-row','native-unknown','getter-unknown','preflight-getter-unknown','position-occupied','full-bank'])test('actual archived Java CueStructure receipt through optional named-create: '+label,async()=>{
 const fixture=rows.find(r=>r.label===label);assert.ok(fixture,label);const {op,action,id,deadline,...args}=fixture.request;args.name='Own requested section';
 const commands=[];let reads=0;const service={bridge:{connected:true,compatible:true,state:{buildId:args.expectedScope.buildId,extensionInstanceId:args.expectedScope.extensionInstanceId}},async read(path){reads++;return{success:true,verified:true,executed:false,value:path.endsWith('.channelId')?args.expectedScope.projectRootId:path==='application.projectName'?args.expectedScope.project:path.startsWith('transport.')?false:true,observedRevision:1};},async call(command){commands.push(command);if(command.op==='cueStructure'){assert.equal(command.action,'create');assert.equal(Object.hasOwn(command,'name'),false);return structuredClone(fixture.result);}
  assert.equal(command.op,'cueMarkers');assert.equal(command.action,'rename');assert.equal(command.index,fixture.result.index);assert.equal(command.context,fixture.result.actual.context);
  const actual=structuredClone(fixture.result.actual),item=actual.items[command.index];assert.equal(command.expectedName,item.name);assert.equal(command.expectedCurrent,item.name);item.name=command.value;
  return{success:true,verified:true,executed:true,executionUnknown:false,getterPasses:2,actual};
 }};
 const r=await createCueMarker(service,args);
 if(args.dryRun){assert.equal(r.executed,false);assert.equal(r.verified,false);assert.equal(commands.length,1);assert.equal(r.namedMarkerVerified,false);}
 else if(fixture.result.success&&fixture.result.verified){assert.equal(r.verified,true);assert.equal(r.marker.name,args.name);assert.equal(r.marker.positionBeats,args.expectedPositionBeats);assert.equal(commands.length,2);assert.equal(r.markerRows.length,fixture.result.actual.totalCount);assert.deepEqual(r.markerRows,projectMarkerRows(r.actual));}
 else{assert.equal(r.verified,false);assert.equal(commands.length,1);assert.equal(reads,12);assert.equal(r.executed,fixture.result.executed);assert.equal(r.executionUnknown,fixture.result.executionUnknown);if(fixture.result.guardExecutionUnknown)assert.equal(r.guardExecutionUnknown,true);}
 assert.equal(r.persistenceVerified,false);assert.equal(JSON.stringify(commands).includes('deleteObject'),false);
});
