package de.jextcy.bitwigmcp;

import com.google.gson.JsonObject;
import java.util.*;

/** Existing protocol readers use confirmed track-property frames, never a second
 * unguarded trackInfo/window getter pass. No paging, factories or writes. */
final class LegacyTrackWindow {
    final Graph graph;final JsonObject request;final String op,scope;
    final TrackBankWindow.Operation window;Object data;String lastFrame;long lastTick;
    int contextReads,contextReturns,contextPasses;boolean contextReadUnknown;
    LegacyTrackWindow(Graph graph,JsonObject request,long tick,String build,String instance){
        this.graph=graph;this.request=request.deepCopy();op=Extension.str(request,"op","");scope=op.equals("tracks")?"tracks":Extension.str(request,"scope","");lastTick=tick;
        JsonObject internal=new JsonObject();internal.addProperty("action","state");internal.addProperty("scope",scope);internal.addProperty("profile","track");internal.addProperty("includeItems",true);internal.addProperty("rowFreshness",Extension.str(request,"rowFreshness","stableGetters"));
        window=new TrackBankWindow.Operation(graph,internal,tick,build,instance);
        if(window.failure==null)try{guard(window.before);}catch(Exception error){fail(error);}
    }
    void guard(TrackBankWindow.Sample sample){
        TrackBankWindow.need(op.equals("tracks")||op.equals("trackWindow")&&Set.of("trackRoots","trackChildren").contains(scope),"INVALID_TRACK_SCOPE");
        if(op.equals("tracks"))return;
        TrackBankWindow.need(Extension.str(request,"project","").equals(sample.scopeValues().get("application.projectName")),"STALE_TARGET");
        if(scope.equals("trackChildren"))TrackBankWindow.need(Extension.str(request,"parentTrackId","").equals(sample.scopeValues().get("cursorTrack.channelId")),"STALE_TARGET");
        for(String key:List.of("expectedCount","expectedOffset"))if(request.has(key))TrackBankWindow.need(window.integer(request,key)==(key.equals("expectedCount")?sample.count():sample.offset()),"SNAPSHOT_INCOMPLETE");
    }
    String context(String path){
        // These are local binding-context helper reads, not counted as new
        // public API entry/return events in nativeCallEvidence.
        contextReads++;try{String value=graph.context(path);contextReturns++;return value;}catch(Exception error){contextReadUnknown=true;throw error;}
    }
    Object render(TrackBankWindow.Sample sample){
        List<Object> items=new ArrayList<>();
        for(Map<String,Object> values:sample.items()){
            Map<String,Object> item=new LinkedHashMap<>(values);String path=scope+"."+values.get("windowIndex");
            // Existing main-list index is public Track.position; hierarchy index
            // is the absolute bank index. Keep both explicit for later paging.
            item.put("index",op.equals("tracks")?values.get("position"):values.get("bankIndex"));item.put("handle",path);item.put("context",context(path));
            if(op.equals("tracks"))item.put("isMaster",false);else item.put("parentTrackId",scope.equals("trackChildren")?sample.scopeValues().get("cursorTrack.channelId"):null);
            items.add(Collections.unmodifiableMap(item));
        }
        if(op.equals("tracks"))return List.copyOf(items);
        Map<String,Object> result=new LinkedHashMap<>();result.put("items",items);result.put("count",sample.count());result.put("offset",sample.offset());result.put("parentTrackId",scope.equals("trackChildren")?sample.scopeValues().get("cursorTrack.channelId"):null);result.put("project",sample.scopeValues().get("application.projectName"));return result;
    }
    boolean advance(long tick){
        if(window.done)return true;if(tick<=window.startTick||tick<=lastTick)return false;lastTick=tick;
        try{
            window.actual=window.sample(tick,true);guard(window.actual);TrackBankWindow.need(window.before.anchor().equals(window.actual.anchor()),"STALE_TARGET");
            Object observed=render(window.actual);
            TrackBankWindow.Sample after=window.sample(tick,true);guard(after);TrackBankWindow.need(window.actual.context().equals(after.context()),"STALE_TARGET");
            String frame=graph.json.toJson(List.of(window.actual.frame(),observed));if(!frame.equals(lastFrame)){window.passes=0;contextPasses=0;window.samples.clear();}lastFrame=frame;data=observed;window.passes++;contextPasses++;window.samples.add(window.actual);
            if(window.passes>=2)window.done=window.verified=true;return window.done;
        }catch(Exception error){fail(error);return true;}
    }
    void fail(Exception error){window.fail(error);String code=error.getMessage();if(Set.of("SNAPSHOT_INCOMPLETE","INVALID_TRACK_SCOPE").contains(code==null?"":code))window.failure=code;if(contextReadUnknown)window.failure="GUARD_READ_UNKNOWN";window.verified=false;window.done=true;contextPasses=0;data=null;}
    Map<String,Object> result(){
        Map<String,Object> out=new LinkedHashMap<>(window.result());out.put("legacyOperation",op);out.put("legacyFieldsPreserved",window.verified);out.put("bindingContextReadEvidence",Map.of("helper","Graph.context(existing binding)","entered",contextReads,"returned",contextReturns,"executionUnknown",contextReadUnknown,"stableLaterPasses",contextPasses,"nativeApiCallCoverage",false));
        if(contextReadUnknown)out.put("guardExecutionUnknown",true);
        if(window.verified){if(op.equals("trackWindow")){Map<String,Object> result=new LinkedHashMap<>((Map<String,Object>)data);result.put("readAt",System.currentTimeMillis());out.put("data",result);}else out.put("data",data);}else out.put("data",null);
        out.put("verificationScope","two_later_fresh_track_property_frames_and_stable_existing_binding_contexts_only");return out;
    }
}
