package de.jextcy.bitwigmcp;
import com.bitwig.extension.controller.api.*;import com.google.gson.*;import java.util.*;
/** Scene-specific coordination uses the documented whole-track stop, never a Scene.stop. */
final class SceneStopScopes {
 static final List<String> ACTIVITY=List.of("isPlaying","isPlaybackQueued","isRecording","isRecordingQueued","isStopQueued");
 static void projectScope(Graph g,JsonObject r){
  if(!r.has("projectScope")||!r.get("projectScope").isJsonObject())throw new IllegalArgumentException("INVALID_PRECONDITIONS");JsonObject expected=r.getAsJsonObject("projectScope");ProjectIdentity.check(g,expected);
  for(String key:List.of("rootRevision","nameRevision")){String path=key.equals("rootRevision")?ProjectIdentity.ROOT+".channelId":"application.projectName";if(!expected.has(key)||!expected.get(key).isJsonPrimitive()||!expected.getAsJsonPrimitive(key).isNumber())throw new IllegalArgumentException("INVALID_PRECONDITIONS");long value;try{value=expected.get(key).getAsBigDecimal().longValueExact();}catch(ArithmeticException e){throw new IllegalArgumentException("INVALID_PRECONDITIONS");}if(value<1||value!=g.revisions.getOrDefault(path,0L))throw new IllegalArgumentException("STALE_TARGET");}
 }
 static void check(Graph g,JsonObject r){
  projectScope(g,r);
  JsonObject scope=r.deepCopy();scope.addProperty("action","stopLauncher");ScenePlaybackScopes.preflight(g,scope);
  if(!r.has("beforeScene")||!r.has("beforeTrack")||!r.has("beforeTrackPlayback")||!r.has("beforeWindow")||!r.has("beforeBank")||!r.get("beforeBank").isJsonObject()||!r.has("offset"))throw new IllegalArgumentException("INVALID_PRECONDITIONS");
  JsonObject scene=r.getAsJsonObject("beforeScene");ProjectIdentity.check(g,scene);Map<String,Object> actualScene=SceneStructureScopes.snapshot(g,"sceneSource");
  for(String key:List.of("project","projectRootId","sceneCount","offset","exists","sceneIndex","name","color","clipCount"))if(!scene.has(key)||!Extension.equal(actualScene.get(key),Extension.plain(scene.get(key)),0))throw new IllegalArgumentException("STALE_TARGET");
  if(!Boolean.TRUE.equals(actualScene.get("exists")))throw new IllegalArgumentException("SCENE_NOT_FOUND");
  int offset=r.get("offset").getAsInt(),sceneIndex=scene.get("sceneIndex").getAsInt(),count=scene.get("sceneCount").getAsInt();
  String path=Extension.str(r,"trackPath","");if(!path.matches("tracks\\.\\d+"))throw new IllegalArgumentException("INVALID_TRACK_SCOPE");
  Object target=g.require(path);if(!(target instanceof Track))throw new IllegalArgumentException("INVALID_TRACK_SCOPE");
  if(!(g.require(path+".clipLauncherSlotBank") instanceof ClipLauncherSlotBank bank)||((Track)target).clipLauncherSlotBank()!=bank)throw new IllegalArgumentException("STALE_TARGET");
  int size=bank.getSizeOfBank(),capacity=bank.getCapacityOfBank();if(size<1||size>16||size>capacity||capacity>256)throw new IllegalArgumentException("LAUNCHER_WINDOW_INVALID");
  JsonObject beforeBank=r.getAsJsonObject("beforeBank");for(var entry:Map.of("size",size,"capacity",capacity,"totalItems",count,"offset",offset).entrySet())if(!beforeBank.has(entry.getKey())||!beforeBank.get(entry.getKey()).equals(new JsonPrimitive(entry.getValue())))throw new IllegalArgumentException("STALE_TARGET");
  if(offset<0||offset>=count||offset!=sceneIndex||r.getAsJsonArray("beforeWindow").size()!=Math.min(size,count-offset))throw new IllegalArgumentException("INVALID_PRECONDITIONS");
  if(((Number)g.read(path+".clipLauncherSlotBank.scrollPosition","normalized")).intValue()!=offset||((Number)g.read(path+".clipLauncherSlotBank.itemCount","normalized")).intValue()!=count)throw new IllegalArgumentException("STALE_TARGET");
  JsonObject track=r.getAsJsonObject("beforeTrack");for(String key:List.of("id","name","type","volume","pan","mute","solo","arm")){String value=key.equals("id")?"channelId":key.equals("type")?"trackType":key;if(!track.has(key)||!Extension.equal(g.read(path+"."+value,"normalized"),Extension.plain(track.get(key)),0))throw new IllegalArgumentException("STALE_TARGET");}
  if(track.get("id").getAsString().equals(actualScene.get("projectRootId")))throw new IllegalArgumentException("INVALID_TRACK_SCOPE");
  JsonObject playback=r.getAsJsonObject("beforeTrackPlayback");for(String key:List.of("isStopped","isQueuedForStop"))if(!playback.has(key)||!Extension.equal(g.read(path+"."+key,"normalized"),Extension.plain(playback.get(key)),0))throw new IllegalArgumentException("STALE_TARGET");
  JsonObject page=new JsonObject();page.addProperty("kind","clips");page.addProperty("trackPath",path);page.addProperty("trackId",track.get("id").getAsString());page.addProperty("offset",r.get("offset").getAsInt());page.addProperty("limit",r.getAsJsonArray("beforeWindow").size());page.addProperty("expectedCount",scene.get("sceneCount").getAsInt());
  JsonArray current=g.json.toJsonTree(Extension.launcherItems(g,page).get("items")).getAsJsonArray();if(!current.equals(r.getAsJsonArray("beforeWindow")))throw new IllegalArgumentException("STALE_TARGET");
  int wanted=scene.get("sceneIndex").getAsInt();boolean active=false;
  for(JsonElement element:current){JsonObject row=element.getAsJsonObject();boolean any=ACTIVITY.stream().anyMatch(k->row.get(k).getAsBoolean());if(row.get("isRecording").getAsBoolean()||row.get("isRecordingQueued").getAsBoolean())throw new IllegalArgumentException("RECORD_OR_AUTOMATION_ACTIVE");if(row.get("sceneIndex").getAsInt()!=wanted&&any)throw new IllegalArgumentException("FOREIGN_CLIP_ACTIVE");if(row.get("sceneIndex").getAsInt()==wanted&&any){if(!row.get("hasContent").getAsBoolean())throw new IllegalArgumentException("AMBIGUOUS_STOP_TARGET");active=true;}}
  if(!active)throw new IllegalArgumentException("STALE_TARGET");
  projectScope(g,r);
 }
 static Map<String,Object> dispatch(Graph g,JsonObject r){
  try{check(g,r);}catch(BankRegistration.ReadUnknown e){return Map.of("success",false,"verified",false,"executed",false,"executionUnknown",false,"guardExecutionUnknown",true,"noAutomaticRetry",true,"state","GUARD_READ_UNKNOWN","error",Map.of("code","GUARD_READ_UNKNOWN","message","Bank-/Itemgetter vor Track.stop unbekannt; keine Folgemutation."));}catch(IllegalArgumentException e){return Map.of("success",false,"verified",false,"executed",false,"state","FAILED","error",Map.of("code",e.getMessage().split(":")[0],"message","Track-/Scene-/Slot-Vorwerte unmittelbar vor Track.stop abgewiesen."));}catch(RuntimeException e){return Map.of("success",false,"verified",false,"executed",false,"executionUnknown",false,"guardExecutionUnknown",true,"noAutomaticRetry",true,"state","GUARD_READ_UNKNOWN","error",Map.of("code","GUARD_READ_UNKNOWN","message","Vorprüfung konnte einen Getter nicht bestätigen; kein Track.stop ausgeführt."));}
  if(Extension.flag(r,"dryRun"))return Map.of("success",true,"verified",false,"executed",false,"state","DRY_RUN");
  try{String path=r.get("trackPath").getAsString();Track target=(Track)g.require(path);CommandEvidence.dispatch(g.evidence,path,"Track.stop",target::stop);return Map.of("success",false,"verified",false,"executed",true,"state","COMMAND_EXECUTED","apiCall","Track.stop","scope","whole_track_launcher_stop");}
  catch(RuntimeException e){Map<String,Object> out=new LinkedHashMap<>();out.put("success",false);out.put("verified",false);out.put("executed",null);out.put("executionUnknown",true);out.put("state","EXECUTION_UNKNOWN");out.put("apiCall","Track.stop");out.put("error",Map.of("code","EXECUTION_UNKNOWN","message","Track.stop warf Exception; tatsächliche Gesamtmatrix prüfen, nicht erneut senden."));return out;}
 }
}
