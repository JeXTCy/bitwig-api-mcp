package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.lang.reflect.Method;
import java.util.*;

/** Public-interface binding discovery only; never invokes discovered methods. */
final class RuntimeCapabilities {
    static Map<String,Object> receipt(Graph g,JsonObject r){return Map.of("success",true,"verified",true,"executed",false,"state","OBSERVED_BINDING_REGISTRY","data",snapshot(g,r));}
    static String reason(Method m){
        if(m.isAnnotationPresent(Deprecated.class))return "DEPRECATED_PUBLIC_METHOD";
        if(Graph.controllerScriptOnly(m))return "CONTROLLER_SCRIPT_ONLY_API";
        if(NoteSourceRoutingGuards.guarded(m))return NoteSourceRoutingGuards.CODE;
        if(MidiMessages.sendingMethod(m))return "MIDI_SEND_REQUIRES_SEMANTIC_GUARDS";
        if(NoteInputConfiguration.guarded(m))return "NOTE_INPUT_PROCESSING_REQUIRES_SEMANTIC_GUARDS";
        if(m.getName().startsWith("create")&&m.getReturnType().getName().startsWith(Graph.API))return "INIT_BINDING_POLICY";
        if(m.getName().contains("Observer")||Set.of("markInterested","subscribe","unsubscribe","setIsSubscribed").contains(m.getName()))return "INIT_OBSERVER_POLICY";
        if(!Arrays.stream(m.getParameterTypes()).allMatch(Graph::supported))return "ARGUMENT_TYPE_NOT_SUPPORTED";
        return "GENERIC_METHOD_POLICY_ALLOWS";
    }
    static Map<String,Object> method(Method m){
        Map<String,Object> out=new LinkedHashMap<>();out.put("name",m.getName());out.put("signature",m.toGenericString());out.put("declaringPublicInterface",m.getDeclaringClass().getName());out.put("returnType",m.getReturnType().getName());out.put("parameterTypes",Arrays.stream(m.getParameterTypes()).map(Class::getName).toList());out.put("deprecated",m.isAnnotationPresent(Deprecated.class));out.put("genericCallableByPolicy",Graph.callable(m));out.put("genericPolicyReason",reason(m));out.put("apiArgumentsNeedRegisteredHandles",Arrays.stream(m.getParameterTypes()).anyMatch(t->t.getName().startsWith(Graph.API)));out.put("executed",false);out.put("targetStateVerified",false);return out;
    }
    static boolean readable(Object v){return v instanceof RangedValue||v instanceof BooleanValue||v instanceof IntegerValue||v instanceof DoubleValue||v instanceof StringValue||v instanceof StringArrayValue||v instanceof PlayingNoteArrayValue||v instanceof EnumValue||v instanceof ColorValue||v instanceof TimeSignatureValue;}
    static boolean writable(Object v){return v instanceof SettableRangedValue||v instanceof SettableBooleanValue||v instanceof SettableIntegerValue||v instanceof SettableDoubleValue||v instanceof SettableStringValue||v instanceof SettableEnumValue||v instanceof SettableColorValue||v instanceof TimeSignatureValue;}
    static Map<String,Object> handle(Graph g,String path){
        Object object=g.nodes.get(path);Set<Class<?>> interfaces=new LinkedHashSet<>();Graph.interfaces(object.getClass(),interfaces);Object value=Graph.valueObject(object);
        Map<String,Object> out=new LinkedHashMap<>();out.put("handle",path);out.put("bindingRegistered",true);out.put("publicInterfaces",interfaces.stream().map(Class::getName).sorted().toList());
        Object exists=null;long existsRevision=g.revisions.getOrDefault(path+".exists",0L);if(object instanceof ObjectProxy proxy&&existsRevision>0)exists=proxy.exists().get();out.put("exists",exists);out.put("existsObservedRevision",existsRevision);
        boolean scopeAvailable;try{g.require(path);scopeAvailable=true;}catch(IllegalArgumentException unavailable){scopeAvailable=false;}out.put("scopeAvailableAtRead",scopeAvailable);
        boolean isValue=value instanceof Value;long revision=g.revisions.getOrDefault(path,0L);out.put("valueType",isValue);out.put("valueObservedRevision",isValue?revision:null);out.put("valueObservationReady",isValue?revision>0:null);out.put("genericValueReadTypeSupported",readable(value));out.put("genericValueWriteTypeSupported",writable(value)&&!path.startsWith("arrangerClip."));out.put("readRequiresAvailableScopeAndObserver",isValue);out.put("writeRequiresFreshTargetGuards",true);
        out.put("methods",Graph.methods(object).stream().map(RuntimeCapabilities::method).toList());out.put("methodPolicyIsNotExecutionEvidence",true);return out;
    }
    static Map<String,Object> snapshot(Graph g,JsonObject r){
        Map<String,Object> out=new LinkedHashMap<>();List<String> keys=new ArrayList<>(g.nodes.keySet());out.put("apiVersion",25);out.put("rootHandles",keys.stream().filter(p->!p.contains(".")).toList());out.put("handleCount",keys.size());out.put("warnings",List.copyOf(g.initializationWarnings));out.put("inventoryIsNotImplementation",true);out.put("directParameters",true);out.put("factoriesAfterInit",false);out.put("registrySnapshotScoped",true);out.put("atomicProjectState",false);out.put("registeredHandlesAreNotGlobalEntityInventory",true);out.put("readAt",System.currentTimeMillis());
        out.put("registrationBudget",Map.of("maximumHandles",Graph.MAX_HANDLES,"registeredHandles",keys.size(),"remainingHandles",Math.max(0,Graph.MAX_HANDLES-keys.size()),"limitExceeded",g.initializationWarnings.contains("HANDLE_LIMIT_EXCEEDED"),"bounded",true));
        if(r.has("bindings")&&!r.get("bindings").isJsonNull()){
            if(!r.get("bindings").isJsonObject())throw new IllegalArgumentException("INVALID_ARGUMENTS");JsonObject request=r.getAsJsonObject("bindings");String prefix=request.has("prefix")?DevicePresets.text(request,"prefix"):"";
            int offset=request.has("offset")?BrowserControls.integer(request,"offset"):0,limit=request.has("limit")?BrowserControls.integer(request,"limit"):8;
            if(prefix.length()>1024||limit<1||limit>16)throw new IllegalArgumentException("INVALID_ARGUMENTS");
            List<String> found=keys.stream().filter(p->p.startsWith(prefix)).toList();if(offset>found.size())throw new IllegalArgumentException("BINDING_OFFSET_OUT_OF_RANGE");int end=(int)Math.min(found.size(),(long)offset+limit);
            List<Object> entries=new ArrayList<>();for(String path:found.subList(offset,end))entries.add(handle(g,path));
            Map<String,Object> page=new LinkedHashMap<>();page.put("prefix",prefix);page.put("offset",offset);page.put("limit",limit);page.put("totalBindings",found.size());page.put("returnedBindings",entries.size());page.put("nextOffset",end<found.size()?end:null);page.put("complete",offset==0&&end==found.size());page.put("bindings",entries);page.put("pageOrder","controller_registry_insertion_order");page.put("crossPageAtomic",false);out.put("bindingPage",page);
        }
        return out;
    }
}
