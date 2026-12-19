package de.jextcy.bitwigmcp;
import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.util.*;

/** Native all-pad clearing on a pinned cursor device; public aggregate evidence only. */
final class DrumPadMix {
    record BindingIdentity(Object binding,String id) {}
    static String bindingId(Graph graph,String path,Object binding){BindingIdentity old=graph.drumPadMixBindingIdentities.get(path);if(old==null||old.binding()!=binding){old=new BindingIdentity(binding,UUID.randomUUID().toString());graph.drumPadMixBindingIdentities.put(path,old);}return old.id();}
    static final Map<String,String> VALUES=Map.of("unsolo","drumPads.hasSoloedPads","unmute","drumPads.hasMutedPads");
    static final List<String> FLAGS=List.of("transport.isPlaying","transport.isArrangerRecordEnabled","transport.isArrangerAutomationWriteEnabled","transport.isClipLauncherAutomationWriteEnabled");
    static final List<String> PATHS=List.of("application.projectName",ProjectIdentity.ROOT+".channelId",ProjectIdentity.ROOT+".exists","transport.exists","transport.isPlaying","transport.isArrangerRecordEnabled","transport.isArrangerAutomationWriteEnabled","transport.isClipLauncherAutomationWriteEnabled","cursorTrack.channelId","cursorTrack.exists","cursorTrack.isPinned","cursorDevice.exists","cursorDevice.name","cursorDevice.position","cursorDevice.isPinned","cursorDevice.hasDrumPads","cursorDevice.channel.channelId","cursorDevice.channel.exists","drumPads.exists","drumPads.itemCount","drumPads.scrollPosition","drumPads.hasSoloedPads","drumPads.hasMutedPads");
    static Object read(CommandEvidence.Frame frame,String path,Object binding){
        if(binding instanceof IntegerValue value){frame.enter(path,"IntegerValue.get()");int result=value.get();frame.returned();return result;}
        if(binding instanceof StringValue value){frame.enter(path,"StringValue.get()");String result=value.get();frame.returned();return result;}
        if(binding instanceof BooleanValue value){frame.enter(path,"BooleanValue.get()");boolean result=value.get();frame.returned();return result;}
        throw new IllegalArgumentException("INVALID_DRUM_PAD_MIX_BINDING");
    }
    static void edge(Graph g,CommandEvidence.Frame frame,String path,String api,java.util.function.Supplier<Object> get){frame.enter(path,api);Object actual=get.get();frame.returned();if(frame.genericInspect)frame.observeInspectObject(path,g.nodes.get(path),actual);if(actual==null||actual!=g.nodes.get(path))throw new IllegalArgumentException("STALE_TARGET");}
    static void edges(Graph g,CommandEvidence.Frame frame){
        if(!(g.nodes.get("drumPads") instanceof DrumPadBank bank)||!(g.nodes.get("cursorDevice") instanceof PinnableCursorDevice device)||!(g.nodes.get("cursorTrack") instanceof CursorTrack track))throw new IllegalArgumentException("INVALID_DRUM_PAD_MIX_BINDING");
        edge(g,frame,"cursorDevice.channel","CursorDevice.channel()",device::channel);Channel channel=(Channel)g.nodes.get("cursorDevice.channel");
        edge(g,frame,"cursorDevice.channel.channelId","Channel.channelId()",channel::channelId);edge(g,frame,"cursorDevice.channel.exists","ObjectProxy.exists()",channel::exists);
        edge(g,frame,"cursorTrack.channelId","Channel.channelId()",track::channelId);edge(g,frame,"cursorTrack.exists","ObjectProxy.exists()",track::exists);edge(g,frame,"cursorTrack.isPinned","PinnableCursor.isPinned()",track::isPinned);
        edge(g,frame,"cursorDevice.exists","ObjectProxy.exists()",device::exists);edge(g,frame,"cursorDevice.name","Device.name()",device::name);edge(g,frame,"cursorDevice.position","Device.position()",device::position);edge(g,frame,"cursorDevice.isPinned","PinnableCursor.isPinned()",device::isPinned);edge(g,frame,"cursorDevice.hasDrumPads","Device.hasDrumPads()",device::hasDrumPads);
        edge(g,frame,"drumPads.exists","ObjectProxy.exists()",bank::exists);edge(g,frame,"drumPads.itemCount","Bank.itemCount()",bank::itemCount);edge(g,frame,"drumPads.scrollPosition","Scrollable.scrollPosition()",bank::scrollPosition);edge(g,frame,"drumPads.hasMutedPads","DrumPadBank.hasMutedPads()",bank::hasMutedPads);edge(g,frame,"drumPads.hasSoloedPads","DrumPadBank.hasSoloedPads()",bank::hasSoloedPads);
    }
    static Map<String,Object> snapshot(Graph g,CommandEvidence.Frame getters){
        Map<String,Object> references=new LinkedHashMap<>(),values=new LinkedHashMap<>();Map<String,Long> revisions=new LinkedHashMap<>();
        List<Object> context=new ArrayList<>(),anchor=new ArrayList<>();Object projectBinding=g.nodes.get("drumPads");String receiver=bindingId(g,"drumPads",projectBinding);context.add(List.of(g.drumPadMixSessionId,receiver));anchor.add(List.of(g.drumPadMixSessionId,receiver));
        for(String p:List.of("cursorTrack","cursorDevice","cursorDevice.channel")){Object b=g.nodes.get(p);if(b==null)throw new IllegalArgumentException("HANDLE_NOT_FOUND");references.put(p,b);List<Object> row=List.of(p,bindingId(g,p,b));context.add(row);anchor.add(row);}
        for(String path:PATHS){Object binding=g.nodes.get(path);long revision=g.revisions.getOrDefault(path,0L);if(binding==null)throw new IllegalArgumentException("HANDLE_NOT_FOUND");if(revision<=0)throw new IllegalArgumentException("OBSERVATION_NOT_READY");references.put(path,binding);revisions.put(path,revision);}
        edges(g,getters);
        for(String path:PATHS){Object value=read(getters,path,references.get(path));values.put(path,value);List<Object> row=Arrays.asList(path,value,revisions.get(path),bindingId(g,path,references.get(path)));context.add(row);if(!VALUES.containsValue(path))anchor.add(row);}
        edges(g,getters);
        if(g.nodes.get("drumPads")!=projectBinding)throw new IllegalArgumentException("STALE_TARGET");
        for(var entry:references.entrySet())if(g.nodes.get(entry.getKey())!=entry.getValue())throw new IllegalArgumentException("STALE_TARGET");
        for(String path:PATHS)if(!Objects.equals(g.revisions.get(path),revisions.get(path)))throw new IllegalArgumentException("STALE_TARGET");
        if(!Boolean.TRUE.equals(values.get(ProjectIdentity.ROOT+".exists"))||!Boolean.TRUE.equals(values.get("transport.exists"))||!(values.get("application.projectName") instanceof String project)||project.isBlank()||!(values.get(ProjectIdentity.ROOT+".channelId") instanceof String root)||root.isBlank())throw new IllegalArgumentException("PROJECT_NOT_READY");
        for(String p:List.of("cursorTrack.exists","cursorDevice.exists","cursorDevice.channel.exists","drumPads.exists"))if(!Boolean.TRUE.equals(values.get(p)))throw new IllegalArgumentException("TARGET_NOT_FOUND");
        if(!Boolean.TRUE.equals(values.get("cursorDevice.hasDrumPads")))throw new IllegalArgumentException("DRUM_PADS_UNSUPPORTED");
        for(String p:List.of("cursorTrack.channelId","cursorDevice.channel.channelId","cursorDevice.name"))if(!(values.get(p) instanceof String s)||s.isBlank())throw new IllegalArgumentException("OBSERVATION_NOT_READY");
        for(String p:List.of("cursorDevice.position","drumPads.itemCount","drumPads.scrollPosition"))if(!(values.get(p) instanceof Integer n)||n<0)throw new IllegalArgumentException("OBSERVATION_NOT_READY");
        if((int)values.get("drumPads.scrollPosition")>Math.max(0,(int)values.get("drumPads.itemCount")-1))throw new IllegalArgumentException("OBSERVATION_NOT_READY");
        boolean stopped=FLAGS.stream().allMatch(p->Boolean.FALSE.equals(values.get(p)));
        values.put("writesRequirePinnedCursors",true);values.put("writesSupportedInCurrentBinding",stopped&&Boolean.TRUE.equals(values.get("cursorTrack.isPinned"))&&Boolean.TRUE.equals(values.get("cursorDevice.isPinned")));
        values.put("context",g.json.toJson(context));values.put("scopeAnchor",g.json.toJson(anchor));values.put("observedRevisions",revisions);values.put("readAt",System.currentTimeMillis());return values;
    }
    static void stopped(Map<String,Object> values){for(String path:FLAGS)if(!Boolean.FALSE.equals(values.get(path)))throw new IllegalArgumentException("TRANSPORT_WRITE_ACTIVE");if(!Boolean.TRUE.equals(values.get("cursorTrack.isPinned"))||!Boolean.TRUE.equals(values.get("cursorDevice.isPinned")))throw new IllegalArgumentException("PINNED_CURSOR_REQUIRED");}
    static long revision(Map<String,Object> values,String path){return ((Number)((Map<?,?>)values.get("observedRevisions")).get(path)).longValue();}
    static final class Operation {
        final Graph graph;final String action,target;final CommandEvidence.Frame mutation,getters=new CommandEvidence.Frame(new JsonObject());
        final Map<String,Object> bindings=new LinkedHashMap<>();final long startTick;long lastTick;int passes;
        DrumPadBank project;Map<String,Object> before,actual;Object previous;boolean done,dry,verified,noOp;String failure;
        Operation(Graph g,JsonObject request,long tick){
            graph=g;action=Extension.str(request,"action","");target=VALUES.getOrDefault(action,"drumPads");startTick=lastTick=tick;mutation=g.evidence==null?new CommandEvidence.Frame(request):g.evidence;
            try{
                if(!action.equals("state")&&!VALUES.containsKey(action))throw new IllegalArgumentException("INVALID_ARGUMENTS");
                Object binding=g.nodes.get("drumPads");if(!(binding instanceof DrumPadBank))throw new IllegalArgumentException("INVALID_DRUM_PAD_MIX_BINDING");project=(DrumPadBank)binding;
                for(String path:PATHS)bindings.put(path,g.nodes.get(path));before=snapshot(g,getters);actual=before;
                if(!action.equals("state")){
                    if(!request.has("confirm")||!BrowserControls.bool(request,"confirm"))throw new IllegalArgumentException("CONFIRM_REQUIRED");
                    if(!request.has("acknowledgeDeviceWideChange")||!BrowserControls.bool(request,"acknowledgeDeviceWideChange"))throw new IllegalArgumentException("DEVICE_WIDE_ACK_REQUIRED");
                    if(!request.has("allowUnverifiedAudibleImpact")||!BrowserControls.bool(request,"allowUnverifiedAudibleImpact"))throw new IllegalArgumentException("AUDIBLE_IMPACT_ACK_REQUIRED");
                    if(!Objects.equals(before.get("context"),Extension.str(request,"context","")))throw new IllegalArgumentException("STALE_TARGET");stopped(before);
                    previous=before.get(target);if(!request.has("expectedCurrent")||!Objects.equals(previous,BrowserControls.bool(request,"expectedCurrent")))throw new IllegalArgumentException("CONCURRENT_CHANGE");
                    noOp=Boolean.FALSE.equals(previous);dry=request.has("dryRun")&&BrowserControls.bool(request,"dryRun");
                }
                actual=snapshot(g,getters);currentBindings();if(!Objects.equals(before.get("context"),actual.get("context")))throw new IllegalArgumentException("STALE_TARGET");
                if(action.equals("state")){passes=2;done=verified=true;return;}
                stopped(actual);if(dry){done=true;return;}
                if(!noOp){
                    Runnable call=switch(action){case "unsolo" -> project::clearSoloedPads;case "unmute" -> project::clearMutedPads;default -> throw new IllegalArgumentException("INVALID_ARGUMENTS");};
                    CommandEvidence.dispatch(mutation,target,"DrumPadBank."+(action.equals("unsolo")?"clearSoloedPads":"clearMutedPads")+"()",call);
                }
            }catch(Exception error){fail(error);}
        }
        void currentBindings(){if(graph.nodes.get("drumPads")!=project)throw new IllegalArgumentException("STALE_TARGET");for(String path:PATHS)if(graph.nodes.get(path)!=bindings.get(path))throw new IllegalArgumentException("STALE_TARGET");}
        void fail(Exception error){done=true;verified=false;passes=0;String code=error.getMessage()==null?"":error.getMessage().split(":",2)[0];failure=code.matches("[A-Z_]+")?code:"BITWIG_API_ERROR";if(mutation.executed()==null)failure="EXECUTION_UNKNOWN";else if(getters.executed()==null)failure="GUARD_READ_UNKNOWN";}
        boolean advance(long tick){
            if(done)return true;if(tick<=startTick||tick<=lastTick)return false;lastTick=tick;
            try{
                currentBindings();actual=snapshot(graph,getters);currentBindings();if(!Objects.equals(before.get("scopeAnchor"),actual.get("scopeAnchor")))throw new IllegalArgumentException("STALE_TARGET");stopped(actual);
                for(String other:VALUES.values())if(!other.equals(target)&&(!Objects.equals(before.get(other),actual.get(other))||revision(before,other)!=revision(actual,other)))throw new IllegalArgumentException("CONCURRENT_CHANGE");
                boolean match=Boolean.FALSE.equals(actual.get(target))&&(noOp||revision(actual,target)>revision(before,target));passes=match?passes+1:0;if(passes>=2){done=verified=true;}return done;
            }catch(Exception error){fail(error);return true;}
        }
        Map<String,Object> result(){
            Map<String,Object> out=new LinkedHashMap<>();out.put("success",failure==null&&(dry||verified));out.put("verified",verified);out.put("executed",mutation.executed());out.put("executionUnknown",mutation.executed()==null);out.put("guardExecutionUnknown",getters.executed()==null);out.put("action",action);out.put("target",target);out.put("previous",previous);out.put("requested",action.equals("state")?null:false);out.put("before",before);out.put("actual",actual);
            out.put("state",failure!=null?failure:dry?"DRY_RUN":verified?action.equals("state")?"OBSERVED_STATE_READ":"TARGET_STATE_VERIFIED":"READBACK_MISMATCH");
            out.put("noOp",noOp);out.put("getterPasses",passes);out.put("noAutomaticRetry",true);out.put("verificationScope",action.equals("state")?"two_same_thread_public_drum_pad_bank_aggregate_samples":"public_drum_pad_bank_aggregate_two_later_controller_ticks");out.put("operationScope","all_pads_of_cursor_device");out.put("executionScope","requested_drum_pad_bank_clear_only");out.put("deviceWideMethodReturned",mutation.returned>0);out.put("individualPadValuesVerified",false);out.put("devicePersistentIdKnown",false);out.put("deviceIdentityScope","pinned_cursor_binding_public_owner_channel_id_device_position_name_exists_and_revisions");out.put("audioVerified",false);out.put("undoVerified",false);out.put("guardCallEvidence",((Map<?,?>)CommandEvidence.withReceipt(getters,Map.of())).get("nativeCallEvidence"));
            if(!out.get("success").equals(true))out.put("error",Map.of("code",failure==null?"READBACK_MISMATCH":failure,"message","Geräteweiter DrumPad-Mix-Zielzustand ist nicht bestätigt; API-Rückkehr und öffentliche Gesamtwerte getrennt prüfen.","solution","Frischen DrumPad-Mixstatus unabhängig lesen. Keine automatische Wiederholung oder Rückstellung; einzelne Padwerte und Audiowirkung separat prüfen."));return out;
        }
    }
}
