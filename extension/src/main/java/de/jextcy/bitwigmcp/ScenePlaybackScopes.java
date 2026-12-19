package de.jextcy.bitwigmcp;
import com.bitwig.extension.controller.api.*;import com.google.gson.*;import java.util.*;
/** Public Scene launches and explicit launcher-wide bank stop; no invented Scene.stop. */
final class ScenePlaybackScopes {
 static final List<String> FLAGS=List.of("isPlaying","isArrangerRecordEnabled","isArrangerAutomationWriteEnabled","isClipLauncherAutomationWriteEnabled");
 static final Set<String> QUANTIZATION=Set.of("default","none","8","4","2","1","1/2","1/4","1/8","1/16"),MODES=Set.of("default","from_start","continue_or_from_start","continue_or_synced","synced");
 static Map<String,Object> snapshot(Graph g){Map<String,Object> out=new LinkedHashMap<>(ProjectIdentity.snapshot(g));out.put("trackBankCount",g.read("tracks.itemCount","normalized"));out.put("sceneCount",g.read("scenes.itemCount","normalized"));for(String flag:FLAGS)out.put(flag,g.read("transport."+flag,"normalized"));return out;}
 static void preflight(Graph g,JsonObject r){
  if(!Extension.flag(r,"confirm"))throw new IllegalArgumentException("CONFIRM_REQUIRED");if(!r.has("beforePlayback"))throw new IllegalArgumentException("INVALID_PRECONDITIONS");JsonObject before=r.getAsJsonObject("beforePlayback");ProjectIdentity.check(g,before);Map<String,Object> current=snapshot(g);
  for(String field:current.keySet())if(!before.has(field)||!Extension.equal(current.get(field),Extension.plain(before.get(field)),0))throw new IllegalArgumentException("STALE_TARGET");
  for(String flag:FLAGS)if(!flag.equals("isPlaying")&&!Boolean.FALSE.equals(current.get(flag)))throw new IllegalArgumentException("RECORD_OR_AUTOMATION_ACTIVE");
  String action=Extension.str(r,"action","");if(!Set.of("launch","stopLauncher").contains(action))throw new IllegalArgumentException("INVALID_VALUE");
  if(action.equals("launch")){
   if(!r.has("beforeScene"))throw new IllegalArgumentException("INVALID_PRECONDITIONS");JsonObject expected=r.getAsJsonObject("beforeScene");ProjectIdentity.check(g,expected);Map<String,Object> actual=SceneStructureScopes.snapshot(g,"sceneSource");
   for(String field:List.of("project","projectRootId","sceneCount","offset","exists","sceneIndex","name","color","clipCount"))if(!expected.has(field)||!Extension.equal(actual.get(field),Extension.plain(expected.get(field)),0))throw new IllegalArgumentException("STALE_TARGET");
   if(!Boolean.TRUE.equals(actual.get("exists")))throw new IllegalArgumentException("SCENE_NOT_FOUND");
   if(!Extension.equal(actual.get("sceneCount"),current.get("sceneCount"),0)||!actual.get("projectRootId").equals(current.get("projectRootId")))throw new IllegalArgumentException("STALE_TARGET");
   if(r.has("options")){JsonObject options=r.getAsJsonObject("options");if(!options.has("quantization")||!options.has("launchMode")||!QUANTIZATION.contains(options.get("quantization").getAsString())||!MODES.contains(options.get("launchMode").getAsString()))throw new IllegalArgumentException("INVALID_LAUNCH_OPTIONS");}
  }
 }
 static Map<String,Object> dispatch(Graph g,JsonObject r){
  try{preflight(g,r);}catch(IllegalArgumentException e){return Map.of("success",false,"verified",false,"executed",false,"state","FAILED","error",Map.of("code",e.getMessage().split(":")[0],"message","Scene-Playback-Vorbedingungen unmittelbar vor Dispatch abgewiesen."));}
  if(Extension.flag(r,"dryRun"))return Map.of("success",true,"verified",false,"executed",false,"state","DRY_RUN");
  String action=Extension.str(r,"action",""),api=action.equals("stopLauncher")?"ClipLauncherSlotOrSceneBank.stop":r.has("options")?"ClipLauncherSlotOrScene.launchWithOptions":"ClipLauncherSlotOrScene.launch";
  try{if(action.equals("stopLauncher"))((SceneBank)g.require("scenes")).stop();else{Scene scene=(Scene)g.require("sceneSource.scene");if(r.has("options")){JsonObject options=r.getAsJsonObject("options");scene.launchWithOptions(options.get("quantization").getAsString(),options.get("launchMode").getAsString());}else scene.launch();}
   return Map.of("success",false,"verified",false,"executed",true,"state","COMMAND_EXECUTED","apiCall",api);
  }catch(RuntimeException e){Map<String,Object> out=new LinkedHashMap<>();out.put("success",false);out.put("verified",false);out.put("executed",null);out.put("executionUnknown",true);out.put("state","EXECUTION_UNKNOWN");out.put("apiCall",api);out.put("error",Map.of("code","EXECUTION_UNKNOWN","message","Playback-Aufruf warf Exception; vollständigen Zustand neu lesen, Mutation nicht wiederholen."));return out;}
 }
}
