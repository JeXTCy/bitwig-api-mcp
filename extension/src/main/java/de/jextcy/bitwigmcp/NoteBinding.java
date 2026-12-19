package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.util.*;

/** Navigation intentionally changes the clip context; target guards remain fixed. */
final class NoteBinding {
    final Graph graph;final JsonObject request;final PinnableCursorClip clip;final Clip selection;final ClipLauncherSlot slot;final String path,trackId;final int scene;
    int stage;boolean executed,unknown,verified;String failure;long pinRevision;boolean pinChanged,selectionClipRequested;
    final NoteBindingNavigation navigation;final SettableBooleanValue pin;
    final NoteOwnerScope.Selection ownerSelection;int matchingClipFrames;String verifiedClipFrame;
    NoteBinding(Graph graph,JsonObject request,PinnableCursorClip clip){
        this(graph,request,clip,null);
    }
    NoteBinding(Graph graph,JsonObject request,PinnableCursorClip clip,Clip selection){
        this.graph=graph;this.request=request;this.clip=clip;this.selection=selection;path=Extension.str(request,"path","");trackId=Extension.str(request,"trackId","");scene=request.has("sceneIndex")?request.get("sceneIndex").getAsInt():-1;
        if(!path.matches("cursorTrack\\.clips\\.(?:[0-9]|1[0-5])")||trackId.isBlank()||scene<0||!request.has("preconditions"))throw new IllegalArgumentException("INVALID_TARGET");
        slot=(ClipLauncherSlot)graph.nodes.get(path);navigation=new NoteBindingNavigation(graph,request,path);pin=(SettableBooleanValue)graph.nodes.get("clip.isPinned");ownerSelection=NoteOwnerScope.selection(graph,clip,trackId);
        try{navigation.check(this::guard);}catch(RuntimeException e){if(NoteBindingNavigation.localFailure(e))throw e;unknown=true;}
    }
    void guard(){
        if(ownerSelection!=null)ownerSelection.guard();
        Extension.checkPreconditions(graph,request.getAsJsonArray("preconditions"));ClipSlotBindingGuard.check(graph,request,path,scene,slot);
        if(pin==null||graph.nodes.get("clip.isPinned")!=pin||clip.isPinned()!=pin)throw new IllegalArgumentException("STALE_TARGET");
        if(!Objects.equals(graph.read("application.projectName","normalized"),Extension.str(request,"project",""))||!Objects.equals(graph.read("cursorTrack.channelId","normalized"),trackId)||((Number)graph.read(path+".sceneIndex","normalized")).intValue()!=scene||!Boolean.TRUE.equals(graph.read(path+".exists","normalized"))||!Boolean.TRUE.equals(graph.read(path+".hasContent","normalized")))throw new IllegalArgumentException("STALE_TARGET");
    }
    boolean identity(){
        try{return clip.exists().get()&&Objects.equals(graph.read("clip.track.channelId","normalized"),trackId)&&((Number)graph.read("clip.clipLauncherSlot.sceneIndex","normalized")).intValue()==scene&&Boolean.TRUE.equals(graph.read(path+".isSelected","normalized"));}
        catch(IllegalArgumentException e){if(!NoteBindingNavigation.localFailure(e))throw e;return false;}
    }
    void unpinnedGuard(){guard();if(Boolean.TRUE.equals(graph.read("clip.isPinned","normalized")))throw new IllegalArgumentException("CONCURRENT_CHANGE");}
    boolean selectionReady(){
        if(selection==null||selectionClipRequested)return false;
        try{return Boolean.TRUE.equals(graph.read("launcherSelection.exists","normalized"))&&Boolean.TRUE.equals(graph.read("launcherSelection.slot.exists","normalized"))&&Objects.equals(graph.read("launcherSelection.track.channelId","normalized"),trackId)&&((Number)graph.read("launcherSelection.slot.sceneIndex","normalized")).intValue()==scene&&Boolean.TRUE.equals(graph.read(path+".isSelected","normalized"));}
        catch(IllegalArgumentException e){if(!NoteBindingNavigation.localFailure(e))throw e;return false;}
    }
    boolean advance(){
        if(failure!=null||unknown||verified)return true;
        try{
            navigation.check(this::guard);
            if(stage==0){stage=1;if(Boolean.TRUE.equals(graph.read("clip.isPinned","normalized")))navigation.call(this::guard,"clip.isPinned","SettableBooleanValue.set(false)",()->pin.set(false));return false;}
            if(stage==1){if(Boolean.TRUE.equals(graph.read("clip.isPinned","normalized")))return false;if(ownerSelection!=null&&!ownerSelection.ready&&!ownerSelection.advance(navigation,this::unpinnedGuard))return false;stage=2;navigation.call(this::unpinnedGuard,path,"ClipLauncherSlot.select()",slot::select);navigation.call(this::unpinnedGuard,path,"ClipLauncherSlot.showInEditor()",slot::showInEditor);return false;}
            if(stage==2){if(Boolean.TRUE.equals(graph.read("clip.isPinned","normalized"))){failure="CONCURRENT_CHANGE";return true;}if(!identity()){if(selectionReady()){selectionClipRequested=true;navigation.call(()->{unpinnedGuard();if(!selectionReadyForAdoption())throw new IllegalArgumentException("STALE_TARGET");},"clip","CursorClip.selectClip(Clip)",()->clip.selectClip(selection));}return false;}stage=3;pinRevision=graph.revisions.getOrDefault("clip.isPinned",0L);pinChanged=true;navigation.call(()->{unpinnedGuard();if(!identity())throw new IllegalArgumentException("STALE_TARGET");},"clip.isPinned","SettableBooleanValue.set(true)",()->pin.set(true));return false;}
            verified=identity()&&Boolean.TRUE.equals(graph.read("clip.isPinned","normalized"))&&(!pinChanged||graph.revisions.getOrDefault("clip.isPinned",0L)>pinRevision);
            if(verified&&ownerSelection!=null){NoteOwnerScope.bound(graph,clip);String frame=graph.context("clip");if(verifiedClipFrame==null){verifiedClipFrame=frame;matchingClipFrames=1;verified=false;}else{if(!verifiedClipFrame.equals(frame))throw new IllegalArgumentException("STALE_TARGET");verified=++matchingClipFrames>=2;}}
            if(verified)graph.trackNoteBindingInvalidated=false;return verified;
        }catch(RuntimeException e){if(navigation.mutation.executed()!=null&&NoteBindingNavigation.localFailure(e))failure=e.getMessage().split(":")[0];else{unknown=true;if(navigation.mutation.executed()!=null)navigation.guardUnknown=true;}return true;}
    }
    boolean selectionReadyForAdoption(){boolean requested=selectionClipRequested;selectionClipRequested=false;try{return selectionReady();}finally{selectionClipRequested=requested;}}
    Map<String,Object> result(){
        boolean ok=false;String finalContext=null;if(verified&&!unknown&&failure==null)try{navigation.check(this::guard);ok=identity()&&Boolean.TRUE.equals(graph.read("clip.isPinned","normalized"));if(ok&&ownerSelection!=null)NoteOwnerScope.bound(graph,clip);if(ok)finalContext=graph.context("clip");if(ok&&ownerSelection!=null)ok=matchingClipFrames>=2&&Objects.equals(verifiedClipFrame,finalContext);navigation.check(this::guard);}catch(RuntimeException e){ok=false;if(NoteBindingNavigation.localFailure(e))failure=e.getMessage().split(":")[0];else{unknown=true;navigation.guardUnknown=true;}}executed=navigation.executed();
        Map<String,Object> out=new LinkedHashMap<>();out.put("success",ok);out.put("verified",ok);out.put("executed",unknown?null:executed);out.put("state",unknown?"EXECUTION_UNKNOWN":ok?"TARGET_STATE_VERIFIED":failure==null?"READBACK_MISMATCH":failure);out.put("slot",path);out.put("trackId",trackId);out.put("sceneIndex",scene);out.put("navigationOnly",true);out.put("bindingStage",stage);out.put("selectionClipRequested",selectionClipRequested);out.put("apiCall","ClipLauncherSlot.select/showInEditor; PinnableCursorClip.isPinned.set"+(selectionClipRequested?"; CursorClip.selectClip":""));
        if(ownerSelection!=null){out.put("parentBinding",ownerSelection.evidence());out.put("matchingClipFrames",matchingClipFrames);out.put("apiCall",out.get("apiCall")+"; separately instrumented independent parent selection when needed");}
        if(ok)out.put("context",finalContext);else out.put("error",Map.of("code",unknown?"EXECUTION_UNKNOWN":failure==null?"READBACK_MISMATCH":failure,"message","Explizite Note-Cursor-Bindung nicht vollständig bestätigt; aktuellen Zustand lesen. Keine Clip-/Notenmutation wurde wiederholt."));if(unknown)out.put("executionUnknown",true);return navigation.receipt(out);
    }
}
