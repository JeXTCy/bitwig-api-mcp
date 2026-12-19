package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import java.util.*;

/** Controller-thread event payloads only. No setters, selection calls or network threads. */
final class NativeEvents {
    final Graph graph;
    final int limit;
    final LinkedHashMap<String,Map<String,Object>> pending=new LinkedHashMap<>();
    final LinkedHashMap<String,Map<String,Object>> recent=new LinkedHashMap<>();
    long rejected,discarded;
    boolean gap;
    NativeEvents(Graph graph){this(graph,1024);}
    NativeEvents(Graph graph,int limit){if(limit<1||limit>4096)throw new IllegalArgumentException("INVALID_EVENT_LIMIT");this.graph=graph;this.limit=limit;}

    /** Factories run exclusively during Extension.init; both cursors follow actual UI selection. */
    void installSelected(ControllerHost host) {
        CursorTrack track=host.createCursorTrack("jextcy-mcp-event-track","MCP Event Selection",0,0,true);
        PinnableCursorDevice device=track.createCursorDevice("jextcy-mcp-event-device","MCP Event Device",0,CursorDeviceFollowMode.FOLLOW_SELECTION);
        graph.register("eventTrack",track,0);graph.register("eventTrack.exists",track.exists(),0);graph.register("eventTrack.channelId",track.channelId(),0);
        graph.register("eventDevice",device,0);graph.register("eventDevice.exists",device.exists(),0);
        graph.register("eventDevice.isPinned",device.isPinned(),0);graph.register("eventDevice.name",device.name(),0);graph.register("eventDevice.position",device.position(),0);
        graph.register("eventDevice.channel",device.channel(),0);graph.register("eventDevice.channel.exists",device.channel().exists(),0);graph.register("eventDevice.channel.channelId",device.channel().channelId(),0);
    }
    Map<String,Object> selection(List<Object> updates) {
        return ScopedEvents.scope(graph,()->Map.of("source","public_selection_observer","updates",updates));
    }
    Channel owner(String path) {
        Object target=graph.require(path);
        if(target instanceof CursorDevice cursor)return cursor.channel();
        String p=path;
        while(p.contains(".")){p=p.substring(0,p.lastIndexOf('.'));if(graph.nodes.get(p) instanceof Channel channel)return channel;}
        if(path.matches("devices\\.\\d+"))return (Channel)graph.require("cursorTrack");
        if(path.matches("masterDevices\\.\\d+"))return (Channel)graph.require("master");
        if(path.matches("cursorSiblings\\.\\d+|deviceSlot\\.devices\\.\\d+"))return cursorOwner("cursorDevice");
        for(String key:MoveScopes.KEYS){
            if(path.matches(key+"\\.devices\\.\\d+"))return (Channel)graph.require(key+".track");
            if(path.matches(key+"\\.slot\\.devices\\.\\d+"))return cursorOwner(key+".owner");
        }
        throw new IllegalArgumentException("EVENT_OWNER_NOT_BOUND");
    }
    Channel cursorOwner(String path) {
        if(!(graph.require(path) instanceof CursorDevice cursor)||!cursor.exists().get())throw new IllegalArgumentException("EVENT_OWNER_NOT_READY");
        return cursor.channel();
    }
    String deviceContext(String path) {
        // Graph.context also contains global targeting cursors. Those must not
        // turn an unrelated target-bank navigation into a UI selection change.
        List<?> parts=graph.json.fromJson(graph.context(path),List.class);
        List<Object> ancestors=new ArrayList<>();for(Object part:parts)if(part instanceof List<?> p)ancestors.add(p);
        return graph.json.toJson(List.of(path,owner(path).channelId().get(),ancestors));
    }
    void direct(String path,String id,Map<String,Object> parameter,Collection<String> observedIds) {
        try{
            if(id==null||id.isBlank()||observedIds==null||!observedIds.contains(id)||!id.equals(parameter.get("id"))||!(parameter.get("normalized") instanceof Number n)||!Double.isFinite(n.doubleValue())||n.doubleValue()<0||n.doubleValue()>1||!(parameter.get("revision") instanceof Number revision)||revision.longValue()<1)throw new IllegalArgumentException("EVENT_VALUE_NOT_OBSERVED");
            Map<String,Object> data=ScopedEvents.scope(graph,()->{
                if(!(graph.require(path) instanceof Device d)||!d.exists().get())throw new IllegalArgumentException("EVENT_DEVICE_NOT_READY");
                Channel channel=owner(path);String trackId=channel.channelId().get();if(!channel.exists().get()||trackId==null||trackId.isBlank())throw new IllegalArgumentException("EVENT_OWNER_NOT_READY");
                long epoch=graph.revisions.getOrDefault(path+".parameters",0L);if(epoch<1)throw new IllegalArgumentException("EVENT_PARAMETER_LIST_NOT_OBSERVED");
                Map<String,Object> result=new LinkedHashMap<>();result.put("source","public_direct_parameter_observer");result.put("binding",path);result.put("deviceContext",deviceContext(path));result.put("trackId",trackId);result.put("parameterId",id);result.put("normalized",n.doubleValue());result.put("observedRevision",revision.longValue());result.put("parameterListRevision",epoch);result.put("callbackAt",parameter.get("observedAt"));return result;
            });
            String key=graph.json.toJson(List.of(data.get("projectRootId"),data.get("deviceContext"),id));
            pending.remove(key);
            if(pending.size()>=limit){discarded+=pending.size();pending.clear();gap=true;}
            pending.put(key,data);
            recent.remove(key);if(recent.size()>=limit){recent.remove(recent.keySet().iterator().next());gap=true;}recent.put(key,data);
        }catch(IllegalArgumentException e){rejected++;gap=true;}
    }
    Map<String,Object> selectedDevice() {
        return ScopedEvents.scope(graph,()->{
            if(!(graph.nodes.get("eventDevice") instanceof PinnableCursorDevice device))throw new IllegalArgumentException("EVENT_SELECTION_NOT_BOUND");
            if(!Boolean.FALSE.equals(graph.read("eventDevice.isPinned","normalized")))throw new IllegalArgumentException("EVENT_SELECTION_PINNED");
            boolean exists=(boolean)graph.read("eventDevice.exists","normalized");
            // No selected device still has a known UI track. Its absent device's
            // channel cannot supply that baseline; use the independent UI-follow track.
            Channel channel;if(exists)channel=owner("eventDevice");else if(graph.nodes.get("eventTrack") instanceof Channel track&&track.exists().get())channel=track;else throw new IllegalArgumentException("EVENT_OWNER_NOT_READY");
            String id=exists?channel.channelId().get():(String)graph.read("eventTrack.channelId","normalized");if(!channel.exists().get()||id==null||id.isBlank()||!exists&&!Boolean.TRUE.equals(graph.read("eventTrack.exists","normalized")))throw new IllegalArgumentException("EVENT_OWNER_NOT_READY");
            Integer index=null;if(exists){Object position=graph.read("eventDevice.position","normalized");if(!(position instanceof Number n)||n.intValue()<0)throw new IllegalArgumentException("EVENT_POSITION_NOT_OBSERVED");index=n.intValue();}
            // Names and parameter-list revisions can change on the same selected device.
            // They cannot be evidence that the selected binding changed.
            String selectedContext=graph.json.toJson(List.of("eventDevice",id,exists?index:"NO_SELECTED_DEVICE"));
            long revision=0;for(String key:List.of("eventDevice.exists","eventDevice.isPinned","eventDevice.name","eventDevice.position","eventDevice.channel.channelId"))revision+=graph.revisions.getOrDefault(key,0L);
            for(String key:List.of("eventTrack.exists","eventTrack.channelId"))revision+=graph.revisions.getOrDefault(key,0L);
            if(revision<1)throw new IllegalArgumentException("EVENT_SELECTION_NOT_OBSERVED");
            Map<String,Object> result=new LinkedHashMap<>();result.put("source","public_selected_device_cursor_observer");result.put("cursorBinding","eventDevice");result.put("followMode","FOLLOW_SELECTION");result.put("pinned",false);result.put("selected",exists);result.put("position",index);result.put("positionKnown",exists);result.put("deviceContext",selectedContext);result.put("trackId",id);result.put("observedRevision",revision);result.put("stableDeviceIdKnown",false);return result;
        });
    }
    List<Map<String,Object>> drain(int maximum) {
        if(maximum<1||maximum>128)throw new IllegalArgumentException("INVALID_EVENT_BATCH");
        List<Map<String,Object>> result=new ArrayList<>();
        for(Iterator<Map.Entry<String,Map<String,Object>>> it=pending.entrySet().iterator();it.hasNext()&&result.size()<maximum;){
            Map<String,Object> data=it.next().getValue();it.remove();String path=(String)data.get("binding");
            try{
                if(!Objects.equals(data.get("projectRootId"),graph.read("project.getRootTrackGroup.channelId","normalized"))||!Objects.equals(data.get("projectName"),graph.read("application.projectName","normalized"))||!Objects.equals(data.get("deviceContext"),deviceContext(path))||!Objects.equals(data.get("trackId"),owner(path).channelId().get())||!Objects.equals(data.get("parameterListRevision"),graph.revisions.getOrDefault(path+".parameters",0L)))throw new IllegalArgumentException("STALE_EVENT_BINDING");
                result.add(Map.of("event","device.direct_parameter_changed","data",data));
            }catch(IllegalArgumentException e){discarded++;gap=true;}
        }
        return result;
    }
    Map<String,Object> gapMessage() {
        if(!gap)return null;
        Map<String,Object> data=ScopedEvents.scope(graph,()->Map.of("source","public_api_observer_and_current_getters","reason","NATIVE_EVENT_OBSERVATION_GAP","baselineRequired",true));gap=false;
        return Map.of("event","stream.gap","data",data);
    }
    void reset(){discarded+=pending.size();pending.clear();gap=true;}
    void reseed(){pending.clear();pending.putAll(recent);gap=true;}
    List<String> valueBindings(){
        return graph.nodes.keySet().stream().filter(path->path.endsWith(".playingNotes")&&Graph.valueObject(graph.nodes.get(path)) instanceof PlayingNoteArrayValue||path.equals("transport.playPosition")||path.equals("transport.isPlaying")||path.matches("(?:tracks\\.\\d+|cursorTrack|master)\\.(?:volume|mute)")||path.matches("(?:tracks\\.\\d+|cursorTrack)\\.clips\\.\\d+\\.(?:isPlaying|isRecording)")||path.matches("(?:browserResults\\.\\d+|browserFilters\\.[a-zA-Z]+\\.\\d+)\\.isSelected")).toList();
    }
}
