package de.jextcy.bitwigmcp;
import com.bitwig.extension.controller.api.*;import com.google.gson.*;import java.util.*;
/** Public UI selection clip; no pin exists in its contract. All target facts are guarded. */
final class SelectionNoteBinding {
    /**
     * Generic inspect of a Clip root reads {@code <root>.clipLauncherSlot.*} and, under an inspect
     * receipt, accepts only registered and observed receivers. The selection slot was registered only
     * as {@code launcherSelection.slot.*}, so inspect("launcherSelection") failed with
     * OBSERVATION_NOT_READY after every successful selection binding (native 2026-12-20).
     * Bind the same public receivers at init under the path the inspect walk uses.
     */
    static void installInspectAliases(Graph graph,Clip selection){
        ClipLauncherSlot slot=selection.clipLauncherSlot();
        graph.register("launcherSelection.clipLauncherSlot",slot,0);
        graph.register("launcherSelection.clipLauncherSlot.exists",slot.exists(),0);
        graph.register("launcherSelection.clipLauncherSlot.sceneIndex",slot.sceneIndex(),0);
        graph.register("launcherSelection.clipLauncherSlot.name",slot.name(),0);
    }
    final Graph graph;final JsonObject request;final Clip clip;final ClipLauncherSlot slot;final String path,owner;final int scene;
    boolean sent,unknown,verified;String failure;final NoteBindingNavigation navigation;
    SelectionNoteBinding(Graph graph,JsonObject request,Clip clip){this.graph=graph;this.request=request;this.clip=clip;path=Extension.str(request,"path","");owner=Extension.str(request,"trackId","");scene=request.has("sceneIndex")?request.get("sceneIndex").getAsInt():-1;if(!path.matches("cursorTrack\\.clips\\.(?:[0-9]|1[0-5])")||owner.isBlank()||scene<0||!request.has("preconditions"))throw new IllegalArgumentException("INVALID_TARGET");slot=(ClipLauncherSlot)graph.nodes.get(path);navigation=new NoteBindingNavigation(graph,request,path);try{navigation.check(this::guard);}catch(RuntimeException e){if(NoteBindingNavigation.localFailure(e))throw e;unknown=true;}}
    void guard(){Extension.checkPreconditions(graph,request.getAsJsonArray("preconditions"));ClipSlotBindingGuard.check(graph,request,path,scene,slot);if(!Objects.equals(graph.read("application.projectName","normalized"),Extension.str(request,"project",""))||!Objects.equals(graph.read("cursorTrack.channelId","normalized"),owner)||((Number)graph.read(path+".sceneIndex","normalized")).intValue()!=scene||!Boolean.TRUE.equals(graph.read(path+".exists","normalized"))||!Boolean.TRUE.equals(graph.read(path+".hasContent","normalized")))throw new IllegalArgumentException("STALE_TARGET");}
    boolean identity(){try{return Boolean.TRUE.equals(graph.read("launcherSelection.exists","normalized"))&&Boolean.TRUE.equals(graph.read("launcherSelection.slot.exists","normalized"))&&Objects.equals(graph.read("launcherSelection.track.channelId","normalized"),owner)&&((Number)graph.read("launcherSelection.slot.sceneIndex","normalized")).intValue()==scene&&Boolean.TRUE.equals(graph.read(path+".isSelected","normalized"));}catch(IllegalArgumentException e){if(!NoteBindingNavigation.localFailure(e))throw e;return false;}}
    boolean advance(){if(unknown||failure!=null||verified)return true;try{navigation.check(this::guard);if(!sent){sent=true;navigation.call(this::guard,path,"ClipLauncherSlot.select()",slot::select);navigation.call(this::guard,path,"ClipLauncherSlot.showInEditor()",slot::showInEditor);return false;}verified=identity();return verified;}catch(RuntimeException e){if(navigation.mutation.executed()!=null&&NoteBindingNavigation.localFailure(e))failure=e.getMessage().split(":")[0];else{unknown=true;if(navigation.mutation.executed()!=null)navigation.guardUnknown=true;}return true;}}
    Map<String,Object> result(){boolean ok=false;if(verified&&!unknown&&failure==null)try{navigation.check(this::guard);ok=identity();}catch(RuntimeException e){if(NoteBindingNavigation.localFailure(e))failure=e.getMessage().split(":")[0];else{unknown=true;navigation.guardUnknown=true;}}Map<String,Object> out=new LinkedHashMap<>();out.put("success",ok);out.put("verified",ok);out.put("executed",unknown?null:navigation.executed());out.put("state",unknown?"EXECUTION_UNKNOWN":ok?"TARGET_STATE_VERIFIED":failure==null?"READBACK_MISMATCH":failure);out.put("cursor","selection");out.put("bindingRoot","launcherSelection");out.put("pinSupported",false);out.put("trackId",owner);out.put("sceneIndex",scene);out.put("slot",path);out.put("navigationOnly",true);out.put("apiCall","ClipLauncherSlot.select/showInEditor; public ControllerHost launcher cursor identity read");if(ok)out.put("context",graph.context("launcherSelection"));else out.put("error",Map.of("code",unknown?"EXECUTION_UNKNOWN":failure==null?"READBACK_MISMATCH":failure,"message","Auswahl-Cursor stimmt nicht mit explizitem Track/Slot überein; kein Noten-Write ausgeführt."));if(unknown)out.put("executionUnknown",true);return navigation.receipt(out);}
}
