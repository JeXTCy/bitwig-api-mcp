package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.util.*;

/** Two init-time one-slot banks; source and destination retain independent owners. */
final class LauncherScopes {
    static final List<String> KEYS=List.of("launcherSource","launcherTarget");
    static final List<String> FIELDS=List.of("exists","sceneIndex","name","color","hasContent","isPlaying","isRecording","isPlaybackQueued","isRecordingQueued","isStopQueued");
    static void register(Graph g,ControllerHost host){
        for(String key:KEYS){
            CursorTrack t=host.createCursorTrack("jextcy-"+key,"MCP "+key,0,1,false);
            g.register(key+".track",t,0);g.register(key+".track.exists",t.exists(),0);g.register(key+".track.channelId",t.channelId(),0);g.register(key+".track.isPinned",t.isPinned(),0);
            g.register(key+".track.name",t.name(),0);g.register(key+".track.arm",t.arm(),0);
            ClipLauncherSlotBank bank=t.clipLauncherSlotBank();g.register(key+".bank",bank,0);g.register(key+".bank.itemCount",bank.itemCount(),0);g.register(key+".bank.scrollPosition",bank.scrollPosition(),0);
            ClipLauncherSlot slot=(ClipLauncherSlot)bank.getItemAt(0);g.register(key+".slot",slot,1);
        }
    }
    static String scope(JsonObject r){String key=Extension.str(r,"scope","");if(!KEYS.contains(key))throw new IllegalArgumentException("INVALID_LAUNCHER_SCOPE");return key;}
    static Map<String,Object> snapshot(Graph g,String key){
        if(!KEYS.contains(key))throw new IllegalArgumentException("INVALID_LAUNCHER_SCOPE");
        if(!Boolean.TRUE.equals(g.read(key+".track.exists","normalized")))throw new IllegalArgumentException("TRACK_NOT_FOUND");
        Map<String,Object> out=new LinkedHashMap<>();out.put("project",g.read("application.projectName","normalized"));out.put("trackId",g.read(key+".track.channelId","normalized"));out.put("trackPinned",g.read(key+".track.isPinned","normalized"));out.put("slotCount",g.read(key+".bank.itemCount","normalized"));out.put("offset",g.read(key+".bank.scrollPosition","normalized"));
        boolean empty=!Boolean.TRUE.equals(g.read(key+".slot.hasContent","normalized"));
        for(String field:FIELDS)out.put(field,empty&&field.equals("color")?null:g.read(key+".slot."+field,"normalized"));
        if(!Objects.equals(out.get("offset"),out.get("sceneIndex")))throw new IllegalArgumentException("STALE_TARGET");return out;
    }
    static boolean equalState(Map<String,Object> actual,JsonObject expected){for(var e:expected.entrySet())if(!actual.containsKey(e.getKey())||!Extension.equal(actual.get(e.getKey()),Extension.plain(e.getValue()),0))return false;return true;}
    static boolean identity(Map<String,Object> actual,JsonObject expected){for(String k:List.of("project","trackId","slotCount","offset","exists","sceneIndex"))if(!expected.has(k)||!Extension.equal(actual.get(k),Extension.plain(expected.get(k)),0))return false;return true;}
    static boolean active(Map<String,Object> state){return List.of("isPlaying","isRecording","isPlaybackQueued","isRecordingQueued","isStopQueued").stream().anyMatch(k->Boolean.TRUE.equals(state.get(k)));}
    static void preflight(Graph g,JsonObject r){
        if(!Extension.flag(r,"confirm"))throw new IllegalArgumentException("CONFIRM_REQUIRED");
        JsonObject source=r.getAsJsonObject("beforeSource"),target=r.getAsJsonObject("beforeTarget");
        for(JsonObject expected:List.of(source,target))for(String k:List.of("project","trackId","slotCount","offset","exists","sceneIndex","name","color","hasContent","isPlaying","isRecording","isPlaybackQueued","isRecordingQueued","isStopQueued"))if(!expected.has(k))throw new IllegalArgumentException("INVALID_PRECONDITIONS");
        Map<String,Object> a=snapshot(g,KEYS.get(0)),b=snapshot(g,KEYS.get(1));
        if(!Boolean.TRUE.equals(a.get("trackPinned"))||!Boolean.TRUE.equals(b.get("trackPinned")))throw new IllegalArgumentException("LAUNCHER_TRACK_NOT_PINNED");
        if(!identity(a,source)||!identity(b,target))throw new IllegalArgumentException("STALE_TARGET");
        if(!equalState(a,source)||!equalState(b,target))throw new IllegalArgumentException("CONCURRENT_CHANGE");
        if(!Boolean.TRUE.equals(a.get("exists"))||!Boolean.TRUE.equals(b.get("exists")))throw new IllegalArgumentException("CLIP_NOT_FOUND");
        if(a.get("trackId").equals(b.get("trackId"))&&a.get("sceneIndex").equals(b.get("sceneIndex")))throw new IllegalArgumentException("SAME_CLIP_TARGET");
        if(!Boolean.TRUE.equals(a.get("hasContent")))throw new IllegalArgumentException("CLIP_NOT_FOUND");
        if(Boolean.TRUE.equals(b.get("hasContent")))throw new IllegalArgumentException("CLIP_OVERWRITE_FORBIDDEN");
        if(active(a)||active(b))throw new IllegalArgumentException("CLIP_ACTIVE");
    }
    static Map<String,Object> dispatch(Graph g,JsonObject r){
        return dispatch(g,r,color->{});
    }
    static Map<String,Object> dispatch(Graph g,JsonObject r,java.util.function.Consumer<com.bitwig.extension.api.Color> capture){
        String action=Extension.str(r,"action","");if(!Set.of("copy","move").contains(action))throw new IllegalArgumentException("INVALID_VALUE");preflight(g,r);
        if(Extension.flag(r,"dryRun"))return Map.of("success",true,"verified",false,"executed",false,"state","DRY_RUN");
        ClipLauncherSlot source=(ClipLauncherSlot)g.nodes.get("launcherSource.slot"),target=(ClipLauncherSlot)g.nodes.get("launcherTarget.slot");
        capture.accept(((ColorValue)g.nodes.get("launcherSource.slot.color")).get());
        try{if(action.equals("copy"))target.replaceInsertionPoint().copySlotsOrScenes(source);else {g.trackNoteBindingInvalidated=true;target.replaceInsertionPoint().moveSlotsOrScenes(source);}return Map.of("executed",true,"verified",false,"state","COMMAND_EXECUTED");}
        catch(RuntimeException e){Map<String,Object> out=new LinkedHashMap<>();out.put("success",false);out.put("verified",false);out.put("executed",null);out.put("executionUnknown",true);out.put("state","EXECUTION_UNKNOWN");out.put("error",Map.of("code","EXECUTION_UNKNOWN","message","Native Slot-Mutation warf eine Exception; aktuellen Quell-/Zielzustand lesen, nicht wiederholen."));return out;}
    }
    static void preserveColor(Graph g,com.bitwig.extension.api.Color source){
        SettableColorValue target=(SettableColorValue)g.nodes.get("launcherTarget.slot.color");
        target.set(source);
    }
    static boolean copied(Graph g,JsonObject r,long sourceRevision,long targetRevision){
        return copied(g,r,sourceRevision,targetRevision,true);
    }
    static boolean copied(Graph g,JsonObject r,long sourceRevision,long targetRevision,boolean colorRequired){
        try{
            Map<String,Object> source=snapshot(g,"launcherSource"),target=snapshot(g,"launcherTarget");JsonObject beforeSource=r.getAsJsonObject("beforeSource"),beforeTarget=r.getAsJsonObject("beforeTarget");
            if(!identity(source,beforeSource)||!identity(target,beforeTarget)||active(source)||active(target)||!Boolean.TRUE.equals(target.get("hasContent"))||g.revisions.getOrDefault("launcherTarget.slot.hasContent",0L)<=targetRevision)return false;
            for(String k:colorRequired?List.of("name","color"):List.of("name"))if(!Extension.equal(target.get(k),Extension.plain(beforeSource.get(k)),1e-6))return false;
            return Extension.str(r,"action","").equals("copy")?equalState(source,beforeSource):Boolean.FALSE.equals(source.get("hasContent"))&&g.revisions.getOrDefault("launcherSource.slot.hasContent",0L)>sourceRevision;
        }catch(IllegalArgumentException e){return false;}
    }
}
