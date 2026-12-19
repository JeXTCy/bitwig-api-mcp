package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.google.gson.JsonObject;
import java.util.*;

/** A private fixed bank: every editor flag is available in one host task. */
final class ActionSelectionScope {
    static final int VERSION=2, CAPACITY=128;
    final TrackBank bank;
    final SelectionScopes callbacks=new SelectionScopes();
    String observedRoot="";
    ActionSelectionScope(TrackBank bank) {
        this.bank=bank;
        bank.itemCount().markInterested();bank.scrollPosition().markInterested();
        for(int i=0;i<bank.getCapacityOfBank();i++) {
            Channel channel=(Channel)bank.getItemAt(i);channel.exists().markInterested();
            callbacks.bind("actionSelection."+i,channel);
        }
    }
    void rootChanged(String id) {
        if(!observedRoot.isBlank()&&!Objects.equals(observedRoot,id))
            for(var observation:callbacks.observations.values()){observation.editor=null;observation.mixer=null;}
        observedRoot=id;
    }
    Map<String,Object> guard(Graph graph,SelectionScopes selected,JsonObject request) {
        String project=Extension.str(request,"projectName",""),primary=Extension.str(request,"primaryTrackId","");
        int count=bank.itemCount().get(),expected=request.get("expectedCount").getAsInt();
        if(project.isBlank()||!project.equals(graph.read("application.projectName","normalized"))||
           !observedRoot.equals(graph.read("project.getRootTrackGroup.channelId","normalized"))||
           count!=expected||count!=((Number)graph.read("tracks.itemCount","normalized")).intValue()||bank.scrollPosition().get()!=0)
            throw new IllegalArgumentException("CONCURRENT_CHANGE");
        if(count<1||count>bank.getCapacityOfBank()||count>CAPACITY)throw new IllegalArgumentException("SELECTION_SCOPE_INCOMPLETE");
        Set<String> wanted=new LinkedHashSet<>();
        for(var value:request.getAsJsonArray("trackIds")){String id=value.getAsString();if(id.isBlank()||!wanted.add(id))throw new IllegalArgumentException("INVALID_VALUE");}
        if(wanted.isEmpty()||!wanted.contains(primary))throw new IllegalArgumentException("INVALID_VALUE");
        Set<String> ids=new LinkedHashSet<>(),actual=new LinkedHashSet<>();List<Object> observations=new ArrayList<>();
        for(int i=0;i<count;i++){
            Channel channel=(Channel)bank.getItemAt(i);String id=channel.channelId().get();var observation=callbacks.observations.get("actionSelection."+i);
            if(!channel.exists().get()||id==null||id.isBlank()||!ids.add(id))throw new IllegalArgumentException("SELECTION_SCOPE_INCOMPLETE");
            if(observation==null||!observation.ready(id))throw new IllegalArgumentException("OBSERVATION_NOT_READY");
            if(Boolean.TRUE.equals(observation.editor))actual.add(id);
            observations.add(Map.of("id",id,"editorSelected",observation.editor,"editorRevision",observation.editorRevision));
        }
        if(!actual.equals(wanted)||!primary.equals(selected.primary(graph)))throw new IllegalArgumentException("SELECTION_CHANGED");
        return Map.of("projectName",project,"projectRootId",observedRoot,"bankItemCount",count,"editorTrackIds",new ArrayList<>(actual),"primaryTrackId",primary,"observations",observations,"readAt",System.currentTimeMillis(),"source","fixed_private_bank_controller_thread_public_selection_observers","version",VERSION);
    }
}
