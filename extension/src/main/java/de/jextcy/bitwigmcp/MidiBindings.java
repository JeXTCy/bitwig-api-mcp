package de.jextcy.bitwigmcp;
import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.util.*;
import java.util.concurrent.atomic.AtomicLong;
import java.util.function.Supplier;

/** Extension-owned ports. Declared/bound is never proof of physical connection or musical delivery. */
final class MidiBindings {
    static final int INPUT_PORTS=1,OUTPUT_PORTS=1;
    static final Set<String> CODES=Set.of("INVALID_ARGUMENTS","VALUE_OUT_OF_RANGE","INVALID_MIDI_MESSAGE","INVALID_SYSEX","CONFIRM_REQUIRED","MIDI_DESTINATION_ACK_REQUIRED","MIDI_PORT_NOT_BOUND","MIDI_SYSEX_DESTINATION_UNSUPPORTED","STALE_TARGET","PROJECT_NOT_READY","OBSERVATION_NOT_READY","MIDI_LEASE_ACTIVE","MIDI_LIFECYCLE_UNCERTAIN");
    static final class Input {
        final String path;final MidiIn port;final NoteInput notes;final SettableBooleanValue all;
        final String bindingId=UUID.randomUUID().toString();final NoteInputActivity incoming=new NoteInputActivity(),injected=new NoteInputActivity();long configurationEpoch;volatile boolean configurationUncertain;
        final MidiNoteLifecycle lifecycle=new MidiNoteLifecycle(this);
        final AtomicLong shortCount=new AtomicLong(),sysexCount=new AtomicLong();volatile Map<String,Object> lastShort=Map.of();volatile long lastSysexAt;volatile int lastSysexCharacters;
        Input(String path,MidiIn port,NoteInput notes){this.path=path;this.port=port;this.notes=notes;all=notes.includeInAllInputs();}
        synchronized void shortReceived(int status,int a,int b){incoming.message(status,a,b,false);lastShort=Map.of("status",status,"data1",a,"data2",b,"receivedAt",System.currentTimeMillis());shortCount.incrementAndGet();}
        synchronized void sysexReceived(String value){incoming.opaque();lastSysexCharacters=value==null?0:Math.min(value.length(),Integer.MAX_VALUE);lastSysexAt=System.currentTimeMillis();sysexCount.incrementAndGet();}
    }
    final Map<Integer,Input> inputs=new LinkedHashMap<>();final Map<Integer,MidiOut> outputs=new LinkedHashMap<>();
    void closeLifecycle(){for(Input input:inputs.values())input.lifecycle.close();}
    record Scope(Map<String,Object> project,Object root,Object name,long rootRevision,long nameRevision){
        boolean references(Graph g){return root==g.nodes.get(ProjectIdentity.ROOT+".channelId")&&name==g.nodes.get("application.projectName")&&rootRevision==g.revisions.getOrDefault(ProjectIdentity.ROOT+".channelId",0L)&&nameRevision==g.revisions.getOrDefault("application.projectName",0L);}
        boolean current(Graph g){return references(g)&&project.equals(ProjectIdentity.snapshot(g))&&references(g);}
    }
    static Scope scope(Graph g){Object root=g.nodes.get(ProjectIdentity.ROOT+".channelId"),name=g.nodes.get("application.projectName");long rr=g.revisions.getOrDefault(ProjectIdentity.ROOT+".channelId",0L),nr=g.revisions.getOrDefault("application.projectName",0L);Scope s=new Scope(ProjectIdentity.snapshot(g),root,name,rr,nr);if(!s.references(g))throw new IllegalArgumentException("STALE_TARGET");return s;}
    void install(Graph g,ControllerHost host){
        for(int i=0;i<INPUT_PORTS;i++)try{
            MidiIn in=Objects.requireNonNull(host.getMidiInPort(i));String path="midi.inputs."+i;
            NoteInput notes=Objects.requireNonNull(in.createNoteInput("MCP Note Input "+(i+1),"??????"));
            notes.setShouldConsumeEvents(false);
            Input input=new Input(path,in,notes);g.register(path,in,0);g.register(path+".noteInput",notes,1);g.register(path+".noteInput.includeInAllInputs",input.all,0);
            // Own source is explicit in the chooser, never automatically merged into All Inputs.
            input.all.set(false);in.setMidiCallback(input::shortReceived);in.setSysexCallback(input::sysexReceived);inputs.put(i,input);
        }catch(Exception error){g.initializationWarnings.add("MIDI_INPUT_BINDING_FAILED: "+i);}
        for(int i=0;i<OUTPUT_PORTS;i++)try{MidiOut out=Objects.requireNonNull(host.getMidiOutPort(i));g.register("midi.outputs."+i,out,0);outputs.put(i,out);}
        catch(Exception error){g.initializationWarnings.add("MIDI_OUTPUT_BINDING_FAILED: "+i);}
    }
    static <T>T getter(CommandEvidence.Frame f,String path,String method,Supplier<T> call){f.enter(path,method);T value=call.get();f.returned();return value;}
    static String context(Graph g,String instance,String path,Scope scope){return g.json.toJson(List.of(instance,path,scope.project(),scope.rootRevision(),scope.nameRevision()));}
    Object target(Graph g,String kind,int index){
        Object value=kind.equals("output")?outputs.get(index):inputs.containsKey(index)?inputs.get(index).notes:null;
        String path=kind.equals("output")?"midi.outputs."+index:"midi.inputs."+index+".noteInput";
        if(value==null||g.nodes.get(path)!=value)throw new IllegalArgumentException("MIDI_PORT_NOT_BOUND");return value;
    }
    static boolean currentInput(Graph g,Input in){return g.nodes.get(in.path)==in.port&&g.nodes.get(in.path+".noteInput")==in.notes&&g.nodes.get(in.path+".noteInput.includeInAllInputs")==in.all;}
    Map<String,Object> handle(Graph g,JsonObject r,String instance){return handle(g,r,instance,null);}
    Map<String,Object> handle(Graph g,JsonObject r,String instance,ControllerHost host){
        if(MidiNoteLifecycle.ACTIONS.contains(Extension.str(r,"action","")))return MidiNoteLifecycle.handle(this,g,r,instance,host);
        if(NoteInputConfiguration.ACTIONS.contains(Extension.str(r,"action","")))return NoteInputConfiguration.handle(this,g,r,instance);
        String action=Extension.str(r,"action","");JsonObject q=r.deepCopy();q.addProperty("op",action.equals("state")?"query":"midi");CommandEvidence.Frame frame=action.equals("state")||g.evidence==null?new CommandEvidence.Frame(q):g.evidence;
        try{
            Scope scope=scope(g);Map<String,Object> project=scope.project();
            if(action.equals("state"))return state(g,instance,scope,frame);
            if(!action.equals("send")||!r.has("message")||!r.get("message").isJsonObject())throw new IllegalArgumentException("INVALID_ARGUMENTS");
            String kind=Extension.str(r,"destination","");if(!Set.of("output","noteInput").contains(kind))throw new IllegalArgumentException("INVALID_ARGUMENTS");
            int index=MidiMessages.number(r,"port",0,15);Object receiver=target(g,kind,index);String path=kind.equals("output")?"midi.outputs."+index:"midi.inputs."+index+".noteInput";
            MidiMessages.Message message=MidiMessages.compile(r.getAsJsonObject("message"));if(message.isSysex()&&!kind.equals("output"))throw new IllegalArgumentException("MIDI_SYSEX_DESTINATION_UNSUPPORTED");
            if(!Extension.flag(r,"confirm"))throw new IllegalArgumentException("CONFIRM_REQUIRED");
            if(!Extension.flag(r,"allowUnverifiedDestination"))throw new IllegalArgumentException("MIDI_DESTINATION_ACK_REQUIRED");
            String actualContext=context(g,instance,path,scope);if(!actualContext.equals(Extension.str(r,"context","")))throw new IllegalArgumentException("STALE_TARGET");
            if(!scope.current(g)||receiver!=target(g,kind,index))throw new IllegalArgumentException("STALE_TARGET");
            if(kind.equals("noteInput"))inputs.get(index).lifecycle.manualGate();
            Map<String,Object> out=new LinkedHashMap<>();out.put("destination",kind);out.put("port",index);out.put("context",actualContext);out.put("requested",message.summary());out.put("projectIdentity",project);out.put("physicalDestinationVerified",false);out.put("musicalDeliveryVerified",false);out.put("noteInputChannelIgnoredByPublicApi",kind.equals("noteInput"));out.put("atomic",false);
            if(Extension.flag(r,"dryRun")){out.put("success",true);out.put("verified",false);out.put("executed",false);out.put("state","DRY_RUN");return out;}
            String api=kind.equals("noteInput")?"NoteInput.sendRawMidiEvent(int,int,int)":message.isSysex()?"MidiOut.sendSysex(String)":"MidiOut.sendMidi(int,int,int)";
            CommandEvidence.dispatch(frame,path,api,()->{if(receiver instanceof NoteInput notes){Input input=inputs.get(index);synchronized(input){input.injected.message(message.status(),message.data1(),message.data2(),true);try{notes.sendRawMidiEvent(message.status(),message.data1(),message.data2());}catch(RuntimeException error){input.injected.unknown();throw error;}}}else if(message.isSysex())((MidiOut)receiver).sendSysex(message.sysex());else ((MidiOut)receiver).sendMidi(message.status(),message.data1(),message.data2());});
            out.put("success",false);out.put("verified",false);out.put("executed",true);out.put("executionUnknown",false);out.put("state","COMMAND_EXECUTED");out.put("noAutomaticRetry",true);out.put("enteredApiCalls",frame.entered);out.put("returnedApiCalls",frame.returned);out.put("apiEffects",frame.effects);out.put("verificationScope","requested_public_midi_send_entry_and_return_only");
            out.put("error",Map.of("code","VERIFICATION_UNAVAILABLE","message","Öffentlicher MIDI-Aufruf kehrte zurück; tatsächliche Zustellung, Hardwareziel oder musikalische Wirkung sind nicht bestätigt."));return out;
        }catch(Exception error){String code=error instanceof IllegalArgumentException&&CODES.contains(error.getMessage())?error.getMessage():"READBACK_FAILED";
            Map<String,Object> out=frame.failure(code,error.getClass().getSimpleName());out.put("physicalDestinationVerified",false);out.put("musicalDeliveryVerified",false);out.put("executionScope",action.equals("state")?"requested_midi_state_getters_only":"requested_midi_send_only");out.put("guardGetterExecutionVerified",false);return out;
        }
    }
    Map<String,Object> state(Graph g,String instance,Scope scope,CommandEvidence.Frame frame){
        Map<String,Object> project=scope.project();
        List<Object> ins=new ArrayList<>(),outs=new ArrayList<>();boolean complete=true;
        for(int i=0;i<INPUT_PORTS;i++){
            Input in=inputs.get(i);if(in==null){ins.add(Map.of("port",i,"bound",false,"error",Map.of("code","MIDI_PORT_NOT_BOUND")));complete=false;continue;}
            if(!currentInput(g,in))throw new IllegalArgumentException("STALE_TARGET");
            String address=getter(frame,in.path,"MidiIn.hardwareAddress()",in.port::hardwareAddress);
            Map<String,Object> entry=new LinkedHashMap<>();entry.put("port",i);entry.put("bound",true);entry.put("path",in.path);entry.put("hardwareAddress",address);entry.put("hardwareConnectionVerified",false);entry.put("noteInput",in.path+".noteInput");entry.put("context",context(g,instance,in.path+".noteInput",scope));entry.put("shortMessagesObserved",in.shortCount.get());entry.put("sysexMessagesObserved",in.sysexCount.get());entry.put("lastShortMessage",in.lastShort);entry.put("lastSysexAt",in.lastSysexAt==0?null:in.lastSysexAt);entry.put("lastSysexCharacters",in.lastSysexCharacters);entry.put("sysexPayloadRetained",false);entry.put("callbackSource","public_MidiIn_callbacks");
            String valuePath=in.path+".noteInput.includeInAllInputs";long revision=g.revisions.getOrDefault(valuePath,0L);
            if(revision>0){entry.put("includeInAllInputs",getter(frame,valuePath,"BooleanValue.get()",in.all::get));entry.put("observedRevision",revision);}else{entry.put("includeInAllInputs",null);entry.put("error",Map.of("code","OBSERVATION_NOT_READY"));complete=false;}
            if(!currentInput(g,in))throw new IllegalArgumentException("STALE_TARGET");entry.put("processing",NoteInputConfiguration.metadata(g,instance,in,scope));entry.put("lifecycle",in.lifecycle.metadata(g,instance,scope));ins.add(entry);
        }
        for(int i=0;i<OUTPUT_PORTS;i++){MidiOut out=outputs.get(i);String path="midi.outputs."+i;if(out==null){outs.add(Map.of("port",i,"bound",false,"error",Map.of("code","MIDI_PORT_NOT_BOUND")));complete=false;continue;}
            if(g.nodes.get(path)!=out)throw new IllegalArgumentException("STALE_TARGET");outs.add(Map.of("port",i,"bound",true,"path",path,"context",context(g,instance,path,scope),"physicalDestinationVerified",false));}
        if(!scope.current(g))throw new IllegalArgumentException("STALE_TARGET");
        for(Input in:inputs.values())if(!currentInput(g,in))throw new IllegalArgumentException("STALE_TARGET");
        for(var port:outputs.entrySet())if(g.nodes.get("midi.outputs."+port.getKey())!=port.getValue())throw new IllegalArgumentException("STALE_TARGET");
        Map<String,Object> out=new LinkedHashMap<>();out.put("success",complete);out.put("verified",complete);out.put("executed",false);out.put("executionScope","project_mutation_only");out.put("state",complete?"MIDI_BINDINGS_READ":"MIDI_BINDINGS_INCOMPLETE");out.put("data",Map.of("declaredInputPorts",INPUT_PORTS,"declaredOutputPorts",OUTPUT_PORTS,"inputs",ins,"outputs",outs,"projectIdentity",project));out.put("atomic",false);out.put("hardwareConnectionVerified",false);out.put("musicalDeliveryVerified",false);out.put("getterEnteredApiCalls",frame.entered);out.put("getterReturnedApiCalls",frame.returned);out.put("verifiedScope","registered_midi_bindings_and_sampled_public_input_getters_only");
        if(!complete)out.put("error",Map.of("code","MIDI_BINDINGS_INCOMPLETE","message","Einzelne MIDI-Bindungen oder beobachtete Values fehlen; kein Verbindungsnachweis."));return out;
    }
}
