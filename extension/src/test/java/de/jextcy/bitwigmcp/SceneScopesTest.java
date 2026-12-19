package de.jextcy.bitwigmcp;
import com.bitwig.extension.controller.api.*;import com.google.gson.*;import java.lang.reflect.Proxy;import java.util.*;
final class SceneScopesTest {
    static final class Fixture {
        final Graph g=new Graph();final List<String> calls=new ArrayList<>();boolean uncertain;final JsonObject r=new JsonObject();
        Fixture(){
            put("application.projectName",StringValue.class,"New 1");put(ProjectIdentity.ROOT+".channelId",StringValue.class,"root-id");put(ProjectIdentity.ROOT+".exists",BooleanValue.class,true);put("scenes.itemCount",IntegerValue.class,18);put("transport.isPlaying",BooleanValue.class,false);
            put("scenes.1.exists",BooleanValue.class,true);put("scenes.1.sceneIndex",IntegerValue.class,17);put("scenes.1.name",StringValue.class,"Owned");put("scenes.1.color",ColorValue.class,null);put("scenes.1.clipCount",IntegerValue.class,0);
            SettableStringValue name=(SettableStringValue)Proxy.newProxyInstance(getClass().getClassLoader(),new Class[]{SettableStringValue.class},(p,m,a)->{if(m.getName().equals("set")){calls.add("rename");if(uncertain)throw new IllegalStateException();}return null;});
            SettableColorValue color=(SettableColorValue)Proxy.newProxyInstance(getClass().getClassLoader(),new Class[]{SettableColorValue.class},(p,m,a)->{if(m.getName().equals("set"))calls.add("color");return null;});
            g.nodes.put("scenes.1",Proxy.newProxyInstance(getClass().getClassLoader(),new Class[]{Scene.class},(p,m,a)->switch(m.getName()){case "exists"->g.nodes.get("scenes.1.exists");case "name"->name;case "color"->color;case "deleteObject"->{calls.add("delete");yield null;}default->null;}));
            g.nodes.put("project",Proxy.newProxyInstance(getClass().getClassLoader(),new Class[]{Project.class},(p,m,a)->{if(m.getName().equals("exists"))return GraphTest.observedValue(BooleanValue.class,true);if(m.getName().equals("createScene"))calls.add("create");return null;}));
            r.addProperty("project","New 1");r.addProperty("projectRootId","root-id");r.addProperty("expectedCount",18);r.addProperty("action","rename");r.addProperty("path","scenes.1");r.addProperty("sceneIndex",17);r.addProperty("newName","Next");r.addProperty("confirm",true);guards();
        }
        void put(String p,Class<?> c,Object v){g.nodes.put(p,GraphTest.observedValue(c,v));g.bump(p);}
        void guards(){JsonArray a=new JsonArray();for(String p:List.of("application.projectName","scenes.itemCount","transport.isPlaying","scenes.1.exists","scenes.1.sceneIndex","scenes.1.name","scenes.1.color","scenes.1.clipCount")){JsonObject v=new JsonObject();v.addProperty("path",p);v.add("value",g.json.toJsonTree(g.read(p,"normalized")));a.add(v);}r.add("preconditions",a);}
    }
    static void run(){
        for(String action:List.of("create","rename","color","delete"))for(boolean dry:List.of(false,true)){
            Fixture staleRoot=new Fixture();staleRoot.r.addProperty("action",action);staleRoot.r.addProperty("dryRun",dry);staleRoot.put(ProjectIdentity.ROOT+".channelId",StringValue.class,"different-root-same-project-name");
            try{SceneScopes.dispatch(staleRoot.g,staleRoot.r);throw new AssertionError("Equal-name project switch accepted: "+action);}catch(IllegalArgumentException expected){if(!expected.getMessage().equals("STALE_TARGET"))throw expected;}
            if(!staleRoot.calls.isEmpty())throw new AssertionError("Foreign scene mutated");
        }
        Fixture missingRoot=new Fixture();missingRoot.r.remove("projectRootId");try{SceneScopes.dispatch(missingRoot.g,missingRoot.r);throw new AssertionError("Missing root accepted");}catch(IllegalArgumentException expected){if(!expected.getMessage().equals("INVALID_PRECONDITIONS"))throw expected;}
        Fixture absentRoot=new Fixture();absentRoot.put(ProjectIdentity.ROOT+".exists",BooleanValue.class,false);try{ProjectIdentity.snapshot(absentRoot.g);throw new AssertionError("Absent root accepted");}catch(IllegalArgumentException expected){if(!expected.getMessage().equals("PROJECT_NOT_READY"))throw expected;}
        Fixture f=new Fixture();f.r.addProperty("dryRun",true);if(!Boolean.FALSE.equals(SceneScopes.dispatch(f.g,f.r).get("executed"))||!f.calls.isEmpty())throw new AssertionError("Scene dry run mutated");
        f.r.addProperty("dryRun",false);SceneScopes.dispatch(f.g,f.r);if(!f.calls.equals(List.of("rename")))throw new AssertionError("Rename not dispatched once");
        Fixture stale=new Fixture();stale.put("scenes.1.name",StringValue.class,"Other");try{SceneScopes.dispatch(stale.g,stale.r);throw new AssertionError("Stale scene accepted");}catch(IllegalArgumentException expected){}if(!stale.calls.isEmpty())throw new AssertionError("Stale scene mutated");
        Fixture filled=new Fixture();filled.put("scenes.1.clipCount",IntegerValue.class,2);filled.guards();filled.r.addProperty("action","delete");try{SceneScopes.dispatch(filled.g,filled.r);throw new AssertionError("Nonempty scene deleted without opt-in");}catch(IllegalArgumentException expected){if(!expected.getMessage().equals("SCENE_CONTAINS_CLIPS"))throw expected;}
        filled.r.addProperty("allowContentDeletion",true);SceneScopes.dispatch(filled.g,filled.r);if(!filled.g.trackNoteBindingInvalidated||!filled.calls.equals(List.of("delete")))throw new AssertionError("Delete did not invalidate old clip binding");
        Fixture active=new Fixture();active.put("transport.isPlaying",BooleanValue.class,true);active.guards();active.r.addProperty("action","delete");try{SceneScopes.dispatch(active.g,active.r);throw new AssertionError("Active transport accepted");}catch(IllegalArgumentException expected){if(!expected.getMessage().equals("TRANSPORT_ACTIVE"))throw expected;}if(!active.calls.isEmpty())throw new AssertionError("Active scene mutated");
        Fixture unknown=new Fixture();unknown.uncertain=true;var result=SceneScopes.dispatch(unknown.g,unknown.r);if(result.get("executed")!=null||!Boolean.TRUE.equals(result.get("executionUnknown"))||unknown.calls.size()!=1)throw new AssertionError("Unknown dispatch misreported");
        Fixture create=new Fixture();create.r.addProperty("action","create");var c=SceneScopes.dispatch(create.g,create.r);if(!create.calls.equals(List.of("create"))||Boolean.TRUE.equals(c.get("verified")))throw new AssertionError("Create treated as verified");
        Fixture missing=new Fixture();missing.r.getAsJsonArray("preconditions").remove(6);try{SceneScopes.dispatch(missing.g,missing.r);throw new AssertionError("Missing color guard accepted");}catch(IllegalArgumentException expected){}
        System.out.println("SceneScopesTest PASS: exact guards, empty-scene deletion, binding invalidation, dry run, one native dispatch, uncertainty");
    }
}
