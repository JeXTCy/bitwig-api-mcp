package de.jextcy.bitwigmcp;
import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.util.*;

/** Register the actual public selection-cursor values during init, never on demand. */
final class ClipPlayRangeBindings {
    static final int VERSION=1;
    static final Set<String> VALUES=Set.of("getPlayStart","getPlayStop","getLoopStart","getLoopLength","isLoopEnabled");
    static void install(Graph graph,Clip selection){
        graph.register("launcherSelection.getPlayStart",selection.getPlayStart(),0);
        graph.register("launcherSelection.getPlayStop",selection.getPlayStop(),0);
        graph.register("launcherSelection.getLoopStart",selection.getLoopStart(),0);
        graph.register("launcherSelection.getLoopLength",selection.getLoopLength(),0);
        graph.register("launcherSelection.isLoopEnabled",selection.isLoopEnabled(),0);
    }
    static final class Guard {
        final Graph graph;final NoteCursorScope scope;final long pinRevision;
        Guard(Graph graph,JsonObject request,PinnableCursorClip track,Clip selection){
            this.graph=graph;scope=NoteCursorScope.resolve(graph,request,track,selection,true);
            pinRevision=graph.revisions.getOrDefault(scope.path()+".isPinned",0L);
            if(!current())throw new IllegalArgumentException("STALE_TARGET");
        }
        boolean current(){return scope.current(graph)&&(!scope.cursor().equals("track")||pinRevision==graph.revisions.getOrDefault(scope.path()+".isPinned",0L));}
    }
    static Guard forSet(Graph graph,JsonObject request,String path,PinnableCursorClip track,Clip selection){
        if(!request.has("clipPlaybackGuard"))return null;
        if(!request.get("clipPlaybackGuard").isJsonObject())throw new IllegalArgumentException("INVALID_ARGUMENTS");
        Guard guard=new Guard(graph,request.getAsJsonObject("clipPlaybackGuard"),track,selection);
        if(!VALUES.stream().anyMatch(field->path.equals(guard.scope.path()+"."+field)))throw new IllegalArgumentException("INVALID_TARGET");
        if(!request.has("context")||!guard.scope.context().equals(Extension.str(request,"context","")))throw new IllegalArgumentException("STALE_TARGET");
        return guard;
    }
    static Map<String,Object> binding(Graph graph,JsonObject request,PinnableCursorClip track,Clip selection){
        Guard guard=new Guard(graph,request,track,selection);
        return Map.of("success",true,"verified",true,"executed",false,"executionUnknown",false,"context",guard.scope.context(),"bindingRoot",guard.scope.path(),"bindingGuardVersion",VERSION,"absoluteTimelineIdentityVerified",false);
    }
}
