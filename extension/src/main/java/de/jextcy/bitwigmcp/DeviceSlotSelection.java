package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.util.*;

/** Legacy slot navigation: a DeviceSlot factory does not imply a selectable cursor. */
final class DeviceSlotSelection {
    static final Set<String> FAILURE_CODES=Set.of("STALE_TARGET","DEVICE_SLOT_SELECTION_UNAVAILABLE","OBSERVATION_NOT_READY","DEVICE_SLOT_NOT_FOUND","INVALID_MOVE_SCOPE","HANDLE_NOT_FOUND","TARGET_NOT_FOUND","PROJECT_NOT_READY","BITWIG_API_ERROR");
    final Graph g;final String ownerPath,path,name,context;final Device owner;final CursorDeviceSlot slot;
    final BooleanValue exists;final StringValue slotName;final Map<String,Object> refs=new LinkedHashMap<>();
    final Map<String,Long> revisions=new LinkedHashMap<>();final long nameRevision;final boolean unchanged;
    final LaterReadback readback;
    DeviceSlotSelection(Graph graph,JsonObject r,String ownerPath,String path,long tick){
        g=graph;this.ownerPath=ownerPath;this.path=path;name=Extension.str(r,"slotName","");
        owner=(Device)g.require(ownerPath);context=g.context(ownerPath);
        if(!context.equals(Extension.str(r,"ownerContext","")))throw new IllegalArgumentException("STALE_TARGET");
        if(!(g.nodes.get(path) instanceof CursorDeviceSlot candidate))throw new IllegalArgumentException("DEVICE_SLOT_SELECTION_UNAVAILABLE");slot=candidate;
        if(!(g.nodes.get(path+".exists") instanceof BooleanValue e)||!(g.nodes.get(path+".name") instanceof StringValue n))throw new IllegalArgumentException("OBSERVATION_NOT_READY");exists=e;slotName=n;
        for(String p:List.of(ownerPath+".exists",ownerPath+".name",ownerPath+".position",ownerPath+".slotNames")){
            Object ref=g.nodes.get(p);long revision=g.revisions.getOrDefault(p,0L);
            if(ref==null||revision<=0||!g.interestedValues.contains(Graph.valueObject(ref)))throw new IllegalArgumentException("OBSERVATION_NOT_READY");refs.put(p,ref);revisions.put(p,revision);
        }
        if(g.revisions.getOrDefault(path+".exists",0L)<=0||g.revisions.getOrDefault(path+".name",0L)<=0||!g.interestedValues.contains(exists)||!g.interestedValues.contains(slotName))throw new IllegalArgumentException("OBSERVATION_NOT_READY");
        String[] names=((StringArrayValue)refs.get(ownerPath+".slotNames")).get();
        if(names==null||name.isBlank()||Collections.frequency(Arrays.asList(names),name)!=1)throw new IllegalArgumentException("DEVICE_SLOT_NOT_FOUND");
        nameRevision=g.revisions.get(path+".name");unchanged=exists.get()&&name.equals(slotName.get());
        if(!scope())throw new IllegalArgumentException("STALE_TARGET");
        readback=new LaterReadback(g,tick,this::scope,()->exists.get()&&name.equals(slotName.get())&&(unchanged||g.revisions.getOrDefault(path+".name",0L)>nameRevision));
        CommandEvidence.dispatch(g.evidence,path,"CursorDeviceSlot.selectSlot(String)",()->slot.selectSlot(name));
    }
    boolean scope(){
        if(g.eventObservationGap||g.nodes.get(ownerPath)!=owner||g.nodes.get(path)!=slot||g.nodes.get(path+".exists")!=exists||g.nodes.get(path+".name")!=slotName)return false;
        for(var ref:refs.entrySet())if(g.nodes.get(ref.getKey())!=ref.getValue()||!Objects.equals(g.revisions.get(ref.getKey()),revisions.get(ref.getKey())))return false;
        if(owner.getCursorSlot()!=slot||slot.exists()!=exists||slot.name()!=slotName||owner.exists()!=refs.get(ownerPath+".exists")||owner.name()!=refs.get(ownerPath+".name")||owner.position()!=refs.get(ownerPath+".position")||owner.slotNames()!=refs.get(ownerPath+".slotNames"))return false;
        boolean current=context.equals(g.context(ownerPath));
        for(var ref:refs.entrySet())if(g.nodes.get(ref.getKey())!=ref.getValue()||!Objects.equals(g.revisions.get(ref.getKey()),revisions.get(ref.getKey())))return false;
        return current&&g.nodes.get(ownerPath)==owner&&g.nodes.get(path)==slot&&g.nodes.get(path+".exists")==exists&&g.nodes.get(path+".name")==slotName&&!g.eventObservationGap;
    }
    Map<String,Object> result(){
        boolean verified=readback.verified();Map<String,Object> out=new LinkedHashMap<>();out.put("success",verified);out.put("verified",verified);out.put("executed",true);out.put("state",readback.state(verified));out.put("requested",name);out.put("actual",slotName.get());out.put("exists",exists.get());out.put("ownerContext",g.context(ownerPath));out.put("getterPasses",readback.passes);out.put("verificationScope","slot_name_exists_owner_binding_two_later_ticks");out.put("slotContentsVerified",false);out.put("noAutomaticRetry",true);
        if(!verified)out.put("error",Map.of("code",readback.state(false),"message","Slotauswahl oder ursprüngliche Gerätebindung nicht bestätigt; Zustand unabhängig lesen."));return out;
    }
}
