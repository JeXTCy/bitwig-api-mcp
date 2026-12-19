package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.util.*;

/** Bounded init-time compatibility handles; never a modern modulator inventory. */
final class LegacyModulationScopes {
    static final String SOURCES="cursorDevice.legacyModulationSources", MACROS="cursorDevice.legacyMacros";
    static final int WINDOW=8;
    private static final Set<String> DIAGNOSTICS=Set.of("INIT_LEGACY_MODULATION_FAILED","INIT_LEGACY_MACRO_FAILED");
    @SuppressWarnings("deprecation")
    static void register(Graph graph,Device owner) {
        if(graph.nodes.get("cursorDevice")!=owner)throw new IllegalArgumentException("INVALID_DEVICE_OWNER");
        for(int index=0;index<WINDOW;index++){
            String path=SOURCES+"."+index;
            try{ModulationSource source=owner.getModulationSource(index);if(source==null)throw new IllegalArgumentException("NULL_PUBLIC_HANDLE");graph.register(path,source,2);}
            catch(Exception error){warning(graph,"INIT_LEGACY_MODULATION_FAILED",index,error);}
            // The public Device.getMacro documentation bounds this legacy API at 0..7.
            path=MACROS+"."+index;
            try{Macro macro=owner.getMacro(index);if(macro==null)throw new IllegalArgumentException("NULL_PUBLIC_HANDLE");graph.register(path,macro,3);}
            catch(Exception error){warning(graph,"INIT_LEGACY_MACRO_FAILED",index,error);}
        }
    }
    static void warning(Graph graph,String code,int index,Exception error){
        if(!DIAGNOSTICS.contains(code))throw new IllegalArgumentException("INVALID_DIAGNOSTIC");
        if(graph.initializationWarnings.size()<128)graph.initializationWarnings.add(code+": "+index+": "+error.getClass().getSimpleName());
    }
    static boolean owned(String path){return path.startsWith(SOURCES+".")||path.startsWith(MACROS+".");}
    static void appendContext(Graph graph,List<Object> parts,String path){
        if(!owned(path))return;
        String root="project.getRootTrackGroup.channelId";
        Object id=graph.read(root,"normalized");if(!(id instanceof String value)||value.isBlank())throw new IllegalArgumentException("PROJECT_IDENTITY_UNAVAILABLE");
        parts.add(List.of("modulationProject",id,graph.revisions.getOrDefault(root,0L)));
        String scope=path;while(!scope.isEmpty()){
            if(graph.nodes.get(scope) instanceof ModulationSource){String name=scope+".name";parts.add(List.of("modulationSource",scope,graph.read(name,"normalized"),graph.revisions.getOrDefault(name,0L)));break;}
            int end=scope.lastIndexOf('.');if(end<0)break;scope=scope.substring(0,end);
        }
    }
    static void guardInvoke(Graph graph,String path,String method,JsonObject request){
        if(!(graph.nodes.get(path) instanceof ModulationSource)||!method.equals("toggleIsMapping"))return;
        if(!owned(path))throw new IllegalArgumentException("MODULATION_SCOPE_UNAVAILABLE");
        if(!request.has("context")||!request.get("context").isJsonPrimitive()||!request.get("context").getAsJsonPrimitive().isString())throw new IllegalArgumentException("CONTEXT_REQUIRED");
        if(!request.get("context").getAsString().equals(graph.context(path)))throw new IllegalArgumentException("STALE_TARGET");
        String name=(String)graph.read(path+".name","normalized");if(name.isBlank())throw new IllegalArgumentException("MODULATION_IDENTITY_UNAVAILABLE");
        if(!request.has("expectedCurrent")||!request.get("expectedCurrent").isJsonPrimitive()||!request.get("expectedCurrent").getAsJsonPrimitive().isBoolean())throw new IllegalArgumentException("EXPECTED_CURRENT_REQUIRED");
        boolean current=(Boolean)graph.read(path+".isMapping","normalized");
        if(current!=request.get("expectedCurrent").getAsBoolean())throw new IllegalArgumentException("CONCURRENT_CHANGE");
        if(request.has("verifyPath")||request.has("expected")){
            if(!request.has("verifyPath")||!request.get("verifyPath").getAsString().equals(path+".isMapping")||!request.has("expected")||!request.get("expected").isJsonPrimitive()||!request.get("expected").getAsJsonPrimitive().isBoolean()||request.get("expected").getAsBoolean()==current)throw new IllegalArgumentException("INVALID_MODULATION_VERIFICATION");
        }
    }
    static boolean related(String path,String method,JsonArray args,String verifyPath,JsonElement expected){
        return owned(path)&&method.equals("toggleIsMapping")&&args.size()==0&&verifyPath.equals(path+".isMapping")&&expected!=null&&expected.isJsonPrimitive()&&expected.getAsJsonPrimitive().isBoolean();
    }
}
