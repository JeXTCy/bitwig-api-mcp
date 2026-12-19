package de.jextcy.bitwigmcp;
import com.google.gson.*;import java.util.*;

/** One binding owns fixed receivers and one receipt across all asynchronous steps. */
final class NoteBindingNavigation {
    final Graph graph;final JsonObject request;final CommandEvidence.Frame mutation;
    final Map<String,Object> receivers=new LinkedHashMap<>();
    final Map<String,Long> fences=new LinkedHashMap<>();
    final Map<String,TrackBankWindow.Observed> observations=new LinkedHashMap<>();
    boolean guardUnknown;
    NoteBindingNavigation(Graph graph,JsonObject request,String slot){
        this.graph=graph;this.request=request;mutation=graph.evidence==null?new CommandEvidence.Frame(request):graph.evidence;
        for(String path:List.of("application.projectName","project.getRootTrackGroup.channelId","cursorTrack.channelId","cursorTrack.clipLauncherSlotBank","cursorTrack.clipLauncherSlotBank.scrollPosition","cursorTrack.clipLauncherSlotBank.itemCount",slot,slot+".exists",slot+".hasContent",slot+".sceneIndex",slot+".name")){
            receivers.put(path,graph.nodes.get(path));
        }
        var bank=graph.launcherWindows==null?null:graph.launcherWindows.banks.get("cursorTrack.clipLauncherSlotBank");
        if(bank!=null){for(var o:bank.ownerValues.values())observations.put(o.path,o);for(var o:bank.metadata.values())observations.put(o.path,o);for(var row:bank.items)if(row.path().equals(slot))for(String key:List.of("sceneIndex","exists","hasContent")){var o=row.values().get(key);observations.put(o.path,o);}}
        for(String path:List.of("cursorTrack.channelId","cursorTrack.clipLauncherSlotBank.scrollPosition","cursorTrack.clipLauncherSlotBank.itemCount",slot+".sceneIndex"))fences.put(path,observations.containsKey(path)?observations.get(path).changeEpoch:graph.revisions.getOrDefault(path,0L));
        for(var o:observations.values())fences.put(o.path,o.changeEpoch);
        for(String path:List.of("clip","launcherSelection"))if(graph.nodes.containsKey(path))receivers.put(path,graph.nodes.get(path));
    }
    void guardReceivers(){
        for(var e:receivers.entrySet())if(e.getValue()!=graph.nodes.get(e.getKey()))throw new IllegalArgumentException("STALE_TARGET");
        for(var e:fences.entrySet()){var o=observations.get(e.getKey());if(o!=null&&(o.epoch<1||graph.nodes.get(o.path)!=o.ref||o.changeEpoch!=e.getValue().longValue())||o==null&&e.getValue().longValue()!=graph.revisions.getOrDefault(e.getKey(),0L))throw new IllegalArgumentException("STALE_TARGET");}
    }
    static boolean localFailure(RuntimeException error){
        if(!(error instanceof IllegalArgumentException)||error.getStackTrace().length==0)return false;
        String source=error.getStackTrace()[0].getClassName(),code=error.getMessage()==null?"":error.getMessage().split(":",2)[0];
        return Set.of(Graph.class.getName(),Extension.class.getName(),ClipSlotBindingGuard.class.getName(),NoteBinding.class.getName(),SelectionNoteBinding.class.getName(),NoteBindingNavigation.class.getName(),NoteOwnerScope.class.getName(),NoteOwnerScope.Binding.class.getName(),NoteOwnerScope.Selection.class.getName()).contains(source)&&Set.of("INVALID_PRECONDITIONS","INVALID_TARGET","STALE_TARGET","CONCURRENT_CHANGE","OBSERVATION_NOT_READY","HANDLE_NOT_FOUND","TARGET_NOT_FOUND","READBACK_UNAVAILABLE").contains(code);
    }
    void check(Runnable guard){try{guardReceivers();guard.run();guardReceivers();ClipSlotBindingGuard.root(graph,request);}catch(RuntimeException error){if(!localFailure(error))guardUnknown=true;throw error;}}
    void call(Runnable guard,String target,String api,Runnable action){check(guard);CommandEvidence.dispatch(mutation,target,api,action);}
    boolean executed(){return mutation.returned>0;}
    @SuppressWarnings("unchecked") Map<String,Object> receipt(Map<String,Object> result){
        result.put("guardExecutionUnknown",guardUnknown);result.put("guardEvidenceScope","fixed_receivers_and_existing_init_callback_value_change_epochs; root_revision_and_missing_observer_revision_fences; helper_getters_not_individually_instrumented");
        result.put("noAutomaticRetry",mutation.entered>0||guardUnknown);return (Map<String,Object>)CommandEvidence.withReceipt(mutation,result);
    }
}
