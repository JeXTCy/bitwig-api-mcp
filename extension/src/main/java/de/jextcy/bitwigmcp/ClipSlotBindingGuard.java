package de.jextcy.bitwigmcp;
import com.bitwig.extension.controller.api.*;import com.google.gson.*;
/** Revalidate the actual public slot bank before every asynchronous cursor step. */
final class ClipSlotBindingGuard {
 static void root(Graph graph,JsonObject request){
  if(!request.has("projectScope")||!request.get("projectScope").isJsonObject())throw new IllegalArgumentException("INVALID_TARGET");
  JsonObject expected=request.getAsJsonObject("projectScope");
  for(String[] keys:new String[][]{{"project.getRootTrackGroup.channelId","projectRootId","rootRevision"},{"application.projectName","project","nameRevision"}}){
   if(!expected.has(keys[1])||!expected.has(keys[2]))throw new IllegalArgumentException("INVALID_TARGET");
   long revision;try{revision=expected.get(keys[2]).getAsBigDecimal().longValueExact();}catch(RuntimeException e){throw new IllegalArgumentException("INVALID_TARGET");}
   if(revision<1||revision>9007199254740991L||!java.util.Objects.equals(graph.read(keys[0],"normalized"),expected.get(keys[1]).getAsString())||graph.revisions.getOrDefault(keys[0],0L)!=revision)throw new IllegalArgumentException("STALE_TARGET");
  }
 }
 static void forMutation(Graph graph,JsonObject request){
  if(!request.has("bankWindow"))return; // Legacy generic requests retain their contract.
  String path=Extension.str(request,"clipSlotPath",Extension.str(request,"path",""));
  if(!path.matches("cursorTrack\\.clips\\.(?:[0-9]|1[0-5])"))throw new IllegalArgumentException("INVALID_TARGET");
  int scene=((Number)graph.read(path+".sceneIndex","normalized")).intValue();check(graph,request,path,scene,(ClipLauncherSlot)graph.require(path));
 }
 static boolean current(Graph graph,JsonObject request){try{forMutation(graph,request);return true;}catch(IllegalArgumentException e){return false;}}

 static void check(Graph graph,JsonObject request,String path,int scene,ClipLauncherSlot slot){
  root(graph,request);
  if(!request.has("bankWindow")||!request.get("bankWindow").isJsonObject())throw new IllegalArgumentException("INVALID_TARGET");
  JsonObject expected=request.getAsJsonObject("bankWindow");ClipLauncherSlotBank bank=(ClipLauncherSlotBank)graph.require("cursorTrack.clipLauncherSlotBank");
  int size=bank.getSizeOfBank(),capacity=bank.getCapacityOfBank(),local=Integer.parseInt(path.substring(path.lastIndexOf('.')+1));
  int offset=((Number)graph.read("cursorTrack.clipLauncherSlotBank.scrollPosition","normalized")).intValue(),count=((Number)graph.read("cursorTrack.clipLauncherSlotBank.itemCount","normalized")).intValue();
  if(size<1||size>16||capacity<size||capacity>256||local>=size||offset<0||offset+local!=scene||scene>=count||bank.getItemAt(local)!=slot||graph.require(path)!=slot)throw new IllegalArgumentException("STALE_TARGET");
  for(String key:new String[]{"size","capacity","offset","totalItems"}){
   int actual=switch(key){case "size"->size;case "capacity"->capacity;case "offset"->offset;default->count;};
   try{if(!expected.has(key)||!expected.get(key).isJsonPrimitive()||!expected.get(key).getAsJsonPrimitive().isNumber()||expected.get(key).getAsBigDecimal().intValueExact()!=actual)throw new IllegalArgumentException("STALE_TARGET");}catch(ArithmeticException e){throw new IllegalArgumentException("INVALID_TARGET");}
  }
 }
}
