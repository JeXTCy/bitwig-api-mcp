package de.jextcy.bitwigmcp;
import com.bitwig.extension.controller.api.*;
import com.bitwig.extension.callback.*;
import com.google.gson.*;
import java.util.*;

/** Explicit bounded pad operations. Callback generations are evidence, never synthesized getters. */
final class DrumPadControl {
    static final List<String> OWNERS=List.of(ProjectIdentity.ROOT+".channelId",ProjectIdentity.ROOT+".exists","cursorTrack.channelId","cursorTrack.exists","cursorDevice.channel.channelId","cursorDevice.channel.exists","cursorDevice.name","cursorDevice.position","cursorDevice.exists","cursorDevice.hasDrumPads","drumPads.itemCount","drumPads.scrollPosition");
    static final List<String> FIELDS=List.of("channelId","exists","name","mute","solo","volume","volume.displayedValue","volume.exists","pan","pan.displayedValue","pan.exists","selected");
    record Seen(Object value,long epoch,long padEpoch,long revision,Object binding) {}
    record Identity(Object binding,String id) {}
    static final class Observations {
        final String session=UUID.randomUUID().toString();final Map<String,Object> ownerValues=new HashMap<>();final Map<String,Seen> seen=new HashMap<>();final Map<String,Identity> identities=new HashMap<>();final long[] padEpoch=new long[16];long epoch,revision;boolean installed;
        String id(String key,Object object){Identity old=identities.get(key);if(old==null||old.binding()!=object){old=new Identity(object,UUID.randomUUID().toString());identities.put(key,old);}return old.id();}
        void owner(String path,Object value){if(!ownerValues.containsKey(path)||!Objects.equals(ownerValues.get(path),value)){ownerValues.put(path,value);epoch++;}}
        void field(Graph g,int index,String field,Object value,Object binding){String key="drumPads."+index+"."+field;Seen old=seen.get(key);if(field.equals("channelId")&&(old==null||!Objects.equals(old.value(),value)))padEpoch[index]++;seen.put(key,new Seen(value,ownerValues.size()==OWNERS.size()?epoch:-1,padEpoch[index],++revision,binding));}
        boolean known(Graph g,int index,String field,Object value,Object binding){Seen s=seen.get("drumPads."+index+"."+field);return s!=null&&s.epoch()==epoch&&s.padEpoch()==padEpoch[index]&&s.binding()==binding&&Objects.equals(s.value(),value);}
        long revision(int index,String field){Seen s=seen.get("drumPads."+index+"."+field);return s==null?0:s.revision();}
        void install(Graph g){if(installed)throw new IllegalStateException("DRUM_PAD_OBSERVERS_ALREADY_INSTALLED");installed=true;
            for(String path:OWNERS){Object binding=g.nodes.get(path);subscribe(binding,v->owner(path,v));}
            for(int i=0;i<16;i++){final int index=i;String p="drumPads."+i;Object binding=g.nodes.get(p);if(!(binding instanceof DrumPad pad))throw new IllegalArgumentException("DRUM_PAD_BINDING_UNAVAILABLE");
                for(String field:FIELDS)if(!field.equals("selected")){Object ref=g.nodes.get(p+"."+field);Object value=Graph.valueObject(ref);subscribe(value,v->field(g,index,field,v,ref));}
                pad.addIsSelectedInEditorObserver(v->field(g,index,"selected",v,pad));
            }
        }
        static void subscribe(Object object,java.util.function.Consumer<Object> callback){
            if(object instanceof StringValue v){v.markInterested();v.addValueObserver((StringValueChangedCallback)callback::accept);}
            else if(object instanceof BooleanValue v){v.markInterested();v.addValueObserver((BooleanValueChangedCallback)callback::accept);}
            else if(object instanceof IntegerValue v){v.markInterested();v.addValueObserver((IntegerValueChangedCallback)callback::accept);}
            else if(object instanceof RangedValue v){v.markInterested();v.addValueObserver((DoubleValueChangedCallback)callback::accept);}
            else throw new IllegalArgumentException("DRUM_PAD_VALUE_BINDING_UNAVAILABLE");
        }
    }
    static String baseAnchor(Graph g,Map<String,Object> base,boolean offset){JsonArray rows=JsonParser.parseString((String)base.get("scopeAnchor")).getAsJsonArray();JsonArray kept=new JsonArray();for(JsonElement row:rows)if(offset||!row.getAsJsonArray().get(0).getAsString().equals("drumPads.scrollPosition"))kept.add(row);return g.json.toJson(kept);}
    static final class Sample {
        Map<String,Object> base;final List<Map<String,Object>> pads=new ArrayList<>();final Map<String,Object> refs=new LinkedHashMap<>();final Map<String,Long> revisions=new LinkedHashMap<>();String context,anchor,ownerAnchor;long epoch,observationRevision;boolean complete=true,identitiesComplete=true;
        Map<String,Object> data(){Map<String,Object> out=new LinkedHashMap<>();out.put("context",context);out.put("pads",pads);out.put("offset",base.get("drumPads.scrollPosition"));out.put("count",base.get("drumPads.itemCount"));out.put("capacity",16);out.put("completeProjectCoverage",(int)base.get("drumPads.scrollPosition")==0&&(int)base.get("drumPads.itemCount")<=16);out.put("allVisibleFieldsKnown",complete);out.put("allVisibleIdentitiesKnown",identitiesComplete);out.put("observerEpoch",epoch);out.put("owner",base);out.put("midiNoteMappingKnown",false);out.put("rawRangeKnown",false);out.put("devicePersistentIdKnown",false);out.put("nativeCallbackOwnerTagAvailable",false);return out;}
    }
    static Object read(Graph g,Sample s,CommandEvidence.Frame frame,String path){Object ref=g.nodes.get(path);if(ref==null)throw new IllegalArgumentException("HANDLE_NOT_FOUND");s.refs.put(path,ref);s.revisions.put(path,g.revisions.getOrDefault(path,0L));return DrumPadMix.read(frame,path,ref);}
    static Map<String,Object> field(Graph g,Sample s,int i,String name,Object actual,Object ref){boolean known=g.drumPadObservations.known(g,i,name,actual,ref);Map<String,Object> out=new LinkedHashMap<>();out.put("known",known);out.put("value",known?actual:null);out.put("revision",g.drumPadObservations.revision(i,name));out.put("binding",g.drumPadObservations.id("drumPads."+i+"."+name,ref));return out;}
    static Sample snapshot(Graph g,CommandEvidence.Frame frame){
        if(!g.drumPadObservations.installed)throw new IllegalArgumentException("DRUM_PAD_OBSERVERS_NOT_INSTALLED");Sample s=new Sample();s.epoch=g.drumPadObservations.epoch;s.observationRevision=g.drumPadObservations.revision;s.base=DrumPadMix.snapshot(g,frame);for(String p:OWNERS)if(!g.drumPadObservations.ownerValues.containsKey(p)||!Objects.equals(g.drumPadObservations.ownerValues.get(p),s.base.get(p)))throw new IllegalArgumentException("OBSERVATION_NOT_READY");s.anchor=baseAnchor(g,s.base,true);s.ownerAnchor=baseAnchor(g,s.base,false);int offset=(int)s.base.get("drumPads.scrollPosition"),count=(int)s.base.get("drumPads.itemCount");
        for(int i=0;i<16;i++){
            String p="drumPads."+i;Object ref=g.nodes.get(p);if(!(ref instanceof DrumPad pad))throw new IllegalArgumentException("DRUM_PAD_BINDING_UNAVAILABLE");s.refs.put(p,pad);
            frame.enter(p,"Bank.getItemAt(int)");Object bankItem=((DrumPadBank)g.nodes.get("drumPads")).getItemAt(i);frame.returned();if(bankItem!=pad)throw new IllegalArgumentException("STALE_TARGET");
            DrumPadMix.edge(g,frame,p+".exists","ObjectProxy.exists()",pad::exists);DrumPadMix.edge(g,frame,p+".channelId","Channel.channelId()",pad::channelId);
            Map<String,Object> item=new LinkedHashMap<>();item.put("index",i);item.put("absoluteIndex",(long)offset+i);item.put("binding",g.drumPadObservations.id(p,pad));Map<String,Object> fields=new LinkedHashMap<>();
            Object exists=read(g,s,frame,p+".exists"),id=read(g,s,frame,p+".channelId");Map<String,Object> ex=field(g,s,i,"exists",exists,g.nodes.get(p+".exists")),identity=field(g,s,i,"channelId",id,g.nodes.get(p+".channelId"));fields.put("exists",ex);fields.put("channelId",identity);
            boolean identityKnown=Boolean.TRUE.equals(ex.get("known"))&&(!Boolean.TRUE.equals(exists)||Boolean.TRUE.equals(identity.get("known"))&&id instanceof String text&&!text.isBlank());item.put("identityKnown",identityKnown);s.identitiesComplete&=identityKnown;
            if(Boolean.TRUE.equals(exists)&&offset+i>=count)throw new IllegalArgumentException("INCONSISTENT_PAD_WINDOW");
            if(Boolean.TRUE.equals(exists)){
                DrumPadMix.edge(g,frame,p+".name","DeviceChain.name()",pad::name);DrumPadMix.edge(g,frame,p+".mute","Channel.mute()",pad::mute);DrumPadMix.edge(g,frame,p+".solo","Channel.solo()",pad::solo);
                for(String key:List.of("name","mute","solo")){Object value=read(g,s,frame,p+"."+key);fields.put(key,field(g,s,i,key,value,g.nodes.get(p+"."+key)));}
                for(String key:List.of("volume","pan")){
                    String path=p+"."+key;frame.enter(path,"Channel."+key+"()");Parameter parameter=key.equals("volume")?pad.volume():pad.pan();frame.returned();if(parameter!=g.nodes.get(path))throw new IllegalArgumentException("STALE_TARGET");s.refs.put(path,parameter);s.revisions.put(path,g.revisions.getOrDefault(path,0L));
                    DrumPadMix.edge(g,frame,path+".exists","ObjectProxy.exists()",parameter::exists);Object present=read(g,s,frame,path+".exists");fields.put(key+".exists",field(g,s,i,key+".exists",present,g.nodes.get(path+".exists")));
                    frame.enter(path,"Parameter.value()");SettableRangedValue value=parameter.value();frame.returned();if(value==null||value!=g.nodes.get(path+".value"))throw new IllegalArgumentException("STALE_TARGET");s.refs.put(path+".value",value);s.revisions.put(path+".value",g.revisions.getOrDefault(path+".value",0L));
                    frame.enter(path,"RangedValue.get()");double n=value.get();frame.returned();if(!Double.isFinite(n)||n<0||n>1)throw new IllegalArgumentException("OBSERVATION_NOT_READY");Map<String,Object> numeric=field(g,s,i,key,n,parameter);if(!Boolean.TRUE.equals(present)){numeric.put("known",false);numeric.put("value",null);}fields.put(key,numeric);
                    DrumPadMix.edge(g,frame,path+".displayedValue","RangedValue.displayedValue()",value::displayedValue);Object display=read(g,s,frame,path+".displayedValue");fields.put(key+".displayedValue",field(g,s,i,key+".displayedValue",display,g.nodes.get(path+".displayedValue")));
                }
                Seen selection=g.drumPadObservations.seen.get(p+".selected");fields.put("selected",field(g,s,i,"selected",selection==null?null:selection.value(),pad));
            }
            item.put("fields",fields);boolean complete=identityKnown&&fields.values().stream().allMatch(v->Boolean.TRUE.equals(((Map<?,?>)v).get("known")));item.put("allFieldsKnown",complete);s.complete&=complete;s.pads.add(item);
        }
        // Public accessors can retarget independently of the registry while later pads are read.
        for(int i=0;i<16;i++){
            String p="drumPads."+i;DrumPad pad=(DrumPad)s.refs.get(p);
            frame.enter(p,"Bank.getItemAt(int)");Object item=((DrumPadBank)g.nodes.get("drumPads")).getItemAt(i);frame.returned();if(item!=pad)throw new IllegalArgumentException("STALE_TARGET");
            DrumPadMix.edge(g,frame,p+".exists","ObjectProxy.exists()",pad::exists);DrumPadMix.edge(g,frame,p+".channelId","Channel.channelId()",pad::channelId);
            if(s.refs.containsKey(p+".name")){
                DrumPadMix.edge(g,frame,p+".name","DeviceChain.name()",pad::name);DrumPadMix.edge(g,frame,p+".mute","Channel.mute()",pad::mute);DrumPadMix.edge(g,frame,p+".solo","Channel.solo()",pad::solo);
                for(String key:List.of("volume","pan")){
                    String path=p+"."+key;frame.enter(path,"Channel."+key+"()");Parameter parameter=key.equals("volume")?pad.volume():pad.pan();frame.returned();if(parameter!=s.refs.get(path))throw new IllegalArgumentException("STALE_TARGET");
                    DrumPadMix.edge(g,frame,path+".exists","ObjectProxy.exists()",parameter::exists);frame.enter(path,"Parameter.value()");SettableRangedValue value=parameter.value();frame.returned();if(value!=s.refs.get(path+".value"))throw new IllegalArgumentException("STALE_TARGET");DrumPadMix.edge(g,frame,path+".displayedValue","RangedValue.displayedValue()",value::displayedValue);
                }
            }
        }
        if(s.epoch!=g.drumPadObservations.epoch)throw new IllegalArgumentException("STALE_TARGET");
        for(var e:s.refs.entrySet())if(g.nodes.get(e.getKey())!=e.getValue())throw new IllegalArgumentException("STALE_TARGET");for(var e:s.revisions.entrySet())if(!Objects.equals(g.revisions.get(e.getKey()),e.getValue()))throw new IllegalArgumentException("STALE_TARGET");
        Map<String,Object> after=DrumPadMix.snapshot(g,frame);if(!Objects.equals(s.base.get("context"),after.get("context")))throw new IllegalArgumentException("STALE_TARGET");
        if(s.observationRevision!=g.drumPadObservations.revision||s.epoch!=g.drumPadObservations.epoch)throw new IllegalArgumentException("STALE_TARGET");
        s.context=g.json.toJson(List.of(g.drumPadObservations.session,s.anchor,s.epoch,s.pads));return s;
    }
    static Map<?,?> field(Sample s,int i,String key){return (Map<?,?>)((Map<?,?>)s.pads.get(i).get("fields")).get(key);}
    static Object known(Sample s,int i,String key){Map<?,?> value=field(s,i,key);if(value==null||!Boolean.TRUE.equals(value.get("known")))throw new IllegalArgumentException("OBSERVATION_NOT_READY");return value.get("value");}
    static final class Operation {
        final Graph g;final String action,property;final CommandEvidence.Frame mutation,getters=new CommandEvidence.Frame(new JsonObject());Sample before,actual;Object previous,requested;int index,targetOffset,passes;long lastTick;boolean done,verified,dry,noOp,partial;String failure,actualSnapshotPhase="unavailable";
        Operation(Graph graph,JsonObject r,long tick){g=graph;action=Extension.str(r,"action","");property=Extension.str(r,"property","");lastTick=tick;mutation=g.evidence==null?new CommandEvidence.Frame(r):g.evidence;
            try{
                if(!Set.of("state","set","select","scroll").contains(action))throw new IllegalArgumentException("INVALID_ARGUMENTS");before=actual=snapshot(g,getters);actualSnapshotPhase="preflight";
                if(!action.equals("state")){
                    if(!r.has("confirm")||!BrowserControls.bool(r,"confirm"))throw new IllegalArgumentException("CONFIRM_REQUIRED");if(!before.context.equals(Extension.str(r,"context","")))throw new IllegalArgumentException("STALE_TARGET");DrumPadMix.stopped(before.base);dry=r.has("dryRun")&&BrowserControls.bool(r,"dryRun");
                    if(action.equals("scroll")){
                        if(!r.has("acknowledgeBankRetarget")||!BrowserControls.bool(r,"acknowledgeBankRetarget"))throw new IllegalArgumentException("BANK_RETARGET_ACK_REQUIRED");previous=before.base.get("drumPads.scrollPosition");targetOffset=BrowserControls.integer(r,"targetOffset");if(targetOffset<0||targetOffset>Math.max(0,(int)before.base.get("drumPads.itemCount")-1))throw new IllegalArgumentException("VALUE_OUT_OF_RANGE");requested=targetOffset;if(!before.identitiesComplete)throw new IllegalArgumentException("OBSERVATION_NOT_READY");if(BrowserControls.integer(r,"expectedCurrentOffset")!=(int)previous||BrowserControls.integer(r,"expectedCount")!=(int)before.base.get("drumPads.itemCount"))throw new IllegalArgumentException("CONCURRENT_CHANGE");
                    }else{
                        index=BrowserControls.integer(r,"index");if(index<0||index>15)throw new IllegalArgumentException("VALUE_OUT_OF_RANGE");if(!Boolean.TRUE.equals(before.pads.get(index).get("identityKnown"))||!Boolean.TRUE.equals(known(before,index,"exists")))throw new IllegalArgumentException("TARGET_NOT_FOUND");if(!Objects.equals(known(before,index,"channelId"),Extension.str(r,"expectedPadId","")))throw new IllegalArgumentException("STALE_TARGET");
                        if(action.equals("select")){if(!r.has("acknowledgeSelectionChange")||!BrowserControls.bool(r,"acknowledgeSelectionChange"))throw new IllegalArgumentException("SELECTION_ACK_REQUIRED");previous=known(before,index,"selected");requested=true;if(!r.has("expectedCurrent")||!Objects.equals(previous,BrowserControls.bool(r,"expectedCurrent")))throw new IllegalArgumentException("CONCURRENT_CHANGE");}
                        else{
                            if(!Set.of("mute","solo","volume","pan").contains(property))throw new IllegalArgumentException("INVALID_ARGUMENTS");if(!r.has("allowUnverifiedAudibleImpact")||!BrowserControls.bool(r,"allowUnverifiedAudibleImpact"))throw new IllegalArgumentException("AUDIBLE_IMPACT_ACK_REQUIRED");previous=known(before,index,property);requested=Set.of("mute","solo").contains(property)?BrowserControls.bool(r,"value"):ParameterReset.normalized(r.get("value"));Object expected=Set.of("mute","solo").contains(property)?BrowserControls.bool(r,"expectedCurrent"):ParameterReset.normalized(r.get("expectedCurrent"));if(!Objects.equals(previous,expected))throw new IllegalArgumentException("CONCURRENT_CHANGE");
                        }
                    }
                    noOp=Objects.equals(previous,requested);
                }
                actual=snapshot(g,getters);actualSnapshotPhase="preflight";if(!before.context.equals(actual.context))throw new IllegalArgumentException("STALE_TARGET");if(action.equals("state")){done=true;verified=actual.complete;partial=!verified;passes=2;return;}DrumPadMix.stopped(actual.base);if(dry){done=true;return;}
                if(!noOp){String p="drumPads."+index;if(action.equals("scroll")){SettableIntegerValue value=(SettableIntegerValue)g.nodes.get("drumPads.scrollPosition");CommandEvidence.dispatch(mutation,"drumPads.scrollPosition","SettableIntegerValue.set(int)",()->value.set(targetOffset));}
                    else if(action.equals("select")){DrumPad pad=(DrumPad)g.nodes.get(p);CommandEvidence.dispatch(mutation,p,"DeviceChain.selectInEditor()",pad::selectInEditor);}
                    else if(Set.of("mute","solo").contains(property)){SettableBooleanValue value=(SettableBooleanValue)g.nodes.get(p+"."+property);CommandEvidence.dispatch(mutation,p+"."+property,"SettableBooleanValue.set(boolean)",()->value.set((boolean)requested));}
                    else{SettableRangedValue value=(SettableRangedValue)g.nodes.get(p+"."+property+".value");CommandEvidence.dispatch(mutation,p+"."+property,"SettableRangedValue.setImmediately(double)",()->value.setImmediately((double)requested));}
                }
            }catch(Exception e){fail(e);}
        }
        void fail(Exception e){done=true;verified=false;String code=e.getMessage()==null?"":e.getMessage().split(":",2)[0];failure=code.matches("[A-Z_]+")?code:"BITWIG_API_ERROR";if(mutation.executed()==null)failure="EXECUTION_UNKNOWN";else if(getters.executed()==null)failure="GUARD_READ_UNKNOWN";}
        boolean advance(long tick){if(done)return true;if(tick<=lastTick)return false;lastTick=tick;
            try{
                actual=snapshot(g,getters);actualSnapshotPhase="later_readback";DrumPadMix.stopped(actual.base);boolean match;
                if(action.equals("scroll")){if(!before.ownerAnchor.equals(actual.ownerAnchor))throw new IllegalArgumentException("STALE_TARGET");match=Objects.equals(actual.base.get("drumPads.scrollPosition"),requested)&&actual.identitiesComplete&&(noOp||actual.epoch>before.epoch&&DrumPadMix.revision(actual.base,"drumPads.scrollPosition")>DrumPadMix.revision(before.base,"drumPads.scrollPosition"));}
                else{
                    if(!before.anchor.equals(actual.anchor)||before.epoch!=actual.epoch)throw new IllegalArgumentException("STALE_TARGET");if(!Objects.equals(known(before,index,"channelId"),known(actual,index,"channelId")))throw new IllegalArgumentException("STALE_TARGET");
                    String target=action.equals("select")?"selected":property;Object value=known(actual,index,target);double tolerance=0;if(requested instanceof Double n)tolerance=Math.min(1e-6,Math.abs(n-(double)previous)/4);match=Extension.equal(value,requested,tolerance)&&(noOp||((Number)field(actual,index,target).get("revision")).longValue()>((Number)field(before,index,target).get("revision")).longValue());
                    for(int i=0;i<16;i++){Map<?,?> old=(Map<?,?>)before.pads.get(i).get("fields"),now=(Map<?,?>)actual.pads.get(i).get("fields");if(!old.keySet().equals(now.keySet()))throw new IllegalArgumentException("CONCURRENT_CHANGE");for(Object key:old.keySet()){if(i==index&&(key.equals(target)||key.equals(target+".displayedValue"))||action.equals("select")&&key.equals("selected"))continue;if(!Objects.equals(old.get(key),now.get(key)))throw new IllegalArgumentException("CONCURRENT_CHANGE");}}
                }
                passes=match?passes+1:0;if(passes>=2)done=verified=true;return done;
            }catch(Exception e){fail(e);return true;}
        }
        Map<String,Object> result(){Map<String,Object> out=new LinkedHashMap<>();out.put("success",failure==null&&(dry||verified||partial));out.put("verified",verified);out.put("executed",mutation.executed());out.put("executionUnknown",mutation.executed()==null);out.put("guardExecutionUnknown",getters.executed()==null);out.put("state",failure!=null?failure:dry?"DRY_RUN":partial?"PARTIAL_OBSERVED_STATE":verified?action.equals("state")?"OBSERVED_STATE_READ":"TARGET_STATE_VERIFIED":"READBACK_MISMATCH");out.put("action",action);out.put("property",property);out.put("index",action.equals("scroll")||action.equals("state")?null:index);out.put("previous",previous);out.put("requested",requested);out.put("before",before==null?null:before.data());out.put("actual",actual==null?null:actual.data());out.put("actualSnapshotPhase",actualSnapshotPhase);out.put("noOp",noOp);out.put("getterPasses",passes);out.put("audioVerified",false);out.put("undoVerified",false);out.put("midiNoteMappingKnown",false);out.put("noAutomaticRetry",true);out.put("automaticRollback",false);out.put("subsequentCursorTargetEffectsVerified",false);out.put("verificationScope",action.equals("scroll")?"offset_and_fresh_visible_pad_identities_two_later_ticks":action.equals("state")?"two_same_thread_observed_visible_fields_unknown_preserved":"target_pad_value_or_editor_selection_two_later_ticks_with_callback");out.put("executionScope","requested_drum_pad_control_mutation_only");out.put("guardCallEvidence",((Map<?,?>)CommandEvidence.withReceipt(getters,Map.of())).get("nativeCallEvidence"));if(!out.get("success").equals(true))out.put("error",Map.of("code",failure==null?"READBACK_MISMATCH":failure,"message","DrumPad-Zielzustand oder neue Fensteridentität ist nicht bestätigt.","solution","Aktuelle Padbank unabhängig neu lesen. Keine automatische Wiederholung/Rückstellung; unbekannte Initial-/Retargetbeobachtungen nicht als Defaultwerte verwenden."));return out;}
    }
}
