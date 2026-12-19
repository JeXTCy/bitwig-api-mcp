package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.util.*;

/** Public NoteStep fields with documented units; coordinates refer to the current cursor grid. */
final class Notes {
    /** API25 native evidence: a setter-owning cursor can report Pressure locally
     * while another cursor and a fresh binding report zero. Matching getter
     * samples alone cannot prove this field reached the underlying clip. */
    static void restrictCursorVerification(Map<String,Object> result,JsonArray effectiveChanges,boolean delete){
        result.put("verificationScope","current_cursor_getters_only");
        result.put("persistenceVerified",false);result.put("independentCursorVerified",false);
        if(delete||!Boolean.TRUE.equals(result.get("verified")))return;
        boolean pressure=false;for(JsonElement item:effectiveChanges)if(item.getAsJsonObject().getAsJsonObject("changes").has("pressure"))pressure=true;
        if(!pressure)return;
        result.put("cursorValuesMatch",true);result.put("success",false);result.put("verified",false);result.put("state","VERIFICATION_UNAVAILABLE");
        result.put("error",Map.of("code","VERIFICATION_UNAVAILABLE","message","Pressure stimmt im Setter-Cursor überein; eine tatsächliche Clip-Änderung ist damit nicht belegt.","solution","API25 kann im Setter-Cursor einen lokalen Pressure-Wert zeigen, der nach neuer Bindung oder im anderen Auswahlcursor fehlt. Kein automatischer Retry oder Rollback; unabhängig neu binden und lesen."));
    }
    /** Explicit preplanned intermediate gain stage for the observed API-25
     * raw/normalized collision. This is not a retry of an unconfirmed setter. */
    static JsonArray gainTransitions(JsonArray notes,List<Object> previous){
        if(notes.size()!=previous.size())throw new IllegalArgumentException("INVALID_NOTE");
        JsonArray plan=new JsonArray();
        for(int i=0;i<notes.size();i++){
            JsonObject item=notes.get(i).getAsJsonObject(),changes=item.getAsJsonObject("changes");if(!changes.has("gain"))continue;
            Map<?,?> before=(Map<?,?>)previous.get(i);Object normalized=before.get("gain"),raw=before.get("gainNative");
            if(!(normalized instanceof Number n)||!(raw instanceof Number r)||!Double.isFinite(n.doubleValue())||!Double.isFinite(r.doubleValue())||n.doubleValue()<0||n.doubleValue()>1)throw new IllegalArgumentException("INVALID_NOTE");
            double desired=changes.get("gain").getAsDouble();
            if(Math.abs(desired-r.doubleValue())>1e-5||Math.abs(desired-n.doubleValue())<=1e-5)continue;
            JsonObject stage=new JsonObject();stage.addProperty("noteIndex",i);stage.addProperty("previous",n.doubleValue());stage.addProperty("previousNative",r.doubleValue());stage.addProperty("intermediate",(n.doubleValue()+desired)/2.0);stage.addProperty("requested",desired);plan.add(stage);
        }
        return plan;
    }
    /** Preserve the observed Pressure after another expression setter can clear it.
     * The caller captures/validates all previous values before any setter enters.
     * Explicit Pressure changes win; the original request is never rewritten.
     */
    static JsonArray withPreservedPressure(JsonArray requested,List<Object> previous){
        if(requested.size()!=previous.size())throw new IllegalArgumentException("INVALID_NOTE");
        JsonArray effective=requested.deepCopy();
        for(int i=0;i<effective.size();i++){
            JsonObject changes=effective.get(i).getAsJsonObject().getAsJsonObject("changes");
            Object value=((Map<?,?>)previous.get(i)).get("pressure");
            if(!(value instanceof Number number)||!Double.isFinite(number.doubleValue())||number.doubleValue()<0||number.doubleValue()>1)throw new IllegalArgumentException("INVALID_NOTE");
            if(!changes.has("pressure")&&number.doubleValue()!=0)changes.addProperty("pressure",number.doubleValue());
        }
        return effective;
    }
    /** Later controller reads, not a synthetic note-grid observer event. */
    static final class Readback {
        final long dispatchTick,dispatchNanos;long lastTick;int matches;boolean contextLost;
        Readback(long tick,long nanos){dispatchTick=tick;lastTick=tick;dispatchNanos=nanos;}
        boolean observe(long tick,long nanos,boolean sameContext,boolean fieldsMatch){
            if(!sameContext)contextLost=true;
            if(contextLost||!fieldsMatch){matches=0;lastTick=tick;return false;}
            if(tick>lastTick&&tick>dispatchTick&&nanos-dispatchNanos>=100_000_000L){matches++;lastTick=tick;}
            return matches>=2;
        }
    }
    /** Flush each property before obtaining a fresh NoteStep for the next setter. */
    static final class EditSequence {
        final Clip clip;final JsonArray notes,transitions;final List<String> keys=new ArrayList<>();final List<JsonObject> expected=new ArrayList<>();
        final CommandEvidence.Frame evidence;final String evidencePath;
        Readback readback;int index;boolean failed,verified;Map<String,Object> unknown;
        EditSequence(Clip clip,JsonArray notes,long tick,long nanos){
            this(clip,notes,new JsonArray(),tick,nanos);
        }
        EditSequence(Clip clip,JsonArray notes,JsonArray transitions,long tick,long nanos){this(clip,notes,transitions,tick,nanos,null,null);}
        EditSequence(Clip clip,JsonArray notes,JsonArray transitions,long tick,long nanos,CommandEvidence.Frame evidence,String evidencePath){
            this.evidence=evidence;this.evidencePath=evidencePath;
            this.clip=clip;this.notes=notes;this.transitions=transitions.deepCopy();Set<String> ordered=new LinkedHashSet<>();
            for(JsonElement e:notes){ordered.addAll(e.getAsJsonObject().getAsJsonObject("changes").keySet());expected.add(new JsonObject());}
            // Gain can clear Pressure in API 25; set Gain before other expressions
            // and Pressure last, still requiring cumulative native getter readback.
            if(transitions.size()>0)keys.add("gainTransition");if(ordered.remove("gain"))keys.add("gain");boolean pressure=ordered.remove("pressure");keys.addAll(ordered);if(pressure)keys.add("pressure");dispatch(tick,nanos);
        }
        NoteStep target(JsonObject note){return clip.getStep(channel(note),note.get("step").getAsInt(),note.get("pitch").getAsInt());}
        void dispatch(long tick,long nanos){
            String key=keys.get(index);List<NoteStep> targets=new ArrayList<>();JsonArray batch=new JsonArray();
            for(int i=0;i<notes.size();i++){JsonObject note=notes.get(i).getAsJsonObject(),changes=note.getAsJsonObject("changes");String property=key;JsonElement value;
                if(key.equals("gainTransition")){value=null;for(JsonElement e:transitions){JsonObject stage=e.getAsJsonObject();if(stage.get("noteIndex").getAsInt()==i)value=stage.get("intermediate");}if(value==null)continue;property="gain";}
                else {if(!changes.has(key))continue;value=changes.get(key);}
                JsonObject field=new JsonObject();field.add(property,value);JsonObject item=new JsonObject();item.add("changes",field);batch.add(item);targets.add(target(note));expected.get(i).add(property,value);
            }
            Map<String,Object> result=evidence==null?dispatchEdit(clip,targets,batch,false):TrackedNoteCalls.dispatchEdit(clip,targets,batch,evidence,evidencePath);if(Boolean.TRUE.equals(result.get("executionUnknown"))){unknown=result;failed=true;}readback=new Readback(tick,nanos);
        }
        boolean observe(long tick,long nanos,boolean sameContext,boolean beforeDeadline){
            if(failed||verified)return true;
            if(!sameContext){readback.observe(tick,nanos,false,false);failed=true;return true;}
            boolean match=true;for(int i=0;i<notes.size();i++){NoteStep actual=target(notes.get(i).getAsJsonObject());if(!actual.state().toString().equals("NoteOn")||!matches(read(actual),expected.get(i)))match=false;}
            if(!readback.observe(tick,nanos,true,match))return false;
            if(index+1==keys.size()){verified=true;return true;}
            if(!beforeDeadline){failed=true;return true;}
            index++;dispatch(tick,nanos);return failed;
        }
    }
    static final Set<String> BOOLEANS=Set.of("muted","chanceEnabled","occurrenceEnabled","recurrenceEnabled","repeatEnabled");
    static final Map<String,double[]> RANGES=Map.ofEntries(
        Map.entry("velocity",new double[]{0,1}),Map.entry("releaseVelocity",new double[]{0,1}),Map.entry("velocitySpread",new double[]{0,1}),
        Map.entry("pan",new double[]{-1,1}),Map.entry("timbre",new double[]{-1,1}),Map.entry("pressure",new double[]{0,1}),Map.entry("gain",new double[]{0,1}),
        Map.entry("transpose",new double[]{-96,96}),Map.entry("chance",new double[]{0,1}),Map.entry("repeatCount",new double[]{-127,127}),
        Map.entry("repeatCurve",new double[]{-1,1}),Map.entry("repeatVelocityEnd",new double[]{-1,1}),Map.entry("repeatVelocityCurve",new double[]{-1,1}));
    static Map<String,Object> read(NoteStep n){
        Map<String,Object> out=new LinkedHashMap<>();out.put("channel",n.channel());out.put("step",n.x());out.put("pitch",n.y());out.put("state",n.state().toString());
        if(!n.state().toString().equals("NoteOn"))return out;
        out.put("velocity",n.velocity());out.put("releaseVelocity",n.releaseVelocity());out.put("velocitySpread",n.velocitySpread());out.put("duration",n.duration());
        out.put("pan",n.pan());out.put("timbre",n.timbre());out.put("pressure",n.pressure());
        // Public native getter differs from normalized setter: independently
        // confirmed in API 25 and in DrivenByMoss StepInfoImpl.updateData.
        double nativeGain=n.gain();out.put("gain",nativeGain/2.0);out.put("gainNative",nativeGain);out.put("gainReadConvention","native_divided_by_two");out.put("transpose",n.transpose());
        out.put("muted",n.isMuted());out.put("chance",n.chance());out.put("chanceEnabled",n.isChanceEnabled());out.put("occurrence",n.occurrence().name());out.put("occurrenceEnabled",n.isOccurrenceEnabled());
        out.put("recurrenceLength",n.recurrenceLength());out.put("recurrenceMask",n.recurrenceMask());out.put("recurrenceEnabled",n.isRecurrenceEnabled());
        out.put("repeatCount",n.repeatCount());out.put("repeatCurve",n.repeatCurve());out.put("repeatVelocityEnd",n.repeatVelocityEnd());out.put("repeatVelocityCurve",n.repeatVelocityCurve());out.put("repeatEnabled",n.isRepeatEnabled());return out;
    }
    static void validate(JsonObject changes){
        if(changes.size()==0)throw new IllegalArgumentException("INVALID_NOTE: empty changes");
        for(var e:changes.entrySet()){
            String key=e.getKey();JsonElement value=e.getValue();
            if(BOOLEANS.contains(key)){if(!value.isJsonPrimitive()||!value.getAsJsonPrimitive().isBoolean())throw new IllegalArgumentException("INVALID_NOTE");}
            else if(key.equals("occurrence")){NoteOccurrence.valueOf(value.getAsString());}
            else if(key.equals("duration")){double d=value.getAsDouble();if(!Double.isFinite(d)||d<=0)throw new IllegalArgumentException("INVALID_NOTE");}
            else if(key.equals("recurrence")){JsonArray a=value.getAsJsonArray();if(a.size()!=2)throw new IllegalArgumentException("INVALID_NOTE");for(JsonElement item:a)if(item.getAsDouble()!=Math.rint(item.getAsDouble()))throw new IllegalArgumentException("INVALID_NOTE");if(a.get(0).getAsInt()<1||a.get(0).getAsInt()>8||a.get(1).getAsInt()<0||a.get(1).getAsInt()>255)throw new IllegalArgumentException("INVALID_NOTE");}
            else if(RANGES.containsKey(key)){double d=value.getAsDouble();double[] range=RANGES.get(key);if(!Double.isFinite(d)||d<range[0]||d>range[1]||key.equals("repeatCount")&&d!=Math.rint(d))throw new IllegalArgumentException("INVALID_NOTE");}
            else throw new IllegalArgumentException("NOTE_PROPERTY_UNSUPPORTED: "+key);
        }
    }
    static void apply(NoteStep n,JsonObject changes){for(var e:changes.entrySet()){JsonElement v=e.getValue();switch(e.getKey()){
        case "velocity" -> n.setVelocity(v.getAsDouble());case "releaseVelocity" -> n.setReleaseVelocity(v.getAsDouble());case "velocitySpread" -> n.setVelocitySpread(v.getAsDouble());case "duration" -> n.setDuration(v.getAsDouble());
        case "pan" -> n.setPan(v.getAsDouble());case "timbre" -> n.setTimbre(v.getAsDouble());case "pressure" -> n.setPressure(v.getAsDouble());case "gain" -> n.setGain(v.getAsDouble());case "transpose" -> n.setTranspose(v.getAsDouble());
        case "muted" -> n.setIsMuted(v.getAsBoolean());case "chance" -> n.setChance(v.getAsDouble());case "chanceEnabled" -> n.setIsChanceEnabled(v.getAsBoolean());case "occurrence" -> n.setOccurrence(NoteOccurrence.valueOf(v.getAsString()));case "occurrenceEnabled" -> n.setIsOccurrenceEnabled(v.getAsBoolean());
        case "recurrenceEnabled" -> n.setIsRecurrenceEnabled(v.getAsBoolean());case "recurrence" -> n.setRecurrence(v.getAsJsonArray().get(0).getAsInt(),v.getAsJsonArray().get(1).getAsInt());
        case "repeatEnabled" -> n.setIsRepeatEnabled(v.getAsBoolean());case "repeatCount" -> n.setRepeatCount(v.getAsInt());case "repeatCurve" -> n.setRepeatCurve(v.getAsDouble());case "repeatVelocityEnd" -> n.setRepeatVelocityEnd(v.getAsDouble());case "repeatVelocityCurve" -> n.setRepeatVelocityCurve(v.getAsDouble());
        default -> throw new IllegalArgumentException("NOTE_PROPERTY_UNSUPPORTED");
    }}}
    static boolean matches(Map<String,Object> current,JsonObject expected){for(var e:expected.entrySet()){
        if(e.getKey().equals("recurrence")){JsonArray a=e.getValue().getAsJsonArray();if(!Extension.equal(current.get("recurrenceLength"),a.get(0).getAsInt(),1e-6)||!Extension.equal(current.get("recurrenceMask"),a.get(1).getAsInt(),1e-6))return false;}
        else if(!Extension.equal(current.get(e.getKey()),Extension.plain(e.getValue()),1e-5))return false;
    }return true;}
    static List<Object> differences(Map<String,Object> current,JsonObject expected){
        List<Object> mismatches=new ArrayList<>();
        for(var e:expected.entrySet()){
            JsonObject one=new JsonObject();one.add(e.getKey(),e.getValue());if(matches(current,one))continue;
            Object actual=e.getKey().equals("recurrence")?Arrays.asList(current.get("recurrenceLength"),current.get("recurrenceMask")):current.get(e.getKey());
            Map<String,Object> mismatch=new LinkedHashMap<>();mismatch.put("property",e.getKey());mismatch.put("requested",Extension.plain(e.getValue()));mismatch.put("actual",actual);mismatches.add(mismatch);
        }
        return mismatches;
    }
    static Map<String,Object> dispatchEdit(Clip clip,List<NoteStep> targets,JsonArray changes,boolean delete){
        try{
            for(int i=0;i<targets.size();i++){NoteStep n=targets.get(i);if(delete)clip.clearStep(n.channel(),n.x(),n.y());else apply(n,changes.get(i).getAsJsonObject().getAsJsonObject("changes"));}
            return Map.of("executed",true,"verified",false,"state","COMMAND_EXECUTED");
        }catch(RuntimeException failure){
            Map<String,Object> result=new LinkedHashMap<>();result.put("success",false);result.put("verified",false);result.put("executed",null);result.put("executionUnknown",true);result.put("state","EXECUTION_UNKNOWN");result.put("error",Map.of("code","EXECUTION_UNKNOWN","message","Ein Noten-API-Aufruf hat während der Ausführung eine Exception ausgelöst; bereits übernommene Änderungen sind möglich.","solution","Aktuelle NoteStep-Werte und Clip-Kontext unabhängig lesen. Kein automatischer Retry oder Rollback."));return result;
        }
    }
    static int channel(JsonObject n){int channel=n.has("channel")?n.get("channel").getAsInt():0;if(channel<0||channel>15)throw new IllegalArgumentException("INVALID_NOTE");return channel;}
}
