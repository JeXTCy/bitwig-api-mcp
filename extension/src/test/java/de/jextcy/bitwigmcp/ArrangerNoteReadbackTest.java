package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.lang.reflect.Proxy;
import java.util.*;

/** Mock-only tests for the guarded, non-identifying Arranger read cursor. */
final class ArrangerNoteReadbackTest {
    static final class Fixture {
        final Graph graph=new Graph();
        final JsonObject request=JsonParser.parseString("{\"cursor\":\"arranger\",\"channel\":2,\"cells\":[{\"step\":4,\"pitch\":60}]}").getAsJsonObject();
        final String[] trackId={"arr-track-1"};
        final double[] velocity={0.5};
        final boolean[] exists={true};
        final Channel track;
        final ClipLauncherSlot slot;
        final Clip clip;

        Fixture(){
            graph.register("application.projectName",GraphTest.observedValue(StringValue.class,"Project"),0);graph.register(ProjectIdentity.ROOT+".channelId",GraphTest.observedValue(StringValue.class,"root-id"),0);
            track=(Channel)Proxy.newProxyInstance(getClass().getClassLoader(),new Class[]{Track.class},(p,m,a)->switch(m.getName()){
                case "channelId"->GraphTest.observedValue(StringValue.class,trackId[0]);
                case "exists"->GraphTest.observedValue(BooleanValue.class,true);
                default->null;
            });
            slot=(ClipLauncherSlot)Proxy.newProxyInstance(getClass().getClassLoader(),new Class[]{ClipLauncherSlot.class},(p,m,a)->switch(m.getName()){
                case "exists"->GraphTest.observedValue(BooleanValue.class,false);
                default->null;
            });
            clip=(Clip)Proxy.newProxyInstance(getClass().getClassLoader(),new Class[]{Clip.class},(p,m,a)->switch(m.getName()){
                case "exists"->GraphTest.observedValue(BooleanValue.class,exists[0]);
                case "getTrack"->track;
                case "clipLauncherSlot"->slot;
                case "canScrollStepsBackwards","canScrollStepsForwards","canScrollKeysDown","canScrollKeysUp"->GraphTest.observedValue(BooleanValue.class,false);
                case "getStep"->note((int)a[0],(int)a[1],(int)a[2]);
                default->null;
            });
        graph.nodes.put("arrangerClip",clip);graph.nodes.put("arrangerClip.exists",GraphTest.observedValue(BooleanValue.class,true));
        }

        NoteCursorScope scope(JsonObject req,boolean write){return NoteCursorScope.resolve(graph,req,null,null,write);}
        NoteGridScopes.Readback reader(){return new NoteGridScopes.Readback(graph,scope(request,false),2,1,0,NoteGridScopes.requestedCells(request));}

        NoteStep note(int channel,int step,int pitch){
            return (NoteStep)Proxy.newProxyInstance(getClass().getClassLoader(),new Class[]{NoteStep.class},(p,m,a)->switch(m.getName()){
                case "channel"->channel;case "x"->step;case "y"->pitch;case "state"->Arrays.stream(m.getReturnType().getEnumConstants()).filter(v->v.toString().equals("NoteOn")).findFirst().orElseThrow();case "isIsSelected"->true;
                case "velocity"->velocity[0];case "releaseVelocity","velocitySpread","pan","timbre","pressure","transpose","chance","repeatCurve","repeatVelocityEnd","repeatVelocityCurve"->0.0;
                case "duration"->0.25;case "gain"->1.0;case "isMuted","isChanceEnabled","isOccurrenceEnabled","isRecurrenceEnabled","isRepeatEnabled"->false;
                case "occurrence"->NoteOccurrence.values()[0];case "recurrenceLength"->1;case "recurrenceMask","repeatCount"->0;
                default->null;
            });
        }
    }

