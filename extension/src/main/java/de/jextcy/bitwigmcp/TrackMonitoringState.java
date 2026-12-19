package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.bitwig.extension.callback.*;
import com.google.gson.*;
import java.util.*;
import java.util.function.Supplier;

/** Public monitoring mode and separately observed status/input modalities on the bound cursor track. */
final class TrackMonitoringState {
    static final String OWNER="cursorTrack",SOURCE=OWNER+".sourceSelector";
    static final Set<String> MODES=Set.of("OFF","AUTO","ON");
    static final Map<String,String> PATHS=Map.of("monitorMode",OWNER+".monitorMode","isMonitoring",OWNER+".isMonitoring","hasNoteInputSelected",SOURCE+".hasNoteInputSelected","hasAudioInputSelected",SOURCE+".hasAudioInputSelected");
    static final List<String> FIELDS=List.of("monitorMode","isMonitoring","hasNoteInputSelected","hasAudioInputSelected");
    static final Set<String> FAILURES=Set.of("INVALID_ARGUMENTS","CONFIRM_REQUIRED","TRACK_MONITORING_BINDING_UNAVAILABLE","TRACK_MONITORING_WRITES_UNCERTAIN","TRACK_MONITORING_MODE_UNSUPPORTED","TRACK_MONITORING_INCONSISTENT_VALUE","TRACK_INPUT_SELECTOR_UNAVAILABLE","TRACK_INPUT_MODALITY_CHANGED","STALE_TARGET","CONCURRENT_CHANGE","PROJECT_NOT_READY","OBSERVATION_NOT_READY","TRANSPORT_WRITE_ACTIVE","READBACK_MISMATCH");
    static void need(boolean condition,String code){if(!condition)throw new IllegalArgumentException(code);}
    static void genericGuard(Graph g,String path,Object target,String method){
        if(!g.trackMonitoringWritesUncertain)return;
        boolean owned=Set.of(OWNER+".monitorMode",OWNER+".monitor",OWNER+".autoMonitor").contains(path)||g.guardedTrackMonitoringValues.contains(target);
        need(!(owned&&(method.startsWith("set")||method.startsWith("inc")||method.startsWith("addBinding")||method.equals("reset")||method.equals("toggle"))),"TRACK_MONITORING_WRITES_UNCERTAIN");
    }
    static void aliasResult(Graph g,String path,String method,Object result){
        var b=g.trackMonitoringBinding;
        if(result!=null&&b!=null&&g.nodes.get(path)==b.owner&&Set.of("monitorMode","monitor","getMonitor","autoMonitor","getAutoMonitor").contains(method))g.guardedTrackMonitoringValues.add(result);
    }
    static final class Observed {
        final String path;final Object ref;Object value;long epoch;
        Observed(Graph g,String path,Object ref){
            this.path=path;this.ref=ref;
            need(g.nodes.get(path)==ref&&ref instanceof Value&&g.interestedValues.contains(ref),"TRACK_MONITORING_BINDING_UNAVAILABLE");
            if(ref instanceof BooleanValue v)v.addValueObserver((BooleanValueChangedCallback)this::accept);
            else if(ref instanceof EnumValue v)v.addValueObserver((EnumValueChangedCallback)this::accept);
            else if(ref instanceof StringValue v)v.addValueObserver((StringValueChangedCallback)this::accept);
            else if(ref instanceof IntegerValue v)v.addValueObserver((IntegerValueChangedCallback)this::accept);
            else throw new IllegalArgumentException("TRACK_MONITORING_BINDING_UNAVAILABLE");
        }
        void accept(Object v){value=v;epoch++;}
    }
    static final class Binding {
        final CursorTrack owner;final SourceSelector source;final Map<String,Observed> guards=new LinkedHashMap<>(),values=new LinkedHashMap<>();
        Binding(Graph g){
            need(g.nodes.get(OWNER) instanceof CursorTrack,"TRACK_MONITORING_BINDING_UNAVAILABLE");owner=(CursorTrack)g.nodes.get(OWNER);
            source=owner.sourceSelector();need(source!=null&&g.nodes.get(SOURCE)==source,"TRACK_MONITORING_BINDING_UNAVAILABLE");
            List<String> paths=new ArrayList<>(TimeSignatureState.GUARDS);paths.addAll(List.of(OWNER+".channelId",OWNER+".exists",OWNER+".name",OWNER+".position",OWNER+".arm",OWNER+".isActivated",SOURCE+".exists"));
            for(String p:paths)guards.put(p,new Observed(g,p,g.nodes.get(p)));
            for(String f:FIELDS)values.put(f,new Observed(g,PATHS.get(f),accessor(f)));
            need(values.get("monitorMode").ref instanceof SettableEnumValue,"TRACK_MONITORING_BINDING_UNAVAILABLE");
            g.guardedTrackMonitoringValues.add(values.get("monitorMode").ref);
            // Preserve only already-created legacy aliases; never call deprecated accessors here.
            for(String p:List.of(OWNER+".monitor",OWNER+".autoMonitor"))if(g.nodes.get(p)!=null)g.guardedTrackMonitoringValues.add(g.nodes.get(p));
        }
        Object accessor(String f){return switch(f){case "monitorMode"->owner.monitorMode();case "isMonitoring"->owner.isMonitoring();case "hasNoteInputSelected"->source.hasNoteInputSelected();case "hasAudioInputSelected"->source.hasAudioInputSelected();default->throw new IllegalArgumentException("INVALID_ARGUMENTS");};}
    }
    static void install(Graph g){
        if(g.trackMonitoringInitAttempted){g.initializationWarnings.add("TRACK_MONITORING_INIT_ALREADY_ATTEMPTED");return;}g.trackMonitoringInitAttempted=true;
        try{g.trackMonitoringBinding=new Binding(g);}catch(Exception error){g.initializationWarnings.add("TRACK_MONITORING_BINDING_UNAVAILABLE");}
    }
    record Sample(Map<String,Object> values,Map<String,Object> scope,Map<String,Long> revisions,Map<String,Long> epochs,Map<String,Object> enumComparison,String context,String anchor){}
    static final class Operation {
        final Graph g;final JsonObject r;final String action,build,instance;final long startTick;long lastTick;
        final CommandEvidence.Frame mutation,getters=new CommandEvidence.Frame(new JsonObject());
        Binding b;Sample before,actual;String desired,failure,lastFrame;int passes,totalPasses;
        boolean done,verified,dry,noOp,attempted,actualAfterSetter;
        Map<String,Object> modeReadDiagnostic;
        final Map<String,Object[]> modeEnumReceivers=new LinkedHashMap<>();
        Map<String,Object> modeEnumComparison;
        Operation(Graph g,JsonObject r,long tick,String build,String instance){
            this.g=g;this.r=r;this.build=build;this.instance=instance;startTick=lastTick=tick;action=Extension.str(r,"action","");mutation=g.evidence;
            try{
                need(Set.of("state","set").contains(action),"INVALID_ARGUMENTS");
                Set<String> allowed=action.equals("state")?Set.of("op","id","deadline","action"):Set.of("op","id","deadline","action","expectedScope","expectedTrackId","expectedCurrent","context","monitorMode","confirm","acknowledgeMonitoringChange","dryRun");
                need(r.keySet().stream().allMatch(allowed::contains),"INVALID_ARGUMENTS");
                b=g.trackMonitoringBinding;need(b!=null&&NativeEventEnvelope.validIdentity(instance,build),"TRACK_MONITORING_BINDING_UNAVAILABLE");
                if(action.equals("set"))need(!g.trackMonitoringWritesUncertain,"TRACK_MONITORING_WRITES_UNCERTAIN");
                before=actual=sample();if(action.equals("state"))return;
                need(SceneCapture.literal(r,"confirm"),"CONFIRM_REQUIRED");need(SceneCapture.literal(r,"acknowledgeMonitoringChange"),"INVALID_ARGUMENTS");
                need(!r.has("dryRun")||r.get("dryRun").isJsonPrimitive()&&r.getAsJsonPrimitive("dryRun").isBoolean(),"INVALID_ARGUMENTS");dry=Extension.flag(r,"dryRun");
                need(before.context.equals(Extension.str(r,"context","")),"STALE_TARGET");scope();
                need(Objects.equals(Extension.str(r,"expectedTrackId",""),before.scope.get(OWNER+".channelId")),"STALE_TARGET");
                need(r.has("expectedCurrent")&&r.get("expectedCurrent").isJsonObject(),"INVALID_ARGUMENTS");var expected=r.getAsJsonObject("expectedCurrent");need(expected.keySet().equals(Set.copyOf(FIELDS)),"INVALID_ARGUMENTS");
                for(String f:FIELDS)need(Objects.equals(before.values.get(f),input(expected,f)),"CONCURRENT_CHANGE");
                desired=(String)input(r,"monitorMode");need(MODES.contains(desired)&&MODES.contains(before.values.get("monitorMode")),"TRACK_MONITORING_MODE_UNSUPPORTED");
                for(String f:TransportNavigation.FLAGS)need(Boolean.FALSE.equals(before.scope.get("transport."+f)),"TRANSPORT_WRITE_ACTIVE");
                noOp=desired.equals(before.values.get("monitorMode"));need(before.context.equals(sample().context),"STALE_TARGET");
                if(dry){done=true;return;}
                if(!noOp){need(before.context.equals(sample().context),"STALE_TARGET");attempted=true;CommandEvidence.dispatch(mutation,PATHS.get("monitorMode"),"SettableEnumValue.set(String)",()->((SettableEnumValue)b.values.get("monitorMode").ref).set(desired));}
            }catch(Exception error){fail(error);}
        }
        static Object input(JsonObject object,String field){var v=object.get(field);need(v!=null&&v.isJsonPrimitive(),"INVALID_ARGUMENTS");if(field.equals("monitorMode")){need(v.getAsJsonPrimitive().isString()&&!v.getAsString().isBlank()&&v.getAsString().length()<=64,"INVALID_ARGUMENTS");return v.getAsString();}need(v.getAsJsonPrimitive().isBoolean(),"INVALID_ARGUMENTS");return v.getAsBoolean();}
        <T>T getter(String path,String api,Supplier<T> call){getters.enter(path,api);T result=call.get();getters.returned();return result;}
        Object ownerGuardAccessor(String path){return switch(path){
            case OWNER+".channelId"->b.owner.channelId();case OWNER+".exists"->b.owner.exists();case OWNER+".name"->b.owner.name();case OWNER+".position"->b.owner.position();case OWNER+".arm"->b.owner.arm();case OWNER+".isActivated"->b.owner.isActivated();case SOURCE+".exists"->b.source.exists();default->null;
        };}
        void checkOwnerGuard(Observed o){if(o.path.startsWith(OWNER+"."))need(getter(o.path,"public_track_source_guard_accessor",()->ownerGuardAccessor(o.path))==o.ref,"STALE_TARGET");}
        Object read(Observed o){return getter(o.path,"public_value_get",()->{if(o.ref instanceof BooleanValue v)return v.get();if(o.ref instanceof EnumValue v)return v.get();if(o.ref instanceof StringValue v)return v.get();if(o.ref instanceof IntegerValue v)return v.get();throw new IllegalArgumentException("TRACK_MONITORING_BINDING_UNAVAILABLE");});}
        Sample sample(){
            need(g.trackMonitoringBinding==b&&g.nodes.get(OWNER)==b.owner&&g.nodes.get(SOURCE)==b.source,"STALE_TARGET");
            need(getter(SOURCE,"Track.sourceSelector()",b.owner::sourceSelector)==b.source,"STALE_TARGET");
            Map<String,Object> scope=new LinkedHashMap<>(),values=new LinkedHashMap<>();Map<String,Long> revisions=new LinkedHashMap<>(),epochs=new LinkedHashMap<>();
            for(var o:b.guards.values()){checkOwnerGuard(o);capture(o,scope,revisions,epochs);}
            need(Boolean.TRUE.equals(scope.get(ProjectIdentity.ROOT+".exists"))&&Boolean.TRUE.equals(scope.get("transport.exists")),"PROJECT_NOT_READY");need(Boolean.TRUE.equals(scope.get(OWNER+".exists")),"STALE_TARGET");need(Boolean.TRUE.equals(scope.get(SOURCE+".exists")),"TRACK_INPUT_SELECTOR_UNAVAILABLE");
            need(scope.get(ProjectIdentity.ROOT+".channelId") instanceof String root&&!root.isBlank()&&scope.get(OWNER+".channelId") instanceof String id&&!id.isBlank(),"PROJECT_NOT_READY");
            modeEnumComparison=null;for(String f:FIELDS){var o=b.values.get(f);need(getter(o.path,"public_initialized_accessor",()->b.accessor(f))==o.ref,"STALE_TARGET");capture(o,values,revisions,epochs,f);}
            need(values.get("monitorMode") instanceof String mode&&!mode.isBlank()&&mode.length()<=64,"TRACK_MONITORING_INCONSISTENT_VALUE");for(String f:FIELDS)if(!f.equals("monitorMode"))need(values.get(f) instanceof Boolean,"TRACK_MONITORING_INCONSISTENT_VALUE");
            need(g.trackMonitoringBinding==b&&g.nodes.get(OWNER)==b.owner&&g.nodes.get(SOURCE)==b.source,"STALE_TARGET");
            for(var o:b.guards.values()){checkOwnerGuard(o);need(g.nodes.get(o.path)==o.ref&&o.epoch==epochs.get(o.path)&&g.revisions.get(o.path).equals(revisions.get(o.path))&&Objects.equals(read(o),scope.get(o.path)),"STALE_TARGET");}
            String anchor=g.json.toJson(List.of(build,instance,scope,b.guards.keySet().stream().map(p->List.of(p,revisions.get(p),epochs.get(p))).toList()));Map<String,Object> comparison=modeEnumComparison==null?Map.of():modeEnumComparison;String context=g.json.toJson(List.of(anchor,values,revisions,epochs,comparison));return new Sample(Map.copyOf(values),Map.copyOf(scope),Map.copyOf(revisions),Map.copyOf(epochs),comparison,context,anchor);
        }
        void capture(Observed o,Map<String,Object> values,Map<String,Long> revisions,Map<String,Long> epochs){capture(o,values,revisions,epochs,o.path);}
        void capture(Observed o,Map<String,Object> values,Map<String,Long> revisions,Map<String,Long> epochs,String key){need(g.nodes.get(o.path)==o.ref&&g.interestedValues.contains(o.ref),"STALE_TARGET");need(o.epoch>0&&g.revisions.getOrDefault(o.path,0L)>0,"OBSERVATION_NOT_READY");long epoch=o.epoch,revision=g.revisions.get(o.path);Object callback=o.value,value=read(o);boolean matches=value!=null&&Objects.equals(value,callback);int lookupStart=getters.entered;
            if(!matches&&o.path.equals(PATHS.get("monitorMode"))&&o.ref instanceof EnumValue enumValue){String pair=g.json.toJson(Arrays.asList(callback,value));modeEnumComparison=EnumCallbackMatch.exactDefinition(enumValue,callback,value,new EnumCallbackMatch.Getter(){public <T>T get(String api,Supplier<T> call){return Operation.this.getter(o.path,api,call);}},modeEnumReceivers.computeIfAbsent(pair,p->new Object[5]));matches=modeEnumComparison!=null;}
            if(o.path.equals(PATHS.get("monitorMode"))&&(value==null||!Objects.equals(value,o.value))){
                // Preserve the already-returned public values at the failure;
                // no extra getter, alias, coercion or observer reset is allowed.
                modeReadDiagnostic=new LinkedHashMap<>();modeReadDiagnostic.put("path",o.path);modeReadDiagnostic.put("comparison","exact_callback_vs_public_enum_getter");modeReadDiagnostic.put("callbackValue",boundedMode(callback));modeReadDiagnostic.put("getterValue",boundedMode(value));modeReadDiagnostic.put("callbackValueType",modeType(callback));modeReadDiagnostic.put("getterValueType",modeType(value));modeReadDiagnostic.put("callbackEpoch",epoch);modeReadDiagnostic.put("observedRevision",revision);modeReadDiagnostic.put("getterReturned",true);modeReadDiagnostic.put("receiverBindingVerifiedAtCapture",true);modeReadDiagnostic.put("additionalPublicGetterCalls",getters.entered-lookupStart);modeReadDiagnostic.put("exactDefinitionMatched",matches);
            }
            need(matches,"TRACK_MONITORING_INCONSISTENT_VALUE");need(epoch==o.epoch&&revision==g.revisions.getOrDefault(o.path,0L)&&Objects.equals(callback,o.value)&&g.nodes.get(o.path)==o.ref,"STALE_TARGET");values.put(key,value);revisions.put(o.path,revision);epochs.put(o.path,epoch);}
        static Object boundedMode(Object value){return value instanceof String s&&s.length()<=64?s:null;}
        static String modeType(Object value){return value==null?"null":value instanceof String s&&s.length()<=64?"string":"outside_public_mode_value_contract";}
        void scope(){need(r.has("expectedScope")&&r.get("expectedScope").isJsonObject(),"INVALID_ARGUMENTS");var s=r.getAsJsonObject("expectedScope");need(s.keySet().equals(Set.of("project","projectRootId","buildId","extensionInstanceId")),"INVALID_ARGUMENTS");need(Objects.equals(Extension.str(s,"project",""),before.scope.get("application.projectName"))&&Objects.equals(Extension.str(s,"projectRootId",""),before.scope.get(ProjectIdentity.ROOT+".channelId"))&&build.equals(Extension.str(s,"buildId",""))&&instance.equals(Extension.str(s,"extensionInstanceId","")),"STALE_TARGET");}
        boolean advance(long tick){
            if(done)return true;if(tick<=startTick||tick<=lastTick)return false;lastTick=tick;
            try{
                actualAfterSetter=false;actual=sample();need(before.anchor.equals(actual.anchor),"STALE_TARGET");need(actual.context.equals(sample().context),"STALE_TARGET");actualAfterSetter=attempted;
                if(action.equals("set")){
                    for(String f:List.of("hasNoteInputSelected","hasAudioInputSelected"))need(Objects.equals(actual.values.get(f),before.values.get(f)),"TRACK_INPUT_MODALITY_CHANGED");
                    if(!desired.equals(actual.values.get("monitorMode"))){passes=0;return false;}
                    if(!noOp){String p=PATHS.get("monitorMode");if(actual.revisions.get(p)<=before.revisions.get(p)||actual.epochs.get(p)<=before.epochs.get(p)){passes=0;return false;}}
                }
                if(!actual.context.equals(lastFrame))passes=0;lastFrame=actual.context;passes++;totalPasses++;if(passes<2)return false;done=verified=true;return true;
            }catch(Exception error){fail(error);return true;}
        }
        void fail(Exception error){String code=error.getMessage()==null?"":error.getMessage().split(":",2)[0];failure=getters.executed()==null?"GUARD_READ_UNKNOWN":FAILURES.contains(code)?code:"TRACK_MONITORING_BINDING_UNAVAILABLE";if(attempted)g.trackMonitoringWritesUncertain=true;done=true;verified=false;}
        Map<String,Object> state(Sample s){if(s==null)return null;Map<String,Object> out=new LinkedHashMap<>();out.put("values",s.values);out.put("monitorModeEnumComparison",s.enumComparison);out.put("context",s.context);out.put("scope",s.scope);out.put("observedRevisions",s.revisions);out.put("callbackEpochs",s.epochs);out.put("trackId",s.scope.get(OWNER+".channelId"));out.put("expectedScope",Map.of("project",s.scope.get("application.projectName"),"projectRootId",s.scope.get(ProjectIdentity.ROOT+".channelId"),"buildId",build,"extensionInstanceId",instance));out.put("monitorModeIdSupported",MODES.contains(s.values.get("monitorMode")));out.put("monitoringStatusDerivedFromMode",false);out.put("concreteInputIdentityKnown",false);out.put("inputRoutingVerified",false);out.put("signalFlowVerified",false);return out;}
        Map<String,Object> result(){
            if(!done&&attempted)g.trackMonitoringWritesUncertain=true;Map<String,Object> out=new LinkedHashMap<>();out.put("success",failure==null&&(dry||verified));out.put("verified",verified);out.put("executed",mutation==null?Boolean.FALSE:mutation.executed());out.put("executionUnknown",mutation!=null&&mutation.executed()==null);out.put("guardExecutionUnknown",getters.executed()==null);out.put("state",mutation!=null&&mutation.executed()==null?"EXECUTION_UNKNOWN":failure!=null?failure:verified?"TARGET_STATE_VERIFIED":dry?"DRY_RUN":"READBACK_MISMATCH");out.put("before",state(before));out.put("actual",state(attempted&&!actualAfterSetter?null:actual));out.put("actualAfterLastSetterSampleAvailable",actualAfterSetter);out.put("requestedMonitorMode",desired);out.put("noOp",noOp);out.put("getterPasses",passes);out.put("totalGetterPasses",totalPasses);out.put("writesUncertainUntilReload",g.trackMonitoringWritesUncertain);out.put("noAutomaticRetry",true);out.put("automaticRollback",false);out.put("atomic",false);out.put("navigationPerformed",false);out.put("audioVerified",false);out.put("inputRoutingVerified",false);out.put("undoVerified",false);out.put("persistenceVerified",false);out.put("verificationScope","public_monitor_mode_callback_and_separate_monitoring_input_modality_values_across_two_later_ticks_with_bound_track_project_guards");out.put("getterReadEvidence",Map.of("entered",getters.entered,"returned",getters.returned,"executionUnknown",getters.executed()==null));
            if(modeReadDiagnostic!=null)out.put("modeReadDiagnostic",new LinkedHashMap<>(modeReadDiagnostic));
            if(!Boolean.TRUE.equals(out.get("success")))out.put("error",Map.of("code",getters.executed()==null?"GUARD_READ_UNKNOWN":mutation!=null&&mutation.executed()==null?"EXECUTION_UNKNOWN":failure==null?"READBACK_MISMATCH":failure,"message","Monitoringmodus, beobachteter Zustand, Track-/Projektbindung oder spätere Getter nicht bestätigt."));return out;
        }
    }
}
