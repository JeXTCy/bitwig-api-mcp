package de.jextcy.bitwigmcp;
import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.lang.reflect.*;
import java.util.*;
public final class TrackNoteRoutingProbe {
    public static void main(String[] args)throws Exception{
        var f=new MidiNoteLifecycleTest.Fixture();try{
            var on=f.run("routing-probe-owned-lease",f.request("playTimed"));
            if(!on.get("executed").getAsBoolean()||!f.lease().pending())throw new AssertionError("No owned lease");
            Object exists=GraphTest.observedValue(BooleanValue.class,true),id=GraphTest.observedValue(StringValue.class,"track-a"),name=GraphTest.observedValue(StringValue.class,"Scoped Track");
            List<String> calls=new ArrayList<>();Track track=(Track)Proxy.newProxyInstance(Track.class.getClassLoader(),new Class[]{Track.class},(p,m,a)->switch(m.getName()){
                case "exists"->exists;case "channelId"->id;case "name"->name;case "addNoteSource","removeNoteSource"->{if(a[0]!=f.notes)throw new AssertionError("Wrong source");calls.add(m.getName());yield null;}default->null;
            });f.e.graph.nodes.put("routeAlias",track);
            long epoch=f.input.lifecycle.epoch;List<Object> outputs=new ArrayList<>();
            for(String method:List.of("addNoteSource","removeNoteSource")){
                var r=new JsonObject();r.addProperty("op","invoke");r.addProperty("id","route-probe");r.addProperty("deadline",System.currentTimeMillis()+10000);r.addProperty("path","routeAlias");r.addProperty("method",method);r.addProperty("confirm",true);var a=new JsonArray();a.add(JsonParser.parseString("{\"handle\":\"midi.inputs.0.noteInput\"}"));r.add("args",a);f.e.execute(r);
                var out=JsonParser.parseString(f.e.network.output.remove()).getAsJsonObject().getAsJsonObject("result");outputs.add(out);
            }
            var result=new LinkedHashMap<String,Object>();result.put("status","ROUTING_BYPASS_PROBE_COMPLETED");result.put("publicTrackRouteCalls",calls);result.put("activeLeaseAfter",f.lease().pending());result.put("lifecycleEpochChanged",epoch!=f.input.lifecycle.epoch);result.put("includeInAllInputs",f.all.value);result.put("responses",outputs);result.put("nativeBitwigVerified",false);result.put("scope","actual Extension/Graph with synthetic public API Track/NoteInput and active owned lease");
            System.out.println(new GsonBuilder().serializeNulls().create().toJson(result));
        }finally{f.e.network.client.close();}
    }
}
