package de.jextcy.bitwigmcp;
import com.google.gson.*;
import java.util.*;

/** Optional stronger contract for the bounded pattern generator, never an API alias. */
final class NoteGenerationGuards {
    static final List<String> FLAGS=List.of("transport.isPlaying","transport.isArrangerRecordEnabled","transport.isArrangerAutomationWriteEnabled","transport.isClipLauncherAutomationWriteEnabled");
    static final Set<String> REQUIRED;
    static {Set<String> keys=new HashSet<>(FLAGS);keys.addAll(List.of("project.getRootTrackGroup.channelId","application.projectName","project.getRootTrackGroup.exists"));REQUIRED=Set.copyOf(keys);}
    static void need(boolean value){if(!value)throw new IllegalArgumentException("INVALID_PRECONDITIONS");}
    static void check(Graph g,JsonObject r,String instance){
        if(!r.has("requireGenerationGuards"))return;
        need(r.get("requireGenerationGuards").isJsonPrimitive()&&r.get("requireGenerationGuards").getAsJsonPrimitive().isBoolean()&&r.get("requireGenerationGuards").getAsBoolean());
        need(r.has("expectedExtensionInstanceId")&&r.get("expectedExtensionInstanceId").isJsonPrimitive()&&r.get("expectedExtensionInstanceId").getAsJsonPrimitive().isString());
        if(!instance.equals(r.get("expectedExtensionInstanceId").getAsString()))throw new IllegalArgumentException("STALE_EXTENSION_INSTANCE");
        need(r.has("preconditions")&&r.get("preconditions").isJsonArray());JsonArray conditions=r.getAsJsonArray("preconditions");need(conditions.size()==REQUIRED.size());Set<String> seen=new HashSet<>();
        for(JsonElement e:conditions){need(e.isJsonObject());JsonObject c=e.getAsJsonObject();String key=Extension.str(c,"path","");need(REQUIRED.contains(key)&&seen.add(key)&&c.has("value")&&c.has("observedRevision")&&c.has("context")&&c.get("context").isJsonPrimitive()&&c.get("context").getAsJsonPrimitive().isString()&&!c.get("context").getAsString().isBlank());
            JsonElement revision=c.get("observedRevision");need(revision.isJsonPrimitive()&&revision.getAsJsonPrimitive().isNumber());try{need(revision.getAsBigDecimal().longValueExact()>0);}catch(ArithmeticException error){throw new IllegalArgumentException("INVALID_PRECONDITIONS");}
            JsonElement v=c.get("value");need(v.isJsonPrimitive());
            if(FLAGS.contains(key))need(v.getAsJsonPrimitive().isBoolean()&&!v.getAsBoolean());
            else if(key.endsWith(".exists"))need(v.getAsJsonPrimitive().isBoolean()&&v.getAsBoolean());
            else need(v.getAsJsonPrimitive().isString()&&!v.getAsString().isBlank());
        }
        Extension.checkPreconditions(g,conditions);
    }
}
