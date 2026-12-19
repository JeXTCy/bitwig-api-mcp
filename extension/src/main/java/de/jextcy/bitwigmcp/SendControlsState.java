package de.jextcy.bitwigmcp;

import com.google.gson.JsonObject;
import java.util.*;

/** Existing SendBank capture plus observed CAS preconditions for mode/enable setters. */
final class SendControlsState {
    static final int VERSION=1;
    static final List<String> TRANSPORT=List.of("transport.isPlaying","transport.isArrangerRecordEnabled","transport.isArrangerAutomationWriteEnabled","transport.isClipLauncherAutomationWriteEnabled");
    record Sample(SendBankState.Capture capture,Map<String,Object> data){}
    static Sample sample(Graph g,JsonObject r){
        String owner=SendValueState.text(r,"path",1024);
        if(!owner.matches("(?:tracks\\.[0-9]+|cursorTrack)"))throw new IllegalArgumentException("INVALID_CHANNEL_TARGET");
        String id=SendValueState.text(r,"expectedChannelId",256),name=SendValueState.text(r,"expectedSendName",1024);
        double requestedIndex=ValueIncrement.number(r.get("sendIndex"));
        if(requestedIndex<0||requestedIndex!=Math.rint(requestedIndex)||requestedIndex>Integer.MAX_VALUE)throw new IllegalArgumentException("VALUE_OUT_OF_RANGE");
        int index=(int)requestedIndex;SendBankState.Capture capture=SendBankState.capture(g,owner,id);Map<String,Object> bank=capture.data();
        if(!SendValueState.text(r,"expectedProjectRootId",256).equals(bank.get("projectRootId"))||!SendValueState.text(r,"expectedProjectName",1024).equals(bank.get("project")))throw new IllegalArgumentException("STALE_TARGET");
        Map<?,?> item=null;for(Object candidate:(List<?>)bank.get("items")){Map<?,?> row=(Map<?,?>)candidate;if(((Number)row.get("index")).intValue()==index)item=row;}
        if(item==null||!Boolean.TRUE.equals(item.get("exists"))||!name.equals(item.get("name")))throw new IllegalArgumentException("SEND_NOT_FOUND");
        String send=(String)item.get("handle");int offset=((Number)bank.get("offset")).intValue();
        if(!send.equals(owner+".sends."+(index-offset)))throw new IllegalArgumentException("SEND_BANK_BINDING_INVALID");
        SendBankState.Frame f=capture.frame();
        List<String> paths=new ArrayList<>(List.of("project.getRootTrackGroup.channelId","application.projectName","project.getRootTrackGroup.exists",owner+".exists",owner+".channelId",owner+".name",owner+".sendBank.exists",owner+".sendBank.scrollPosition",owner+".sendBank.itemCount",send+".exists",send+".name",send+".hasAutomation",send+".sendMode",send+".isEnabled"));
        paths.addAll(TRANSPORT);List<Object> preconditions=new ArrayList<>();Map<String,Object> identity=new LinkedHashMap<>(),activity=new LinkedHashMap<>();
        for(String path:paths){Object value=f.read(path);long revision=g.revisions.getOrDefault(path,0L);preconditions.add(Map.of("path",path,"value",value,"observedRevision",revision));
            if(!path.equals(send+".sendMode")&&!path.equals(send+".isEnabled"))identity.put(path,List.of(value,revision));
            if(TRANSPORT.contains(path)||path.equals(send+".hasAutomation")){if(!(value instanceof Boolean))throw new IllegalArgumentException("SEND_VALUE_NOT_READY");activity.put(path,value);}
        }
        Map<String,Object> data=new LinkedHashMap<>();data.put("project",bank.get("project"));data.put("projectRootId",bank.get("projectRootId"));data.put("channelId",id);data.put("path",owner);data.put("sendIndex",index);data.put("sendName",name);data.put("sendPath",send);data.put("identity",identity);data.put("activity",activity);data.put("preconditions",preconditions);
        data.put("values",Map.of("sendMode",item.get("sendMode"),"enabled",item.get("enabled")));data.put("contexts",Map.of("sendMode",g.context(send+".sendMode"),"enabled",g.context(send+".isEnabled")));data.put("level",item.get("normalized"));data.put("isPreFader",item.get("isPreFader"));return new Sample(capture,data);
    }
    static Map<String,Object> read(Graph g,JsonObject r){
        Sample first=sample(g,r),last=sample(g,r);
        if(!first.capture.frame().observed.equals(last.capture.frame().observed)||!first.data.equals(last.data))throw new IllegalArgumentException("CONCURRENT_CHANGE");
        Map<String,Object> a=first.capture.frame().bindings,b=last.capture.frame().bindings;
        if(!a.keySet().equals(b.keySet()))throw new IllegalArgumentException("STALE_TARGET");for(String key:a.keySet())if(a.get(key)!=b.get(key))throw new IllegalArgumentException("STALE_TARGET");
        return Map.of("success",true,"verified",true,"executed",false,"data",last.data,"sendControlsVersion",VERSION,"getterPasses",2,"getterPassScope","same_controller_thread","selectionChanged",false,"bankPagingChanged",false,"destinationIdentityVerified",false);
    }
}
