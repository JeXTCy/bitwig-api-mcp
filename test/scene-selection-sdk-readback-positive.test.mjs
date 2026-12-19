import test from 'node:test';
import assert from 'node:assert/strict';
import {z} from 'zod';
import {definitions} from '../src/server.mjs';
import {syntheticLauncherReceipt} from './fixtures/launcher-inventory-protocol.mjs';
import {connectOfflineMcpClient} from './fixtures/offline-mcp-client.mjs';

const project={project:'Offline Scene Selection',projectRootId:'root'};
const extension={project:project.project,projectRootId:project.projectRootId,extensionInstanceId:'00000000-0000-4000-8000-000000000001',buildId:'c'.repeat(64)};

function fixture(){
 const scenes=[
  {sceneIndex:0,name:'Scene 0',color:[0.1,0.2,0.3,1],clipCount:0},
  {sceneIndex:1,name:'Scene 1',color:[0.4,0.5,0.6,1],clipCount:0},
 ];
 const selected=new Set([1]),commands=[];
 let offset=0,source=0,dispatched=false;
 const projectScope={projectRootId:'root',rootRevision:1,project:'Offline Scene Selection',nameRevision:1,extension:{instance:extension.extensionInstanceId,build:extension.buildId}};
 const bridge={connected:true,compatible:true,connectionGeneration:1,scopeGeneration:0,state:extension};
 const identity=()=>({...project});
 const service={
  bridge,
  async read(path){
   const values={'project.getRootTrackGroup.channelId':'root','application.projectName':project.project,'project.getRootTrackGroup.exists':true};
   return{value:path==='scenes.itemCount'?scenes.length:path==='scenes.scrollPosition'?offset:values[path],observedRevision:1};
  },
  async page(path,value){
   if(path==='scenes.scrollPosition')offset=value;
   else if(path==='sceneSource.bank.scrollPosition')source=value;
   else throw new Error('Unexpected page '+path);
   commands.push({op:'page',path,value});
  },
  async call(request){
   commands.push(structuredClone(request));
   if(request.op==='projectIdentity')return{success:true,data:identity()};
   if(request.op==='launcherWindow'||request.op==='launcherItems'){
    const responseItems=request.op==='launcherItems'?structuredClone(scenes.slice(request.offset,request.offset+request.limit)):[];
    return syntheticLauncherReceipt(extension,{kind:'scenes',size:16,count:scenes.length,offset:request.offset??offset,items:responseItems,itemsIncluded:request.op==='launcherItems',valueFreshness:request.valueFreshness});
   }
   if(request.op==='sceneSelectionScope'){
    const scene=scenes[source];
    return{success:true,data:{scene:{...identity(),sceneCount:scenes.length,offset:source,exists:true,...structuredClone(scene)},observation:{selected:selected.has(source),revision:1}}};
   }
   if(request.op==='selectScene'){
    assert.equal(request.confirm,true);
    assert.equal(request.dryRun,false);
    assert.equal(request.beforeScene.sceneIndex,0);
    const changed=!selected.has(0);
    selected.add(0);
    dispatched=changed;
    return{success:true,verified:true,executed:changed};
   }
   if(request.op==='sceneSelectionWindow'){
    return{success:true,executed:false,executionUnknown:false,data:{count:scenes.length,offset:request.expectedOffset,identity:identity(),items:scenes.slice(request.expectedOffset,request.expectedOffset+16).map(scene=>({sceneIndex:scene.sceneIndex,selected:selected.has(scene.sceneIndex),revision:dispatched?2:1}))}};
   }
   throw new Error('Unexpected operation '+request.op);
  },
 };
 const list=async()=>({success:true,verified:true,complete:true,totalItems:scenes.length,bankWindow:{size:16,capacity:64},projectScope,items:structuredClone(scenes)});
 return{service,list,commands};
}

test('registered scene-selection SDK setter is independently confirmed by a separate full-selection getter call',async()=>{
 const getTool=definitions.find(item=>item.name==='bitwig_get_scene_selection');
 const selectTool=definitions.find(item=>item.name==='bitwig_select_scene');
 assert.ok(getTool&&selectTool);
 const args=z.object(selectTool.schema).strict().parse({sceneIndex:0,expectedName:'Scene 0',expectedCount:2,confirm:true,dryRun:false});
 const f=fixture(),session=await connectOfflineMcpClient(f.service);
 try{
  const beforeResponse=await session.client.callTool({name:'bitwig_get_scene_selection',arguments:{}});
  assert.notEqual(beforeResponse.isError,true);
  assert.deepEqual(beforeResponse.structuredContent.selectedSceneIndices,[1]);

  const setResponse=await session.client.callTool({name:'bitwig_select_scene',arguments:args});
  assert.notEqual(setResponse.isError,true);
  assert.equal(setResponse.structuredContent.success,true);
  assert.equal(setResponse.structuredContent.verified,true);
  assert.equal(setResponse.structuredContent.executed,true);

  const separateReadResponse=await session.client.callTool({name:'bitwig_get_scene_selection',arguments:{}});
  assert.notEqual(separateReadResponse.isError,true);
  assert.equal(separateReadResponse.structuredContent.success,true);
  assert.equal(separateReadResponse.structuredContent.verified,true);
  assert.equal(separateReadResponse.structuredContent.complete,true);
  assert.deepEqual(separateReadResponse.structuredContent.selectedSceneIndices,[0,1]);
  assert.equal(f.commands.filter(command=>command.op==='selectScene').length,1);
  assert.ok(f.commands.filter(command=>command.op==='sceneSelectionWindow').length>=3,'setter and the separate getter must each observe selection callbacks');
 }finally{await session.close();}
});
