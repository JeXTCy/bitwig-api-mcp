package de.jextcy.bitwigmcp;

import com.bitwig.extension.callback.StringValueChangedCallback;
import com.bitwig.extension.controller.api.StringValue;
import com.bitwig.extension.controller.api.BooleanValue;
import com.google.gson.Gson;
import com.google.gson.JsonObject;
import java.lang.reflect.Proxy;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Public API proxies, actual dedicated Graph scope getter instrumentation and production receipt serialization. No Bitwig connection. */
public final class ScopeProbeReceiptTest {
    static final String ROOT_PATH="project.getRootTrackGroup.channelId";
    static final String PROJECT_PATH="application.projectName";
    static final String ROOT_ID="33333333-3333-4333-8333-333333333333";
    static final String PROJECT_NAME="MCP TEST Java Scope Receipt";

    static StringValue observed(String value){
        return (StringValue)Proxy.newProxyInstance(ScopeProbeReceiptTest.class.getClassLoader(),new Class[]{StringValue.class},(proxy,method,args)->switch(method.getName()){
            case "markInterested" -> null;
            case "addValueObserver" -> {((StringValueChangedCallback)args[0]).valueChanged(value);yield null;}
            case "get" -> value;
            case "toString" -> "scope-receipt-public-StringValue-proxy";
            case "hashCode" -> System.identityHashCode(proxy);
            case "equals" -> proxy==args[0];
            default -> throw new AssertionError("Unexpected StringValue call: "+method.getName());
        });
    }

    @SuppressWarnings("unchecked")
    static Map<String,Object> receipt(Graph graph,String path,String expected){
        JsonObject request=new JsonObject();request.addProperty("op","read");request.addProperty("path",path);request.addProperty("scopeProbe",true);
        CommandEvidence.Frame frame=CommandEvidence.start(request);
        graph.evidence=frame;
        try{
            Map<String,Object> result=graph.scopeProbeValue(path,"normalized");
            if(!expected.equals(result.get("value"))||result.containsKey("context")||!Boolean.TRUE.equals(result.get("scopeProbe")))throw new AssertionError("Dedicated production Graph scope sample lost its value or included unrelated context reads");
            // Same read-handler envelope as Extension.command; the effect below is generated only by Graph.readGetter.
            result.put("success",true);result.put("verified",true);result.put("executed",frame.executed());
            result.put("executionUnknown",false);result.put("executionScope","requested_public_getter_only");
            result.put("enteredApiCalls",frame.entered);result.put("returnedApiCalls",frame.returned);
            Map<String,Object> output=(Map<String,Object>)CommandEvidence.withReceipt(frame,result);
            Map<?,?> evidence=(Map<?,?>)output.get("nativeCallEvidence");
            List<?> effects=(List<?>)evidence.get("effects");
            if(frame.entered!=1||frame.returned!=1||effects.size()!=1||!Boolean.TRUE.equals(frame.executed())
                ||!Boolean.FALSE.equals(evidence.get("effectsTruncated"))||!Boolean.FALSE.equals(evidence.get("untrackedMutationPossible")))
                throw new AssertionError("Scope getter must prove exactly one returned tracked getter and no untracked mutation: "+evidence);
            Map<?,?> effect=(Map<?,?>)effects.getFirst();
            if(!path.equals(effect.get("target"))||!"StringValue.get".equals(effect.get("apiCall"))||!Boolean.TRUE.equals(effect.get("returned")))
                throw new AssertionError("Actual production getter receipt differs from the pinned scope contract: "+effect);
            return output;
        }finally{graph.evidence=null;}
    }

    static void rejectsInvalidScopeReads(){
        Graph graph=new Graph();graph.register(ROOT_PATH,observed(ROOT_ID),0);graph.register(PROJECT_PATH,observed(PROJECT_NAME),0);
        JsonObject request=new JsonObject();request.addProperty("op","read");request.addProperty("path",ROOT_PATH);
        for(String[] target:List.of(new String[]{"tracks.0.name","normalized"},new String[]{ROOT_PATH,"raw"},new String[]{PROJECT_PATH,"raw"})){
            graph.evidence=CommandEvidence.start(request);
            try{graph.scopeProbeValue(target[0],target[1]);throw new AssertionError("Scope read accepted unsupported path/mode");}
            catch(IllegalArgumentException expected){if(!"INVALID_SCOPE_PROBE".equals(expected.getMessage()))throw expected;}
            if(graph.evidence.entered!=0)throw new AssertionError("Rejected scope argument entered a public getter");
        }
        Graph missingObserver=new Graph();missingObserver.nodes.put(ROOT_PATH,observed(ROOT_ID));
        try{missingObserver.scopeProbeValue(ROOT_PATH,"normalized");throw new AssertionError("Unobserved scope getter accepted");}
        catch(IllegalArgumentException expected){if(!expected.getMessage().startsWith("OBSERVATION_NOT_READY"))throw expected;}
        Graph wrongType=new Graph();wrongType.nodes.put(ROOT_PATH,Proxy.newProxyInstance(ScopeProbeReceiptTest.class.getClassLoader(),new Class[]{BooleanValue.class},(p,m,a)->{throw new AssertionError("Wrong-type getter must never be called");}));wrongType.revisions.put(ROOT_PATH,1L);
        try{wrongType.scopeProbeValue(ROOT_PATH,"normalized");throw new AssertionError("Non-StringValue scope getter accepted");}
        catch(IllegalArgumentException expected){if(!"INVALID_SCOPE_PROBE_GETTER_TYPE".equals(expected.getMessage()))throw expected;}
        graph.evidence=CommandEvidence.start(request);graph.value(ROOT_PATH,"normalized");
        if(graph.evidence.entered!=2||graph.evidence.returned!=2)throw new AssertionError("Normal Graph.value root/context getter evidence was hidden or changed");
        graph.evidence=null;
    }

    public static void main(String[] args)throws Exception{
        if(args.length>1)throw new IllegalArgumentException("At most one new JSON output path is supported");
        rejectsInvalidScopeReads();
        Graph graph=new Graph();
        graph.register(ROOT_PATH,observed(ROOT_ID),0);
        graph.register(PROJECT_PATH,observed(PROJECT_NAME),0);
        Map<String,Object> receipts=new LinkedHashMap<>();
        receipts.put(ROOT_PATH,receipt(graph,ROOT_PATH,ROOT_ID));
        receipts.put(PROJECT_PATH,receipt(graph,PROJECT_PATH,PROJECT_NAME));
        Map<String,Object> document=new LinkedHashMap<>();
        document.put("schemaVersion",1);document.put("producer","Graph.scopeProbeValue+CommandEvidence.withReceipt");
        document.put("projectName",PROJECT_NAME);document.put("rootId",ROOT_ID);document.put("receipts",receipts);
        String json=new Gson().toJson(document)+"\n";
        if(args.length==1)Files.writeString(Path.of(args[0]),json,StandardCharsets.UTF_8,StandardOpenOption.CREATE_NEW,StandardOpenOption.WRITE);
        System.out.println("ScopeProbeReceiptTest PASS: dedicated Graph.scopeProbeValue -> actual Graph.readGetter -> CommandEvidence.withReceipt -> JSON; one returned StringValue.get; invalid path/mode/type/unobserved values rejected; normal Graph.value evidence preserved; no Bitwig connection");
    }
}
