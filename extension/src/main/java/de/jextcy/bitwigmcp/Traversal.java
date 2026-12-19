package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.google.gson.JsonObject;
import java.util.*;
import java.util.function.BooleanSupplier;

/** A single observed bank window; caller pages and independently confirms owner/count. */
final class Traversal {
    static BooleanSupplier navigate(PinnableCursorDevice moving,Device target,Channel track){
        if(moving.exists().get()){moving.selectDevice(target);return ()->true;}
        moving.isPinned().set(false);
        int[] phase={0};
        return ()->{
            if(phase[0]==0){if(moving.isPinned().get())return false;moving.selectFirstInChannel(track);phase[0]=1;return false;}
            if(phase[0]==1){if(!moving.exists().get())return false;moving.isPinned().set(true);phase[0]=2;return false;}
            if(phase[0]==2){if(!moving.isPinned().get())return false;moving.selectDevice(target);phase[0]=3;return false;}
            return moving.exists().get()&&moving.isPinned().get();
        };
    }
    static PinnableCursorDevice probeForNavigation(Graph graph){
        if(!(graph.nodes.get("deviceProbe") instanceof PinnableCursorDevice probe))throw new IllegalArgumentException("DEVICE_PROBE_UNAVAILABLE");
        return probe;
    }
    static Map<String,Object> bankItems(Graph graph,JsonObject request){
        String path=request.get("path").getAsString();Object object=graph.require(path);
        if(!(object instanceof Bank bank))throw new IllegalArgumentException("INVALID_BANK");
        String ownerPath=MoveScopes.ownerPath(path);
        if(request.has("ownerContext")&&!graph.context(ownerPath).equals(request.get("ownerContext").getAsString()))throw new IllegalArgumentException("STALE_TARGET");
        int count=((Number)graph.read(path+".itemCount","normalized")).intValue(),start=((Number)graph.read(path+".scrollPosition","normalized")).intValue();
        if(request.has("expectedCount")&&request.get("expectedCount").getAsInt()!=count)throw new IllegalArgumentException("SNAPSHOT_INCOMPLETE");
        List<Object> items=new ArrayList<>();int capacity=((Number)graph.readGetter(path,"Bank.getCapacityOfBank",bank::getCapacityOfBank)).intValue();
        for(int slot=0;slot<capacity&&start+slot<count;slot++){
            String handle=path+"."+slot;if(!Boolean.TRUE.equals(graph.read(handle+".exists","normalized"))){items.add(Map.of("index",start+slot,"handle",handle,"exists",false,"kind","empty"));continue;}
            Object target=graph.require(handle);Map<String,Object> entry=new LinkedHashMap<>();entry.put("index",start+slot);entry.put("handle",handle);entry.put("exists",true);entry.put("context",graph.context(handle));entry.put("name",graph.read(handle+".name","normalized"));
            if(target instanceof Device){int position=((Number)graph.read(handle+".position","normalized")).intValue();if(position!=start+slot)throw new IllegalArgumentException("STALE_TARGET");entry.put("type",graph.read(handle+".deviceType","normalized"));entry.put("isPlugin",graph.read(handle+".isPlugin","normalized"));entry.put("enabled",graph.read(handle+".isEnabled","normalized"));entry.put("kind","device");}
            else if(target instanceof Channel){entry.put("channelId",graph.read(handle+".channelId","normalized"));entry.put("kind","channel");}
            else throw new IllegalArgumentException("UNSUPPORTED_BANK_ITEM");
            items.add(entry);
        }
        return Map.of("items",items,"totalItems",count,"offset",start,"capacity",capacity,"ownerContext",graph.context(ownerPath));
    }
}
