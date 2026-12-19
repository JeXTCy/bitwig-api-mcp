package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import java.util.*;

/** Independent, bounded source/destination banks: target navigation cannot rebind source handles. */
final class MoveScopes {
    static final List<String> KEYS=List.of("moveOrigin","moveTarget");
    static void register(Graph graph,ControllerHost host){
        for(String key:KEYS){
            CursorTrack track=host.createCursorTrack("jextcy-"+key,"MCP "+key,0,0,false);
            channel(graph,key+".track",track);graph.register(key+".track.isPinned",track.isPinned(),0);
            PinnableCursorDevice owner=track.createCursorDevice("jextcy-"+key+"-owner","MCP "+key+" Owner",0,CursorDeviceFollowMode.FIRST_DEVICE);
            device(graph,key+".owner",owner);graph.register(key+".owner.isPinned",owner.isPinned(),0);
            channel(graph,key+".owner.channel",owner.channel());
            graph.register(key+".owner.hasLayers",owner.hasLayers(),0);graph.register(key+".owner.hasDrumPads",owner.hasDrumPads(),0);graph.register(key+".owner.slotNames",owner.slotNames(),0);
            bank(graph,key+".devices",track.createDeviceBank(16));
            DeviceLayerBank layers=owner.createLayerBank(8);bankMetadata(graph,key+".layers",layers);
            for(int i=0;i<8;i++){DeviceLayer layer=(DeviceLayer)layers.getItemAt(i);String path=key+".layers."+i;channel(graph,path,layer);bank(graph,path+".devices",layer.createDeviceBank(8));}
            DrumPadBank pads=owner.createDrumPadBank(16);bankMetadata(graph,key+".pads",pads);
            for(int i=0;i<16;i++){Channel pad=(Channel)pads.getItemAt(i);String path=key+".pads."+i;channel(graph,path,pad);bank(graph,path+".devices",pad.createDeviceBank(8));}
            registerSlot(graph,key+".slot",owner);
            for(var entry:new ArrayList<>(graph.nodes.entrySet()))if(entry.getKey().startsWith(key+".")&&entry.getValue() instanceof Device target&&target!=owner)graph.register(key+".owner.equals."+entry.getKey(),owner.createEqualsValue(target),0);
            graph.register(key+".owner.equals.deviceProbe",owner.createEqualsValue((Device)graph.nodes.get("deviceProbe")),0);
        }
        CursorTrack origin=(CursorTrack)graph.nodes.get("moveOrigin.track");
        PinnableCursorDevice reference=origin.createCursorDevice("jextcy-move-reference","MCP Move Reference",0,CursorDeviceFollowMode.FIRST_DEVICE);
        device(graph,"moveReference",reference);graph.register("moveReference.isPinned",reference.isPinned(),0);
        channel(graph,"moveReference.channel",reference.channel());
        for(var entry:new ArrayList<>(graph.nodes.entrySet()))if(KEYS.stream().anyMatch(key->entry.getKey().startsWith(key+"."))&&entry.getValue() instanceof Device target)graph.register("moveReference.equals."+entry.getKey(),reference.createEqualsValue(target),0);
        PinnableCursorDevice a=(PinnableCursorDevice)graph.nodes.get("moveOrigin.owner"),b=(PinnableCursorDevice)graph.nodes.get("moveTarget.owner");
        graph.register("moveOrigin.owner.equals.moveTarget.owner",a.createEqualsValue(b),0);
    }
    static void registerSlot(Graph graph,String path,Device owner){
        // The public factory promises DeviceSlot, not CursorDeviceSlot.
        DeviceSlot slot=owner.getCursorSlot();graph.register(path,slot,0);graph.register(path+".exists",slot.exists(),0);graph.register(path+".name",slot.name(),0);
        graph.register(path+".endOfDeviceChainInsertionPoint",slot.endOfDeviceChainInsertionPoint(),0);bank(graph,path+".devices",slot.createDeviceBank(16));
    }
    static void channel(Graph g,String path,Channel channel){
        g.register(path,channel,0);g.register(path+".exists",channel.exists(),0);g.register(path+".channelId",channel.channelId(),0);g.register(path+".name",channel.name(),0);
        g.register(path+".endOfDeviceChainInsertionPoint",channel.endOfDeviceChainInsertionPoint(),0);
    }
    static void device(Graph g,String path,Device device){
        g.register(path,device,0);g.register(path+".exists",device.exists(),0);g.register(path+".name",device.name(),0);g.register(path+".position",device.position(),0);
        g.register(path+".deviceType",device.deviceType(),0);g.register(path+".isPlugin",device.isPlugin(),0);g.register(path+".isEnabled",device.isEnabled(),0);
        g.register(path+".beforeDeviceInsertionPoint",device.beforeDeviceInsertionPoint(),0);g.register(path+".afterDeviceInsertionPoint",device.afterDeviceInsertionPoint(),0);
    }
    static void bankMetadata(Graph g,String path,Bank bank){g.register(path,bank,0);g.register(path+".exists",bank.exists(),0);g.register(path+".itemCount",bank.itemCount(),0);g.register(path+".scrollPosition",bank.scrollPosition(),0);}
    static void bank(Graph g,String path,DeviceBank bank){bankMetadata(g,path,bank);for(int i=0;i<bank.getCapacityOfBank();i++)device(g,path+"."+i,(Device)bank.getItemAt(i));}
    static boolean cursorPin(String path){return path.equals("moveReference.isPinned")||path.matches("move(?:Origin|Target)\\.(?:owner|track)\\.isPinned");}
    static boolean cursorEquality(String path){return path.startsWith("moveReference.equals.")||path.matches("move(?:Origin|Target)\\.owner\\.equals\\..+");}
    static String ownerPath(String path){
        for(String key:KEYS)for(String branch:List.of("layers","pads","slot"))if(path.equals(key+"."+branch)||path.startsWith(key+"."+branch+"."))return key+".owner";
        return "cursorDevice";
    }
}
