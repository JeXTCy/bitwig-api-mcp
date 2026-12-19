package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.bitwig.extension.callback.StringValueChangedCallback;
import com.bitwig.extension.callback.BooleanValueChangedCallback;
import com.google.gson.JsonObject;
import java.util.*;

/** Actual callback observations, distinct from internal target cursor binding. */
final class SelectionScopes {
    static final class Observation {
        String ownerId="",bindingPath=""; Boolean editor,mixer; long editorRevision,mixerRevision,observedAt;
        long invalidationRevision,ownerEpoch,lastScopeEpoch;Map<String,Object> lastInvalidation;final Deque<Map<String,Object>> invalidationHistory=new ArrayDeque<>();
        void invalidate(){invalidate("explicit_invalidation",bindingPath,0,lastScopeEpoch);}
        void invalidate(String reason,String sourcePath,long sourceEpoch,long scopeEpoch){
            Map<String,Object> evidence=new LinkedHashMap<>();evidence.put("revision",++invalidationRevision);evidence.put("reason",reason);evidence.put("sourcePath",sourcePath);evidence.put("sourceEpoch",sourceEpoch);evidence.put("scopeEpoch",scopeEpoch);evidence.put("ownerId",ownerId);evidence.put("hadEditorCallbackValue",editor!=null);evidence.put("hadMixerCallbackValue",mixer!=null);evidence.put("editorRevisionBefore",editorRevision);evidence.put("mixerRevisionBefore",mixerRevision);lastInvalidation=evidence;invalidationHistory.addLast(evidence);while(invalidationHistory.size()>16)invalidationHistory.removeFirst();lastScopeEpoch=scopeEpoch;editor=null;mixer=null;
        }
        Map<String,Object> invalidationEvidence(){Map<String,Object> out=new LinkedHashMap<>();out.put("revision",invalidationRevision);out.put("last",lastInvalidation);out.put("history",new ArrayList<>(invalidationHistory));out.put("historyTruncated",invalidationRevision>invalidationHistory.size());out.put("scopeEpoch",lastScopeEpoch);out.put("ownerEpoch",ownerEpoch);return out;}
        void owner(String id){if(!Objects.equals(ownerId,id)){ownerId=id;invalidate("channel_id_changed",bindingPath+".channelId",++ownerEpoch,lastScopeEpoch);}}
        void update(String id,String mode,boolean value){owner(id);if(mode.equals("editor")){editor=value;editorRevision++;}else{mixer=value;mixerRevision++;}observedAt=System.currentTimeMillis();}
        boolean ready(String id){return id!=null&&!id.isBlank()&&id.equals(ownerId)&&editor!=null&&mixer!=null;}
    }
    final Map<String,Observation> observations=new LinkedHashMap<>();
    final SelectionCallbackRefresh callbackRefresh=new SelectionCallbackRefresh(this);
    record Binding(Channel channel,StringValue id,BooleanValue exists) {}
    final Map<String,Binding> bindings=new LinkedHashMap<>();
    final Map<String,TrackBankWindow.Observed> fences=new LinkedHashMap<>(),primaryValues=new LinkedHashMap<>(),masterValues=new LinkedHashMap<>();
    final Map<String,Long> primaryMinimumEpochs=new HashMap<>();
    Channel primaryChannel;boolean freshnessAttempted,freshnessAvailable;long invalidationScopeEpoch;
    final Set<String> changed=new LinkedHashSet<>();
    void bind(String path,Channel channel){
        if(observations.containsKey(path))return;
        Observation observation=new Observation();observation.bindingPath=path;observations.put(path,observation);
        StringValue id=channel.channelId();BooleanValue exists=channel.exists();bindings.put(path,new Binding(channel,id,exists));id.markInterested();exists.markInterested();
        id.addValueObserver((StringValueChangedCallback)value->{observation.owner((String)value);changed.add(path);});
        Boolean[] lastExists={null};long[] existsEpoch={0};exists.addValueObserver((BooleanValueChangedCallback)value->{existsEpoch[0]++;if(lastExists[0]!=null&&!Objects.equals(lastExists[0],value)){observation.invalidate("row_exists_changed",path+".exists",existsEpoch[0],invalidationScopeEpoch);changed.add(path);}lastExists[0]=value;});
        channel.addIsSelectedInEditorObserver(value->{observation.update(id.get(),"editor",value);changed.add(path);});
        channel.addIsSelectedInMixerObserver(value->{observation.update(id.get(),"mixer",value);changed.add(path);});
    }
    void register(Graph graph,ControllerHost host,TrackBank tracks,Channel master){
        graph.register("selectedTrack",host.createCursorTrack("jextcy-mcp-selected-v1","MCP Selected Track",0,0,true),1);
        for(int i=0;i<tracks.getSizeOfBank();i++)bind("tracks."+i,(Channel)tracks.getItemAt(i));
        bind("master",master);
        installFreshness(graph);
    }
    void invalidate(boolean tracksOnly){invalidate(tracksOnly,"explicit_scope_invalidation",0);}
    void invalidate(boolean tracksOnly,String sourcePath,long sourceEpoch){long epoch=++invalidationScopeEpoch;for(var entry:observations.entrySet())if(!tracksOnly||entry.getKey().startsWith("tracks.")){entry.getValue().invalidate(tracksOnly?"track_bank_fence_changed":"project_fence_changed",sourcePath,sourceEpoch,epoch);changed.add(entry.getKey());}if(!tracksOnly)for(var o:primaryValues.values())primaryMinimumEpochs.put(o.path,o.epoch);}
    void installFreshness(Graph graph){
        if(freshnessAttempted){graph.initializationWarnings.add("SELECTION_FRESHNESS_INIT_ALREADY_ATTEMPTED");return;}freshnessAttempted=true;
        try{
            if(!(graph.nodes.get("selectedTrack") instanceof Channel c))throw new IllegalArgumentException("SELECTION_BINDING_UNAVAILABLE");primaryChannel=c;
            for(String field:List.of("exists","channelId")){String path="selectedTrack."+field;Object ref=field.equals("exists")?c.exists():c.channelId();TrackBankWindow.Observed[] holder=new TrackBankWindow.Observed[1];holder[0]=new TrackBankWindow.Observed(graph,path,ref,()->{var current=holder[0];if(current!=null&&current.changedValue)for(var other:primaryValues.values())if(!other.path.equals(path))primaryMinimumEpochs.put(other.path,other.epoch);});primaryValues.put(field,holder[0]);}
            Binding master=bindings.get("master");if(master==null||graph.nodes.get("master")!=master.channel())throw new IllegalArgumentException("SELECTION_BINDING_UNAVAILABLE");
            for(String field:List.of("exists","channelId")){String path="master."+field;Object ref=field.equals("exists")?master.exists():master.id();masterValues.put(field,new TrackBankWindow.Observed(graph,path,ref,()->{}));}
            for(String path:List.of("application.projectName","project.exists",ProjectIdentity.ROOT+".channelId",ProjectIdentity.ROOT+".exists","tracks.exists","tracks.itemCount","tracks.scrollPosition")){
                TrackBankWindow.Observed[] holder=new TrackBankWindow.Observed[1];holder[0]=new TrackBankWindow.Observed(graph,path,graph.nodes.get(path),()->{var o=holder[0];if(o!=null&&o.changedValue)invalidate(path.startsWith("tracks."),path,o.epoch);});fences.put(path,holder[0]);
            }
            freshnessAvailable=true;
        }catch(Exception error){freshnessAvailable=false;graph.initializationWarnings.add("SELECTION_FRESHNESS_BINDING_UNAVAILABLE");}
    }
    Map<String,Object> read(Graph graph,String path){
        Object target=graph.require(path);if(!(target instanceof Channel channel))throw new IllegalArgumentException("INVALID_TARGET");
        String id=channel.channelId().get();Observation observed=observations.get(path);
        Binding binding=bindings.get(path);if(binding!=null&&(channel!=binding.channel||channel.channelId()!=binding.id||channel.exists()!=binding.exists))throw new IllegalArgumentException("STALE_TARGET");
        if(observed==null)throw new IllegalArgumentException("BINDING_NOT_CONFIGURED");
        if(!observed.ready(id))throw new IllegalArgumentException("OBSERVATION_NOT_READY");
        return Map.of("id",id,"editorSelected",observed.editor,"mixerSelected",observed.mixer,"editorRevision",observed.editorRevision,"mixerRevision",observed.mixerRevision,"observedAt",observed.observedAt,"source","public_selection_observer");
    }
    String primary(Graph graph){return Boolean.TRUE.equals(graph.read("selectedTrack.exists","normalized"))?(String)graph.read("selectedTrack.channelId","normalized"):null;}
    Map<String,Object> targetState(Graph graph,JsonObject request,long beforeRevision,boolean unchanged){
        Map<String,Object> result=new LinkedHashMap<>();result.put("success",false);result.put("verified",false);result.put("state","READBACK_MISMATCH");
        try{
            Extension.checkPreconditions(graph,request.getAsJsonArray("preconditions"));
            String path=Extension.str(request,"path",""),mode=Extension.str(request,"selectionMode","editor"),id=Extension.str(request,"trackId","");
            Map<String,Object> observed=read(graph,path);String selected=primary(graph);
            boolean ok=id.equals(observed.get("id"))&&Boolean.TRUE.equals(observed.get(mode+"Selected"))&&(unchanged||((Number)observed.get(mode+"Revision")).longValue()>beforeRevision)&&(!mode.equals("editor")||id.equals(selected));
            result.put("actual",observed);result.put("primaryTrackId",selected);result.put("trackId",id);result.put("selectionMode",mode);result.put("success",ok);result.put("verified",ok);result.put("state",ok?"TARGET_STATE_VERIFIED":"READBACK_MISMATCH");
            if(!ok)result.put("error",Map.of("code","READBACK_MISMATCH","message","Selection callback or primary editor track does not confirm target."));
        }catch(IllegalArgumentException error){result.put("error",Map.of("code",error.getMessage().split(":")[0],"message","Selection guards or observations are not current."));}
        return result;
    }
    Map<String,Object> actionGuard(Graph graph,JsonObject guard){
        String project=Extension.str(guard,"projectName",""),primary=Extension.str(guard,"primaryTrackId","");
        int expected=guard.get("expectedCount").getAsInt(),count=((Number)graph.read("tracks.itemCount","normalized")).intValue();
        if(project.isBlank()||!project.equals(graph.read("application.projectName","normalized"))||count!=expected||((Number)graph.read("tracks.scrollPosition","normalized")).intValue()!=0)throw new IllegalArgumentException("CONCURRENT_CHANGE");
        // All actual editor flags must be visible in this single controller task.
        if(count<1||count>16)throw new IllegalArgumentException("SELECTION_SCOPE_INCOMPLETE");
        Set<String> wanted=new LinkedHashSet<>();
        for(var value:guard.getAsJsonArray("trackIds")){String id=value.getAsString();if(id.isBlank()||!wanted.add(id))throw new IllegalArgumentException("INVALID_VALUE");}
        if(wanted.isEmpty()||!wanted.contains(primary))throw new IllegalArgumentException("INVALID_VALUE");
        Set<String> selected=new LinkedHashSet<>(),seen=new HashSet<>();List<Object> actual=new ArrayList<>();
        for(int i=0;i<count;i++){
            String path="tracks."+i;if(!Boolean.TRUE.equals(graph.read(path+".exists","normalized")))throw new IllegalArgumentException("SELECTION_SCOPE_INCOMPLETE");
            Map<String,Object> item=read(graph,path);String id=(String)item.get("id");
            if(!id.equals(graph.read(path+".channelId","normalized"))||!seen.add(id))throw new IllegalArgumentException("STALE_TARGET");
            if(Boolean.TRUE.equals(item.get("editorSelected")))selected.add(id);actual.add(item);
        }
        if(!selected.equals(wanted)||!primary.equals(primary(graph)))throw new IllegalArgumentException("SELECTION_CHANGED");
        return Map.of("projectName",project,"bankItemCount",count,"editorTrackIds",new ArrayList<>(selected),"primaryTrackId",primary,"observations",actual,"readAt",System.currentTimeMillis(),"source","controller_thread_public_selection_observers");
    }
    List<Object> events(Graph graph){
        List<Object> result=new ArrayList<>();
        for(Iterator<String> it=changed.iterator();it.hasNext()&&result.size()<32;){String path=it.next();it.remove();try{Map<String,Object> item=new LinkedHashMap<>(read(graph,path));item.put("binding",path);result.add(item);}catch(IllegalArgumentException ignored){}}
        return result;
    }
    static Map<String,Object> dispatch(Channel channel,String mode){
        if(!Set.of("editor","mixer").contains(mode))throw new IllegalArgumentException("INVALID_VALUE");
        try{if(mode.equals("editor"))channel.selectInEditor();else channel.selectInMixer();return Map.of("executed",true,"verified",false,"state","COMMAND_EXECUTED");}
        catch(RuntimeException error){Map<String,Object> result=new LinkedHashMap<>();result.put("success",false);result.put("verified",false);result.put("executed",null);result.put("executionUnknown",true);result.put("state","EXECUTION_UNKNOWN");result.put("error",Map.of("code","EXECUTION_UNKNOWN","message","Selection dispatch may have executed; do not repeat."));return result;}
    }
}
