import {syntheticLauncherReceipt} from './launcher-inventory-protocol.mjs';
// Synthetic caller fixtures, not native Bitwig evidence. Only the additional
// scope/window protocol is modeled; existing getters/mutations stay with callers.
export function addClipSlotProtocol(service,{project='Fixture',root='synthetic-root',size=16,count=32}={}){
 const read=service.read.bind(service),call=service.call.bind(service),page=service.page.bind(service);let offset=0;
 service.read=async path=>{
  if(path==='project.getRootTrackGroup.channelId')return {value:root,observedRevision:1};
  if(path==='project.getRootTrackGroup.exists')return {value:true,observedRevision:1};
  if(path==='application.projectName')return {value:project,observedRevision:1};
  return read(path);
 };
 service.page=async(path,value)=>{const result=await page(path,value);offset=value;return result;};
 service.call=async command=>{
  if(['launcherWindow','launcherItems'].includes(command.op)){
   service.commands?.push(command);
   const trackId=(await read('cursorTrack.channelId')).value;
   return syntheticLauncherReceipt({project,projectRootId:root},{...command,trackId,size,count,offset,itemsIncluded:command.op==='launcherItems',items:command.op==='launcherItems'?[{sceneIndex:command.offset}]:[]});
  }
  return call(command);
 };
 return service;
}
