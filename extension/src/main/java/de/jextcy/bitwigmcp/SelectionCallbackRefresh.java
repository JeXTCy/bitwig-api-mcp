package de.jextcy.bitwigmcp;
import java.util.*;

/** Bounded registrations of real public callbacks; never a getter or cached-flag reconstruction. */
final class SelectionCallbackRefresh {
    static final int MAX_PAIRS=32;
    private static final Set<String> SAFE_CAUSE_TYPES=Set.of("IllegalArgumentException","IllegalStateException","NullPointerException","UnsupportedOperationException","SecurityException","PublicApiException");
    enum UncertaintyStage { NONE, EDITOR_OBSERVER_REGISTRATION, MIXER_OBSERVER_REGISTRATION }
    final SelectionScopes selections;final Map<String,Ticket> current=new LinkedHashMap<>();int registrations;boolean uncertainUntilReload;
    private UncertaintyStage uncertaintyStage=UncertaintyStage.NONE;
    private String uncertaintyCauseType;
    SelectionCallbackRefresh(SelectionScopes selections){this.selections=selections;}
    void markUncertain(UncertaintyStage stage,Throwable cause){if(!uncertainUntilReload){uncertaintyStage=stage;String type=ApiFailurePolicy.type(cause);uncertaintyCauseType=SAFE_CAUSE_TYPES.contains(type)?type:"PublicApiException";}uncertainUntilReload=true;}
    String uncertaintyCauseType(){return uncertaintyCauseType;}
    Map<String,Object> uncertaintyEvidence(){Map<String,Object> out=new LinkedHashMap<>();out.put("active",uncertainUntilReload);out.put("stage",uncertaintyStage.name());if(uncertaintyCauseType!=null)out.put("causeType",uncertaintyCauseType);return Map.copyOf(out);}
    static void attachReceiptCauseType(Map<String,Object> result,String causeType,boolean guardReadUnknown){
        if(!guardReadUnknown||!SAFE_CAUSE_TYPES.contains(causeType)||!(result.get("error") instanceof Map<?,?> current))return;
        Map<String,Object> error=new LinkedHashMap<>();for(var entry:current.entrySet())if(entry.getKey() instanceof String key)error.put(key,entry.getValue());error.put("causeType",causeType);result.put("error",Map.copyOf(error));
    }
    final class Ticket {
        final Graph graph;final String path,owner;final SelectionScopes.Binding binding;final SelectionScopes.Observation observation;
        final Map<String,TrackBankWindow.Stamp> fences=new LinkedHashMap<>();final Map<String,Object> receivers=new LinkedHashMap<>();
        final long generation,invalidated,ownerEpoch,scopeEpoch;boolean editorReturned,mixerReturned;long editorCallbacks,mixerCallbacks,editorRevision,mixerRevision;Boolean editor,mixer;
        Ticket(Graph graph,TrackBankWindow.Operation window,String path,String owner,SelectionScopes.Observation observation){
            this.graph=graph;this.path=path;this.owner=owner;this.observation=observation;binding=selections.bindings.get(path);generation=++registrations;invalidated=observation.invalidationRevision;ownerEpoch=observation.ownerEpoch;scopeEpoch=selections.invalidationScopeEpoch;
            for(var o:selections.fences.values()){fences.put(o.path,window.read(o,false));receivers.put(o.path,o.ref);}
            for(String p:List.of("application","project",ProjectIdentity.ROOT,"tracks","transport"))receivers.put(p,graph.nodes.get(p));
        }
        boolean scopeCurrent(){
            if(current.get(path)!=this||uncertainUntilReload||observation.invalidationRevision!=invalidated||observation.ownerEpoch!=ownerEpoch||selections.invalidationScopeEpoch!=scopeEpoch||!owner.equals(observation.ownerId)||selections.observations.get(path)!=observation||selections.bindings.get(path)!=binding||graph.nodes.get(path)!=binding.channel()||graph.nodes.get(path+".channelId")!=binding.id()||graph.nodes.get(path+".exists")!=binding.exists())return false;
            for(var e:receivers.entrySet())if(graph.nodes.get(e.getKey())!=e.getValue())return false;
            for(var e:fences.entrySet()){var o=selections.fences.get(e.getKey());if(o==null||o.ref!=receivers.get(e.getKey())||o.epoch!=e.getValue().epoch()||graph.revisions.getOrDefault(e.getKey(),0L)!=e.getValue().revision())return false;}
            return true;
        }
        void callback(String mode,boolean value){
            if(!scopeCurrent())return;
            observation.update(owner,mode,value);selections.changed.add(path);
            if(mode.equals("editor")){editor=value;editorCallbacks++;editorRevision=observation.editorRevision;}else{mixer=value;mixerCallbacks++;mixerRevision=observation.mixerRevision;}
        }
        boolean ready(){return scopeCurrent()&&editorReturned&&mixerReturned&&editorCallbacks>0&&mixerCallbacks>0&&editorRevision==observation.editorRevision&&mixerRevision==observation.mixerRevision&&Objects.equals(editor,observation.editor)&&Objects.equals(mixer,observation.mixer)&&observation.ready(owner);}
        Map<String,Object> proof(){Map<String,Object> out=new LinkedHashMap<>();out.put("source","PUBLIC_SELECTION_CALLBACK_REBIND");out.put("generation",generation);out.put("ownerId",owner);out.put("invalidationRevision",invalidated);out.put("scopeEpoch",scopeEpoch);out.put("editorRegistrationReturned",editorReturned);out.put("mixerRegistrationReturned",mixerReturned);out.put("editorCallbacks",editorCallbacks);out.put("mixerCallbacks",mixerCallbacks);out.put("editorRevision",editorRevision);out.put("mixerRevision",mixerRevision);out.put("ready",ready());return out;}
    }
    void validate(TrackBankWindow.Operation window,Ticket ticket){
        TrackBankWindow.need(ticket.scopeCurrent(),"STALE_TARGET");var sample=window.sample(window.lastTick,true);TrackBankWindow.need(window.before.anchor().equals(sample.anchor()),"STALE_TARGET");
        window.edge(ticket.path+".channelId","Channel.channelId()",ticket.binding.channel()::channelId,ticket.binding.id());window.edge(ticket.path+".exists","ObjectProxy.exists()",ticket.binding.channel()::exists,ticket.binding.exists());
        TrackBankWindow.need(ticket.owner.equals(window.getter(ticket.path+".channelId","StringValue.get()",ticket.binding.id()::get))&&window.getter(ticket.path+".exists","BooleanValue.get()",ticket.binding.exists()::get),"STALE_TARGET");
        for(var o:selections.fences.values())TrackBankWindow.need(window.read(o,false).equals(ticket.fences.get(o.path)),"STALE_TARGET");TrackBankWindow.need(ticket.scopeCurrent(),"STALE_TARGET");
    }
    Ticket obtain(Graph graph,TrackBankWindow.Operation window,String path,String owner,SelectionScopes.Observation observation){
        TrackBankWindow.need(!uncertainUntilReload,"SELECTION_CALLBACK_REFRESH_UNCERTAIN");var old=current.get(path);if(old!=null&&old.scopeCurrent())return old;
        TrackBankWindow.need(registrations<MAX_PAIRS,"SELECTION_CALLBACK_REFRESH_LIMIT");TrackBankWindow.need(observation.ownerEpoch>0&&owner.equals(observation.ownerId)&&selections.bindings.containsKey(path),"SELECTION_BINDING_UNAVAILABLE");
        Ticket ticket=new Ticket(graph,window,path,owner,observation);current.put(path,ticket);validate(window,ticket);
        try{window.getter(path,"Channel.addIsSelectedInEditorObserver(BooleanValueChangedCallback)",()->{ticket.binding.channel().addIsSelectedInEditorObserver(value->ticket.callback("editor",value));return true;});ticket.editorReturned=true;}
        catch(RuntimeException error){markUncertain(UncertaintyStage.EDITOR_OBSERVER_REGISTRATION,error);throw error;}
        validate(window,ticket);
        try{window.getter(path,"Channel.addIsSelectedInMixerObserver(BooleanValueChangedCallback)",()->{ticket.binding.channel().addIsSelectedInMixerObserver(value->ticket.callback("mixer",value));return true;});ticket.mixerReturned=true;}
        catch(RuntimeException error){markUncertain(UncertaintyStage.MIXER_OBSERVER_REGISTRATION,error);throw error;}
        validate(window,ticket);return ticket;
    }
}
