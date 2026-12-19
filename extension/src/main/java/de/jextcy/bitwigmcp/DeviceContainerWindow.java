package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.util.*;

/** Absolute paging of init-bound probe banks. Scrolling never proves recycled item metadata. */
final class DeviceContainerWindow {
    static final class Epoch {
        final String bank,anchor;final int offset;final Map<String,Object> refs;final Map<String,Long> revisions;
        long confirmedOffsetRevision;boolean ready;
        Epoch(Graph g,Sample before,int requested){bank=before.bank;anchor=before.anchor;offset=requested;refs=new LinkedHashMap<>();revisions=new LinkedHashMap<>();
            for(var e:DeviceContainerNavigation.require(g).objects().entrySet())if(itemPath(bank,e.getKey())){refs.put(e.getKey(),e.getValue());if(e.getValue() instanceof Value)revisions.put(e.getKey(),g.revisions.getOrDefault(e.getKey(),0L));}}
    }
    static boolean itemPath(String bank,String path){if(!path.startsWith(bank+"."))return false;String child=path.substring(bank.length()+1).split("\\.",2)[0];return child.matches("[0-9]+");}
    static void requireReady(Graph g,String path){for(Epoch e:g.deviceContainerWindowEpochs.values())if(itemPath(e.bank,path)){
        if(!e.ready)throw new IllegalArgumentException("CONTAINER_WINDOW_READ_REQUIRED");
        if(!Objects.equals(g.revisions.get(e.bank+".scrollPosition"),e.confirmedOffsetRevision))throw new IllegalArgumentException("STALE_CONTAINER_WINDOW");
        String suffix=path.substring(e.bank.length()+1);int nested=suffix.indexOf(".devices");
        if(nested>=0){String childBank=e.bank+"."+suffix.substring(0,nested)+".devices";String target="";int split=path.indexOf(".devices.");if(split>=0)target=path.substring(0,split+9)+path.substring(split+9).split("\\.",2)[0];
            for(var entry:e.revisions.entrySet()){String p=entry.getKey();boolean header=p.equals(childBank+".exists")||p.equals(childBank+".itemCount")||p.equals(childBank+".scrollPosition");
                if((header||!target.isEmpty()&&(p.equals(target+".exists")||p.equals(target+".name")||p.equals(target+".position")))&&g.revisions.getOrDefault(p,0L)<=entry.getValue())throw new IllegalArgumentException("CONTAINER_ITEM_CALLBACK_PENDING");
            }
        }
    }}
    static final class Sample {
        final DeviceContainerNavigation.Sample observed=new DeviceContainerNavigation.Sample();
        String bank,context,anchor;Bank receiver;int count,offset,capacity;boolean channels;
        Map<String,Object> data(){return observed.data;}
    }
    static void bankEdges(Graph g,CommandEvidence.Frame f,String path,Bank bank){
        DrumPadMix.edge(g,f,path+".exists","ObjectProxy.exists()",bank::exists);
        DrumPadMix.edge(g,f,path+".itemCount","Bank.itemCount()",bank::itemCount);
        DrumPadMix.edge(g,f,path+".scrollPosition","Scrollable.scrollPosition()",((Scrollable)bank)::scrollPosition);
    }
    static Sample snapshot(Graph g,CommandEvidence.Frame f,JsonObject r,boolean items){
        var bindings=DeviceContainerNavigation.require(g);String kind=Extension.str(r,"kind",""),scope=Extension.str(r,"scope","devices");
        if(!Set.of("layer","pad","slot").contains(kind)||!Set.of("containers","devices").contains(scope)||kind.equals("slot")&&scope.equals("containers"))throw new IllegalArgumentException("INVALID_ARGUMENTS");
        JsonObject featureRequest=new JsonObject();featureRequest.addProperty("kind","features");
        var source=DeviceContainerNavigation.snapshot(g,f,featureRequest,false);Sample s=new Sample();var o=s.observed;
        o.rows.add(List.of("source",source.context));o.rows.add(List.of("selector",kind,scope,r.has("index")?BrowserControls.integer(r,"index"):-1,Extension.str(r,"slotName","")));
        s.channels=scope.equals("containers");String feature=kind.equals("layer")?"hasLayers":kind.equals("pad")?"hasDrumPads":"hasSlots";
        if(!Boolean.TRUE.equals(source.data.get("deviceProbe."+feature)))throw new IllegalArgumentException("DEVICE_CONTAINER_UNAVAILABLE");
        if(kind.equals("slot")){
            if(r.has("index"))throw new IllegalArgumentException("INVALID_ARGUMENTS");String name=DevicePresets.text(r,"slotName");
            if(Collections.frequency((List<?>)source.data.get("deviceProbe.slotNames"),name)!=1)throw new IllegalArgumentException("DEVICE_SLOT_NOT_FOUND");
            String p=DeviceContainerNavigation.SLOT;DeviceContainerNavigation.receiver(g,o,p);DeviceSlot slot=(DeviceSlot)g.nodes.get(p);
            DrumPadMix.edge(g,f,p,"Device.getCursorSlot()",bindings.probe()::getCursorSlot);
            DrumPadMix.edge(g,f,p+".exists","ObjectProxy.exists()",slot::exists);DrumPadMix.edge(g,f,p+".name","DeviceChain.name()",slot::name);
            if(!Boolean.TRUE.equals(DeviceContainerNavigation.sample(g,f,o,p+".exists"))||!name.equals(DeviceContainerNavigation.sample(g,f,o,p+".name")))throw new IllegalArgumentException("EXPLICIT_SELECTED_SLOT_REQUIRED");s.bank=p+".devices";
        }else{
            if(r.has("slotName"))throw new IllegalArgumentException("INVALID_ARGUMENTS");String p=kind.equals("layer")?DeviceContainerNavigation.LAYERS:DeviceContainerNavigation.PADS;
            DeviceContainerNavigation.receiver(g,o,p);Bank bank=(Bank)g.nodes.get(p);bankEdges(g,f,p,bank);
            int count=(int)DeviceContainerNavigation.sample(g,f,o,p+".itemCount"),offset=(int)DeviceContainerNavigation.sample(g,f,o,p+".scrollPosition");
            if(!Boolean.TRUE.equals(DeviceContainerNavigation.sample(g,f,o,p+".exists")))throw new IllegalArgumentException("DEVICE_CONTAINER_UNAVAILABLE");
            if(s.channels){if(r.has("index"))throw new IllegalArgumentException("INVALID_ARGUMENTS");s.bank=p;}
            else{
                int index=BrowserControls.integer(r,"index"),local=index-offset,capacity=DeviceContainerNavigation.capacity(g,f,p,bank);
                if(count<0||offset<0||index<0||index>=count||local<0||local>=capacity)throw new IllegalArgumentException("CONTAINER_OUTSIDE_BOUND_WINDOW");
                String channelPath=p+"."+local;requireReady(g,channelPath);DeviceContainerNavigation.receiver(g,o,channelPath);Channel channel=(Channel)g.nodes.get(channelPath);final int at=local;
                DrumPadMix.edge(g,f,channelPath,"Bank.getItemAt(int)",()->bank.getItemAt(at));channelEdges(g,f,channelPath,channel);
                if(!Boolean.TRUE.equals(DeviceContainerNavigation.sample(g,f,o,channelPath+".exists")))throw new IllegalArgumentException("DEVICE_CONTAINER_UNAVAILABLE");
                for(String key:List.of("name","channelId"))if(((String)DeviceContainerNavigation.sample(g,f,o,channelPath+"."+key)).isBlank())throw new IllegalArgumentException("OBSERVATION_NOT_READY");
                s.bank=channelPath+".devices";
            }
        }
        DeviceContainerNavigation.receiver(g,o,s.bank);if(!(g.nodes.get(s.bank) instanceof Bank bank)||!(bank instanceof Scrollable))throw new IllegalArgumentException("CONTAINER_BANK_UNAVAILABLE");s.receiver=bank;
        bankEdges(g,f,s.bank,bank);s.capacity=DeviceContainerNavigation.capacity(g,f,s.bank,bank);
        if(!Boolean.TRUE.equals(DeviceContainerNavigation.sample(g,f,o,s.bank+".exists")))throw new IllegalArgumentException("DEVICE_CONTAINER_UNAVAILABLE");
        s.count=(int)DeviceContainerNavigation.sample(g,f,o,s.bank+".itemCount");s.offset=(int)DeviceContainerNavigation.sample(g,f,o,s.bank+".scrollPosition");
        if(s.count<0||(s.count==0?s.offset!=0:s.offset<0||s.offset>=s.count))throw new IllegalArgumentException("CONTAINER_WINDOW_NOT_READY");
        List<Object> stable=new ArrayList<>();for(Object row:o.rows){if(row instanceof List<?> a&&a.get(0).equals(s.bank+".scrollPosition"))stable.add(List.of(a.get(0),a.get(3)));else stable.add(row);}s.anchor=BrowserDeviceCommit.digest(g.json.toJson(stable));
        String header=g.json.toJson(o.rows),scrollContext=BrowserDeviceCommit.digest(header);
        List<Map<String,Object>> visible=new ArrayList<>();
        if(items)for(int i=0;i<Math.min(s.capacity,s.count-s.offset);i++){
            String p=s.bank+"."+i;DeviceContainerNavigation.receiver(g,o,p);final int at=i;DrumPadMix.edge(g,f,p,"Bank.getItemAt(int)",()->bank.getItemAt(at));
            List<String> fields=s.channels?List.of("exists","name","channelId"):List.of("exists","name","position");
            if(s.channels){if(!(g.nodes.get(p) instanceof Channel c))throw new IllegalArgumentException("CHANNEL_BINDING_MISMATCH");channelEdges(g,f,p,c);}
            else{if(!(g.nodes.get(p) instanceof Device d))throw new IllegalArgumentException("DEVICE_BINDING_MISMATCH");DrumPadMix.edge(g,f,p+".exists","ObjectProxy.exists()",d::exists);DrumPadMix.edge(g,f,p+".name","Device.name()",d::name);DrumPadMix.edge(g,f,p+".position","Device.position()",d::position);}
            Map<String,Object> item=new LinkedHashMap<>();item.put("index",s.offset+i);item.put("bankIndex",i);item.put("path",p);
            for(String key:fields){Object value=DeviceContainerNavigation.sample(g,f,o,p+"."+key);item.put(key,value);}
            if(!Boolean.TRUE.equals(item.get("exists"))||((String)item.get("name")).isBlank()||(s.channels?((String)item.get("channelId")).isBlank():(int)item.get("position")!=s.offset+i))throw new IllegalArgumentException("CONTAINER_WINDOW_NOT_READY");
            visible.add(item);
        }
        bankEdges(g,f,s.bank,bank);
        if(!source.context.equals(DeviceContainerNavigation.snapshot(g,f,featureRequest,false).context))throw new IllegalArgumentException("STALE_TARGET");
        for(var e:o.refs.entrySet())if(g.nodes.get(e.getKey())!=e.getValue()||bindings.objects().containsKey(e.getKey())&&bindings.objects().get(e.getKey())!=e.getValue())throw new IllegalArgumentException("STALE_TARGET");
        for(var e:o.revisions.entrySet())if(!Objects.equals(g.revisions.get(e.getKey()),e.getValue()))throw new IllegalArgumentException("STALE_TARGET");
        for(var epoch:g.deviceContainerWindowEpochs.values())if(!epoch.bank.equals(s.bank))for(var e:o.revisions.entrySet())if(itemPath(epoch.bank,e.getKey())&&e.getKey().contains(".devices.")&&e.getValue()<=epoch.revisions.getOrDefault(e.getKey(),0L))throw new IllegalArgumentException("CONTAINER_ITEM_CALLBACK_PENDING");
        if(items)freshItems(g,s);
        String encoded=g.json.toJson(o.rows);s.context=BrowserDeviceCommit.digest(encoded);o.data.put("context",s.context);o.data.put("guardFrameContext",encoded);o.data.put("scrollContext",scrollContext);o.data.put("scrollGuardFrameContext",header);o.data.put("source",source.data);o.data.put("observedRevisions",o.revisions);o.data.put("bankPath",s.bank);o.data.put("offset",s.offset);o.data.put("totalCount",s.count);o.data.put("capacity",s.capacity);o.data.put("items",items?visible:null);o.data.put("completeWindowCoverage",items&&s.offset==0&&s.count<=s.capacity);o.data.put("contextEncoding","sha256_of_exact_observed_frames");return s;
    }
    static void channelEdges(Graph g,CommandEvidence.Frame f,String p,Channel c){DrumPadMix.edge(g,f,p+".exists","ObjectProxy.exists()",c::exists);DrumPadMix.edge(g,f,p+".name","Channel.name()",c::name);DrumPadMix.edge(g,f,p+".channelId","Channel.channelId()",c::channelId);}
    static void freshItems(Graph g,Sample s){Epoch e=g.deviceContainerWindowEpochs.get(s.bank);if(e==null)return;
        if(!e.anchor.equals(s.anchor)||e.offset!=s.offset||e.confirmedOffsetRevision<=0||e.confirmedOffsetRevision!=s.observed.revisions.get(s.bank+".scrollPosition"))throw new IllegalArgumentException("STALE_CONTAINER_WINDOW");
        for(var entry:e.refs.entrySet())if(g.nodes.get(entry.getKey())!=entry.getValue())throw new IllegalArgumentException("STALE_TARGET");
        for(var entry:s.observed.revisions.entrySet())if(itemPath(s.bank,entry.getKey())&&entry.getValue()<=e.revisions.getOrDefault(entry.getKey(),0L))throw new IllegalArgumentException("CONTAINER_ITEM_CALLBACK_PENDING");
    }
    static final class Operation {
        final Graph g;final JsonObject request;final String action;final CommandEvidence.Frame mutation,getters=new CommandEvidence.Frame(new JsonObject());Sample before,actual;Epoch epoch;long tick;String failure,lastContext,phase="unavailable";int offset,passes;boolean done,dry,noOp,verified,items;
        Operation(Graph graph,JsonObject r,long initial){g=graph;request=r;action=Extension.str(r,"action","");tick=initial;mutation=g.evidence==null?new CommandEvidence.Frame(r):g.evidence;
            try{
                if(!Set.of("state","scroll").contains(action))throw new IllegalArgumentException("INVALID_ARGUMENTS");items=action.equals("state")&&(!r.has("includeItems")||BrowserControls.bool(r,"includeItems"));
                if(!action.equals("state")&&g.deviceContainerWritesUncertain)throw new IllegalArgumentException("DEVICE_CONTAINER_WRITES_UNCERTAIN");
                if(action.equals("state"))for(String key:List.of("context","offset","expectedCurrent","confirm","dryRun","acknowledgeWindowRetarget"))if(r.has(key))throw new IllegalArgumentException("INVALID_ARGUMENTS");
                before=actual=snapshot(g,getters,r,items);phase="preflight";
                if(action.equals("scroll")){
                    CursorDeviceControls.Operation.ack(r,"confirm");CursorDeviceControls.Operation.ack(r,"acknowledgeWindowRetarget");
                    if(!before.context.equals(Extension.str(r,"context","")))throw new IllegalArgumentException("STALE_TARGET");
                    if(before.offset!=BrowserControls.integer(r,"expectedCurrent"))throw new IllegalArgumentException("CONCURRENT_CHANGE");
                    offset=BrowserControls.integer(r,"offset");if(offset<0||offset>Math.max(0,before.count-1))throw new IllegalArgumentException("CONTAINER_OFFSET_OUT_OF_RANGE");
                    noOp=offset==before.offset;dry=r.has("dryRun")&&BrowserControls.bool(r,"dryRun");
                    if(!(g.nodes.get(before.bank+".scrollPosition") instanceof SettableIntegerValue))throw new IllegalArgumentException("CONTAINER_BANK_UNAVAILABLE");
                }
                actual=snapshot(g,getters,r,items);if(!before.context.equals(actual.context))throw new IllegalArgumentException("STALE_TARGET");
                if(action.equals("state")){done=verified=true;passes=2;if(items){Epoch current=g.deviceContainerWindowEpochs.get(before.bank);if(current!=null)current.ready=true;}return;}
                if(dry){done=true;return;}if(!noOp){epoch=new Epoch(g,before,offset);g.deviceContainerWindowEpochs.put(before.bank,epoch);g.browserCommitOrigin=null;String path=before.bank+".scrollPosition";SettableIntegerValue value=(SettableIntegerValue)g.nodes.get(path);CommandEvidence.dispatch(mutation,path,"SettableIntegerValue.set(int)",()->value.set(offset));}
            }catch(Exception e){fail(e);}
        }
        void fail(Exception e){done=true;verified=false;String code=e.getMessage()==null?"":e.getMessage().split(":",2)[0];failure=code.matches("[A-Z_]+")?code:"BITWIG_API_ERROR";if(mutation.executed()==null)failure="EXECUTION_UNKNOWN";else if(getters.executed()==null)failure="GUARD_READ_UNKNOWN";if(!Boolean.FALSE.equals(mutation.executed()))g.deviceContainerWritesUncertain=true;}
        boolean advance(long next){if(done)return true;if(next<=tick)return false;tick=next;try{
            actual=snapshot(g,getters,request,false);phase="later_readback";if(!before.anchor.equals(actual.anchor)||before.receiver!=actual.receiver)throw new IllegalArgumentException("STALE_TARGET");
            long revision=actual.observed.revisions.get(before.bank+".scrollPosition");boolean match=actual.offset==offset&&(noOp||revision>before.observed.revisions.get(before.bank+".scrollPosition"));
            passes=match?(Objects.equals(lastContext,actual.context)?passes+1:1):0;lastContext=match?actual.context:null;
            if(passes>=2){done=verified=true;if(epoch!=null)epoch.confirmedOffsetRevision=revision;}return done;
        }catch(Exception e){fail(e);return true;}}
        Map<String,Object> result(){if(!done&&!Boolean.FALSE.equals(mutation.executed()))g.deviceContainerWritesUncertain=true;
            Map<String,Object> out=new LinkedHashMap<>();out.put("success",failure==null&&(dry||verified));out.put("verified",verified);out.put("executed",mutation.executed());out.put("executionUnknown",mutation.executed()==null);out.put("guardExecutionUnknown",getters.executed()==null);out.put("state",failure!=null?failure:dry?"DRY_RUN":verified?action.equals("state")?"OBSERVED_STATE_READ":"TARGET_STATE_VERIFIED":"READBACK_MISMATCH");out.put("action",action);out.put("before",before==null?null:before.data());out.put("actual",actual==null?null:actual.data());out.put("actualSnapshotPhase",phase);out.put("getterPasses",passes);out.put("noOp",noOp);out.put("windowItemsSampledAfterWrite",false);out.put("requiresFreshWindowReadBeforeFurtherWrites",action.equals("scroll")&&!dry&&!noOp&&!Boolean.FALSE.equals(mutation.executed()));out.put("allNewWindowMetadataCallbackConfirmed",action.equals("state")&&items&&verified&&g.deviceContainerWindowEpochs.containsKey(actual.bank));out.put("cursorRetargeted",false);out.put("audioVerified",false);out.put("undoVerified",false);out.put("devicePersistentIdKnown",false);out.put("writesUncertainUntilReload",g.deviceContainerWritesUncertain);out.put("noAutomaticRetry",true);out.put("automaticRollback",false);out.put("verificationScope",action.equals("state")?items?"visible_container_or_device_window_two_equal_frames":"container_bank_metadata_two_equal_frames":"absolute_bank_offset_only_new_callback_two_later_stable_frames");out.put("guardCallEvidence",((Map<?,?>)CommandEvidence.withReceipt(getters,Map.of())).get("nativeCallEvidence"));
            if(!Boolean.TRUE.equals(out.get("success")))out.put("error",Map.of("code",failure==null?"READBACK_MISMATCH":failure,"message","Containerfenster ist nicht bestätigt.","solution","Offset unabhängig lesen; neue Einträge brauchen einen frischen vollständigen Fensterread mit tatsächlichen neuen Callbacks. Keine automatische Wiederholung oder Rückstellung."));return out;
        }
    }
}
