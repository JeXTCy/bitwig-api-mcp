package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.bitwig.extension.callback.*;
import com.google.gson.*;
import java.util.*;
import java.util.function.Supplier;

/** Existing init banks, explicit callback fences and one absolute offset setter.
 * Native operation foundation; MCP/paging integration is a separate required step. */
final class TrackBankWindow {
    static final List<String> BANKS=List.of("tracks","trackRoots","trackChildren");
    static final List<String> SCOPE=List.of("application.projectName","project.exists",ProjectIdentity.ROOT+".channelId",ProjectIdentity.ROOT+".exists","transport.exists","transport.isPlaying","transport.isArrangerRecordEnabled","transport.isArrangerAutomationWriteEnabled","transport.isClipLauncherAutomationWriteEnabled");
    static final List<String> ROW_FIELDS=List.of("exists","channelId","name","position","trackType","isGroup");
    static final List<String> DETAIL_FIELDS=List.of("isGroupExpanded","volume","pan","mute","solo","mutedBySolo","arm","isActivated","monitorMode","color","canHoldAudioData","canHoldNoteData","volumeDisplay","panDisplay");
    static final List<String> OWNER_FIELDS=List.of("exists","channelId","isGroup");
    static final Set<String> FAILURES=Set.of("INVALID_ARGUMENTS","CONFIRM_REQUIRED","TRACK_BANK_RETARGET_ACK_REQUIRED","TRACK_BANK_BINDING_UNAVAILABLE","TRACK_BANK_DETAILS_UNAVAILABLE","TRACK_BANK_SCOPE_UNKNOWN","TRACK_BANK_WRITES_UNCERTAIN","TRACK_BANK_CALLBACK_MISMATCH","TRACK_BANK_WINDOW_INVALID","TRACK_BANK_ROW_NOT_FRESH","TRACK_BANK_OWNER_NOT_GROUP","TRACK_BANK_RESIZE_REQUIRES_RELOAD","STALE_TARGET","CONCURRENT_CHANGE","PROJECT_NOT_READY","OBSERVATION_NOT_READY","OBSERVATION_GAP","TRANSPORT_WRITE_ACTIVE","READBACK_MISMATCH");
    static void need(boolean b,String code){if(!b)throw new IllegalArgumentException(code);}
    static final class Observed {
        final String path;final Object ref,valueRef;Object value;long epoch,changeEpoch;boolean changedValue;final Runnable changed;
        Observed(Graph g,String path,Object ref,Runnable changed){
            this(g,path,ref,changed,null);
        }
        Observed(Graph g,String path,Object ref,Runnable changed,DeviceBankWindow.InitEvidence init){
            this.path=path;this.ref=ref;this.valueRef=Graph.valueObject(ref);this.changed=changed;need(supported(valueRef),"TRACK_BANK_BINDING_UNAVAILABLE");need(g.nodes.get(path)==ref&&g.interestedValues.contains(valueRef),"TRACK_BANK_BINDING_UNAVAILABLE");
            Runnable registration=()->{if(valueRef instanceof BooleanValue v)v.addValueObserver((BooleanValueChangedCallback)this::accept);
            else if(valueRef instanceof IntegerValue v)v.addValueObserver((IntegerValueChangedCallback)this::accept);
            else if(valueRef instanceof StringValue v)v.addValueObserver((StringValueChangedCallback)this::accept);
            else if(valueRef instanceof RangedValue v)v.addValueObserver((DoubleValueChangedCallback)this::accept);
            else if(valueRef instanceof EnumValue v)v.addValueObserver((EnumValueChangedCallback)this::accept);
            else if(valueRef instanceof ColorValue v)v.addValueObserver((ColorValueChangedCallback)(red,green,blue)->accept(List.of((double)red,(double)green,(double)blue)));};
            if(init==null)registration.run();else init.api(path,"Value.addValueObserver",()->{registration.run();return null;});
        }
        static boolean supported(Object v){return v instanceof BooleanValue||v instanceof IntegerValue||v instanceof StringValue||v instanceof RangedValue||v instanceof EnumValue||v instanceof ColorValue;}
        void accept(Object v){changedValue=epoch>0&&!Objects.equals(value,v);if(changedValue)changeEpoch++;value=v;epoch++;changed.run();}
    }
    record Row(String path,Track track,Map<String,Observed> values,Map<String,Observed> details) {}
    static final class BankBinding {
        final String scope;final TrackBank bank;final int size,capacity;final Map<String,Observed> metadata=new LinkedHashMap<>();final List<Row> rows=new ArrayList<>();final Map<String,Long> minimumEpochs=new HashMap<>();boolean writesUncertain;
        BankBinding(Graph g,String scope){
            this.scope=scope;need(g.nodes.get(scope) instanceof TrackBank,"TRACK_BANK_BINDING_UNAVAILABLE");bank=(TrackBank)g.nodes.get(scope);size=bank.getSizeOfBank();capacity=bank.getCapacityOfBank();need(size>=0&&size<=capacity&&capacity<=256,"TRACK_BANK_BINDING_UNAVAILABLE");
            for(String field:List.of("exists","itemCount","scrollPosition")){Object value=switch(field){case "exists"->bank.exists();case "itemCount"->bank.itemCount();default->bank.scrollPosition();};metadata.put(field,new Observed(g,scope+"."+field,value,this::invalidateRows));}
            // getItemAt is bounded by size, never by the possibly larger capacity.
            for(int i=0;i<size;i++){
                Object item=bank.getItemAt(i);need(item instanceof Track,"TRACK_BANK_BINDING_UNAVAILABLE");Track track=(Track)item;String path=scope+"."+i;need(g.nodes.get(path)==track,"TRACK_BANK_BINDING_UNAVAILABLE");Map<String,Observed> values=new LinkedHashMap<>();Row[] holder=new Row[1];
                for(String field:ROW_FIELDS)values.put(field,new Observed(g,path+"."+field,rowValue(track,field),()->{if(holder[0]!=null&&Set.of("channelId","exists").contains(field)&&holder[0].values.get(field).changedValue)invalidateRow(holder[0],field);}));
                Map<String,Observed> details=new LinkedHashMap<>();
                try{
                    Map<String,Object> refs=new LinkedHashMap<>();for(String field:DETAIL_FIELDS){Object ref=detailValue(track,field),value=Graph.valueObject(ref);need(g.nodes.get(detailPath(path,field))==ref&&Observed.supported(value)&&g.interestedValues.contains(value),"TRACK_BANK_DETAILS_UNAVAILABLE");refs.put(field,ref);}
                    for(var entry:refs.entrySet())details.put(entry.getKey(),new Observed(g,detailPath(path,entry.getKey()),entry.getValue(),()->{}));
                }catch(Exception e){details.clear();if(!g.initializationWarnings.contains("TRACK_BANK_DETAILS_UNAVAILABLE"))g.initializationWarnings.add("TRACK_BANK_DETAILS_UNAVAILABLE");}
                Row row=new Row(path,track,Map.copyOf(values),Map.copyOf(details));holder[0]=row;rows.add(row);
            }
        }
        void invalidateRow(Row row,String freshField){for(var entry:row.values.entrySet()){Observed o=entry.getValue();minimumEpochs.put(o.path,o.epoch-(entry.getKey().equals(freshField)?1:0));}for(Observed o:row.details.values())minimumEpochs.put(o.path,o.epoch);}
        void invalidateRows(){for(Row row:rows)invalidateRow(row,"");}
    }
    static final class Bindings {
        boolean writesUncertain;
        final Application application;final Project project;final Track root;final Transport transport;final CursorTrack owner;final Map<String,Observed> scope=new LinkedHashMap<>(),ownerValues=new LinkedHashMap<>();final Map<String,BankBinding> banks=new LinkedHashMap<>();
        Bindings(Graph g){
            need(g.nodes.get("application") instanceof Application&&g.nodes.get("project") instanceof Project&&g.nodes.get(ProjectIdentity.ROOT) instanceof Track&&g.nodes.get("transport") instanceof Transport&&g.nodes.get("cursorTrack") instanceof CursorTrack,"TRACK_BANK_BINDING_UNAVAILABLE");
            application=(Application)g.nodes.get("application");project=(Project)g.nodes.get("project");root=(Track)g.nodes.get(ProjectIdentity.ROOT);transport=(Transport)g.nodes.get("transport");owner=(CursorTrack)g.nodes.get("cursorTrack");
            for(String path:SCOPE)scope.put(path,new Observed(g,path,scopeValue(this,path),path.startsWith("transport.")?()->{}:()->banks.values().forEach(BankBinding::invalidateRows)));
            for(String field:OWNER_FIELDS)ownerValues.put(field,new Observed(g,"cursorTrack."+field,ownerValue(owner,field),()->{BankBinding b=banks.get("trackChildren");if(b!=null)b.invalidateRows();}));
            for(String bank:BANKS)banks.put(bank,new BankBinding(g,bank));
        }
    }
    static void install(Graph g){
        if(g.trackBankWindowInitAttempted){g.initializationWarnings.add("TRACK_BANK_WINDOW_INIT_ALREADY_ATTEMPTED");return;}
        g.trackBankWindowInitAttempted=true;
        try{g.trackBankWindows=new Bindings(g);}catch(Exception error){g.trackBankWindows=null;g.initializationWarnings.add("TRACK_BANK_BINDING_UNAVAILABLE_"+error.getClass().getSimpleName());}
    }
    /** These accessors would export an unscoped invoke() receiver. Existing paging
     * uses the offset Value, not HardwareActionBindable; leave that migration separate. */
    static void guardActionAccessor(Graph g,Object target,String method){
        if(!(target instanceof TrackBank)||!Set.of("scrollForwardsAction","scrollBackwardsAction","scrollPageForwardsAction","scrollPageBackwardsAction").contains(method))return;
        for(String scope:BANKS)if(target==g.nodes.get(scope)||g.trackBankWindows!=null&&g.trackBankWindows.banks.get(scope)!=null&&target==g.trackBankWindows.banks.get(scope).bank)throw new IllegalArgumentException("TRACK_BANK_ACTION_ROUTE_GUARDED");
    }
    static Object scopeValue(Bindings b,String path){return switch(path){
        case "application.projectName"->b.application.projectName();case "project.exists"->b.project.exists();case "project.getRootTrackGroup.channelId"->b.root.channelId();case "project.getRootTrackGroup.exists"->b.root.exists();case "transport.exists"->b.transport.exists();case "transport.isPlaying"->b.transport.isPlaying();case "transport.isArrangerRecordEnabled"->b.transport.isArrangerRecordEnabled();case "transport.isArrangerAutomationWriteEnabled"->b.transport.isArrangerAutomationWriteEnabled();case "transport.isClipLauncherAutomationWriteEnabled"->b.transport.isClipLauncherAutomationWriteEnabled();default->throw new IllegalArgumentException("TRACK_BANK_BINDING_UNAVAILABLE");};}
    static Object ownerValue(CursorTrack t,String field){return switch(field){case "exists"->t.exists();case "channelId"->t.channelId();case "isGroup"->t.isGroup();default->throw new IllegalArgumentException("TRACK_BANK_BINDING_UNAVAILABLE");};}
    static Object rowValue(Track t,String field){return switch(field){case "exists"->t.exists();case "channelId"->t.channelId();case "name"->t.name();case "position"->t.position();case "trackType"->t.trackType();case "isGroup"->t.isGroup();default->throw new IllegalArgumentException("TRACK_BANK_BINDING_UNAVAILABLE");};}
    static String detailPath(String row,String field){return row+"."+switch(field){case "mutedBySolo"->"isMutedBySolo";case "volumeDisplay"->"volume.displayedValue";case "panDisplay"->"pan.displayedValue";default->field;};}
    static Object detailValue(Track t,String field){return switch(field){case "isGroupExpanded"->t.isGroupExpanded();case "volume"->t.volume();case "pan"->t.pan();case "mute"->t.mute();case "solo"->t.solo();case "mutedBySolo"->t.isMutedBySolo();case "arm"->t.arm();case "isActivated"->t.isActivated();case "monitorMode"->t.monitorMode();case "color"->t.color();case "canHoldAudioData"->t.canHoldAudioData();case "canHoldNoteData"->t.canHoldNoteData();case "volumeDisplay"->t.volume().value().displayedValue();case "panDisplay"->t.pan().value().displayedValue();default->throw new IllegalArgumentException("TRACK_BANK_DETAILS_UNAVAILABLE");};}
    static String detailApi(String field){return switch(field){case "volume","pan","mute","solo","isActivated","color"->"Channel."+field+"()";case "mutedBySolo"->"Channel.isMutedBySolo()";default->"Track."+field+"()";};}
    static String rowApi(String field){return switch(field){case "exists"->"ObjectProxy.exists()";case "channelId"->"Channel.channelId()";case "name"->"DeviceChain.name()";default->"Track."+field+"()";};}
    static String scopeApi(String path){return switch(path){case "application.projectName"->"Application.projectName()";case "project.exists","project.getRootTrackGroup.exists","transport.exists"->"ObjectProxy.exists()";case "project.getRootTrackGroup.channelId"->"Channel.channelId()";default->"Transport."+path.substring(path.lastIndexOf('.')+1)+"()";};}
    record Stamp(Object value,long revision,long epoch) {}
    record Sample(long tick,int count,int offset,boolean exists,Map<String,Stamp> stamps,Map<String,Object> scopeValues,List<Map<String,Object>> items,Map<String,Object> rowFreshness,String anchor,String scrollFrame,String scrollContext,String frame,String context) {}
    static final class Operation {
        final Graph g;final String build,instance,action,scope,profile,rowFreshnessMode;final long startTick;long lastTick;final CommandEvidence.Frame mutation,getters=new CommandEvidence.Frame(new JsonObject());final Bindings binding;BankBinding bank;
        final Map<String,Map<String,Object>> enumMatches=new HashMap<>();Map<String,Object> callbackMismatch;Sample before,actual;final List<Sample> samples=new ArrayList<>();Integer requested;String failure,lastFrame;boolean done,dry,noOp,attempted,verified,includeItems;int passes;
        Operation(Graph g,JsonObject r,long tick,String build,String instance){
            this.g=g;this.build=build;this.instance=instance;action=Extension.str(r,"action","");scope=Extension.str(r,"scope","");profile=!r.has("profile")?"identity":r.get("profile").isJsonPrimitive()&&r.getAsJsonPrimitive("profile").isString()?r.get("profile").getAsString():"";rowFreshnessMode=!r.has("rowFreshness")?"callbacks":r.get("rowFreshness").isJsonPrimitive()&&r.getAsJsonPrimitive("rowFreshness").isString()?r.get("rowFreshness").getAsString():"";startTick=lastTick=tick;mutation=g.evidence;binding=g.trackBankWindows;
            try{
                need(Set.of("state","scroll").contains(action)&&BANKS.contains(scope)&&Set.of("identity","track").contains(profile)&&Set.of("callbacks","stableGetters").contains(rowFreshnessMode),"INVALID_ARGUMENTS");Set<String> allowed=action.equals("state")?Set.of("op","id","deadline","action","scope","includeItems","profile","rowFreshness"):Set.of("op","id","deadline","action","scope","context","expectedScope","expectedCurrentOffset","expectedCount","targetOffset","confirm","acknowledgeBankRetarget","dryRun");need(allowed.containsAll(r.keySet()),"INVALID_ARGUMENTS");
                need(binding!=null,"TRACK_BANK_BINDING_UNAVAILABLE");bank=binding.banks.get(scope);need(bank!=null,"TRACK_BANK_BINDING_UNAVAILABLE");need(NativeEventEnvelope.validIdentity(instance,build),"TRACK_BANK_SCOPE_UNKNOWN");
                includeItems=action.equals("state")&&(!r.has("includeItems")||bool(r,"includeItems"));
                if(action.equals("scroll")){need(!binding.writesUncertain,"TRACK_BANK_WRITES_UNCERTAIN");need(SceneCapture.literal(r,"confirm"),"CONFIRM_REQUIRED");need(SceneCapture.literal(r,"acknowledgeBankRetarget"),"TRACK_BANK_RETARGET_ACK_REQUIRED");}
                before=actual=sample(tick,includeItems);if(action.equals("state"))return;
                requested=integer(r,"targetOffset");need(integer(r,"expectedCurrentOffset")==before.offset&&integer(r,"expectedCount")==before.count,"CONCURRENT_CHANGE");need(requested>=0&&(before.count==0?requested==0:requested<before.count),"TRACK_BANK_WINDOW_INVALID");
                need(r.has("context")&&r.get("context").isJsonPrimitive()&&r.getAsJsonPrimitive("context").isString(),"INVALID_ARGUMENTS");need(before.scrollContext.equals(r.get("context").getAsString()),"STALE_TARGET");checkScope(r);TransportNavigation.stopped(before.scopeValues);need(before.exists,"PROJECT_NOT_READY");
                if(scope.equals("trackChildren"))need(Boolean.TRUE.equals(before.scopeValues.get("cursorTrack.exists"))&&Boolean.TRUE.equals(before.scopeValues.get("cursorTrack.isGroup")),"TRACK_BANK_OWNER_NOT_GROUP");
                dry=r.has("dryRun")&&bool(r,"dryRun");noOp=requested==before.offset;actual=sample(tick,false);need(before.scrollContext.equals(actual.scrollContext),"STALE_TARGET");TransportNavigation.stopped(actual.scopeValues);if(dry){done=true;return;}if(noOp)return;
                attempted=true;binding.writesUncertain=bank.writesUncertain=true;CommandEvidence.dispatch(mutation,scope+".scrollPosition","SettableIntegerValue.set(int)",()->((SettableIntegerValue)bank.metadata.get("scrollPosition").ref).set(requested));
            }catch(Exception e){fail(e);done=true;}
        }
        boolean bool(JsonObject r,String key){need(r.has(key)&&r.get(key).isJsonPrimitive()&&r.getAsJsonPrimitive(key).isBoolean(),"INVALID_ARGUMENTS");return r.get(key).getAsBoolean();}
        int integer(JsonObject r,String key){need(r.has(key)&&r.get(key).isJsonPrimitive()&&r.getAsJsonPrimitive(key).isNumber(),"INVALID_ARGUMENTS");try{return r.get(key).getAsBigDecimal().intValueExact();}catch(ArithmeticException|NumberFormatException e){throw new IllegalArgumentException("INVALID_ARGUMENTS");}}
        void checkScope(JsonObject r){need(r.has("expectedScope")&&r.get("expectedScope").isJsonObject(),"INVALID_ARGUMENTS");JsonObject s=r.getAsJsonObject("expectedScope");Set<String> keys=new HashSet<>(Set.of("project","projectRootId","buildId","extensionInstanceId"));if(scope.equals("trackChildren"))keys.add("ownerTrackId");need(s.keySet().equals(keys),"INVALID_ARGUMENTS");for(String key:keys)need(s.get(key).isJsonPrimitive()&&s.getAsJsonPrimitive(key).isString(),"INVALID_ARGUMENTS");need(build.equals(Extension.str(s,"buildId",""))&&instance.equals(Extension.str(s,"extensionInstanceId",""))&&before.scopeValues.get("application.projectName").equals(Extension.str(s,"project",""))&&before.scopeValues.get(ProjectIdentity.ROOT+".channelId").equals(Extension.str(s,"projectRootId","")),"STALE_TARGET");if(scope.equals("trackChildren"))need(before.scopeValues.get("cursorTrack.channelId").equals(Extension.str(s,"ownerTrackId","")),"STALE_TARGET");}
        <T>T getter(String path,String api,Supplier<T> call){return TransportNavigation.getter(getters,path,api,call);}
        <T>void edge(String path,String api,Supplier<T> call,Object expected){need(getter(path,api,call)==expected,"STALE_TARGET");}
        Map<String,Observed> rowObservations(Row row){Map<String,Observed> out=new LinkedHashMap<>();for(String field:ROW_FIELDS)out.put(field,row.values.get(field));if(profile.equals("track")){need(row.details.size()==DETAIL_FIELDS.size(),"TRACK_BANK_DETAILS_UNAVAILABLE");for(String field:DETAIL_FIELDS)out.put(field,row.details.get(field));}return out;}
        void rowEdge(Row row,String field,Observed o){
            need(g.nodes.get(o.path)==o.ref,"STALE_TARGET");
            if(ROW_FIELDS.contains(field)){edge(o.path,rowApi(field),()->rowValue(row.track,field),o.ref);return;}
            if(field.endsWith("Display")){
                String parent=field.startsWith("volume")?"volume":"pan";Observed parameter=row.details.get(parent);need(parameter!=null&&g.nodes.get(parameter.path)==parameter.ref&&parameter.ref instanceof Parameter,"STALE_TARGET");
                edge(parameter.path,"Channel."+parent+"()",()->detailValue(row.track,parent),parameter.ref);edge(parameter.path,"Parameter.value()",()->((Parameter)parameter.ref).value(),parameter.valueRef);
                edge(o.path,"RangedValue.displayedValue()",()->((RangedValue)parameter.valueRef).displayedValue(),o.ref);
            }else edge(o.path,detailApi(field),()->detailValue(row.track,field),o.ref);
        }
        void require(){
            need(!g.eventObservationGap,"OBSERVATION_GAP");need(g.trackBankWindows==binding&&binding.banks.get(scope)==bank&&g.nodes.get(scope)==bank.bank&&g.nodes.get("application")==binding.application&&g.nodes.get("project")==binding.project&&g.nodes.get(ProjectIdentity.ROOT)==binding.root&&g.nodes.get("transport")==binding.transport,"STALE_TARGET");
            for(Observed o:binding.scope.values())need(g.nodes.get(o.path)==o.ref,"STALE_TARGET");for(Observed o:bank.metadata.values())need(g.nodes.get(o.path)==o.ref,"STALE_TARGET");if(scope.equals("trackChildren"))for(Observed o:binding.ownerValues.values())need(g.nodes.get(o.path)==o.ref,"STALE_TARGET");
            // getRootTrackGroup is init-only in the native host. The sealed receiver,
            // registered child accessors and fresh root ID callbacks guard this binding.
            for(Observed o:binding.scope.values())edge(o.path,scopeApi(o.path),()->scopeValue(binding,o.path),o.ref);
            if(scope.equals("trackChildren")){need(g.nodes.get("cursorTrack")==binding.owner,"STALE_TARGET");for(var e:binding.ownerValues.entrySet())edge(e.getValue().path,rowApi(e.getKey()),()->ownerValue(binding.owner,e.getKey()),e.getValue().ref);}
            for(var e:bank.metadata.entrySet())edge(e.getValue().path,switch(e.getKey()){case "exists"->"ObjectProxy.exists()";case "itemCount"->"Bank.itemCount()";default->"Scrollable.scrollPosition()";},()->switch(e.getKey()){case "exists"->bank.bank.exists();case "itemCount"->bank.bank.itemCount();default->bank.bank.scrollPosition();},e.getValue().ref);
            int capacity=getter(scope,"Bank.getCapacityOfBank()",bank.bank::getCapacityOfBank),size=getter(scope,"Bank.getSizeOfBank()",bank.bank::getSizeOfBank);need(capacity==bank.capacity&&size==bank.size,"TRACK_BANK_RESIZE_REQUIRES_RELOAD");need(size>=0&&size<=capacity,"TRACK_BANK_WINDOW_INVALID");
        }
        static String representation(Object value){return value==null?"NULL":value instanceof String?"STRING":value instanceof EnumValueDefinition?"ENUM_VALUE_DEFINITION":value instanceof Boolean?"BOOLEAN":value instanceof Number?"NUMBER":value instanceof List<?>?"LIST":"UNSUPPORTED_NON_PRIMITIVE";}
        Stamp read(Observed o,boolean row){
            need(g.nodes.get(o.path)==o.ref,"STALE_TARGET");long revision=g.revisions.getOrDefault(o.path,0L),epoch=o.epoch;need(revision>0&&epoch>0,"OBSERVATION_NOT_READY");if(row&&rowFreshnessMode.equals("callbacks"))need(epoch>bank.minimumEpochs.getOrDefault(o.path,0L),"TRACK_BANK_ROW_NOT_FRESH");
            if(o.ref instanceof Parameter p)edge(o.path,"Parameter.value()",p::value,o.valueRef);
            Object v,callback;
            if(o.valueRef instanceof BooleanValue x)v=callback=getter(o.path,"BooleanValue.get()",x::get);
            else if(o.valueRef instanceof IntegerValue x)v=callback=getter(o.path,"IntegerValue.get()",x::get);
            else if(o.valueRef instanceof StringValue x)v=callback=getter(o.path,"StringValue.get()",x::get);
            else if(o.valueRef instanceof RangedValue x){double number=getter(o.path,"RangedValue.get()",x::get);need(Double.isFinite(number),"TRACK_BANK_WINDOW_INVALID");v=callback=number;}
            else if(o.valueRef instanceof EnumValue x)v=callback=getter(o.path,"EnumValue.get()",x::get);
            else if(o.valueRef instanceof ColorValue x){List<Double> color=List.of((double)getter(o.path,"ColorValue.red()",x::red),(double)getter(o.path,"ColorValue.green()",x::green),(double)getter(o.path,"ColorValue.blue()",x::blue),(double)getter(o.path,"ColorValue.alpha()",x::alpha));need(color.stream().allMatch(Double::isFinite),"TRACK_BANK_WINDOW_INVALID");v=color;callback=color.subList(0,3);}
            else throw new IllegalArgumentException("TRACK_BANK_BINDING_UNAVAILABLE");
            boolean callbackMatches=Objects.equals(callback,o.value);if(!callbackMatches&&row&&rowFreshnessMode.equals("stableGetters")&&o.path.endsWith(".monitorMode")&&o.valueRef instanceof EnumValue enumValue){Map<String,Object> match=EnumCallbackMatch.match(enumValue,o.value,callback,new EnumCallbackMatch.Getter(){public <T>T get(String api,Supplier<T> call){return Operation.this.getter(o.path,api,call);}});if(match!=null){enumMatches.put(o.path,match);callbackMatches=true;}}
            if(!callbackMatches){Map<String,Object> mismatch=new LinkedHashMap<>();mismatch.put("path",o.path);mismatch.put("callbackRepresentation",representation(o.value));mismatch.put("getterRepresentation",representation(callback));if(o.valueRef instanceof EnumValue){mismatch.put("getterEnumId",callback);mismatch.put("callbackEnumIdKnown",o.value instanceof String);mismatch.put("callbackEnumId",o.value instanceof String?o.value:null);}callbackMismatch=Collections.unmodifiableMap(mismatch);throw new IllegalArgumentException("TRACK_BANK_CALLBACK_MISMATCH");}if(o.ref instanceof Parameter p)edge(o.path,"Parameter.value()",p::value,o.valueRef);need(epoch==o.epoch&&revision==g.revisions.getOrDefault(o.path,0L),"STALE_TARGET");return new Stamp(v,revision,epoch);
        }
        Sample sample(long tick,boolean rows){
            enumMatches.clear();require();Map<String,Stamp> stamps=new LinkedHashMap<>();Map<String,Object> values=new LinkedHashMap<>();for(Observed o:binding.scope.values()){Stamp s=read(o,false);stamps.put(o.path,s);values.put(o.path,s.value);}
            for(String p:List.of("project.exists",ProjectIdentity.ROOT+".exists","transport.exists"))need(Boolean.TRUE.equals(values.get(p)),"PROJECT_NOT_READY");for(String p:List.of("application.projectName",ProjectIdentity.ROOT+".channelId"))need(values.get(p) instanceof String&&!((String)values.get(p)).isBlank(),"PROJECT_NOT_READY");
            if(scope.equals("trackChildren"))for(Observed o:binding.ownerValues.values()){Stamp s=read(o,false);stamps.put(o.path,s);values.put(o.path,s.value);}
            for(Observed o:bank.metadata.values())stamps.put(o.path,read(o,false));int count=(Integer)stamps.get(scope+".itemCount").value,offset=(Integer)stamps.get(scope+".scrollPosition").value;boolean exists=(Boolean)stamps.get(scope+".exists").value;need(count>=0&&offset>=0&&(!exists?count==0:true),"TRACK_BANK_WINDOW_INVALID");
            if(scope.equals("trackChildren")&&exists)need(Boolean.TRUE.equals(values.get("cursorTrack.exists"))&&Boolean.TRUE.equals(values.get("cursorTrack.isGroup"))&&values.get("cursorTrack.channelId") instanceof String&&!((String)values.get("cursorTrack.channelId")).isBlank(),"TRACK_BANK_OWNER_NOT_GROUP");
            Map<String,Object> rowEvidence=new LinkedHashMap<>();List<Map<String,Object>> items=new ArrayList<>();int visible=Math.min(bank.size,Math.max(0,count-offset));if(rows){Set<String> ids=new HashSet<>();for(int i=0;i<visible;i++){
                Row row=bank.rows.get(i);need(g.nodes.get(row.path)==row.track,"STALE_TARGET");edge(row.path,"Bank.getItemAt(int)",()->bank.bank.getItemAt(items.size()),row.track);Map<String,Object> item=new LinkedHashMap<>();item.put("windowIndex",i);item.put("bankIndex",(long)offset+i);
                for(var entry:rowObservations(row).entrySet()){String field=entry.getKey();Observed o=entry.getValue();rowEdge(row,field,o);Stamp s=read(o,true);if(field.equals("exists"))need(Boolean.TRUE.equals(s.value),"OBSERVATION_NOT_READY");stamps.put(o.path,s);item.put(field,s.value);if(rowFreshnessMode.equals("stableGetters")){Map<String,Object> evidence=new LinkedHashMap<>(Map.of("source",enumMatches.containsKey(o.path)?"PUBLIC_ENUM_DEFINITION_CALLBACK_ID_MATCH":"PUBLIC_GETTER_MATCHES_EXISTING_CALLBACK","callbackEpoch",s.epoch,"callbackRevision",s.revision,"minimumCallbackEpoch",bank.minimumEpochs.getOrDefault(o.path,0L),"callbackAfterFence",s.epoch>bank.minimumEpochs.getOrDefault(o.path,0L)));if(enumMatches.containsKey(o.path))evidence.put("enumComparison",enumMatches.get(o.path));rowEvidence.put(o.path,Map.copyOf(evidence));}}
                need(Boolean.TRUE.equals(item.get("exists")),"OBSERVATION_NOT_READY");String id=(String)item.get("channelId");need(id!=null&&!id.isBlank()&&ids.add(id)&&item.get("name") instanceof String&&item.get("trackType") instanceof String&&!((String)item.get("trackType")).isBlank(),"TRACK_BANK_WINDOW_INVALID");item.put("id",item.remove("channelId"));item.put("type",item.remove("trackType"));items.add(Map.copyOf(item));
            }}
            require();if(rows){need(getter(scope,"Bank.getSizeOfBank()",bank.bank::getSizeOfBank)==bank.size,"TRACK_BANK_RESIZE_REQUIRES_RELOAD");for(int i=0;i<visible;i++){final int index=i;Row row=bank.rows.get(i);need(g.nodes.get(row.path)==row.track,"STALE_TARGET");edge(row.path,"Bank.getItemAt(int)",()->bank.bank.getItemAt(index),row.track);for(var entry:rowObservations(row).entrySet())rowEdge(row,entry.getKey(),entry.getValue());}}for(var e:stamps.entrySet()){Observed o=find(e.getKey());need(o!=null&&g.nodes.get(o.path)==o.ref&&o.epoch==e.getValue().epoch&&g.revisions.getOrDefault(o.path,0L)==e.getValue().revision,"STALE_TARGET");}
            Map<String,Stamp> metadata=new LinkedHashMap<>(stamps);for(Row row:bank.rows){for(Observed o:row.values.values())metadata.remove(o.path);for(Observed o:row.details.values())metadata.remove(o.path);}Map<String,Stamp> stable=new LinkedHashMap<>(metadata);stable.remove(scope+".scrollPosition");
            Map<String,Object> freshness=rows&&rowFreshnessMode.equals("stableGetters")?Map.of("mode","stableGetters","fields",Map.copyOf(rowEvidence)):Map.of();String anchor=g.json.toJson(List.of(build,instance,scope,bank.size,bank.capacity,stable)),scrollFrame=g.json.toJson(List.of(anchor,metadata)),scrollContext=MasterRecording.hash(scrollFrame),frame=g.json.toJson(freshness.isEmpty()?List.of(scrollFrame,rows,stamps,items,profile):List.of(scrollFrame,rows,stamps,items,profile,freshness)),context=MasterRecording.hash(frame);return new Sample(tick,count,offset,exists,Map.copyOf(stamps),Map.copyOf(values),List.copyOf(items),freshness,anchor,scrollFrame,scrollContext,frame,context);
        }
        Observed find(String path){Observed o=binding.scope.get(path);if(o!=null)return o;for(Observed v:binding.ownerValues.values())if(v.path.equals(path))return v;for(Observed v:bank.metadata.values())if(v.path.equals(path))return v;for(Row row:bank.rows){for(Observed v:row.values.values())if(v.path.equals(path))return v;for(Observed v:row.details.values())if(v.path.equals(path))return v;}return null;}
        void fail(Exception e){String code=e.getMessage()==null?"":e.getMessage().split(":",2)[0];failure=mutation!=null&&mutation.executed()==null?"EXECUTION_UNKNOWN":getters.executed()==null?"GUARD_READ_UNKNOWN":FAILURES.contains(code)?code:"BITWIG_API_ERROR";passes=0;if(attempted)binding.writesUncertain=bank.writesUncertain=true;}
        boolean advance(long tick){if(done)return true;if(tick<=startTick||tick<=lastTick)return false;lastTick=tick;try{
            actual=sample(tick,includeItems);need(before.anchor.equals(actual.anchor),"STALE_TARGET");boolean match=true;if(action.equals("scroll")){TransportNavigation.stopped(actual.scopeValues);Stamp first=before.stamps.get(scope+".scrollPosition"),now=actual.stamps.get(scope+".scrollPosition");if(noOp)need(first.equals(now),"STALE_TARGET");match=actual.offset==requested&&(noOp||now.revision>first.revision&&now.epoch>first.epoch);}
            if(!match||!Objects.equals(lastFrame,actual.frame)){passes=0;samples.clear();}lastFrame=actual.frame;if(match){passes++;samples.add(actual);}if(passes>=2){done=verified=true;if(attempted)binding.writesUncertain=bank.writesUncertain=false;}return done;
        }catch(Exception e){fail(e);done=true;return true;}}
        Map<String,Object> state(Sample s){if(s==null)return null;Map<String,Object> out=new LinkedHashMap<>();out.put("scope",scope);out.put("profile",profile);out.put("detailFields",profile.equals("track")?DETAIL_FIELDS:List.of());out.put("colorAlphaCallbackVerified",false);out.put("exists",s.exists);out.put("count",s.count);out.put("offset",s.offset);out.put("size",bank.size);out.put("capacity",bank.capacity);out.put("sampleTick",s.tick);out.put("project",s.scopeValues.get("application.projectName"));out.put("projectRootId",s.scopeValues.get(ProjectIdentity.ROOT+".channelId"));out.put("buildId",build);out.put("extensionInstanceId",instance);out.put("ownerTrackId",scope.equals("trackChildren")?s.scopeValues.get("cursorTrack.channelId"):null);out.put("observed",s.stamps);out.put("context",s.context);out.put("frameContext",s.frame);out.put("scrollContext",s.scrollContext);out.put("scrollFrameContext",s.scrollFrame);out.put("itemsIncluded",includeItems);out.put("items",s.items);if(!s.rowFreshness.isEmpty())out.put("rowFreshnessEvidence",s.rowFreshness);out.put("completeBankWindowCoverage",includeItems&&s.exists&&s.offset==0&&s.count<=bank.size);return out;}
        boolean trackValuesVerified(){return verified&&action.equals("state")&&includeItems&&profile.equals("track")&&actual!=null&&actual.exists&&!actual.items.isEmpty();}
        Map<String,Object> result(){if(!done){done=true;failure="READBACK_MISMATCH";if(attempted)binding.writesUncertain=bank.writesUncertain=true;}Map<String,Object> out=new LinkedHashMap<>();out.put("success",failure==null&&(dry||verified));out.put("verified",verified);out.put("executed",mutation==null?Boolean.FALSE:mutation.executed());out.put("executionUnknown",mutation!=null&&mutation.executed()==null);out.put("guardExecutionUnknown",getters.executed()==null);out.put("action",action);out.put("scope",scope);out.put("state",failure!=null?failure:dry?"DRY_RUN":action.equals("state")?"OBSERVED_STATE_READ":"TARGET_STATE_VERIFIED");out.put("before",state(before));out.put("actual",state(actual));out.put("samples",samples.stream().map(this::state).toList());out.put("requestedOffset",requested);out.put("noOp",noOp);out.put("getterPasses",passes);out.put("rowFreshnessMode",rowFreshnessMode);out.put("rowGetterFreshnessVerified",verified&&includeItems&&rowFreshnessMode.equals("stableGetters"));out.put("postRetargetCallbackFreshnessRequired",rowFreshnessMode.equals("callbacks"));out.put("writesUncertainUntilReload",binding!=null&&binding.writesUncertain);out.put("verificationScope",action.equals("scroll")?"absolute_offset_and_two_later_metadata_samples_only":includeItems?(profile.equals("track")?"current_bank_metadata_and_fresh_track_property_samples_with_alpha_getters_only":"current_bank_metadata_and_fresh_row_identity_samples_only"):"current_bank_metadata_samples_only");out.put("guardCallEvidence",((Map<?,?>)CommandEvidence.withReceipt(getters,Map.of())).get("nativeCallEvidence"));out.put("newWindowItemsVerified",verified&&action.equals("state")&&includeItems&&actual!=null&&actual.exists);out.put("launcherClipDataVerified",false);out.put("mixerValuesVerified",trackValuesVerified());out.put("trackDetailValuesVerified",trackValuesVerified());out.put("colorAlphaCallbackVerified",false);out.put("colorAlphaGetterPasses",trackValuesVerified()?passes:0);out.put("trackPositionEqualsBankIndexGuaranteed",false);out.put("noAutomaticRetry",true);out.put("automaticRollback",false);out.put("atomic",false);if(callbackMismatch!=null)out.put("callbackMismatch",callbackMismatch);if(failure!=null)out.put("error",Map.of("code",failure,"message","Trackbankfenster oder Offset nicht bestätigt; fehlende Callbackfrische wird nicht angenommen.","solution","Status unabhängig frisch lesen; unbestätigte Writes nicht wiederholen."));return out;}
    }
}
