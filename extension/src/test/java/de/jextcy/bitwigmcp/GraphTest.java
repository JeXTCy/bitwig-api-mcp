package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.bitwig.extension.callback.*;
import com.google.gson.JsonPrimitive;
import java.lang.reflect.Proxy;
import java.util.*;

/** Real public API interfaces mocked; no Bitwig runtime or success claim. */
public final class GraphTest {
    static Object observedValue(Class<?> type,Object value) {
        return Proxy.newProxyInstance(GraphTest.class.getClassLoader(),new Class[]{type},(p,m,a)->switch(m.getName()){
            case "markInterested" -> null;
            case "addValueObserver" -> {Object callback=a[0];if(callback instanceof BooleanValueChangedCallback c)c.valueChanged((boolean)value);else if(callback instanceof IntegerValueChangedCallback c)c.valueChanged((int)value);else if(callback instanceof StringValueChangedCallback c)c.valueChanged((String)value);else if(callback instanceof ColorValueChangedCallback c)c.valueChanged(0.1f,0.2f,0.3f);else throw new AssertionError("Unexpected observer");yield null;}
            case "get" -> value;
            case "red" -> 0.1f;case "green" -> 0.2f;case "blue" -> 0.3f;case "alpha" -> 1.0f;
            case "toString" -> "observed mock";
            default -> null;
        });
    }
    @SuppressWarnings("unchecked") static <T> T proxyBank(Class<T> type,Object[] items) {
        return (T)Proxy.newProxyInstance(GraphTest.class.getClassLoader(),new Class[]{type},(p,m,a)->switch(m.getName()){
            case "exists" -> observedValue(BooleanValue.class,true);
            case "getSizeOfBank","getCapacityOfBank" -> items.length;
            case "getItemAt" -> items[(int)a[0]];
            default -> null;
        });
    }
    static Object proxyObject(Class<?> type) {
        return Proxy.newProxyInstance(GraphTest.class.getClassLoader(),new Class[]{type},(p,m,a)->m.getName().equals("exists")?observedValue(BooleanValue.class,true):null);
    }
    static void parameterValueRouting() {
        Graph graph=new Graph();double[] normalized={0.25},raw={42};List<DoubleValueChangedCallback> observers=new ArrayList<>();
        Object exists=observedValue(BooleanValue.class,true),display=observedValue(StringValue.class,"0.25");
        SettableRangedValue modern=(SettableRangedValue)Proxy.newProxyInstance(GraphTest.class.getClassLoader(),new Class[]{SettableRangedValue.class},(p,m,a)->switch(m.getName()){
            case "markInterested" -> null;case "addValueObserver" -> {observers.add((DoubleValueChangedCallback)a[0]);yield null;}
            case "get" -> normalized[0];case "getRaw" -> raw[0];case "displayedValue" -> display;
            case "setImmediately" -> {normalized[0]=(double)a[0];yield null;}case "setRaw" -> {raw[0]=(double)a[0];yield null;}
            default -> null;
        });
        Parameter parameter=(Parameter)Proxy.newProxyInstance(GraphTest.class.getClassLoader(),new Class[]{Parameter.class},(p,m,a)->switch(m.getName()){
            case "value" -> modern;case "exists" -> exists;
            default -> throw new AssertionError("Deprecated Parameter compatibility method called: "+m.getName());
        });
        graph.register("parameter",parameter,0);
        try{graph.read("parameter","normalized");throw new AssertionError("Unobserved parameter accepted");}catch(IllegalArgumentException expected){}
        for(var callback:observers)callback.valueChanged(normalized[0]);
        if(!graph.read("parameter","normalized").equals(0.25)||!graph.value("parameter","normalized").get("raw").equals(42.0))throw new AssertionError("Modern Parameter read failed");
        graph.set("parameter",new JsonPrimitive(0.5),"normalized");if(normalized[0]!=0.5)throw new AssertionError("Modern normalized setter failed");
        graph.set("parameter",new JsonPrimitive(17),"raw");if(!graph.read("parameter","raw").equals(17.0))throw new AssertionError("Modern raw setter failed");
        try{var getter=graph.resolveMethod("parameter","get",new com.google.gson.JsonArray(),"");if(!graph.invoke("parameter",getter,new com.google.gson.JsonArray()).equals(0.5))throw new AssertionError("Generic inherited getter used deprecated receiver");}catch(Exception error){throw new AssertionError(error);}
    }
    static void rangedGetterLaterTickReadback() {
        Graph graph=new Graph();double[] normalized={0.375},raw={37.5};String[] shown={"37.5 Hz"};
        List<DoubleValueChangedCallback> rangedObservers=new ArrayList<>();List<StringValueChangedCallback> displayObservers=new ArrayList<>();
        int[] normalizedReads={0},rawReads={0},displayReads={0},subscriptionReads={0};
        StringValue display=(StringValue)Proxy.newProxyInstance(GraphTest.class.getClassLoader(),new Class[]{StringValue.class},(p,m,a)->switch(m.getName()){
            case "markInterested" -> null;
            case "addValueObserver" -> {displayObservers.add((StringValueChangedCallback)a[0]);yield null;}
            case "get" -> {displayReads[0]++;yield shown[0];}
            case "toString" -> "ranged display fixture";
            default -> null;
        });
        SettableRangedValue ranged=(SettableRangedValue)Proxy.newProxyInstance(GraphTest.class.getClassLoader(),new Class[]{SettableRangedValue.class},(p,m,a)->switch(m.getName()){
            case "markInterested" -> null;
            case "addValueObserver" -> {rangedObservers.add((DoubleValueChangedCallback)a[0]);yield null;}
            case "isSubscribed" -> {subscriptionReads[0]++;yield true;}
            case "get" -> {normalizedReads[0]++;yield normalized[0];}
            case "getRaw" -> {rawReads[0]++;yield raw[0];}
            case "displayedValue" -> display;
            case "toString" -> "ranged getter fixture";
            default -> null;
        });
        graph.register("testRanged",ranged,0);
        if(!graph.interestedValues.contains(ranged)||!graph.interestedValues.contains(display)||rangedObservers.size()!=1||displayObservers.size()!=1)throw new AssertionError("Synthetic values were not registered and initialized through Graph");

        StringValue root=(StringValue)Proxy.newProxyInstance(GraphTest.class.getClassLoader(),new Class[]{StringValue.class},(p,m,a)->m.getName().equals("get")?"root-track-fixture":null);
        StringValue projectName=(StringValue)Proxy.newProxyInstance(GraphTest.class.getClassLoader(),new Class[]{StringValue.class},(p,m,a)->m.getName().equals("get")?"offline-project-fixture":null);
        graph.nodes.put(LaterReadback.ROOT,root);graph.revisions.put(LaterReadback.ROOT,1L);
        graph.nodes.put("application.projectName",projectName);graph.revisions.put("application.projectName",1L);

        Map<String,Long> revisionsBefore=new HashMap<>(graph.revisions);
        com.google.gson.JsonObject request=new com.google.gson.JsonObject();request.addProperty("path","testRanged");
        RangedGetterState.Operation operation=new RangedGetterState.Operation(graph,request,20);
        if(operation.initial.tick()!=20||operation.initial.valueRevision()!=0||operation.initial.displayRevision()!=0)throw new AssertionError("Initial getter sample or observer revisions were unexpected");
        if(operation.advance(20)||operation.advance(21))throw new AssertionError("The initial sample or one later tick incorrectly completed verification");
        if(operation.advance(21))throw new AssertionError("A duplicate controller tick was counted twice");
        if(!operation.advance(22))throw new AssertionError("Two matching getter samples on distinct later ticks were not accepted");

        Map<String,Object> result=operation.result();Object dataObject=result.get("data");
        if(!Boolean.TRUE.equals(result.get("success"))||!"PUBLIC_RANGED_GETTERS_VERIFIED".equals(result.get("state"))||!Boolean.FALSE.equals(result.get("initialSampleCountsAsLaterPass"))||!Boolean.FALSE.equals(result.get("observerRevisionCreated")))throw new AssertionError("Later-tick ranged getter result was not accurately scoped");
        if(!List.of(21L,22L).equals(result.get("sampleTicks"))||!Integer.valueOf(2).equals(result.get("getterPasses")))throw new AssertionError("Only two distinct later controller ticks should satisfy verification");
        if(!(dataObject instanceof Map<?,?> data)||!Double.valueOf(0.375).equals(data.get("normalized"))||!Double.valueOf(37.5).equals(data.get("raw"))||!"37.5 Hz".equals(data.get("display"))||!Boolean.TRUE.equals(data.get("subscribed"))||!Boolean.FALSE.equals(data.get("valueObserverReady"))||!Boolean.FALSE.equals(data.get("displayObserverReady")))throw new AssertionError("Actual normalized/raw/display getters or revision readiness were misreported");
        if(normalizedReads[0]!=3||rawReads[0]!=3||displayReads[0]!=3||subscriptionReads[0]!=6)throw new AssertionError("Expected one initial getter sample and two later getter samples");
        if(!graph.revisions.equals(revisionsBefore))throw new AssertionError("Getter sampling fabricated an observer revision");
    }
    static void directObserverOrder() {
        Graph graph=new Graph();boolean[] idsInterested={false};List<String[]> selections=new ArrayList<>();StringArrayValueChangedCallback[] idsObserver={null};DirectParameterDisplayedValueChangedCallback[] displayCallback={null};DirectParameterNameChangedCallback[] nameCallback={null};DirectParameterNormalizedValueChangedCallback[] valueCallback={null};List<String> events=new ArrayList<>();
        DirectParameterValueDisplayObserver display=(DirectParameterValueDisplayObserver)Proxy.newProxyInstance(GraphTest.class.getClassLoader(),new Class[]{DirectParameterValueDisplayObserver.class},(p,m,a)->{if(m.getName().equals("setObservedParameterIds"))selections.add(((String[])a[0]).clone());return null;});
        Device device=(Device)Proxy.newProxyInstance(GraphTest.class.getClassLoader(),new Class[]{Device.class},(p,m,a)->switch(m.getName()){
            case "addDirectParameterIdObserver" -> {idsInterested[0]=true;idsObserver[0]=(StringArrayValueChangedCallback)a[0];idsObserver[0].valueChanged(new String[]{"cutoff"});yield null;}
            case "addDirectParameterValueDisplayObserver" -> {if(!idsInterested[0])throw new AssertionError("Display observer before IDs");displayCallback[0]=(DirectParameterDisplayedValueChangedCallback)a[1];displayCallback[0].directParameterDisplayedValueChanged("cutoff","30 Hz");yield display;}
            case "addDirectParameterNameObserver" -> {if(!idsInterested[0])throw new AssertionError("Name observer before IDs");nameCallback[0]=(DirectParameterNameChangedCallback)a[1];nameCallback[0].directParameterNameChanged("cutoff","Cutoff");yield null;}
            case "addDirectParameterNormalizedValueObserver" -> {if(!idsInterested[0])throw new AssertionError("Value observer before IDs");valueCallback[0]=(DirectParameterNormalizedValueChangedCallback)a[0];valueCallback[0].directParameterNormalizedValueChanged("cutoff",0.25);yield null;}
            default -> null;
        });
        var values=Extension.observeParameters(graph,"device",device,(id,p,ids)->events.add(id+":"+String.join(",",ids)));var cutoff=values.get("cutoff");
        if(!cutoff.get("id").equals("cutoff")||!cutoff.get("name").equals("Cutoff")||!cutoff.get("display").equals("30 Hz")||!cutoff.get("normalized").equals(0.25))throw new AssertionError("Immediate observer lost parameter metadata");
        if(selections.size()!=1||!Arrays.equals(selections.get(0),new String[]{"cutoff"}))throw new AssertionError("Immediate IDs not forwarded after display registration");
        events.clear();idsObserver[0].valueChanged(new String[]{"resonance"});displayCallback[0].directParameterDisplayedValueChanged("cutoff","stale display");nameCallback[0].directParameterNameChanged("cutoff","Stale Cutoff");valueCallback[0].directParameterNormalizedValueChanged("cutoff",0.9);
        if(!values.keySet().equals(Set.of("resonance"))||!values.get("resonance").keySet().equals(Set.of("id"))||!events.isEmpty())throw new AssertionError("Late callback from a previous device parameter list was retained");
        displayCallback[0].directParameterDisplayedValueChanged("resonance","0.7");nameCallback[0].directParameterNameChanged("resonance","Resonance");valueCallback[0].directParameterNormalizedValueChanged("resonance",0.7);
        var resonance=values.get("resonance");if(!"Resonance".equals(resonance.get("name"))||!"0.7".equals(resonance.get("display"))||!Double.valueOf(0.7).equals(resonance.get("normalized"))||!events.equals(List.of("resonance:resonance")))throw new AssertionError("Current direct parameter callbacks were lost");
    }
    static void arrangerCursorGenericAccessBlocked() {
        Graph graph=new Graph();graph.nodes.put("arrangerClip",proxyObject(Clip.class));
        if(graph.require("arrangerClip")==null)throw new AssertionError("Typed arranger cursor handle must remain available for readback");
        try{graph.require("arrangerClip.getStep");throw new AssertionError("Arranger cursor descendants must not expose generic handles");}catch(IllegalArgumentException expected){if(!expected.getMessage().startsWith("TARGET_IDENTITY_UNAVAILABLE"))throw expected;}
        try{graph.set("arrangerClip",new JsonPrimitive(1),"normalized");throw new AssertionError("Arranger cursor write accepted");}catch(IllegalArgumentException expected){if(!expected.getMessage().startsWith("ARRANGER_CURSOR_READ_ONLY"))throw expected;}
        var args=new com.google.gson.JsonArray();args.add(0);args.add(0);args.add(60);
        try{graph.resolveMethod("arrangerClip","getStep",args,"");throw new AssertionError("Generic arranger method resolution accepted");}catch(IllegalArgumentException expected){if(!expected.getMessage().startsWith("ARRANGER_CURSOR_READ_ONLY"))throw expected;}
        try{graph.invokeRaw("arrangerClip",Clip.class.getMethod("getStep",int.class,int.class,int.class),args);throw new AssertionError("Direct generic arranger invocation accepted");}catch(IllegalArgumentException expected){if(!expected.getMessage().startsWith("ARRANGER_CURSOR_READ_ONLY"))throw expected;}catch(Exception error){throw new AssertionError(error);}
    }
    public static void main(String[] args) {
        parameterValueRouting();
        rangedGetterLaterTickReadback();
        directObserverOrder();
        arrangerCursorGenericAccessBlocked();
        try{if(!Graph.callable(ClipLauncherSlot.class.getMethod("createEmptyClip",int.class)))throw new AssertionError("Clip creation confused with init factory");if(!Graph.callable(Application.class.getMethod("createAudioTrack",int.class)))throw new AssertionError("Track creation confused with init factory");if(Graph.callable(Device.class.getMethod("createLayerBank",int.class)))throw new AssertionError("Runtime init factory permitted");}catch(NoSuchMethodException e){throw new AssertionError(e);}
        Graph graph=new Graph(); final boolean[] state={false}; final List<BooleanValueChangedCallback> callbacks=new ArrayList<>();
        SettableBooleanValue value=(SettableBooleanValue)Proxy.newProxyInstance(GraphTest.class.getClassLoader(),new Class[]{SettableBooleanValue.class},(proxy,method,input)->{
            return switch(method.getName()) {
                case "markInterested" -> null;
                case "addValueObserver" -> {callbacks.add((BooleanValueChangedCallback)input[0]);yield null;}
                case "get", "getAsBoolean" -> state[0];
                case "set" -> {state[0]=(boolean)input[0];yield null;}
                case "toString" -> "mock";
                default -> null;
            };
        });
        graph.register("test",value,0);
        int initialCallbacks=callbacks.size();graph.register("test",value,1);if(callbacks.size()!=initialCallbacks)throw new AssertionError("Depth promotion duplicated value observer");
        try{graph.read("test","normalized");throw new AssertionError("Unobserved default must not claim real state");}catch(IllegalArgumentException expected){}
        for(BooleanValueChangedCallback c:callbacks)c.valueChanged(false);
        if(!graph.read("test","normalized").equals(false))throw new AssertionError("Initial read");
        long revision=graph.revisions.get("test");
        graph.set("test",new JsonPrimitive(true),"normalized");
        if(graph.revisions.get("test")!=revision)throw new AssertionError("Setter must not fabricate observer revision");
        for(BooleanValueChangedCallback c:callbacks)c.valueChanged(true);
        if(graph.revisions.get("test")<=revision)throw new AssertionError("Observer must advance revision");
        if(!graph.read("test","normalized").equals(true))throw new AssertionError("Independent getter");
        var conditions=new com.google.gson.JsonArray();var condition=new com.google.gson.JsonObject();condition.addProperty("path","test");condition.addProperty("value",true);condition.addProperty("context",graph.context("test"));conditions.add(condition);
        Extension.checkPreconditions(graph,conditions);
        condition.addProperty("value",false);try{Extension.checkPreconditions(graph,conditions);throw new AssertionError("Changed precondition accepted");}catch(IllegalArgumentException expected){if(!expected.getMessage().equals("CONCURRENT_CHANGE"))throw expected;}
        condition.addProperty("value",true);condition.addProperty("context","stale");try{Extension.checkPreconditions(graph,conditions);throw new AssertionError("Stale precondition context accepted");}catch(IllegalArgumentException expected){if(!expected.getMessage().equals("STALE_TARGET"))throw expected;}
        condition.remove("context");condition.addProperty("path","missing");try{Extension.checkPreconditions(graph,conditions);throw new AssertionError("Missing precondition accepted");}catch(IllegalArgumentException expected){}
        var oversized=new com.google.gson.JsonArray();for(int i=0;i<33;i++)oversized.add(condition);try{Extension.checkPreconditions(graph,oversized);throw new AssertionError("Unbounded preconditions accepted");}catch(IllegalArgumentException expected){if(!expected.getMessage().equals("INVALID_PRECONDITIONS"))throw expected;}
        if(Graph.methods(value).stream().anyMatch(m->!m.getDeclaringClass().getName().startsWith(Graph.API)))throw new AssertionError("Public API boundary");
        try{graph.require("absent");throw new AssertionError("Missing target accepted");}catch(IllegalArgumentException expected){}
        try{graph.set("test",new JsonPrimitive(1),"normalized");throw new AssertionError("Invalid boolean accepted");}catch(IllegalArgumentException expected){}
        if(Extension.relatedVerification("application","undo",new com.google.gson.JsonArray(),"transport.isPlaying",new JsonPrimitive(false)))throw new AssertionError("Unrelated readback accepted");
        if(!Extension.relatedVerification("transport","play",new com.google.gson.JsonArray(),"transport.isPlaying",new JsonPrimitive(true)))throw new AssertionError("Transport relation missing");
        if(Extension.relatedVerification("transport","tapTempo",new com.google.gson.JsonArray(),"transport.isPlaying",new JsonPrimitive(false)))throw new AssertionError("Unrelated transport value accepted");
        var renameArgs=new com.google.gson.JsonArray();renameArgs.add("New Name");if(!Extension.relatedVerification("clip","setName",renameArgs,"clip.clipLauncherSlot.name",new JsonPrimitive("New Name")))throw new AssertionError("Pinned clip rename relation missing");
        if(Extension.relatedVerification("clip","setName",renameArgs,"cursorTrack.clips.0.name",new JsonPrimitive("New Name")))throw new AssertionError("Unrelated clip rename accepted");
        if(!Extension.relatedVerification("cursorTrack.clips.1","deleteObject",new com.google.gson.JsonArray(),"cursorTrack.clips.1.hasContent",new JsonPrimitive(false)))throw new AssertionError("Clip deletion relation missing");
        if(Extension.relatedVerification("scenes.1","deleteObject",new com.google.gson.JsonArray(),"scenes.1.hasContent",new JsonPrimitive(false)))throw new AssertionError("Scene deletion confused with slot-content deletion");
        Graph launcher=new Graph();launcher.register("scenes.itemCount",observedValue(IntegerValue.class,35),0);launcher.register("scenes.scrollPosition",observedValue(IntegerValue.class,32),0);
        Object[] sceneItems=new Object[3];for(int index=0;index<3;index++){String root="scenes."+index;sceneItems[index]=proxyObject(Scene.class);launcher.nodes.put(root,sceneItems[index]);launcher.register(root+".sceneIndex",observedValue(IntegerValue.class,32+index),0);launcher.register(root+".name",observedValue(StringValue.class,"Scene "+(32+index)),0);launcher.register(root+".color",observedValue(ColorValue.class,null),0);launcher.register(root+".clipCount",observedValue(IntegerValue.class,index),0);}launcher.nodes.put("scenes",proxyBank(SceneBank.class,sceneItems));
        var page=new com.google.gson.JsonObject();page.addProperty("kind","scenes");page.addProperty("offset",32);page.addProperty("limit",3);page.addProperty("expectedCount",35);
        var readPage=Extension.launcherItems(launcher,page);if(((List<?>)readPage.get("items")).size()!=3)throw new AssertionError("Partial bank tail lost");
        page.addProperty("expectedCount",34);try{Extension.launcherItems(launcher,page);throw new AssertionError("Changed scene count accepted");}catch(IllegalArgumentException expected){if(!expected.getMessage().equals("SNAPSHOT_INCOMPLETE"))throw expected;}
        page.addProperty("expectedCount",35);page.addProperty("limit",16);try{Extension.launcherItems(launcher,page);throw new AssertionError("Out-of-range bank page accepted");}catch(IllegalArgumentException expected){if(!expected.getMessage().equals("STALE_TARGET"))throw expected;}
        page.addProperty("limit",3);launcher.nodes.put("scenes.0.sceneIndex",observedValue(IntegerValue.class,31));try{Extension.launcherItems(launcher,page);throw new AssertionError("Wrong global scene accepted");}catch(IllegalArgumentException expected){if(!expected.getMessage().equals("STALE_TARGET"))throw expected;}
        Object[] cursorSlots={proxyObject(ClipLauncherSlot.class),proxyObject(ClipLauncherSlot.class)};launcher.nodes.put("cursorTrack",proxyObject(Track.class));launcher.nodes.put("cursorTrack.clipLauncherSlotBank",proxyBank(ClipLauncherSlotBank.class,cursorSlots));launcher.nodes.put("cursorTrack.clips.1",cursorSlots[1]);launcher.register("cursorTrack.clipLauncherSlotBank.itemCount",observedValue(IntegerValue.class,32),0);launcher.register("cursorTrack.clipLauncherSlotBank.scrollPosition",observedValue(IntegerValue.class,16),0);launcher.register("cursorTrack.channelId",observedValue(StringValue.class,"track-id"),0);
        page.addProperty("kind","clips");page.addProperty("offset",17);page.addProperty("limit",1);page.addProperty("expectedCount",32);page.addProperty("trackId","other-track");try{Extension.launcherItems(launcher,page);throw new AssertionError("Wrong track inventory accepted");}catch(IllegalArgumentException expected){if(!expected.getMessage().equals("STALE_TARGET"))throw expected;}
        Object[] trackSlots={proxyObject(ClipLauncherSlot.class),proxyObject(ClipLauncherSlot.class)};launcher.nodes.put("tracks.7",proxyObject(Track.class));launcher.nodes.put("tracks.7.clipLauncherSlotBank",proxyBank(ClipLauncherSlotBank.class,trackSlots));launcher.nodes.put("tracks.7.clips.1",trackSlots[1]);launcher.register("tracks.7.clipLauncherSlotBank.itemCount",observedValue(IntegerValue.class,32),0);launcher.register("tracks.7.clipLauncherSlotBank.scrollPosition",observedValue(IntegerValue.class,16),0);launcher.register("tracks.7.channelId",observedValue(StringValue.class,"other-track"),0);
        launcher.register("tracks.7.clips.1.sceneIndex",observedValue(IntegerValue.class,17),0);launcher.register("tracks.7.clips.1.name",observedValue(StringValue.class,"Owned clip"),0);launcher.register("tracks.7.clips.1.hasContent",observedValue(BooleanValue.class,false),0);
        for(String field:List.of("isSelected","isPlaying","isPlaybackQueued","isRecording","isRecordingQueued","isStopQueued"))launcher.register("tracks.7.clips.1."+field,observedValue(BooleanValue.class,false),0);
        page.addProperty("trackPath","tracks.7");if(((List<?>)Extension.launcherItems(launcher,page).get("items")).size()!=1)throw new AssertionError("Independent track bank failed");
        page.addProperty("trackId","foreign");try{Extension.launcherItems(launcher,page);throw new AssertionError("Wrong independent owner accepted");}catch(IllegalArgumentException expected){if(!expected.getMessage().equals("STALE_TARGET"))throw expected;}
        try{
            List<StringArrayValueChangedCallback> arrayCallbacks=new ArrayList<>();StringArrayValue array=(StringArrayValue)Proxy.newProxyInstance(GraphTest.class.getClassLoader(),new Class[]{StringArrayValue.class},(p,m,a)->switch(m.getName()){case "markInterested"->null;case "addValueObserver"->{arrayCallbacks.add((StringArrayValueChangedCallback)a[0]);yield null;}case "get"->new String[]{"Kick","Bass"};default->null;});
            graph.register("array",array,0);var getter=Graph.methods(array).stream().filter(m->m.getName().equals("get")&&m.getParameterCount()==0).findFirst().orElseThrow();
            try{graph.invoke("array",getter,new com.google.gson.JsonArray());throw new AssertionError("Query bypassed observation readiness");}catch(IllegalArgumentException expected){}
            for(var callback:arrayCallbacks)callback.valueChanged(new String[]{"Kick","Bass"});Object read=graph.invoke("array",getter,new com.google.gson.JsonArray());if(!read.equals(List.of("Kick","Bass")))throw new AssertionError("String arrays replaced by opaque handles");
            if(!Graph.queryMethod(Transport.class.getMethod("tempo")))throw new AssertionError("Value accessor classified as mutation");
        }catch(Exception error){throw new AssertionError(error);}
        TraversalTest.run();
        ChannelMeterBindingTest.run();
        TrackScopesTest.run();
        TrackBankMutedBySoloTest.run();
        SelectionScopesTest.run();
        LauncherScopesTest.run();
        SceneScopesTest.run();
        SceneStructureScopesTest.run();
        SceneSelectionsTest.run(); ScenePlaybackScopesTest.run(); SceneStopScopesTest.run();
        NoteBindingTest.run();SelectionNoteBindingTest.run();SelectionInspectReceiptTest.run();ArrangerNoteReadbackTest.run();
        System.out.println("GraphTest PASS: ranged getter later-tick readback, observer revision, independent read, API boundary, missing target, boolean validation, exact preconditions/context/bounds, traversal bank/owner guards");
    }
}
