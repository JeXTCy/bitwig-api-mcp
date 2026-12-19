// Explicit offline API/environment/approval fixtures, actual service and guards.
import {Client} from '@modelcontextprotocol/sdk/client/index.js';import {InMemoryTransport} from '@modelcontextprotocol/sdk/inMemory.js';
import {createFourNoteHostBinding} from '../src/opencode-four-note-host-binding.mjs';
import {fourNoteServiceFixture,fixtureBankResult,scope} from './post-four-note-service-fixture.mjs';
import {catalog} from './opencode-context-adapter-fixture.mjs';
import {allowedPermissions,forbiddenPermissions,decision,nativeBuildId,archiveSha256,track} from '../drafts/launcher-four-note-post-runtime-20261021/runtime/policy.mjs';
import {normalizeTrackWindow,normalizeDeviceInventory} from '../drafts/launcher-four-note-post-runtime-20261021/runtime/observations.mjs';
import {guardPaths} from '../drafts/launcher-four-note-post-runtime-20261021/runtime/native-boundary.mjs';
import {stageRequest} from '../drafts/launcher-four-note-review-20261021/review.mjs';
export {catalog,scope};
export function mockedAuthorization(){const issuedAt=new Date().toISOString(),bindings={harnessManifestSha256:'f'.repeat(64),reviewPlanSha256:'e'.repeat(64),nodeManifestSha256:'d'.repeat(64)};return{bindings,review:{timestamp:issuedAt,nativeActionsAllowed:false,approvalGranted:false},approval:{source:'DIRECT_HUMAN_MESSAGE_CURRENT_CHAT',approved:true,decision,...bindings,nativeBuildId,archiveSha256,issuedAt,permissions:Object.fromEntries([...allowedPermissions.map(k=>[k,true]),...forbiddenPermissions.map(k=>[k,false])])}};}
export async function hostFixture(options={}){
 const f=await fourNoteServiceFixture(),authorization=options.authorization??mockedAuthorization(),events=[];let environmentCalls=0;
 const log=()=>({...f.nativeLog(),harnessManifestSha256:authorization.bindings.harnessManifestSha256});
 let binding;try{binding=createFourNoteHostBinding({catalog,scope,service:f.service,boundary:f.boundary,authorization,hostPid:88888,readNativeLog:async()=>options.log?options.log(log(),f):log(),verifyEnvironment:async()=>{environmentCalls++;return options.environment?options.environment(f):true;},record:async event=>{events.push(event);return options.record?options.record(event):true;},...options.binding});}catch(error){await f.close();throw error;}
 const client=new Client({name:'EXPLICIT_OFFLINE_HOST_BINDING_MODEL',version:'1'});let frontend;
 return{f,binding,client,authorization,events,log,environmentCalls:()=>environmentCalls,
  async connect(){frontend=binding.createMcp();const[a,b]=InMemoryTransport.createLinkedPair();await frontend.connect(b);await client.connect(a);},
  async prepareClip(){for(const path of ['project.getRootTrackGroup.channelId','application.projectName'])await f.call({name:'bitwig_api_read',arguments:{path,mode:'normalized'}});const bank=normalizeTrackWindow(fixtureBankResult(),scope);f.boundary.admitPreparation({scope,bank,approval:authorization.approval});const devices=normalizeDeviceInventory(await f.call({name:'bitwig_list_devices',arguments:{track:{id:track.id}}}),scope,{cursorTrackId:track.id}),slots=await f.call({name:'bitwig_list_clips',arguments:{track:{id:track.id},offset:0,limit:16}}),generationGuards=[];for(const path of guardPaths){const r=await f.call({name:'bitwig_api_read',arguments:{path,mode:'normalized'}});generationGuards.push({path,value:r.value,context:r.context,observedRevision:r.observedRevision});}const request=stageRequest('clip');f.boundary.admitStage({request,scope,bank,devices,slots,generationGuards,approval:authorization.approval});return request;},
  async close(){await client.close();await binding.close();await f.close();}
 };
}
