import {readFile,writeFile} from 'node:fs/promises';
const base=new URL('../release-candidates/note-preflight-evidence-20261010/test/',import.meta.url);
let source=await readFile(new URL('launcher-inventory-paging-http.test.mjs',base),'utf8');
source=source.replaceAll('launcher-inventory-paging-runtime.json','scene-consumer-paging-runtime.json').replaceAll('launcher-inventory-production-dispatcher','scene-consumer-production-dispatcher').replaceAll("['none','unknown','rootABA','empty']","['selection','crud','unknownSelection','unknownMutation','rootABASelection','rootABAMutation','empty']").replaceAll("SDK launcher inventory ","SDK scene consumer ");
const start=source.indexOf(" const native=await dispatcher("),end=source.indexOf(' const service=createService',start);
source=source.slice(0,start)+` const native=await dispatcher(fault==='empty'),first=await native.send({op:'trackBankWindow',scope:'tracks',action:'state',includeItems:false}),commands=[],evidence=[];assert.equal(first.verified,true);let injected=false,terminal=false,after=0;
 const bridge={connected:true,compatible:true,state:{buildId:first.actual.buildId,extensionInstanceId:first.actual.extensionInstanceId},async call(command){if(terminal)after++;commands.push(structuredClone(command));
  if(!injected&&fault==='unknownMutation'&&command.op==='sceneMutation'){injected=true;await native.send({op:'fixtureControl',fault:'mutationUnknown'});}
  if(!injected&&fault==='unknownSelection'&&command.op==='sceneSelectionWindow'){injected=true;await native.send({op:'fixtureControl',fault:'selectionGetterUnknown'});}
  const result=await native.send(command);evidence.push({op:command.op,path:command.path??null,success:result.success,verified:result.verified,executed:result.executed,receiptSha256:hash(JSON.stringify(result)),fixtureSceneMutations:result.fixtureSceneMutations,fixtureLauncherOffsetSetters:result.fixtureLauncherOffsetSetters,nativeCallEvidence:result.nativeCallEvidence});
  if(!injected&&((fault==='rootABASelection'&&command.op==='sceneSelectionWindow')||(fault==='rootABAMutation'&&command.op==='sceneMutation'))){injected=true;await native.send({op:'fixtureControl',fault:'rootABA'});}
  if(result.guardExecutionUnknown||result.executionUnknown||result.executed===null)terminal=true;return result;
 }};
`+source.slice(end);
const bodyStart=source.indexOf(" try{await client.connect"),bodyEnd=source.indexOf(' }finally{await client.close',bodyStart);
source=source.slice(0,bodyStart)+` try{await client.connect(transport);assert.equal((await client.listTools()).tools.length,153);
  const mutation=['crud','unknownMutation','rootABAMutation'].includes(fault),result=mutation?await call('bitwig_control_scene',{action:'rename',sceneIndex:5,expectedName:'Scene 5',expectedCount:7,newName:'Renamed',confirm:true}):await call('bitwig_get_scene_selection',{});
  if(fault==='selection'){
   assert.equal(result.verified,true,JSON.stringify(result.error??{}));assert.equal(result.totalItems,7);assert.deepEqual(result.selectedSceneIndices,[6]);assert.deepEqual(commands.filter(c=>c.op==='sceneSelectionWindow').map(c=>c.expectedOffset),[0,3,6]);
   const selected=await call('bitwig_select_scene',{sceneIndex:5,expectedName:'Scene 5',expectedCount:7,confirm:true});assert.equal(selected.verified,true,JSON.stringify(selected.error??{}));assert.equal(selected.executed,true);assert.deepEqual(selected.selection.selectedSceneIndices,[5,6]);assert.equal(commands.filter(c=>c.op==='selectScene').length,1);
  }else if(fault==='crud'){
   assert.equal(result.verified,true,JSON.stringify(result.error??{}));assert.equal(result.scene.name,'Renamed');assert.equal(commands.find(c=>c.op==='sceneMutation').path,'scenes.2');
   const color=await call('bitwig_control_scene',{action:'color',sceneIndex:5,expectedName:'Renamed',expectedCount:7,color:[1,0,0,1],confirm:true});assert.equal(color.verified,true,JSON.stringify(color.error??{}));assert.deepEqual(color.scene.color,[1,0,0,1]);
   const dry=await call('bitwig_create_scene',{expectedCount:7,confirm:true,dryRun:true});assert.equal(dry.executed,false);assert.equal(dry.state,'DRY_RUN');
   const created=await call('bitwig_create_scene',{expectedCount:7,confirm:true});assert.equal(created.verified,true,JSON.stringify(created.error??{}));assert.equal(created.actualCount,8);
   const deleted=await call('bitwig_control_scene',{action:'delete',sceneIndex:7,expectedName:'New Scene',expectedCount:8,confirm:true});assert.equal(deleted.verified,true,JSON.stringify(deleted.error??{}));assert.equal(deleted.actualCount,7);
   assert.equal(evidence.at(-1).fixtureSceneMutations,4);
  }else if(fault==='empty'){assert.equal(result.verified,true,JSON.stringify(result.error??{}));assert.equal(result.totalItems,0);assert.deepEqual(result.scenes,[]);assert.ok(!commands.some(c=>['sceneSelectionWindow','launcherItems','set','sceneMutation','selectScene'].includes(c.op)));}
  else if(fault.startsWith('unknown')){assert.equal(result.verified,false);assert.equal(result.executed,null);assert.equal(result.executionUnknown,true);assert.equal(after,0);assert.equal(commands.at(-1).op,fault==='unknownMutation'?'sceneMutation':'sceneSelectionWindow');}
  else{assert.equal(result.verified,false);assert.equal(result.error.code,'STALE_TARGET');const index=commands.findIndex(c=>c.op===(mutation?'sceneMutation':'sceneSelectionWindow'));assert.ok(commands.slice(index+1).every(c=>c.op==='read'));if(mutation)assert.equal(result.executed,true);}
  if(['selection','crud'].includes(fault)){const metadata=await native.send({op:'launcherWindow',kind:'scenes',project:'Fixture',projectRootId:'root-a'});assert.equal(metadata.verified,true);assert.equal(metadata.actual.offset,1);}
  assert.ok(!commands.some(c=>['scenePlayback','targetTrack'].includes(c.op)));lifecycle=await owned.close();assert.equal(lifecycle.unresolvedRequests,['selection','crud','empty'].includes(fault)?0:fault==='rootABAMutation'?0:1);
`+source.slice(bodyEnd);
source=source.replaceAll('launcher-inventory-paging-http-','scene-consumer-paging-http-');
await writeFile(new URL('scene-consumer-paging-http.test.mjs',base),source);
