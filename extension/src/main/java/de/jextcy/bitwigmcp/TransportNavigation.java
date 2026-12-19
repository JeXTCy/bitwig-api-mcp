package de.jextcy.bitwigmcp;
import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.util.*;

/** Relative public transport operation and individual tap pulses; no inferred tempo result. */
final class TransportNavigation {
    static final List<String> FLAGS=List.of("isPlaying","isArrangerRecordEnabled","isArrangerAutomationWriteEnabled","isClipLauncherAutomationWriteEnabled");
    static final List<String> PATHS=List.of("application.projectName",ProjectIdentity.ROOT+".channelId",ProjectIdentity.ROOT+".exists","transport.exists","transport.isPlaying","transport.isArrangerRecordEnabled","transport.isArrangerAutomationWriteEnabled","transport.isClipLauncherAutomationWriteEnabled","transport.getPosition","transport.playPosition","transport.tempo");
    static final double LIMIT=9007199254740991d,TOLERANCE=1e-6;
    static double numeric(JsonObject r,String field){JsonElement x=r.get(field);if(x==null||!x.isJsonPrimitive()||!x.getAsJsonPrimitive().isNumber())throw new IllegalArgumentException("INVALID_ARGUMENTS");double n=x.getAsDouble();if(!Double.isFinite(n))throw new IllegalArgumentException("INVALID_ARGUMENTS");return n;}
    static double finite(Object x){if(!(x instanceof Number n)||!Double.isFinite(n.doubleValue()))throw new IllegalArgumentException("OBSERVATION_NOT_READY");return n.doubleValue();}
    static <T> T getter(CommandEvidence.Frame frame,String path,String api,java.util.function.Supplier<T> call){frame.enter(path,api);T value=call.get();frame.returned();return value;}
    static Object read(Object binding,String path,CommandEvidence.Frame frame){
        if(binding instanceof com.bitwig.extension.controller.api.Parameter p)binding=getter(frame,path,"Parameter.value()",p::value);
        if(binding instanceof StringValue v)return getter(frame,path,"StringValue.get()",v::get);
        if(binding instanceof BooleanValue v)return getter(frame,path,"BooleanValue.get()",v::get);
        if(binding instanceof RangedValue v)return getter(frame,path,"RangedValue.getRaw()",v::getRaw);
        if(binding instanceof DoubleValue v)return getter(frame,path,"DoubleValue.get()",v::get);
        throw new IllegalArgumentException("INVALID_TRANSPORT_BINDING");
    }
    static Map<String,Object> snapshot(Graph g,CommandEvidence.Frame getters){
        Map<String,Object> values=new LinkedHashMap<>();List<Object> context=new ArrayList<>(),anchor=new ArrayList<>();
        context.add(g.transportNavigationSessionId);anchor.add(g.transportNavigationSessionId);
        Map<String,Object> references=new LinkedHashMap<>();Map<String,Long> revisions=new LinkedHashMap<>();
        for(String path:PATHS){Object binding=g.nodes.get(path);long revision=g.revisions.getOrDefault(path,0L);if(binding==null)throw new IllegalArgumentException("HANDLE_NOT_FOUND");if(revision<=0)throw new IllegalArgumentException("OBSERVATION_NOT_READY");references.put(path,binding);revisions.put(path,revision);}
        for(String path:PATHS){Object value=read(references.get(path),path,getters);values.put(path,value);List<Object> row=Arrays.asList(path,value,revisions.get(path));context.add(row);if(!Set.of("transport.getPosition","transport.playPosition","transport.tempo").contains(path))anchor.add(row);}
        for(String path:PATHS)if(g.nodes.get(path)!=references.get(path)||!Objects.equals(g.revisions.get(path),revisions.get(path)))throw new IllegalArgumentException("STALE_TARGET");
        if(!Boolean.TRUE.equals(values.get(ProjectIdentity.ROOT+".exists"))||!Boolean.TRUE.equals(values.get("transport.exists"))||!(values.get("application.projectName") instanceof String name)||name.isBlank()||!(values.get(ProjectIdentity.ROOT+".channelId") instanceof String root)||root.isBlank())throw new IllegalArgumentException("PROJECT_NOT_READY");
        for(String flag:FLAGS)if(!(values.get("transport."+flag) instanceof Boolean))throw new IllegalArgumentException("OBSERVATION_NOT_READY");
        for(String p:List.of("transport.getPosition","transport.playPosition")){double n=finite(values.get(p));if(n<0||n>LIMIT)throw new IllegalArgumentException("POSITION_OUT_OF_RANGE");}
        finite(values.get("transport.tempo"));
        values.put("context",g.json.toJson(context));values.put("scopeAnchor",g.json.toJson(anchor));values.put("positionRevision",revisions.get("transport.getPosition"));values.put("playPositionRevision",revisions.get("transport.playPosition"));values.put("readAt",System.currentTimeMillis());return values;
    }
    static void stopped(Map<String,Object> state){for(String flag:FLAGS)if(!Boolean.FALSE.equals(state.get("transport."+flag)))throw new IllegalArgumentException("TRANSPORT_WRITE_ACTIVE");}
    static final class Operation {
        final Graph g;final String action;final long startTick;long lastTick;int passes;final CommandEvidence.Frame mutation,getters=new CommandEvidence.Frame(new JsonObject());
        final Map<String,Object> bindings=new LinkedHashMap<>();Map<String,Object> before,actual;Object previous,requested;double tolerance=TOLERANCE,deltaBeats;String failure;boolean done,dry,verified;Transport transport;
        Operation(Graph graph,JsonObject r,long tick){g=graph;action=Extension.str(r,"action","");startTick=lastTick=tick;mutation=g.evidence==null?new CommandEvidence.Frame(r):g.evidence;
            try{
                if(!Set.of("state","nudge","tap").contains(action))throw new IllegalArgumentException("INVALID_ARGUMENTS");
                for(String path:PATHS)bindings.put(path,g.nodes.get(path));Object t=g.nodes.get("transport");if(!(t instanceof Transport))throw new IllegalArgumentException("INVALID_TRANSPORT_BINDING");transport=(Transport)t;
                before=snapshot(g,getters);actual=before;
                if(action.equals("state")){done=verified=true;return;}
                if(!r.has("confirm")||!BrowserControls.bool(r,"confirm"))throw new IllegalArgumentException("CONFIRM_REQUIRED");
                if(!Objects.equals(before.get("context"),Extension.str(r,"context","")))throw new IllegalArgumentException("STALE_TARGET");stopped(before);
                if(action.equals("nudge")){
                    previous=finite(before.get("transport.playPosition"));double delta=numeric(r,"deltaBeats"),expected=numeric(r,"expectedCurrent");
                    if(delta==0||Math.abs(delta)>1024||expected<0||expected>LIMIT)throw new IllegalArgumentException("VALUE_OUT_OF_RANGE");
                    if(Double.compare((double)previous,expected)!=0)throw new IllegalArgumentException("CONCURRENT_CHANGE");
                    if(Math.abs(finite(before.get("transport.getPosition"))-(double)previous)>TOLERANCE)throw new IllegalArgumentException("POSITION_GETTER_DIVERGENCE");
                    double target=(double)previous+delta;if(target<0||target>LIMIT||target==(double)previous)throw new IllegalArgumentException("POSITION_OUT_OF_RANGE");deltaBeats=delta;requested=target;tolerance=Math.min(TOLERANCE,Math.abs(target-(double)previous)/4);
                }else {if(!r.has("acknowledgeUnverifiedTempo")||!BrowserControls.bool(r,"acknowledgeUnverifiedTempo"))throw new IllegalArgumentException("TEMPO_ACK_REQUIRED");previous=before.get("transport.tempo");requested="ONE_TAP_PULSE";}
                dry=r.has("dryRun")&&BrowserControls.bool(r,"dryRun");
                Map<String,Object> checked=snapshot(g,getters);currentBindings();if(!Objects.equals(before.get("context"),checked.get("context")))throw new IllegalArgumentException("STALE_TARGET");stopped(checked);
                if(dry){done=true;return;}
                if(action.equals("nudge"))CommandEvidence.dispatch(mutation,"transport","Transport.incPosition(double,false)",()->transport.incPosition(deltaBeats,false));
                else {CommandEvidence.dispatch(mutation,"transport","Transport.tapTempo()",transport::tapTempo);done=true;failure="VERIFICATION_UNAVAILABLE";}
            }catch(Exception error){fail(error);}
        }
        void currentBindings(){if(g.nodes.get("transport")!=transport)throw new IllegalArgumentException("STALE_TARGET");for(String path:PATHS)if(g.nodes.get(path)!=bindings.get(path))throw new IllegalArgumentException("STALE_TARGET");}
        void fail(Exception e){done=true;passes=0;String code=e.getMessage()==null?"":e.getMessage().split(":",2)[0];failure=code.matches("[A-Z_]+")?code:"BITWIG_API_ERROR";if(mutation.executed()==null)failure="EXECUTION_UNKNOWN";else if(getters.executed()==null)failure="GUARD_READ_UNKNOWN";}
        boolean advance(long tick){if(done)return true;if(tick<=startTick||tick<=lastTick)return false;lastTick=tick;try{
            currentBindings();actual=snapshot(g,getters);currentBindings();if(!Objects.equals(before.get("scopeAnchor"),actual.get("scopeAnchor")))throw new IllegalArgumentException("STALE_TARGET");stopped(actual);
            boolean match=Math.abs(finite(actual.get("transport.getPosition"))-(double)requested)<=tolerance&&Math.abs(finite(actual.get("transport.playPosition"))-(double)requested)<=tolerance&&(long)actual.get("positionRevision")>(long)before.get("positionRevision")&&(long)actual.get("playPositionRevision")>(long)before.get("playPositionRevision");
            passes=match?passes+1:0;if(passes>=2){done=verified=true;}return done;
        }catch(Exception error){fail(error);return true;}}
        Map<String,Object> result(){Map<String,Object> out=new LinkedHashMap<>();out.put("success",failure==null&&(dry||verified));out.put("verified",verified);out.put("executed",mutation.executed());out.put("executionUnknown",mutation.executed()==null);out.put("guardExecutionUnknown",getters.executed()==null);out.put("action",action);out.put("target",action.equals("tap")?"transport.tempo":"transport.playPosition");out.put("previous",previous);out.put("requested",requested);out.put("actual",actual);out.put("before",before);out.put("state",dry&&failure==null?"DRY_RUN":verified?action.equals("state")?"OBSERVED_STATE_READ":"TARGET_STATE_VERIFIED":failure==null?"READBACK_MISMATCH":failure.equals("VERIFICATION_UNAVAILABLE")?"COMMAND_EXECUTED":failure);out.put("getterPasses",passes);out.put("positionTolerance",tolerance);out.put("noAutomaticRetry",true);out.put("tempoEffectVerified",false);out.put("verificationScope",action.equals("tap")?"single_public_tap_call_return_only":"two_public_position_getters_two_later_controller_ticks");out.put("guardCallEvidence",((Map<?,?>)CommandEvidence.withReceipt(getters,Map.of())).get("nativeCallEvidence"));
            if(!out.get("success").equals(true))out.put("error",Map.of("code",failure==null?"READBACK_MISMATCH":failure,"message","Transport-Zielzustand nicht bestätigt; API-Rückkehr und Getter-Belege getrennt auswerten.","solution","Frischen Zustand separat lesen. Keine automatische Wiederholung, Tempo-Schätzung oder Rückstellung."));
            return out;}
    }
}
