package de.jextcy.bitwigmcp;
import com.bitwig.extension.controller.api.Transport;
import com.bitwig.extension.controller.api.SettableBooleanValue;
import com.bitwig.extension.controller.api.SettableEnumValue;
import com.google.gson.*;
import java.util.*;

/** Public transport automation flags only; no automation points or recorded content proof. */
final class TransportAutomation {
    static final Map<String,String> PATHS=Map.of("arrangerWrite","isArrangerAutomationWriteEnabled","launcherWrite","isClipLauncherAutomationWriteEnabled","writeMode","automationWriteMode","resetOverrides","isAutomationOverrideActive");
    static final Set<String> MODES=Set.of("latch","touch","write");
    static Object read(Graph g,String suffix){return g.read("transport."+suffix,"normalized");}
    static long revision(Graph g,String path){return BrowserControls.revision(g,path);}
    static Map<String,Object> snapshot(Graph g){
        Map<String,Object> result=new LinkedHashMap<>(ProjectIdentity.snapshot(g));
        if(!Boolean.TRUE.equals(read(g,"exists")))throw new IllegalArgumentException("PROJECT_NOT_READY");
        List<Object> anchor=List.of(result.get("projectRootId"),revision(g,ProjectIdentity.ROOT+".channelId"),revision(g,ProjectIdentity.ROOT+".exists"),result.get("project"),revision(g,"application.projectName"),revision(g,"transport.exists"));
        result.put("scopeAnchor",g.json.toJson(anchor));
        List<Object> frame=new ArrayList<>(anchor);
        for(String suffix:List.of("isArrangerAutomationWriteEnabled","isClipLauncherAutomationWriteEnabled","automationWriteMode","isAutomationOverrideActive","isPlaying","isArrangerRecordEnabled")){
            Object value=read(g,suffix);if(suffix.equals("automationWriteMode")&&!MODES.contains(value))throw new IllegalArgumentException("AUTOMATION_MODE_NOT_READY");
            result.put(suffix,value);frame.add(List.of(suffix,value,revision(g,"transport."+suffix)));
        }
        result.put("context",g.json.toJson(frame));result.put("readAt",System.currentTimeMillis());
        result.put("launcherWriteAccessorDeprecated",true);result.put("automationContentVerified",false);return result;
    }
    static Object requested(JsonObject r,String action){
        if(action.equals("resetOverrides"))return false;
        if(action.equals("writeMode")){JsonElement v=r.get("value");if(v==null||!v.isJsonPrimitive()||!v.getAsJsonPrimitive().isString()||!MODES.contains(v.getAsString()))throw new IllegalArgumentException("INVALID_ARGUMENTS");return v.getAsString();}
        return BrowserControls.bool(r,"value");
    }
    static final class Operation {
        final Graph graph;final String action,path,anchor;final Map<String,Object> before;final Object previous,requested;final long previousRevision,startTick;long lastTick;int passes;Map<String,Object> actual;boolean done,verified,dry,dispatched,unknown,noOp;String failure;
        Operation(Graph g,JsonObject r,long tick){
            graph=g;action=Extension.str(r,"action","");startTick=lastTick=tick;
            if(!action.equals("state")&&!PATHS.containsKey(action))throw new IllegalArgumentException("INVALID_ARGUMENTS");
            before=snapshot(g);actual=before;anchor=(String)before.get("scopeAnchor");
            if(action.equals("state")){path="";previous=requested=null;previousRevision=0;done=verified=true;return;}
            if(!r.has("confirm")||!BrowserControls.bool(r,"confirm"))throw new IllegalArgumentException("CONFIRM_REQUIRED");
            if(!Objects.equals(before.get("context"),Extension.str(r,"context","")))throw new IllegalArgumentException("STALE_TARGET");
            path="transport."+PATHS.get(action);previous=before.get(PATHS.get(action));requested=requested(r,action);previousRevision=revision(g,path);
            JsonElement expected=r.get("expectedCurrent");if(expected==null||!Objects.equals(g.json.fromJson(expected,Object.class),previous))throw new IllegalArgumentException("CONCURRENT_CHANGE");
            boolean active=Boolean.TRUE.equals(before.get("isPlaying"))||Boolean.TRUE.equals(before.get("isArrangerRecordEnabled"));
            if(active&&(!r.has("allowWhilePlaying")||!BrowserControls.bool(r,"allowWhilePlaying")))throw new IllegalArgumentException("ACTIVE_TRANSPORT_CONFIRM_REQUIRED");
            dry=r.has("dryRun")&&BrowserControls.bool(r,"dryRun");noOp=Objects.equals(previous,requested);
            if(!before.get("context").equals(snapshot(g).get("context")))throw new IllegalArgumentException("STALE_TARGET");
            // Resolve every dispatch receiver/type before effect; deprecated accessor is init-bound only.
            if(action.equals("resetOverrides")&&!(g.require("transport") instanceof Transport))throw new IllegalArgumentException("INVALID_TRANSPORT_BINDING");
            if(!action.equals("resetOverrides")&&!(action.equals("writeMode")?g.require(path) instanceof SettableEnumValue:g.require(path) instanceof SettableBooleanValue))throw new IllegalArgumentException("INVALID_AUTOMATION_BINDING");
            if(dry){done=true;return;}
            if(!noOp){try{dispatched=true;if(action.equals("resetOverrides"))CommandEvidence.dispatch(g.evidence,"transport","Transport.resetAutomationOverrides()",((Transport)g.require("transport"))::resetAutomationOverrides);else g.set(path,g.json.toJsonTree(requested),"normalized");}catch(Exception error){classifyDispatchFailure();}}
        }
        void classifyDispatchFailure(){
            CommandEvidence.Frame frame=graph.evidence;
            if(frame==null){dispatched=true;unknown=true;failure="AUTOMATION_DISPATCH_UNKNOWN";}
            else if(frame.entered==0&&frame.returned==0){dispatched=false;unknown=false;failure="AUTOMATION_DISPATCH_REJECTED";}
            else if(frame.entered>frame.returned){dispatched=true;unknown=true;failure="AUTOMATION_DISPATCH_UNKNOWN";}
            else if(frame.entered>0&&frame.entered==frame.returned){dispatched=true;unknown=false;failure="AUTOMATION_POST_DISPATCH_FAILURE";}
            else {dispatched=true;unknown=true;failure="AUTOMATION_DISPATCH_UNKNOWN";}
            done=true;
        }
        boolean advance(long tick){
            if(done)return true;if(tick<=startTick||tick==lastTick)return false;lastTick=tick;
            try{
                actual=snapshot(graph);if(!anchor.equals(actual.get("scopeAnchor"))){failure="STALE_TARGET";done=true;return true;}
                boolean confirmed=Objects.equals(actual.get(PATHS.get(action)),requested)&&(noOp||revision(graph,path)>previousRevision);
                passes=confirmed?passes+1:0;if(passes>=2){done=verified=true;return true;}return false;
            }catch(Exception error){passes=0;String code=error.getMessage()==null?"":error.getMessage().split(":",2)[0];if(Set.of("OBSERVATION_NOT_READY","AUTOMATION_MODE_NOT_READY").contains(code))return false;done=true;failure="AUTOMATION_READBACK_UNAVAILABLE";return true;}
        }
        Map<String,Object> result(){
            Map<String,Object> out=new LinkedHashMap<>();out.put("success",dry||verified);out.put("verified",verified);out.put("executed",unknown?null:dispatched);out.put("executionUnknown",unknown);out.put("action",action);out.put("previous",previous);out.put("requested",requested);out.put("actual",actual);out.put("state",dry?"DRY_RUN":verified?action.equals("state")?"OBSERVED_STATE_READ":"TARGET_STATE_VERIFIED":failure==null?"READBACK_MISMATCH":failure);out.put("verificationScope","public_transport_automation_values_only");out.put("automationContentVerified",false);out.put("noAutomaticRetry",true);out.put("getterPasses",passes);
            if(!action.equals("state")){out.put("before",before);out.put("context",before.get("context"));out.put("target",path);out.put("apiCall",action.equals("resetOverrides")?"Transport.resetAutomationOverrides()":action.equals("writeMode")?"SettableEnumValue.set":"SettableBooleanValue.set");}
            if(!dry&&!verified)out.put("error",Map.of("code",failure==null?"READBACK_MISMATCH":failure,"message","Öffentlicher Automationswert oder Projektanker bestätigt die Änderung nicht.","solution","Frischen Zustand lesen; keine automatische Wiederholung oder Rückstellung."));return out;
        }
    }
}
