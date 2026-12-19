package de.jextcy.bitwigmcp;
import com.bitwig.extension.controller.api.*;import com.google.gson.*;import java.lang.reflect.Proxy;import java.util.*;
final class SceneStructureScopesTest {
 static final class Fixture {
  final Graph g=new Graph();final JsonObject r=new JsonObject();final List<String> calls=new ArrayList<>();final com.bitwig.extension.api.Color nativeColor=com.bitwig.extension.api.Color.fromRGB(.1,.2,.3);boolean uncertain;
  Fixture(){
   put("application.projectName",StringValue.class,"New 1");put(ProjectIdentity.ROOT+".channelId",StringValue.class,"root-id");put(ProjectIdentity.ROOT+".exists",BooleanValue.class,true);put("transport.isPlaying",BooleanValue.class,false);g.nodes.put("scenes",GraphTest.proxyBank(SceneBank.class,new Object[16]));
   for(String key:SceneStructureScopes.KEYS){int index=key.equals("sceneSource")?17:35;
    put(key+".bank.itemCount",IntegerValue.class,36);put(key+".bank.scrollPosition",IntegerValue.class,index);put(key+".scene.exists",BooleanValue.class,true);put(key+".scene.sceneIndex",IntegerValue.class,index);put(key+".scene.name",StringValue.class,"Owned "+index);put(key+".scene.color",ColorValue.class,nativeColor);put(key+".scene.clipCount",IntegerValue.class,key.equals("sceneSource")?1:0);
    InsertionPoint insertion=(InsertionPoint)Proxy.newProxyInstance(getClass().getClassLoader(),new Class[]{InsertionPoint.class},(p,m,a)->{if(Set.of("copySlotsOrScenes","moveSlotsOrScenes").contains(m.getName())){if(java.lang.reflect.Array.getLength(a[0])!=1||java.lang.reflect.Array.get(a[0],0)!=g.nodes.get("sceneSource.scene"))throw new AssertionError("Wrong source");calls.add(m.getName());if(uncertain)throw new IllegalStateException();}return null;});
    SettableStringValue name=(SettableStringValue)Proxy.newProxyInstance(getClass().getClassLoader(),new Class[]{SettableStringValue.class},(p,m,a)->{if(m.getName().equals("set")){if(!a[0].equals("Owned 17"))throw new AssertionError("Wrong name");calls.add("name");}return null;});
    SettableColorValue color=(SettableColorValue)Proxy.newProxyInstance(getClass().getClassLoader(),new Class[]{SettableColorValue.class},(p,m,a)->{if(m.getName().equals("set")){if(a.length!=1||a[0]!=nativeColor)throw new AssertionError("Not observed Color object");calls.add("color");}return null;});
    g.nodes.put(key+".scene",Proxy.newProxyInstance(getClass().getClassLoader(),new Class[]{Scene.class},(p,m,a)->switch(m.getName()){case "exists"->g.nodes.get(key+".scene.exists");case "sceneIndex"->g.nodes.get(key+".scene.sceneIndex");case "replaceInsertionPoint"->{if(!key.equals("sceneTarget"))throw new AssertionError("Wrong target");calls.add("replaceInsertionPoint");yield insertion;}case "name"->name;case "color"->key.equals("sceneSource")?g.nodes.get(key+".scene.color"):color;default->null;}));
   }
   r.addProperty("action","move");r.addProperty("confirm",true);guards();
  }
  void put(String p,Class<?> c,Object v){g.nodes.put(p,GraphTest.observedValue(c,v));g.bump(p);}
  void guards(){r.add("beforeSource",g.json.toJsonTree(SceneStructureScopes.snapshot(g,"sceneSource")));r.add("beforeTarget",g.json.toJsonTree(SceneStructureScopes.snapshot(g,"sceneTarget")));}
 }
 static void run(){
  for(String action:List.of("copy","move"))for(boolean dryRun:List.of(false,true)){
   Fixture foreign=new Fixture();foreign.r.addProperty("action",action);foreign.r.addProperty("dryRun",dryRun);foreign.put(ProjectIdentity.ROOT+".channelId",StringValue.class,"other-root-same-name");
   var refused=SceneStructureScopes.dispatch(foreign.g,foreign.r);if(!Boolean.FALSE.equals(refused.get("executed"))||!((Map<?,?>)refused.get("error")).get("code").equals("STALE_TARGET")||!foreign.calls.isEmpty())throw new AssertionError("Foreign scene transferred");
   try{SceneStructureScopes.validateAppend(foreign.g,foreign.r);throw new AssertionError("Foreign append accepted");}catch(IllegalArgumentException expected){if(!expected.getMessage().equals("STALE_TARGET"))throw expected;}
  }
  Fixture dry=new Fixture();dry.r.addProperty("dryRun",true);var d=SceneStructureScopes.dispatch(dry.g,dry.r);if(!Boolean.FALSE.equals(d.get("executed"))||!dry.calls.isEmpty()||dry.g.trackNoteBindingInvalidated)throw new AssertionError("Dry mutation");SceneStructureScopes.validateAppend(dry.g,dry.r);if(!dry.calls.isEmpty())throw new AssertionError("Append validation mutated");
  for(String action:List.of("copy","move")){Fixture f=new Fixture();f.r.addProperty("action",action);var r=SceneStructureScopes.dispatch(f.g,f.r);if(!Boolean.TRUE.equals(r.get("executed"))||Boolean.TRUE.equals(r.get("verified"))||!f.g.trackNoteBindingInvalidated||!f.calls.equals(List.of("replaceInsertionPoint",action.equals("copy")?"copySlotsOrScenes":"moveSlotsOrScenes","name","color")))throw new AssertionError("Wrong empty-scene transfer");}
  for(String field:List.of("project","projectRootId","sceneCount","offset","exists","sceneIndex","name","color","clipCount")){Fixture f=new Fixture();f.r.getAsJsonObject("beforeTarget").remove(field);var r=SceneStructureScopes.dispatch(f.g,f.r);if(!Boolean.FALSE.equals(r.get("executed"))||!f.calls.isEmpty())throw new AssertionError("Missing guard accepted: "+field);}
  for(String path:List.of("application.projectName","sceneSource.bank.itemCount","sceneTarget.scene.name","sceneSource.scene.clipCount","transport.isPlaying")){Fixture f=new Fixture();if(path.endsWith("projectName")||path.endsWith("name"))f.put(path,StringValue.class,"Changed");else if(path.endsWith("isPlaying"))f.put(path,BooleanValue.class,true);else f.put(path,IntegerValue.class,7);var r=SceneStructureScopes.dispatch(f.g,f.r);if(!Boolean.FALSE.equals(r.get("executed"))||!f.calls.isEmpty())throw new AssertionError("Stale/active dispatch: "+path);}
  Fixture filled=new Fixture();filled.put("sceneTarget.scene.clipCount",IntegerValue.class,1);filled.guards();var rejected=SceneStructureScopes.dispatch(filled.g,filled.r);if(!Boolean.FALSE.equals(rejected.get("executed"))||!filled.calls.isEmpty())throw new AssertionError("Filled scene overwritten");
  Fixture same=new Fixture();same.put("sceneTarget.bank.scrollPosition",IntegerValue.class,17);same.put("sceneTarget.scene.sceneIndex",IntegerValue.class,17);same.guards();for(String action:List.of("copy","move")){same.r.addProperty("action",action);if(!Boolean.FALSE.equals(SceneStructureScopes.dispatch(same.g,same.r).get("executed")))throw new AssertionError("Same source overwritten");}
  Fixture unknown=new Fixture();unknown.uncertain=true;var u=SceneStructureScopes.dispatch(unknown.g,unknown.r);if(u.get("executed")!=null||!Boolean.TRUE.equals(u.get("executionUnknown"))||unknown.calls.size()!=2||!unknown.g.trackNoteBindingInvalidated)throw new AssertionError("Uncertainty/retry/binding wrong");
  System.out.println("SceneStructureScopesTest PASS: independent global scenes, complete guards, empty target, same-source refusal, dry run, replace-content semantics, one transfer, observed metadata, unknown execution");
 }
}
