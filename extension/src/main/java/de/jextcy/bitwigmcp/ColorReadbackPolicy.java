package de.jextcy.bitwigmcp;
import com.bitwig.extension.api.Color;
import com.bitwig.extension.controller.api.SettableColorValue;
import com.google.gson.*;
import java.util.*;

/** Explicit public RGB byte representation; alpha retains the requested value. */
final class ColorReadbackPolicy {
    record Plan(Object receiver,List<Double> requested,List<Double> effective,List<Integer> rgb255,String hex) {
        boolean current(Graph graph,String path){return Graph.valueObject(graph.require(path))==receiver;}
        Map<String,Object> evidence(){return Map.of("policy","publicRgb255","api","Color.fromRGBA/getRed255/getGreen255/getBlue255","requestedRgba",requested,"effectiveRgba",effective,"rgb255",rgb255,"publicHex",hex,"alphaPolicy","exact_requested_alpha","floatToleranceMaximum",1e-6,"scope","public_rgb_byte_representation_and_requested_alpha_only");}
        void describe(Map<String,Object> out,Object actual,boolean verified,double tolerance){out.put("colorRepresentation",evidence());out.put("effectiveExpected",effective);out.put("requested",requested);out.put("exactRequestedRgbaVerified",verified&&Extension.equal(actual,requested,Math.min(tolerance,1e-6)));out.put("publicRgb255RepresentationVerified",verified);out.put("verificationScope","public_rgb255_representation_and_requested_alpha_with_two_later_observations_and_bound_project_scope");}
    }
    static Plan prepare(Graph graph,String path,JsonObject request,String mode){
        if(!request.has("colorRepresentation"))return null;
        JsonElement option=request.get("colorRepresentation");if(!option.isJsonPrimitive()||!option.getAsJsonPrimitive().isString())throw new IllegalArgumentException("INVALID_COLOR_REPRESENTATION");
        String policy=option.getAsString();if(policy.equals("exact"))return null;if(!policy.equals("publicRgb255"))throw new IllegalArgumentException("INVALID_COLOR_REPRESENTATION");
        if(!mode.equals("normalized")||!(Graph.valueObject(graph.require(path)) instanceof SettableColorValue))throw new IllegalArgumentException("COLOR_REPRESENTATION_TARGET_INVALID");
        JsonArray rgba=request.getAsJsonArray("value");List<Double> requested=new ArrayList<>();for(JsonElement component:rgba)requested.add(component.getAsDouble());
        Color color=Color.fromRGBA(requested.get(0),requested.get(1),requested.get(2),requested.get(3));List<Integer> rgb=List.of(color.getRed255(),color.getGreen255(),color.getBlue255());
        return new Plan(Graph.valueObject(graph.require(path)),List.copyOf(requested),List.of(rgb.get(0)/255.0,rgb.get(1)/255.0,rgb.get(2)/255.0,requested.get(3)),rgb,color.toHex());
    }
}
