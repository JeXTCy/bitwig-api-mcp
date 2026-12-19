package de.jextcy.bitwigmcp;
import com.bitwig.extension.controller.api.*;import com.google.gson.*;import java.util.*;
/** Dispatch only. Node independently compares complete scene inventories later. */
final class SceneScopes {
    static Map<String,Object> dispatch(Graph g,JsonObject r){
        String action=Extension.str(r,"action","");if(!Set.of("create","delete","rename","color").contains(action))throw new IllegalArgumentException("INVALID_VALUE");
        if(!Extension.flag(r,"confirm"))throw new IllegalArgumentException("CONFIRM_REQUIRED");
        if(!r.has("expectedCount")||!r.has("preconditions")||r.getAsJsonArray("preconditions").size()<2)throw new IllegalArgumentException("INVALID_PRECONDITIONS");
        ProjectIdentity.check(g,r);
        Extension.checkPreconditions(g,r.getAsJsonArray("preconditions"));
        if(!Objects.equals(g.read("application.projectName","normalized"),Extension.str(r,"project",""))||((Number)g.read("scenes.itemCount","normalized")).intValue()!=r.get("expectedCount").getAsInt())throw new IllegalArgumentException("STALE_TARGET");
        Scene scene=null;String path=Extension.str(r,"path","");
        if(!action.equals("create")){
            if(!path.matches("scenes\\.(?:[0-9]|1[0-5])")||!r.has("sceneIndex"))throw new IllegalArgumentException("INVALID_TARGET");
            scene=(Scene)g.require(path);
            if(((Number)g.read(path+".sceneIndex","normalized")).intValue()!=r.get("sceneIndex").getAsInt())throw new IllegalArgumentException("STALE_TARGET");
            for(String field:List.of("exists","sceneIndex","name","color","clipCount")){
                boolean guarded=false;for(JsonElement c:r.getAsJsonArray("preconditions"))if(Extension.str(c.getAsJsonObject(),"path","").equals(path+"."+field))guarded=true;
                if(!guarded)throw new IllegalArgumentException("INVALID_PRECONDITIONS");
            }
            if(action.equals("delete")&&((Number)g.read(path+".clipCount","normalized")).intValue()!=0&&!Extension.flag(r,"allowContentDeletion"))throw new IllegalArgumentException("SCENE_CONTAINS_CLIPS");
            if(action.equals("delete")){
                if(!Boolean.FALSE.equals(g.read("transport.isPlaying","normalized")))throw new IllegalArgumentException("TRANSPORT_ACTIVE");
                boolean guarded=false;for(JsonElement c:r.getAsJsonArray("preconditions"))if(Extension.str(c.getAsJsonObject(),"path","").equals("transport.isPlaying")&&c.getAsJsonObject().has("value")&&c.getAsJsonObject().get("value").equals(new JsonPrimitive(false)))guarded=true;
                if(!guarded)throw new IllegalArgumentException("INVALID_PRECONDITIONS");
            }
        }
        if(action.equals("rename")&&Extension.str(r,"newName","").isBlank())throw new IllegalArgumentException("INVALID_VALUE");
        if(action.equals("color")){if(!r.has("color")||r.getAsJsonArray("color").size()!=4)throw new IllegalArgumentException("INVALID_VALUE");for(JsonElement v:r.getAsJsonArray("color")){double d=v.getAsDouble();if(!Double.isFinite(d)||d<0||d>1)throw new IllegalArgumentException("VALUE_OUT_OF_RANGE");}}
        if(Extension.flag(r,"dryRun"))return Map.of("success",true,"verified",false,"executed",false,"state","DRY_RUN");
        String api=switch(action){case "create"->"Project.createScene";case "delete"->"Scene.deleteObject";case "rename"->"Scene.name.set";default->"Scene.color.set";};
        try{
            switch(action){case "create"->((Project)g.require("project")).createScene();case "delete"->{g.trackNoteBindingInvalidated=true;scene.deleteObject();}case "rename"->scene.name().set(Extension.str(r,"newName",""));case "color"->{JsonArray c=r.getAsJsonArray("color");scene.color().set(com.bitwig.extension.api.Color.fromRGBA(c.get(0).getAsDouble(),c.get(1).getAsDouble(),c.get(2).getAsDouble(),c.get(3).getAsDouble()));}}
            return Map.of("success",false,"verified",false,"executed",true,"state","COMMAND_EXECUTED","apiCall",api);
        }catch(RuntimeException e){Map<String,Object> out=new LinkedHashMap<>();out.put("success",false);out.put("verified",false);out.put("executed",null);out.put("executionUnknown",true);out.put("state","EXECUTION_UNKNOWN");out.put("apiCall",api);out.put("error",Map.of("code","EXECUTION_UNKNOWN","message","Native Scene-Mutation warf eine Exception; aktuelle Inventur lesen, nicht wiederholen."));return out;}
    }
}