    static void run(){
        arrangerSnapshotDoesNotClaimUnaddressableCursorValues();
        Fixture fixture=new Fixture();NoteCursorScope scope=fixture.scope(fixture.request,false);
        if(!scope.path().equals("arrangerClip")||scope.clip()!=fixture.clip||scope.cursor().equals("track"))throw new AssertionError("Arranger scope did not resolve to the public selection cursor");
        try{fixture.scope(fixture.request,true);throw new AssertionError("Arranger cursor allowed a write scope");}catch(IllegalArgumentException expected){if(!expected.getMessage().startsWith("TARGET_IDENTITY_UNAVAILABLE"))throw expected;}
        try{fixture.graph.require("arrangerClip.exists");throw new AssertionError("Arranger cursor child handle was exposed");}catch(IllegalArgumentException expected){if(!expected.getMessage().startsWith("TARGET_IDENTITY_UNAVAILABLE"))throw expected;}
        try{fixture.graph.resolveMethod("arrangerClip","clearSteps",new JsonArray(),"");throw new AssertionError("Generic arranger mutation resolved");}catch(IllegalArgumentException expected){if(!expected.getMessage().startsWith("ARRANGER_CURSOR_READ_ONLY"))throw expected;}

        NoteGridScopes.Readback reader=fixture.reader();if(reader.observe(2,100_000_000L))throw new AssertionError("One Arranger sample was treated as complete");
        if(!reader.observe(3,200_000_000L))throw new AssertionError("Second later Arranger sample did not complete");
        Map<String,Object> result=reader.result(null);Map<?,?> data=(Map<?,?>)result.get("data");List<?> cells=(List<?>)data.get("cells");
        if(!Boolean.TRUE.equals(result.get("success"))||!Boolean.FALSE.equals(result.get("verified"))||!Boolean.FALSE.equals(data.get("clipIdentityVerified"))||!Boolean.TRUE.equals(data.get("samplesConsistent")))throw new AssertionError("Arranger read claimed the wrong verification level: "+result);
        if(cells.size()!=1||!Boolean.TRUE.equals(((Map<?,?>)cells.get(0)).get("selected"))||((Number)((Map<?,?>)cells.get(0)).get("channel")).intValue()!=2)throw new AssertionError("Requested public note-cell data missing");

        Fixture changed=new Fixture();NoteGridScopes.Readback mismatch=changed.reader();mismatch.observe(2,100_000_000L);changed.velocity[0]=0.75;
        if(mismatch.observe(3,200_000_000L)||Boolean.TRUE.equals(mismatch.result(null).get("success"))||Boolean.TRUE.equals(((Map<?,?>)mismatch.result(null).get("data")).get("samplesConsistent")))throw new AssertionError("Different Arranger samples were accepted");

        Fixture stale=new Fixture();NoteGridScopes.Readback staleReader=stale.reader();staleReader.observe(2,100_000_000L);stale.trackId[0]="arr-track-2";
        if(!staleReader.observe(3,200_000_000L)||!"STALE_TARGET".equals(staleReader.result(null).get("state")))throw new AssertionError("Changed Arranger context was accepted");

        JsonObject missingCells=fixture.request.deepCopy();missingCells.add("cells",new JsonArray());try{NoteGridScopes.requestedCells(missingCells);throw new AssertionError("Empty cell request accepted");}catch(IllegalArgumentException expected){if(!"INVALID_NOTE_CELLS".equals(expected.getMessage()))throw expected;}
        JsonObject navigation=fixture.request.deepCopy();navigation.add("navigate",new JsonObject());try{NoteCursorScope.resolve(fixture.graph,navigation,null,null,false);throw new AssertionError("Arranger navigation accepted");}catch(IllegalArgumentException expected){if(!expected.getMessage().startsWith("TARGET_IDENTITY_UNAVAILABLE"))throw expected;}

        Fixture absent=new Fixture();absent.exists[0]=false;try{absent.scope(absent.request,false);throw new AssertionError("Missing selected Arranger clip accepted");}catch(IllegalArgumentException expected){if(!expected.getMessage().startsWith("TARGET_NOT_FOUND"))throw expected;}
        System.out.println("ArrangerNoteReadbackTest PASS: NoteGridScopes read-only root, requested cells/selection, two later passes, context drift, invalid navigation/cells, absent target");
    }

    private static void arrangerSnapshotDoesNotClaimUnaddressableCursorValues(){
        Fixture fixture=new Fixture();Graph graph=fixture.graph;
        graph.register("application.projectName",GraphTest.observedValue(StringValue.class,"Project"),0);
        graph.register(ProjectIdentity.ROOT+".channelId",GraphTest.observedValue(StringValue.class,"root-id"),0);
        graph.register(ProjectIdentity.ROOT+".exists",GraphTest.observedValue(BooleanValue.class,true),0);
        graph.revisions.put("arrangerClip.exists",1L);
        JsonObject request=JsonParser.parseString("{\"path\":\"arrangerClip.\",\"offset\":0,\"limit\":256}").getAsJsonObject();
        Map<String,Object> result=SessionSnapshot.read(graph,request);
        Map<?,?> coverage=(Map<?,?>)result.get("coverage");
        List<?> entries=(List<?>)result.get("entries");
        Map<?,?> entry=(Map<?,?>)entries.get(0);Map<?,?> error=(Map<?,?>)entry.get("error");
        if(Boolean.TRUE.equals(result.get("success"))||Boolean.TRUE.equals(result.get("verified"))
            ||!"SNAPSHOT_INCOMPLETE".equals(result.get("state"))
            ||!"TARGET_IDENTITY_UNAVAILABLE".equals(error.get("code"))
            ||!Boolean.FALSE.equals(coverage.get("allPresentValuesInPageVerified")))
            throw new AssertionError("Arranger cursor descendants were incorrectly reported as a complete snapshot: "+result);
    }
}
