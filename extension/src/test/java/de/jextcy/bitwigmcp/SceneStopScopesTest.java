package de.jextcy.bitwigmcp;
import com.bitwig.extension.controller.api.*;import com.google.gson.*;import java.lang.reflect.Proxy;import java.util.*;
final class SceneStopScopesTest {
 static final class Fixture {
  final ScenePlaybackScopesTest.Fixture parent=new ScenePlaybackScopesTest.Fixture();final Graph g=parent.g;final JsonObject r=parent.r;final List<String> calls=new ArrayList<>();boolean unknown;
  Fixture(){
   Object[] slots=new Object[16];for(int i=0;i<slots.length;i++){slots[i]=GraphTest.proxyObject(ClipLauncherSlot.class);g.nodes.put("tracks.0.clips."+i,slots[i]);}ClipLauncherSlotBank slotBank=GraphTest.proxyBank(ClipLauncherSlotBank.class,slots);g.nodes.put("tracks.0.clipLauncherSlotBank",slotBank);
   g.nodes.put("tracks.0",Proxy.newProxyInstance(getClass().getClassLoader(),new Class[]{Track.class},(p,m,a)->{if(m.getName().equals("exists"))return GraphTest.observedValue(BooleanValue.class,true);if(m.getName().equals("clipLauncherSlotBank"))return slotBank;if(m.getName().equals("stop")){calls.add("Track.stop");if(unknown)throw new IllegalStateException();}return null;}));
   for(var e:Map.of("channelId","own-id","name","Own","trackType","Instrument").entrySet())put("tracks.0."+e.getKey(),StringValue.class,e.getValue());for(String key:List.of("volume","pan"))put("tracks.0."+key,DoubleValue.class,.5);for(String key:List.of("mute","solo","arm","isStopped","isQueuedForStop"))put("tracks.0."+key,BooleanValue.class,false);
   put("tracks.0.clipLauncherSlotBank.itemCount",IntegerValue.class,36);put("tracks.0.clipLauncherSlotBank.scrollPosition",IntegerValue.class,17);
   for(int i=0;i<16;i++){String path="tracks.0.clips."+i;put(path+".sceneIndex",IntegerValue.class,17+i);put(path+".name",StringValue.class,i==0?"Own":"");put(path+".color",ColorValue.class,parent.old.nativeColor);put(path+".hasContent",BooleanValue.class,i==0);put(path+".isSelected",BooleanValue.class,false);for(String key:SceneStopScopes.ACTIVITY)put(path+"."+key,BooleanValue.class,i==0&&key.equals("isPlaying"));}
   r.addProperty("trackPath","tracks.0");r.addProperty("offset",17);JsonObject projectScope=g.json.toJsonTree(ProjectIdentity.snapshot(g)).getAsJsonObject();projectScope.addProperty("rootRevision",g.revisions.get(ProjectIdentity.ROOT+".channelId"));projectScope.addProperty("nameRevision",g.revisions.get("application.projectName"));r.add("projectScope",projectScope);r.add("beforeBank",g.json.toJsonTree(Map.of("size",16,"capacity",16,"totalItems",36,"offset",17)));r.add("beforeTrack",g.json.toJsonTree(Map.of("id","own-id","name","Own","type","Instrument","volume",.5,"pan",.5,"mute",false,"solo",false,"arm",false)));r.add("beforeTrackPlayback",g.json.toJsonTree(Map.of("isStopped",false,"isQueuedForStop",false)));window();
  }
  void put(String path,Class<?> type,Object value){parent.old.put(path,type,value);}
  void window(){JsonObject q=new JsonObject();q.addProperty("kind","clips");q.addProperty("trackPath","tracks.0");q.addProperty("trackId","own-id");q.addProperty("offset",17);q.addProperty("limit",16);q.addProperty("expectedCount",36);r.add("beforeWindow",g.json.toJsonTree(Extension.launcherItems(g,q).get("items")));}
 }
 static void refused(Fixture f){var r=SceneStopScopes.dispatch(f.g,f.r);if(!Boolean.FALSE.equals(r.get("executed"))||!f.calls.isEmpty())throw new AssertionError("Unprotected native track stop: "+r);}
 static void run(){
  for(boolean dry:List.of(false,true)){Fixture f=new Fixture();f.r.addProperty("dryRun",dry);var r=SceneStopScopes.dispatch(f.g,f.r);if(!Objects.equals(r.get("executed"),!dry)||Boolean.TRUE.equals(r.get("verified"))||f.calls.size()!=(dry?0:1))throw new AssertionError("Blind native scene-stop proof or repeat: dry="+dry+" result="+r+" calls="+f.calls);}
  for(String section:List.of("beforePlayback","beforeScene","beforeTrack","beforeTrackPlayback","beforeWindow")){Fixture f=new Fixture();f.r.remove(section);refused(f);}
  for(String field:List.of("id","name","type","volume","pan","mute","solo","arm")){Fixture f=new Fixture();f.r.getAsJsonObject("beforeTrack").remove(field);refused(f);}
  Fixture partialWindow=new Fixture();JsonArray partial=new JsonArray();partial.add(partialWindow.r.getAsJsonArray("beforeWindow").get(0));partialWindow.r.add("beforeWindow",partial);refused(partialWindow);
  Fixture missingOffset=new Fixture();missingOffset.r.remove("offset");refused(missingOffset);
  Fixture root=new Fixture();root.put(ProjectIdentity.ROOT+".channelId",StringValue.class,"foreign-root");refused(root);
  Fixture stale=new Fixture();stale.put("tracks.0.clips.1.isPlaybackQueued",BooleanValue.class,true);refused(stale);
  Fixture foreign=new Fixture();foreign.put("tracks.0.clips.1.isPlaybackQueued",BooleanValue.class,true);foreign.window();refused(foreign);
  Fixture recording=new Fixture();recording.put("tracks.0.clips.0.isRecordingQueued",BooleanValue.class,true);recording.window();refused(recording);
  Fixture empty=new Fixture();empty.put("tracks.0.clips.0.hasContent",BooleanValue.class,false);empty.window();refused(empty);
  Fixture changedTrack=new Fixture();changedTrack.put("tracks.0.isStopped",BooleanValue.class,true);refused(changedTrack);
  Fixture lost=new Fixture();lost.unknown=true;var r=SceneStopScopes.dispatch(lost.g,lost.r);if(r.get("executed")!=null||!Boolean.TRUE.equals(r.get("executionUnknown"))||lost.calls.size()!=1)throw new AssertionError("Unknown stop replayed");
  System.out.println("SceneStopScopesTest PASS: public Track.stop once; full visible-slot, scene/root/track/count/record guards; foreign/empty/stale scopes denied; dry and unknown preserved");
 }
}
