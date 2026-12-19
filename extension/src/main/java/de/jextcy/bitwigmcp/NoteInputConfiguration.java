package de.jextcy.bitwigmcp;
import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.lang.reflect.Method;
import java.util.*;

/** Four public input-processing setters; no cache is advertised as a native configuration getter. */
final class NoteInputConfiguration {
    static final Set<String> ACTIONS=Set.of("keyTranslation","velocityTranslation","expressiveMidi","aftertouchExpression");
    static final Set<String> METHODS=Set.of("setKeyTranslationTable","setVelocityTranslationTable","setUseExpressiveMidi","assignPolyphonicAftertouchToExpression");
    static final Set<String> CODES=Set.of("INVALID_ARGUMENTS","VALUE_OUT_OF_RANGE","CONFIRM_REQUIRED","MIDI_PROCESSING_ACK_REQUIRED","MIDI_PORT_NOT_BOUND","STALE_TARGET","OBSERVATION_NOT_READY","PROJECT_NOT_READY","MIDI_INPUT_ACTIVITY_BUSY","MIDI_CONFIGURATION_UNCERTAIN","TRANSPORT_WRITE_ACTIVE");
    static final List<String> FLAGS=List.of("transport.isPlaying","transport.isArrangerRecordEnabled","transport.isArrangerAutomationWriteEnabled","transport.isClipLauncherAutomationWriteEnabled");
    static boolean guarded(Method m){return m.getDeclaringClass()==NoteInput.class&&METHODS.contains(m.getName());}
    static String context(Graph g,String instance,MidiBindings.Input in,MidiBindings.Scope scope){
        return g.json.toJson(List.of(MidiBindings.context(g,instance,in.path+".noteInput",scope),in.bindingId,in.configurationEpoch,in.incoming.epoch(),in.injected.epoch(),g.revisions.getOrDefault(in.path+".noteInput.includeInAllInputs",0L)));
    }
    static Map<String,Object> metadata(Graph g,String instance,MidiBindings.Input in,MidiBindings.Scope scope){synchronized(in){return Map.of("configurationContext",context(g,instance,in,scope),"configurationCommandEpoch",in.configurationEpoch,"configurationExecutionUncertain",in.configurationUncertain,"incomingActivity",in.incoming.snapshot(),"injectedActivity",in.injected.snapshot(),"configurationValuesReadbackAvailable",false,"inputIdleVerified",false);}}
    static boolean bool(JsonObject r,String name){JsonElement value=r.get(name);if(value==null||!value.isJsonPrimitive()||!value.getAsJsonPrimitive().isBoolean())throw new IllegalArgumentException("INVALID_ARGUMENTS");return value.getAsBoolean();}
    static Object[] table(JsonObject r){if(!r.has("table")||!r.get("table").isJsonArray()||r.getAsJsonArray("table").size()!=128)throw new IllegalArgumentException("INVALID_ARGUMENTS");Object[] out=new Object[128];for(int i=0;i<128;i++)out[i]=MethodArguments.integer(r.getAsJsonArray("table").get(i),-1,127).intValue();return out;}
    record Setting(String api,Object requested,Runnable setter){}
    static Setting compile(JsonObject r,NoteInput input){
        String action=Extension.str(r,"action","");Set<String> allowed=new HashSet<>(Set.of("op","id","deadline","action","port","configurationContext","confirm","allowUnverifiedProcessing","dryRun"));
        allowed.addAll(switch(action){case "keyTranslation","velocityTranslation"->Set.of("table");case "expressiveMidi"->Set.of("enabled","baseChannel","pitchBendRange");case "aftertouchExpression"->Set.of("channel","expression","pitchRange");default->throw new IllegalArgumentException("INVALID_ARGUMENTS");});
        if(!allowed.containsAll(r.keySet()))throw new IllegalArgumentException("INVALID_ARGUMENTS");
        if(r.has("dryRun"))bool(r,"dryRun");
        return switch(action){
            case "keyTranslation","velocityTranslation"->{Object[] values=table(r);boolean key=action.equals("keyTranslation");yield new Setting(key?"NoteInput.setKeyTranslationTable(Object[])":"NoteInput.setVelocityTranslationTable(Object[])",List.of(values),()->{if(key)input.setKeyTranslationTable(values);else input.setVelocityTranslationTable(values);});}
            case "expressiveMidi"->{boolean enabled=bool(r,"enabled");int base=MidiMessages.number(r,"baseChannel",0,15),bend=MidiMessages.number(r,"pitchBendRange",1,96);if(base!=0&&base!=15)throw new IllegalArgumentException("VALUE_OUT_OF_RANGE");yield new Setting("NoteInput.setUseExpressiveMidi(boolean,int,int)",Map.of("enabled",enabled,"baseChannel",base,"pitchBendRange",bend),()->input.setUseExpressiveMidi(enabled,base,bend));}
            case "aftertouchExpression"->{int channel=MidiMessages.number(r,"channel",0,15),range=MidiMessages.number(r,"pitchRange",1,24);NoteInput$NoteExpression expression;try{expression=NoteInput$NoteExpression.valueOf(MethodArguments.string(r.get("expression")));}catch(IllegalArgumentException bad){throw new IllegalArgumentException("INVALID_ARGUMENTS");}yield new Setting("NoteInput.assignPolyphonicAftertouchToExpression(int,NoteExpression,int)",Map.of("channel",channel,"expression",expression.name(),"pitchRange",range),()->input.assignPolyphonicAftertouchToExpression(channel,expression,range));}
            default->throw new IllegalArgumentException("INVALID_ARGUMENTS");
        };
    }
    record GuardValue(String path,Object object,long revision,boolean value){}
    static List<GuardValue> guards(Graph g,MidiBindings.Input input,CommandEvidence.Frame frame){
        List<String> paths=new ArrayList<>(FLAGS);paths.add(input.path+".noteInput.includeInAllInputs");List<GuardValue> values=new ArrayList<>();
        for(String path:paths){Object o=g.nodes.get(path);long revision=g.revisions.getOrDefault(path,0L);if(!(o instanceof BooleanValue value)||revision<=0)throw new IllegalArgumentException("OBSERVATION_NOT_READY");boolean actual=MidiBindings.getter(frame,path,"BooleanValue.get()",value::get);if(FLAGS.contains(path)&&actual)throw new IllegalArgumentException("TRANSPORT_WRITE_ACTIVE");values.add(new GuardValue(path,o,revision,actual));}
        return values;
    }
    static void currentGuards(Graph g,List<GuardValue> values){for(GuardValue v:values)if(g.nodes.get(v.path)!=v.object||g.revisions.getOrDefault(v.path,0L)!=v.revision)throw new IllegalArgumentException("STALE_TARGET");}
    static Map<String,Object> handle(MidiBindings bindings,Graph g,JsonObject r,String instance){
        CommandEvidence.Frame mutation=new CommandEvidence.Frame(r),getters=new CommandEvidence.Frame(r);g.evidence=mutation;MidiBindings.Input input=null;
        try{
            int port=MidiMessages.number(r,"port",0,15);input=bindings.inputs.get(port);if(input==null||!MidiBindings.currentInput(g,input))throw new IllegalArgumentException("MIDI_PORT_NOT_BOUND");
            Setting setting=compile(r,input.notes);mutation.requested=setting.requested;
            if(!bool(r,"confirm"))throw new IllegalArgumentException("CONFIRM_REQUIRED");if(!bool(r,"allowUnverifiedProcessing"))throw new IllegalArgumentException("MIDI_PROCESSING_ACK_REQUIRED");
            String requestedContext=MethodArguments.string(r.get("configurationContext"));if(requestedContext.isEmpty()||requestedContext.length()>32768)throw new IllegalArgumentException("INVALID_ARGUMENTS");
            synchronized(input){
                MidiBindings.Scope scope=MidiBindings.scope(g);
                if(input.configurationUncertain)throw new IllegalArgumentException("MIDI_CONFIGURATION_UNCERTAIN");
                if(!context(g,instance,input,scope).equals(requestedContext))throw new IllegalArgumentException("STALE_TARGET");
                if(input.incoming.busy()||input.injected.busy())throw new IllegalArgumentException("MIDI_INPUT_ACTIVITY_BUSY");
                List<GuardValue> first=guards(g,input,getters);currentGuards(g,first);List<GuardValue> second=guards(g,input,getters);
                if(!first.equals(second))throw new IllegalArgumentException("STALE_TARGET");currentGuards(g,second);
                if(!scope.current(g)||!MidiBindings.currentInput(g,input)||!context(g,instance,input,scope).equals(requestedContext))throw new IllegalArgumentException("STALE_TARGET");
                if(input.incoming.busy()||input.injected.busy())throw new IllegalArgumentException("MIDI_INPUT_ACTIVITY_BUSY");
                Map<String,Object> out=new LinkedHashMap<>();out.put("port",port);out.put("target",input.path+".noteInput");out.put("action",r.get("action").getAsString());out.put("requested",setting.requested);out.put("configurationValuesReadbackAvailable",false);out.put("processingEffectVerified",false);out.put("inputIdleVerified",false);out.put("atomic",false);out.put("noAutomaticRetry",true);out.put("executionScope","requested_note_input_configuration_setter_only");out.put("guardGetterEnteredApiCalls",getters.entered);out.put("guardGetterReturnedApiCalls",getters.returned);out.put("guardGetterScope","sampled_transport_and_includeInAllInputs_only");
                if(r.has("dryRun")&&bool(r,"dryRun")){out.put("success",true);out.put("verified",false);out.put("executed",false);out.put("executionUnknown",false);out.put("state","DRY_RUN");return out;}
                MidiBindings.Input selected=input;
                CommandEvidence.dispatch(mutation,input.path+".noteInput",setting.api,()->{selected.configurationEpoch++;setting.setter.run();});
                out.put("success",false);out.put("verified",false);out.put("executed",true);out.put("executionUnknown",false);out.put("state","COMMAND_EXECUTED");out.put("enteredApiCalls",mutation.entered);out.put("returnedApiCalls",mutation.returned);out.put("apiEffects",mutation.effects);out.put("verificationScope","configuration_api_entry_and_return_only");out.put("error",Map.of("code","VERIFICATION_UNAVAILABLE","message","NoteInput-Konfigurationsaufruf kehrte zurück; kein öffentlicher Konfigurationsgetter und keine bestätigte Eingangsverarbeitungswirkung. Frischen MIDI-Zustand für weitere Befehle lesen."));return out;
            }
        }catch(Exception error){
            if(input!=null&&mutation.inFlight)input.configurationUncertain=true;
            String code=error instanceof IllegalArgumentException&&CODES.contains(error.getMessage())?error.getMessage():"READBACK_FAILED";Map<String,Object> out=mutation.failure(code,error.getClass().getSimpleName());out.put("executionScope","requested_note_input_configuration_setter_only");out.put("configurationValuesReadbackAvailable",false);out.put("processingEffectVerified",false);out.put("inputIdleVerified",false);out.put("guardGetterEnteredApiCalls",getters.entered);out.put("guardGetterReturnedApiCalls",getters.returned);out.put("guardGetterExecutionUnknown",getters.inFlight);
            if(getters.inFlight){out.put("executed",null);out.put("executionUnknown",true);out.put("state","EXECUTION_UNKNOWN");out.put("configurationMutationExecuted",false);out.put("noAutomaticRetry",true);out.put("error",Map.of("code","EXECUTION_UNKNOWN","causeCode",code,"message","Guard-Getter wurde betreten, seine Rückkehr ist unbekannt; kein Konfigurationssetter wurde ausgeführt."));}
            return out;
        }
    }
}

