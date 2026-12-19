package de.jextcy.bitwigmcp;
import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.lang.reflect.Proxy;
import java.util.*;

public final class NotesTest {
    public static void main(String[] args)throws Exception{
        Object on=Arrays.stream(Class.forName("com.bitwig.extension.controller.api.NoteStep$State").getEnumConstants()).filter(e->e.toString().equals("NoteOn")).findFirst().orElseThrow();
        Map<String,Object> values=new HashMap<>();values.put("velocity",0.5);values.put("pressure",0.25);values.put("occurrence",NoteOccurrence.ALWAYS);
        NoteStep note=(NoteStep)Proxy.newProxyInstance(NotesTest.class.getClassLoader(),new Class[]{NoteStep.class},(p,m,a)->{
            if(m.getName().equals("state"))return on;if(m.getName().startsWith("set")){String key=m.getName().substring(3);values.put(Character.toLowerCase(key.charAt(0))+key.substring(1),a[0]);return null;}
            if(values.containsKey(m.getName()))return values.get(m.getName());if(m.getReturnType()==boolean.class)return false;if(m.getReturnType()==int.class)return 0;if(m.getReturnType()==double.class)return 0.0;return null;
        });
        JsonObject expected=JsonParser.parseString("{\"pressure\":0.25,\"velocity\":0.5}").getAsJsonObject();
        if(!Notes.matches(Notes.read(note),expected))throw new AssertionError("Readback mismatch");
        JsonObject changes=JsonParser.parseString("{\"pressure\":0.75,\"repeatVelocityEnd\":-0.5}").getAsJsonObject();Notes.validate(changes);Notes.apply(note,changes);
        if(!Notes.matches(Notes.read(note),changes)||Notes.matches(Notes.read(note),expected))throw new AssertionError("Independent note read or concurrent change guard failed");
        for(String invalid:List.of("{\"pressure\":2}","{\"repeatCount\":1.5}","{\"recurrence\":[9,0]}","{\"unsupported\":true}","{}")){try{Notes.validate(JsonParser.parseString(invalid).getAsJsonObject());throw new AssertionError("Invalid changes accepted");}catch(IllegalArgumentException good){}}
        gainReadback();
        partialDispatch();
        laterReadback();
        stagedExpressions();
        absoluteMidiKeyOrigin();
        absoluteMidiLocalReadbackIsNotIndependentPitch();
        absoluteMidiOwnGridPreconditionContext();
        System.out.println("NotesTest PASS: independent expression read, concurrent changes, units/ranges, native/normalized gain, precise mismatch fields, absolute key-origin mapping");
    }
    static void absoluteMidiLocalReadbackIsNotIndependentPitch(){
        for(boolean localMatched:new boolean[]{true,false}){
            Map<String,Object> result=AbsoluteMidiNote.readbackResult(localMatched);
            if(!Boolean.FALSE.equals(result.get("success"))||!Boolean.FALSE.equals(result.get("verified"))
                ||!Boolean.TRUE.equals(result.get("executed"))||!Boolean.FALSE.equals(result.get("absolutePitchIndependentlyRead")))
                throw new AssertionError("Local grid readback was promoted to independently verified absolute pitch");
            if(!Boolean.valueOf(localMatched).equals(result.get("localCellReadbackVerified"))
                ||!Boolean.valueOf(localMatched).equals(result.get("absolutePitchContractMatched")))
                throw new AssertionError("Known local readback evidence was lost");
            if(!((Map<?,?>)result.get("error")).get("code").equals(localMatched?"VERIFICATION_UNAVAILABLE":"READBACK_MISMATCH"))
                throw new AssertionError("Absolute pitch limitation lost its explicit terminal error");
        }
    }
    static void absoluteMidiKeyOrigin()throws Exception{
        JsonObject request=JsonParser.parseString("{\"channel\":0,\"step\":7,\"midiNote\":42,\"velocity\":96,\"duration\":0.25}").getAsJsonObject();
        AbsoluteMidiNote.Target target=AbsoluteMidiNote.parse(request);JsonObject grid=target.gridWrite();
        if(target.midiNote()!=42||target.gridY()!=0||grid.get("pitch").getAsInt()!=0||grid.get("step").getAsInt()!=7)throw new AssertionError("Absolute MIDI key did not map through y=0");
        int[] visibleY={0};NoteStep note=(NoteStep)Proxy.newProxyInstance(NotesTest.class.getClassLoader(),new Class[]{NoteStep.class},(p,m,a)->switch(m.getName()){
            case "state" -> Arrays.stream(m.getReturnType().getEnumConstants()).filter(v->v.toString().equals("NoteOn")).findFirst().orElseThrow();
            case "channel" -> 0;case "x" -> 7;case "y" -> visibleY[0];case "velocity" -> 96.0/127.0;case "duration" -> 0.25;case "occurrence" -> NoteOccurrence.ALWAYS;
            default -> {if(m.getReturnType()==boolean.class)yield false;if(m.getReturnType()==int.class)yield 0;if(m.getReturnType()==double.class)yield 0.0;yield null;}
        });
        if(!target.matches(note)||!Integer.valueOf(42).equals(target.read(note).get("midiNote"))||!Integer.valueOf(0).equals(Notes.read(note).get("pitch")))throw new AssertionError("Key-origin readback changed the legacy relative pitch contract");
        if(!Boolean.FALSE.equals(target.read(note).get("absolutePitchIndependentlyRead"))||!"requested_key_under_documented_scroll_contract".equals(target.read(note).get("midiNoteSource")))throw new AssertionError("Requested pitch was misrepresented as an independent NoteStep getter");
        visibleY[0]=1;if(target.matches(note))throw new AssertionError("Absolute key readback accepted a NoteStep outside the anchored y=0 row");visibleY[0]=0;
        Clip clip=(Clip)Proxy.newProxyInstance(NotesTest.class.getClassLoader(),new Class[]{Clip.class},(p,m,a)->null);NoteGridScopes grids=new NoteGridScopes();JsonArray args=new JsonArray();args.add(42);
        grids.beforeInvoke(clip,"scrollToKey",args);
        if(grids.keyOriginAtY0(clip)!=null)throw new AssertionError("An in-flight key-origin setter was treated as returned");
        grids.completed(clip,"scrollToKey");NoteGridScopes.KeyOrigin origin=grids.keyOriginAtY0(clip);
        if(origin==null||origin.midiNote()!=42||!grids.keyOriginMatches(clip,42,origin.revision())||grids.keyOriginMatches(clip,43,origin.revision()))throw new AssertionError("Returned scrollToKey did not establish the expected y=0 origin");
        JsonArray page=new JsonArray();grids.beforeInvoke(clip,"scrollKeysStepUp",page);
        if(grids.keyOriginAtY0(clip)!=null)throw new AssertionError("Unknown relative key navigation retained an absolute key origin");
        grids.completed(clip,"scrollKeysStepUp");
        JsonObject invalid=request.deepCopy();invalid.addProperty("midiNote",128);try{AbsoluteMidiNote.parse(invalid);throw new AssertionError("Out-of-range MIDI key accepted");}catch(IllegalArgumentException expected){if(!"INVALID_NOTE".equals(expected.getMessage()))throw expected;}
    }
    static void absoluteMidiOwnGridPreconditionContext(){
        JsonArray before=JsonParser.parseString("[[\"projectRoot\",\"root-1\",1],[\"noteGrid\",4],[\"clip\",\"track-1\"]]").getAsJsonArray();
        JsonArray afterOwnScroll=JsonParser.parseString("[[\"projectRoot\",\"root-1\",1],[\"noteGrid\",5],[\"clip\",\"track-1\"]]").getAsJsonArray();
        JsonObject condition=new JsonObject();condition.addProperty("path","clip.canScrollKeysUp");condition.addProperty("value",true);condition.addProperty("context",before.toString());condition.addProperty("observedRevision",9);
        JsonArray conditions=new JsonArray();conditions.add(condition);
        JsonArray rebased=NoteGridScopes.rebaseOwnGridRevision(conditions,path->afterOwnScroll.toString());
        JsonObject checked=rebased.get(0).getAsJsonObject();
        if(!afterOwnScroll.toString().equals(checked.get("context").getAsString()))throw new AssertionError("Own scrollToKey revision invalidated an otherwise stable clip context precondition");
        if(!checked.get("value").getAsBoolean()||checked.get("observedRevision").getAsInt()!=9)throw new AssertionError("Rebasing changed the precondition's expected value or observer revision");
        JsonArray changedTrack=JsonParser.parseString("[[\"projectRoot\",\"root-1\",1],[\"noteGrid\",5],[\"clip\",\"track-2\"]]").getAsJsonArray();
        JsonArray stale=NoteGridScopes.rebaseOwnGridRevision(conditions,path->changedTrack.toString());
        if(!before.toString().equals(stale.get(0).getAsJsonObject().get("context").getAsString()))throw new AssertionError("An unrelated clip identity change was incorrectly rebased");
    }
    static void gainReadback()throws Exception{
        double[] nativeGain={1.0};
        Object noteOn=Arrays.stream(Class.forName("com.bitwig.extension.controller.api.NoteStep$State").getEnumConstants()).filter(e->e.toString().equals("NoteOn")).findFirst().orElseThrow();
        NoteStep note=(NoteStep)Proxy.newProxyInstance(NotesTest.class.getClassLoader(),new Class[]{NoteStep.class},(p,m,a)->switch(m.getName()){
            case "state" -> noteOn;case "gain" -> nativeGain[0];case "setGain" -> {nativeGain[0]=2.0*(double)a[0];yield null;}
            case "occurrence" -> NoteOccurrence.ALWAYS;default -> {if(m.getReturnType()==boolean.class)yield false;if(m.getReturnType()==int.class)yield 0;if(m.getReturnType()==double.class)yield 0.0;yield null;}
        });
        var initial=Notes.read(note);if(!initial.get("gain").equals(0.5)||!initial.get("gainNative").equals(1.0))throw new AssertionError("Native unity confused with normalized endpoint");
        if(Notes.matches(initial,JsonParser.parseString("{\"gain\":1}").getAsJsonObject()))throw new AssertionError("Old native gain accepted as normalized compare-and-set");
        for(double value:new double[]{0.0,0.25,0.5,0.75,1.0}){JsonObject changes=new JsonObject();changes.addProperty("gain",value);Notes.validate(changes);Notes.apply(note,changes);var actual=Notes.read(note);if(!Notes.matches(actual,changes)||!actual.get("gainNative").equals(2*value))throw new AssertionError("Normalized gain readback or native evidence lost");}
        JsonObject target=JsonParser.parseString("{\"gain\":0.25,\"pressure\":0.75,\"recurrence\":[4,5]}").getAsJsonObject();var differences=Notes.differences(Notes.read(note),target);if(differences.size()!=3||!((Map<?,?>)differences.get(1)).get("actual").equals(0.0))throw new AssertionError("Wrong per-field readback diagnostics");
    }
    static void stagedExpressions()throws Exception{
        Object on=Arrays.stream(Class.forName("com.bitwig.extension.controller.api.NoteStep$State").getEnumConstants()).filter(e->e.toString().equals("NoteOn")).findFirst().orElseThrow();
        Map<String,Object> visible=new HashMap<>(Map.of("pressure",0.0,"gain",1.0));Map<String,Object>[] next=new Map[]{null};int[] calls={0};
        Clip clip=(Clip)Proxy.newProxyInstance(NotesTest.class.getClassLoader(),new Class[]{Clip.class},(p,m,a)->{if(!m.getName().equals("getStep"))return null;Map<String,Object> snapshot=new HashMap<>(visible);return Proxy.newProxyInstance(NotesTest.class.getClassLoader(),new Class[]{NoteStep.class},(np,nm,na)->{
            String name=nm.getName();if(name.equals("state"))return on;if(name.equals("occurrence"))return NoteOccurrence.ALWAYS;
            if(name.equals("setPressure")||name.equals("setGain")){calls[0]++;next[0]=new HashMap<>(snapshot);next[0].put(name.equals("setPressure")?"pressure":"gain",(double)na[0]*(name.equals("setGain")?2:1));return null;}
            if(snapshot.containsKey(name))return snapshot.get(name);if(nm.getReturnType()==boolean.class)return false;if(nm.getReturnType()==int.class)return 0;if(nm.getReturnType()==double.class)return 0.0;return null;
        });});
        JsonArray changes=JsonParser.parseString("[{\"channel\":0,\"step\":0,\"pitch\":36,\"changes\":{\"pressure\":0.75,\"gain\":0.25}}]").getAsJsonArray();Notes.EditSequence sequence=new Notes.EditSequence(clip,changes,0,0);
        for(long tick=1;tick<20&&!sequence.verified;tick++){if(next[0]!=null){visible.clear();visible.putAll(next[0]);next[0]=null;}sequence.observe(tick,tick*50_000_000,true,true);}
        if(!sequence.verified||calls[0]!=2||!visible.get("pressure").equals(0.75)||!visible.get("gain").equals(0.5))throw new AssertionError("Expression setters shared an old snapshot or were repeated");
        Notes.EditSequence interrupted=new Notes.EditSequence(clip,changes,30,0);int before=calls[0];interrupted.observe(31,200_000_000,false,true);interrupted.observe(32,250_000_000,true,true);if(!interrupted.failed||interrupted.verified||calls[0]!=before)throw new AssertionError("Context switch dispatched a later property");
        Notes.EditSequence expired=new Notes.EditSequence(clip,changes,40,0);if(next[0]!=null){visible.clear();visible.putAll(next[0]);next[0]=null;}expired.observe(41,100_000_000,true,false);expired.observe(42,150_000_000,true,false);if(!expired.failed||expired.verified||calls[0]!=before+1)throw new AssertionError("Deadline dispatched next property");
    }
    static void laterReadback(){
        Notes.Readback r=new Notes.Readback(10,0);
        if(r.observe(10,200_000_000,true,true)||r.observe(11,50_000_000,true,true)||r.observe(12,100_000_000,true,true)||r.observe(12,110_000_000,true,true))throw new AssertionError("Early or duplicate controller read accepted");
        if(!r.observe(13,150_000_000,true,true))throw new AssertionError("Two later getters without grid observer rejected");
        if(r.observe(14,200_000_000,true,false)||r.observe(15,250_000_000,true,true)||!r.observe(16,300_000_000,true,true))throw new AssertionError("Mismatched fields did not reset consecutive reads");
        if(r.observe(17,350_000_000,false,true)||r.observe(18,400_000_000,true,true)||r.observe(19,450_000_000,true,true))throw new AssertionError("Changed and restored context was accepted");
    }
    static void partialDispatch(){
        int[] calls={0};double[] pressure={0};boolean[] throwAfter={false};
        NoteStep note=(NoteStep)Proxy.newProxyInstance(NotesTest.class.getClassLoader(),new Class[]{NoteStep.class},(p,m,a)->{if(m.getName().equals("setPressure")){calls[0]++;pressure[0]=(double)a[0];if(throwAfter[0])throw new IllegalStateException();}return null;});
        JsonArray request=JsonParser.parseString("[{\"changes\":{\"pressure\":0.5}},{\"changes\":{\"pressure\":0.75}}]").getAsJsonArray();var known=Notes.dispatchEdit(null,List.of(note),JsonParser.parseString("[{\"changes\":{\"pressure\":0.5}}]").getAsJsonArray(),false);
        if(!Boolean.TRUE.equals(known.get("executed"))||!Boolean.FALSE.equals(known.get("verified"))||calls[0]!=1)throw new AssertionError("Setter return confused with target verification");
        throwAfter[0]=true;var unknown=Notes.dispatchEdit(null,List.of(note,note),request,false);if(unknown.get("executed")!=null||!Boolean.TRUE.equals(unknown.get("executionUnknown"))||calls[0]!=2||pressure[0]!=0.5)throw new AssertionError("Uncertain note dispatch retried or hidden");
    }
}
