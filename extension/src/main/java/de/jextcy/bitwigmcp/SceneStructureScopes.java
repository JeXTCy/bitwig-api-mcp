package de.jextcy.bitwigmcp;
import com.bitwig.extension.controller.api.*;import com.google.gson.*;import java.util.*;
/** Independent init-time scene banks retain source and destination across paging. */
final class SceneStructureScopes {
    static final List<String> KEYS=List.of("sceneSource","sceneTarget");
    static final List<String> FIELDS=List.of("exists","sceneIndex","name","color","clipCount");
    static void register(Graph g,ControllerHost host){
        for(String key:KEYS){SceneBank bank=host.createSceneBank(1);g.register(key+".bank",bank,0);g.register(key+".bank.itemCount",bank.itemCount(),0);g.register(key+".bank.scrollPosition",bank.scrollPosition(),0);
            Scene scene=(Scene)bank.getItemAt(0);g.register(key+".scene",scene,0);g.register(key+".scene.exists",scene.exists(),0);g.register(key+".scene.sceneIndex",scene.sceneIndex(),0);g.register(key+".scene.name",scene.name(),0);g.register(key+".scene.color",scene.color(),0);g.register(key+".scene.clipCount",scene.clipCount(),0);}
    }
    static Map<String,Object> snapshot(Graph g,String key){
        if(!KEYS.contains(key))throw new IllegalArgumentException("INVALID_SCENE_SCOPE");
        Map<String,Object> s=new LinkedHashMap<>(ProjectIdentity.snapshot(g));s.put("sceneCount",g.read(key+".bank.itemCount","normalized"));s.put("offset",g.read(key+".bank.scrollPosition","normalized"));
        for(String field:FIELDS)s.put(field,g.read(key+".scene."+field,"normalized"));
        if(!Objects.equals(s.get("offset"),s.get("sceneIndex")))throw new IllegalArgumentException("STALE_TARGET");return s;
    }
    static void preflight(Graph g,JsonObject r){
        if(!Extension.flag(r,"confirm"))throw new IllegalArgumentException("CONFIRM_REQUIRED");
        String action=Extension.str(r,"action","");if(!Set.of("copy","move").contains(action))throw new IllegalArgumentException("INVALID_VALUE");
        if(!Boolean.FALSE.equals(g.read("transport.isPlaying","normalized")))throw new IllegalArgumentException("TRANSPORT_ACTIVE");
        if(!r.has("beforeSource")||!r.has("beforeTarget"))throw new IllegalArgumentException("INVALID_PRECONDITIONS");
        for(int i=0;i<2;i++){
            JsonObject expected=r.getAsJsonObject(i==0?"beforeSource":"beforeTarget");Map<String,Object> actual=snapshot(g,KEYS.get(i));
            ProjectIdentity.check(g,expected);
            for(String field:List.of("project","projectRootId","sceneCount","offset","exists","sceneIndex","name","color","clipCount"))if(!expected.has(field))throw new IllegalArgumentException("INVALID_PRECONDITIONS");
            for(String field:List.of("project","projectRootId","sceneCount","offset","exists","sceneIndex"))if(!Extension.equal(actual.get(field),Extension.plain(expected.get(field)),0))throw new IllegalArgumentException("STALE_TARGET");
            if(!Boolean.TRUE.equals(actual.get("exists")))throw new IllegalArgumentException("SCENE_NOT_FOUND");
            for(String field:List.of("name","color","clipCount"))if(!Extension.equal(actual.get(field),Extension.plain(expected.get(field)),0))throw new IllegalArgumentException("CONCURRENT_CHANGE");
        }
        JsonObject a=r.getAsJsonObject("beforeSource"),b=r.getAsJsonObject("beforeTarget");
        if(!a.get("project").equals(b.get("project"))||!a.get("projectRootId").equals(b.get("projectRootId"))||!a.get("sceneCount").equals(b.get("sceneCount")))throw new IllegalArgumentException("STALE_TARGET");
        if(a.get("sceneIndex").equals(b.get("sceneIndex")))throw new IllegalArgumentException("SAME_SCENE_TARGET");
        if(b.get("clipCount").getAsInt()!=0)throw new IllegalArgumentException("SCENE_OVERWRITE_FORBIDDEN");
    }
    static Map<String,Object> validateAppend(Graph g,JsonObject r){
        if(!Extension.flag(r,"confirm")||!r.has("beforeSource"))throw new IllegalArgumentException("INVALID_PRECONDITIONS");
        if(!Boolean.FALSE.equals(g.read("transport.isPlaying","normalized")))throw new IllegalArgumentException("TRANSPORT_ACTIVE");
        JsonObject expected=r.getAsJsonObject("beforeSource");Map<String,Object> actual=snapshot(g,"sceneSource");
        ProjectIdentity.check(g,expected);
        for(String field:List.of("project","projectRootId","sceneCount","offset","exists","sceneIndex","name","color","clipCount"))if(!expected.has(field)||!Extension.equal(actual.get(field),Extension.plain(expected.get(field)),0))throw new IllegalArgumentException("STALE_TARGET");
        if(!Boolean.TRUE.equals(actual.get("exists")))throw new IllegalArgumentException("SCENE_NOT_FOUND");
        return Map.of("success",true,"verified",false,"executed",false,"state","DRY_RUN","scope","append_scene_preconditions_only");
    }
    static Map<String,Object> dispatch(Graph g,JsonObject r){
        try{preflight(g,r);}catch(IllegalArgumentException e){return Map.of("success",false,"verified",false,"executed",false,"state","FAILED","error",Map.of("code",e.getMessage().split(":")[0],"message","Scene-Vorbedingungen unmittelbar vor Dispatch abgewiesen."));}
        if(Extension.flag(r,"dryRun"))return Map.of("success",true,"verified",false,"executed",false,"state","DRY_RUN");
        String action=Extension.str(r,"action","");String api=action.equals("copy")?"InsertionPoint.copySlotsOrScenes":"InsertionPoint.moveSlotsOrScenes";
        Scene source=(Scene)g.require("sceneSource.scene"),target=(Scene)g.require("sceneTarget.scene");
        try{
            com.bitwig.extension.api.Color color=((ColorValue)g.nodes.get("sceneSource.scene.color")).get();
            InsertionPoint insertion=target.replaceInsertionPoint();
            g.trackNoteBindingInvalidated=true;
            if(action.equals("copy"))insertion.copySlotsOrScenes(source);else insertion.moveSlotsOrScenes(source);
            target.name().set(r.getAsJsonObject("beforeSource").get("name").getAsString());
            target.color().set(color);
            return Map.of("success",false,"verified",false,"executed",true,"state","COMMAND_EXECUTED","apiCall",api);
        }catch(RuntimeException e){Map<String,Object> out=new LinkedHashMap<>();out.put("success",false);out.put("verified",false);out.put("executed",null);out.put("executionUnknown",true);out.put("state","EXECUTION_UNKNOWN");out.put("apiCall",api);out.put("error",Map.of("code","EXECUTION_UNKNOWN","message","Native Scene-Strukturmutation warf eine Exception; Inventur lesen, Befehl nicht wiederholen."));return out;}
    }
}
