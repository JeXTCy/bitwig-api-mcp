package de.jextcy.bitwigmcp;
import com.bitwig.extension.controller.api.*;
import com.google.gson.JsonObject;
import java.util.*;

/** Public SendBank getter window with observed owner/metadata; never changes selection, paging or levels. */
final class SendBankState {
    static final class Frame {
        final Graph g;
        final Map<String,Object> observed=new LinkedHashMap<>(),bindings=new LinkedHashMap<>();
        Frame(Graph graph){g=graph;}
        Object read(String p){
            Object v=g.read(p,"normalized");long revision=g.revisions.getOrDefault(p,0L);
            if(revision<1)throw new IllegalArgumentException("OBSERVATION_NOT_READY");
            if(v==null)throw new IllegalArgumentException("SEND_VALUE_NOT_READY");
            observed.put(p,List.of(v,revision));bindings.put(p,g.nodes.get(p));return v;
        }
        int integer(String p){Object v=read(p);if(!(v instanceof Number n)||!Double.isFinite(n.doubleValue())||n.doubleValue()!=n.intValue()||n.intValue()<0)throw new IllegalArgumentException("SEND_BANK_SCOPE_INVALID");return n.intValue();}
        boolean bool(String p){Object v=read(p);if(!(v instanceof Boolean b))throw new IllegalArgumentException("SEND_VALUE_NOT_READY");return b;}
        String text(String p){Object v=read(p);if(!(v instanceof String s))throw new IllegalArgumentException("SEND_VALUE_NOT_READY");return s;}
        double number(String p){Object v=read(p);if(!(v instanceof Number n)||!Double.isFinite(n.doubleValue()))throw new IllegalArgumentException("SEND_VALUE_NOT_READY");return n.doubleValue();}
    }
    record Capture(Map<String,Object> data,Frame frame){}
    static Capture capture(Graph g,String path,String expectedId){
        Frame f=new Frame(g);
        String root=ProjectIdentity.ROOT;
        if(!f.bool(root+".exists"))throw new IllegalArgumentException("PROJECT_NOT_READY");
        String project=f.text("application.projectName"),rootId=f.text(root+".channelId");
        if(project.isBlank()||rootId.isBlank())throw new IllegalArgumentException("PROJECT_NOT_READY");
        if(!(g.require(path) instanceof Channel channel))throw new IllegalArgumentException("INVALID_CHANNEL_TARGET");
        if(!g.channelsWithSends.contains(channel))throw new IllegalArgumentException("BINDING_NOT_CONFIGURED");
        if(!f.bool(path+".exists"))throw new IllegalArgumentException("TARGET_NOT_FOUND");
        String id=f.text(path+".channelId"),name=f.text(path+".name");
        if(!id.equals(expectedId))throw new IllegalArgumentException("STALE_TARGET");
        String bankPath=path+".sendBank";
        if(!(g.require(bankPath) instanceof SendBank bank)||channel.sendBank()!=bank||!f.bool(bankPath+".exists"))throw new IllegalArgumentException("SEND_BANK_BINDING_INVALID");
        f.bindings.put(path,channel);f.bindings.put(bankPath,bank);f.bindings.put(root,g.nodes.get(root));
        int capacity=bank.getCapacityOfBank(),size=bank.getSizeOfBank();
        if(capacity<1||capacity>256||size<1||size>capacity)throw new IllegalArgumentException("SEND_BANK_WINDOW_OUT_OF_RANGE");
        f.observed.put("bankDimensions",List.of(capacity,size));
        int count=f.integer(bankPath+".itemCount"),offset=f.integer(bankPath+".scrollPosition");
        if(count>0&&offset>=count||count==0&&offset!=0)throw new IllegalArgumentException("SEND_BANK_SCOPE_INVALID");
        List<Object> items=new ArrayList<>();
        for(int slot=0;slot<size;slot++){
            String p=path+".sends."+slot;
            if(!(g.nodes.get(p) instanceof Send send)||bank.getItemAt(slot)!=send)throw new IllegalArgumentException("SEND_BANK_BINDING_INVALID");
            f.bindings.put(p,send);boolean exists=f.bool(p+".exists");long index=(long)offset+slot;
            if(index>=count&&exists)throw new IllegalArgumentException("SEND_BANK_WINDOW_INCOMPLETE");
            if(index>=count)continue;
            Map<String,Object> item=new LinkedHashMap<>();
            item.put("index",index);item.put("slot",slot);item.put("handle",p);item.put("exists",exists);item.put("destinationId",null);item.put("destinationIdentityVerified",false);
            if(exists){
                SettableRangedValue value=send.value();if(value==null)throw new IllegalArgumentException("SEND_VALUE_NOT_READY");
                f.bindings.put(p+"#valueReceiver",value);
                String sendName=f.text(p+".name");
                // Graph.register marks this public value interested during init. The API
                // permits get() without an initial observer callback. Do not manufacture
                // an observer revision or relax Graph.read's general readiness guard.
                double normalized=value.get();
                if(!Double.isFinite(normalized))throw new IllegalArgumentException("SEND_VALUE_NOT_READY");
                if(normalized<0||normalized>1)throw new IllegalArgumentException("SEND_VALUE_OUT_OF_RANGE");
                long normalizedRevision=g.revisions.getOrDefault(p,0L);
                f.observed.put(p+"#normalizedGetter",List.of(normalized,normalizedRevision));
                // getRaw has no universal physical scale; keep its actual value separately.
                double raw=value.getRaw();if(!Double.isFinite(raw))throw new IllegalArgumentException("SEND_VALUE_NOT_READY");f.observed.put(p+"#raw",raw);
                if(send.value()!=value)throw new IllegalArgumentException("SEND_BANK_BINDING_INVALID");
                item.put("name",sendName);item.put("normalized",normalized);item.put("raw",raw);item.put("display",f.text(p+".displayedValue"));
                item.put("isPreFader",f.bool(p+".isPreFader"));String mode=f.text(p+".sendMode");if(!Set.of("AUTO","PRE","POST").contains(mode))throw new IllegalArgumentException("SEND_VALUE_NOT_READY");item.put("sendMode",mode);item.put("enabled",f.bool(p+".isEnabled"));item.put("hasAutomation",f.bool(p+".hasAutomation"));
                Object color=f.read(p+".sendChannelColor");
                if(!(color instanceof List<?> rgba)||rgba.size()!=4||rgba.stream().anyMatch(v->!(v instanceof Number n)||!Double.isFinite(n.doubleValue())||n.doubleValue()<0||n.doubleValue()>1))throw new IllegalArgumentException("SEND_VALUE_NOT_READY");
                item.put("sendChannelColor",color);item.put("observedRevision",normalizedRevision);
                item.put("normalizedSource","SettableRangedValue.get");item.put("normalizedObserverReady",normalizedRevision>0);
                item.put("rawUnit",null);item.put("rawRangeKnown",false);
            }
            items.add(item);
        }
        Map<String,Object> inputs=new LinkedHashMap<>();
        if(channel instanceof Track){
            String source=path+".sourceSelector";
            for(String field:List.of("hasNoteInputSelected","hasAudioInputSelected")){
                String key=source+"."+field;boolean bound=g.nodes.containsKey(key);inputs.put(field+"Known",bound);
                if(bound)inputs.put(field,f.bool(key));
            }
        }
        inputs.put("routingTargetsListed",false);inputs.put("selectedInputIdentityVerified",false);
        Map<String,Object> data=new LinkedHashMap<>();data.put("project",project);data.put("projectRootId",rootId);data.put("channelId",id);data.put("channelName",name);data.put("path",path);
        data.put("bankPath",bankPath);data.put("offset",offset);data.put("totalCount",count);data.put("capacity",capacity);data.put("windowSize",size);data.put("items",items);
        data.put("completeBankWindowCoverage",offset==0&&count<=size);data.put("inputStatus",inputs);data.put("routingMatrixComplete",false);data.put("atomic",false);data.put("selectionChanged",false);data.put("bankPagingChanged",false);
        data.put("verifiedScope","public_send_getter_window_with_observed_metadata_and_owner_root_binding");
        data.put("getterPasses",2);data.put("getterPassScope","same_controller_thread");data.put("laterControllerTickReadback",false);
        data.put("context",g.json.toJson(f.observed));return new Capture(data,f);
    }
    static Map<String,Object> read(Graph g,JsonObject request){
        try{
            for(String key:List.of("path","expectedChannelId"))if(!request.has(key)||!request.get(key).isJsonPrimitive()||!request.get(key).getAsJsonPrimitive().isString())throw new IllegalArgumentException("INVALID_ARGUMENTS");
            String path=Extension.str(request,"path",""),id=Extension.str(request,"expectedChannelId","");
            if(path.isBlank()||path.length()>1024||id.isBlank()||id.length()>256)throw new IllegalArgumentException("INVALID_ARGUMENTS");
            Capture before=capture(g,path,id),after=capture(g,path,id);
            if(!before.frame.observed.equals(after.frame.observed)||before.frame.bindings.size()!=after.frame.bindings.size()||before.frame.bindings.entrySet().stream().anyMatch(e->after.frame.bindings.get(e.getKey())!=e.getValue()))throw new IllegalArgumentException("STALE_TARGET");
            Map<String,Object> result=new LinkedHashMap<>();result.put("success",true);result.put("verified",true);result.put("executed",false);result.put("state","OBSERVED_STATE_VERIFIED");result.put("data",after.data);result.put("readAt",System.currentTimeMillis());return result;
        }catch(Exception e){
            String code=e.getMessage()==null?"READBACK_FAILED":e.getMessage().split(":",2)[0];if(!code.matches("[A-Z_]+"))code="READBACK_FAILED";
            Map<String,Object> result=new LinkedHashMap<>(Extension.error(code,"Öffentliches Send-Fenster oder beobachtete Zielbindung nicht bestätigt; aktuelle Handles und Beobachter prüfen."));result.put("executed",false);return result;
        }
    }
}
