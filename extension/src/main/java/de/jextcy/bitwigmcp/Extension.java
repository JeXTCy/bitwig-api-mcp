package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.ControllerExtension;
import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.lang.reflect.Method;
import java.util.*;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.*;

public final class Extension extends ControllerExtension {
    final ControllerHost controllerHost; final Graph graph=new Graph(); final Network network=new Network();
    final Map<Integer,Map<String,Map<String,Object>>> direct=new HashMap<>();
    final Map<String,Map<String,Map<String,Object>>> boundDirect=new HashMap<>();
    final Map<String,Map<String,Object>> meters=new LinkedHashMap<>();
    final SelectionScopes selections=new SelectionScopes();
    ActionSelectionScope actionSelections;
    final SceneSelections sceneSelections=new SceneSelections();
    final NativeEvents nativeEvents=new NativeEvents(graph);
    final MidiBindings midi=new MidiBindings();
    TrackBank tracks; CursorTrack cursor; DeviceBank devices; PinnableCursorClip clip; Clip launcherSelection;
    Application application; Transport transport; boolean running; Pending pending;
    String buildId="UNKNOWN";
    final String extensionInstanceId=UUID.randomUUID().toString();
    Object eventConnection;
    JsonObject dispatchedRequest; Object dispatchedConnection;
    long lastState=0,lastEvents=0,lastSelectionEvents=0,pumpTick=0; String lastStateJson="";
    static final int TRACK_WINDOW=16, DEVICE_WINDOW=16, SCENE_WINDOW=16, NOTE_WINDOW=128, USER_CONTROL_COUNT=16;
    record Pending(String id, long deadline, BooleanSupplier check, Supplier<Object> response, CommandEvidence.Frame evidence, Object connection) {}
    protected Extension(Definition definition,ControllerHost host) {super(definition,host);controllerHost=host;}

    @Override public void init() {
        ControllerHost host=controllerHost;graph.browserCommitOrigin=null;
        try(var input=Extension.class.getResourceAsStream("/build-info.json")){if(input!=null)buildId=JsonParser.parseReader(new java.io.InputStreamReader(input,java.nio.charset.StandardCharsets.UTF_8)).getAsJsonObject().get("buildId").getAsString();}catch(Exception ignored){}
        application=host.createApplication(); transport=host.createTransport();
        tracks=host.getProject().getRootTrackGroup().createTrackBank(TRACK_WINDOW,8,SCENE_WINDOW,true);
        tracks.setContentFilter(TrackBankContentFilter.ALL_CHANNELS);
        cursor=host.createCursorTrack("jextcy-mcp-target","MCP Target",8,SCENE_WINDOW,false);
        int trackSize=TrackBankGuards.size(tracks);graph.channelsWithSends.add(cursor);for(int i=0;i<trackSize;i++)graph.channelsWithSends.add(tracks.getItemAt(i));
        devices=cursor.createDeviceBank(DEVICE_WINDOW);
        CursorTrack noteOwner=host.createCursorTrack("jextcy-mcp-note-owner-v1","MCP Note Owner",0,SCENE_WINDOW,false);
        clip=noteOwner.createLauncherCursorClip("jextcy-mcp-note-clip-v1","MCP Note Clip",NOTE_WINDOW,128); clip.setStepSize(0.25);
        graph.register("application",application,3); graph.register("transport",transport,3);
        // API 25 still exposes this value only through a deprecated getter, without a replacement.
        // Bind it explicitly for the automation guard; failure keeps natural writes blocked.
        try { graph.register("transport.isClipLauncherAutomationWriteEnabled",transport.isClipLauncherAutomationWriteEnabled(),0); }
        catch(Exception error) { graph.initializationWarnings.add("LAUNCHER_AUTOMATION_GUARD_UNAVAILABLE"); }
        graph.register("project",host.getProject(),3); graph.register("arranger",host.createArranger(),3);
        graph.register("mixer",host.createMixer(),3); graph.register("detailEditor",host.createDetailEditor(),2);
        graph.register("groove",host.createGroove(),3); graph.register("popupBrowser",host.createPopupBrowser(),4);
        PopupBrowser popup=(PopupBrowser)graph.nodes.get("popupBrowser");
        BrowserResultsItemBank results=popup.resultsColumn().createItemBank(32);graph.register("browserResults",results,3);
        InitRegistration.bank(graph,"browserResults",results,32,3,BrowserResultsItem.class);
        Map<String,BrowserFilterColumn> columns=Map.of("category",popup.categoryColumn(),"creator",popup.creatorColumn(),"tag",popup.tagColumn(),"deviceType",popup.deviceTypeColumn(),"fileType",popup.fileTypeColumn(),"location",popup.locationColumn(),"device",popup.deviceColumn(),"smartCollection",popup.smartCollectionColumn());
        for(var entry:columns.entrySet()){BrowserFilterItemBank bank=entry.getValue().createItemBank(16);String key="browserFilters."+entry.getKey();graph.register(key,bank,3);InitRegistration.bank(graph,key,bank,16,3,BrowserFilterItem.class);}
        graph.register("hardwareSurface",host.createHardwareSurface(),2); graph.register("userControls",host.createUserControls(USER_CONTROL_COUNT),2);
        midi.install(graph,host);
        InitRegistration.controls(graph,"userControls",(UserControlBank)graph.nodes.get("userControls"),USER_CONTROL_COUNT,3);
        graph.register("master",host.createMasterTrack(SCENE_WINDOW),2);
        graph.register("tracks",tracks,1); graph.register("scenes",tracks.sceneBank(),2);
        graph.register("cursorTrack",cursor,2); graph.register("devices",devices,2);
        graph.register("clip",clip,3); graph.register("clip.track",clip.getTrack(),2);
        NoteOwnerScope.install(graph,noteOwner,cursor,clip);
        graph.noteGrids.attach(clip,NOTE_WINDOW,128,0.25);
        clip.addNoteStepObserver(step -> graph.bump("clip.notes"));
        Clip arrangerClip=host.createArrangerCursorClip(NOTE_WINDOW,128);
        graph.register("arrangerClip",arrangerClip,3);
        graph.noteGrids.attach(arrangerClip,NOTE_WINDOW,128,null);
        // A separate public selection cursor supplies an explicit Clip reference after slot navigation.
        launcherSelection=host.createLauncherCursorClip(NOTE_WINDOW,128);launcherSelection.setStepSize(0.25);
        graph.register("launcherSelection",launcherSelection,0);
        graph.noteGrids.attach(launcherSelection,NOTE_WINDOW,128,0.25);
        graph.register("launcherSelection.exists",launcherSelection.exists(),0);
        graph.register("launcherSelection.track",launcherSelection.getTrack(),0);
        graph.register("launcherSelection.track.channelId",launcherSelection.getTrack().channelId(),0);
        graph.register("launcherSelection.slot",launcherSelection.clipLauncherSlot(),0);
        graph.register("launcherSelection.slot.exists",launcherSelection.clipLauncherSlot().exists(),0);
        graph.register("launcherSelection.slot.sceneIndex",launcherSelection.clipLauncherSlot().sceneIndex(),0);
        graph.register("launcherSelection.slot.name",launcherSelection.clipLauncherSlot().name(),0);
        graph.register("launcherSelection.slot.hasContent",launcherSelection.clipLauncherSlot().hasContent(),0);
        SelectionNoteBinding.installInspectAliases(graph,launcherSelection);
        ClipPlayRangeBindings.install(graph,launcherSelection);
        launcherSelection.addNoteStepObserver(step->graph.bump("launcherSelection.notes"));
        for(int i=0;i<trackSize;i++) registerChannel("tracks."+i,(Track)tracks.getItemAt(i));
        BankRegistration.aliases(graph,"scenes",(SceneBank)graph.nodes.get("scenes"),SCENE_WINDOW,3,Scene.class);
        LauncherActivity.install(graph,tracks);
        ClipPlaybackSettings.install(graph,"track",clip);
        ClipPlaybackSettings.install(graph,"selection",launcherSelection);
        ClipPlayhead.install(graph,"track");ClipPlayhead.install(graph,"selection");
        ClipContentDuplicate.install(graph,"track");ClipContentDuplicate.install(graph,"selection");
        registerDeviceWindow(devices);
        registerChannel("cursorTrack",cursor); registerChannel("master",(Channel)graph.nodes.get("master"));
        // Nested cursor banks keep initialization bounded; caller navigates the cursor and pages.
        PinnableCursorDevice device=cursor.createCursorDevice("jextcy-mcp-device-v2","MCP Device",8,CursorDeviceFollowMode.FIRST_DEVICE);
        graph.channelsWithSends.add(device.channel());
        graph.register("cursorDevice",device,3);
        LegacyModulationScopes.register(graph,device);
        graph.presets.install(graph,device);
        PinnableCursorDevice probe=cursor.createCursorDevice("jextcy-mcp-device-probe-v2","MCP Device Probe",8,CursorDeviceFollowMode.FIRST_DEVICE);
        graph.channelsWithSends.add(probe.channel());graph.register("deviceProbe",probe,2);
        registerLayerPadWindows(device);
        graph.drumPadObservations.install(graph);
        graph.register("deviceSlot",device.getCursorSlot(),3);
        graph.register("deviceSlot.devices",device.getCursorSlot().createDeviceBank(16),2);
        MoveScopes.register(graph,host);
        LauncherScopes.register(graph,host);
        SceneStructureScopes.register(graph,host);
        sceneSelections.register(graph);
        TrackScopes.register(graph,host,cursor);
        selections.register(graph,host,tracks,(Channel)graph.nodes.get("master"));
        TrackBank actionSelectionBank=host.getProject().getRootTrackGroup().createTrackBank(ActionSelectionScope.CAPACITY,0,0,true);
        actionSelectionBank.setContentFilter(TrackBankContentFilter.ALL_CHANNELS);
        actionSelections=new ActionSelectionScope(actionSelectionBank);
        host.getProject().getRootTrackGroup().channelId().addValueObserver((com.bitwig.extension.callback.StringValueChangedCallback)id->actionSelections.rootChanged((String)id));
        nativeEvents.installSelected(host);
        InitBindings.load(graph,host);
        CueStructure.install(graph);
        CueLaunch.install(graph);
        TransportRestart.install(graph);
        TransportContinue.install(graph);
        WorkspaceUi.install(graph);
        LauncherDefaults.install(graph);
        MasterRecording.install(graph,host);
        TrackBankWindow.install(graph);
        MasterWindow.install(graph);
        DeviceBankWindow.install(graph);
        TimeSignatureState.install(graph);
        ArrangerLoopState.install(graph);
        TransportPreferences.install(graph);
        PerformanceMixState.install(graph);
        TrackMonitoringState.install(graph);
        PunchRecordingRegion.install(graph);
        LauncherWindow.install(graph);
        LauncherClipBrowser.install(graph);
        for(var entry:new ArrayList<>(graph.nodes.entrySet()))if(entry.getValue() instanceof Device target&&!boundDirect.containsKey(entry.getKey()))attachParameters(entry.getKey(),target);
        for(var entry:new ArrayList<>(graph.nodes.entrySet()))if(entry.getValue() instanceof Device target&&target!=device)graph.register("cursorDevice.equals."+entry.getKey(),device.createEqualsValue(target),0);
        for(var entry:new ArrayList<>(graph.nodes.entrySet()))if(entry.getValue() instanceof Device target&&target!=probe)graph.register("deviceProbe.equals."+entry.getKey(),probe.createEqualsValue(target),0);
        ExtendedCommitChain.install(graph,cursor,probe);
        TrackChainBrowserState.install(graph);
        DeviceContainerNavigation.install(graph,device,probe);
        ChainSelectorControl.install(graph);
        SiblingCommitChain.install(graph,probe);
        host.println("Bitwig API MCP: initialization handles="+graph.nodes.size()+", warnings="+graph.initializationWarnings.size()+", handleLimit="+graph.initializationWarnings.contains("HANDLE_LIMIT_EXCEEDED"));
        try {network.start(8876);running=true;host.scheduleTask(this::pump,50);host.println("Bitwig API MCP: loopback bridge 8876 ready");}
        catch(Exception e) {host.errorln("Bitwig API MCP: bridge bind failed; check port 8876");}
    }
    void registerDeviceWindow(DeviceBank bank){
        List<Device> items=InitRegistration.window(graph,"devices",bank,DEVICE_WINDOW,Device.class);
        for(int i=0;i<items.size();i++){Device d=items.get(i);String path="devices."+i;graph.register(path,d,3);direct.put(i,attachParameters(path,d));CursorRemoteControlsPage remote=d.createCursorRemoteControlsPage(8);graph.register(path+".remote",remote,2);InitRegistration.parameters(graph,path+".remote",remote,8,2);}
    }
    void registerLayerPadWindows(PinnableCursorDevice device){
        DeviceLayerBank layers=device.createLayerBank(8);DrumPadBank pads=device.createDrumPadBank(16);graph.register("layers",layers,3);graph.register("drumPads",pads,3);
        List<DeviceLayer> layerItems=InitRegistration.window(graph,"layers",layers,8,DeviceLayer.class);for(int i=0;i<layerItems.size();i++){DeviceLayer layer=layerItems.get(i);registerChannel("layers."+i,layer);graph.register("layers."+i+".devices",layer.createDeviceBank(8),2);}
        List<DrumPad> padItems=InitRegistration.window(graph,"drumPads",pads,16,DrumPad.class);for(int i=0;i<padItems.size();i++){DrumPad pad=padItems.get(i);registerChannel("drumPads."+i,pad);graph.register("drumPads."+i+".devices",pad.createDeviceBank(8),2);}
    }
    void registerChannel(String path,Channel channel) {
        graph.register(path,channel,2);
        Map<String,Object> meter=new LinkedHashMap<>();meters.put(path,meter);
        ChannelMeterBinding.install(graph,path,channel,meter);
        if(graph.channelsWithSends.contains(channel))for(int i=0;i<channel.sendBank().getSizeOfBank();i++) graph.register(path+".sends."+i,channel.sendBank().getItemAt(i),2);
        if(channel instanceof Track t) BankRegistration.aliases(graph,path+".clips",t.clipLauncherSlotBank(),SCENE_WINDOW,2,ClipLauncherSlot.class);
    }
    Map<String,Map<String,Object>> attachParameters(String path,Device device){Map<String,Map<String,Object>> parameters=observeParameters(graph,path,device,(id,p,ids)->nativeEvents.direct(path,id,p,ids));boundDirect.put(path,parameters);return parameters;}
    static Map<String,Map<String,Object>> observeParameters(Graph graph,String path,Device device){return observeParameters(graph,path,device,(id,p,ids)->{});}
    interface DirectEventCallback {void observed(String id,Map<String,Object> parameter,Collection<String> ids);}
    static Map<String,Map<String,Object>> observeParameters(Graph graph,String path,Device device,DirectEventCallback callback){
        Map<String,Map<String,Object>> parameters=new LinkedHashMap<>();Object parameterLock=new Object();
        DirectParameterValueDisplayObserver[] display={null};AtomicReference<List<String>> seenIds=new AtomicReference<>(List.of());AtomicReference<Set<String>> activeIds=new AtomicReference<>(Set.of());
        device.addDirectParameterIdObserver(array->{
            String[] ids=((String[])array).clone();List<String> current=List.copyOf(Arrays.asList(ids));
            synchronized(parameterLock){seenIds.set(current);activeIds.set(Set.copyOf(current));parameters.clear();for(String id:current)parameters.put(id,new LinkedHashMap<>(Map.of("id",id)));}
            if(display[0]!=null)display[0].setObservedParameterIds(ids);graph.bump(path+".parameters");
        });
        display[0]=device.addDirectParameterValueDisplayObserver(128,(id,text)->{synchronized(parameterLock){if(!activeIds.get().contains(id))return;Map<String,Object> p=parameters.computeIfAbsent(id,k->new LinkedHashMap<>(Map.of("id",id)));p.put("display",text);p.put("displayRevision",number(p,"displayRevision")+1);}});
        List<String> initialIds=seenIds.get();if(!initialIds.isEmpty())display[0].setObservedParameterIds(initialIds.toArray(String[]::new));
        device.addDirectParameterNameObserver(128,(id,name)->{synchronized(parameterLock){if(!activeIds.get().contains(id))return;parameters.computeIfAbsent(id,k->new LinkedHashMap<>(Map.of("id",id))).put("name",name);}});
        device.addDirectParameterNormalizedValueObserver((id,value)->{synchronized(parameterLock){if(!activeIds.get().contains(id))return;Map<String,Object> p=parameters.computeIfAbsent(id,k->new LinkedHashMap<>(Map.of("id",id)));p.put("normalized",value);p.put("revision",number(p,"revision")+1);p.put("observedAt",System.currentTimeMillis());callback.observed(id,p,seenIds.get());}});
        return parameters;
    }
    static long number(Map<String,Object> map,String key) {Object n=map.get(key);return n instanceof Number v?v.longValue():0L;}
    static Map<String,Object> error(String code,String message) {return Map.of("success",false,"verified",false,"state","FAILED","error",Map.of("code",code,"message",message,"solution","Inspect current handles and Bitwig state; do not assume a change succeeded."));}
    static String str(JsonObject r,String key,String defaultValue) {return r.has(key)&&!r.get(key).isJsonNull()?r.get(key).getAsString():defaultValue;}
    static boolean flag(JsonObject r,String key) {return r.has(key)&&r.get(key).getAsBoolean();}
    static Object sequence(Object value){if(value!=null&&value.getClass().isArray()){List<Object> list=new ArrayList<>();for(int i=0;i<java.lang.reflect.Array.getLength(value);i++)list.add(java.lang.reflect.Array.get(value,i));return list;}return value;}
    static boolean equal(Object a,Object b,double tolerance) {a=sequence(a);b=sequence(b);if(a instanceof Number x&&b instanceof Number y)return Double.isFinite(x.doubleValue())&&Double.isFinite(y.doubleValue())&&Math.abs(x.doubleValue()-y.doubleValue())<=tolerance;if(a instanceof List<?> x&&b instanceof List<?> y){if(x.size()!=y.size())return false;for(int i=0;i<x.size();i++)if(!equal(x.get(i),y.get(i),tolerance))return false;return true;}return Objects.deepEquals(a,b);}
    static Object plain(JsonElement e) {return new Gson().fromJson(e,Object.class);}
    static double tolerance(JsonObject r) {double t=r.has("tolerance")?r.get("tolerance").getAsDouble():1e-6;if(!Double.isFinite(t)||t<0||t>0.01)throw new IllegalArgumentException("INVALID_TOLERANCE");return t;}
    Map<String,Object> success(Object data) {return readOnlySuccess(data);}
    /** Pure observed-state read: the durable admission ledger needs an explicit executed=false (native 2026-12-20, Seq. 1324). */
    Map<String,Object> readOnlySuccess(Object data) {return Map.of("success",true,"verified",true,"executed",false,"executionUnknown",false,"executionScope","observed_state_read_only","state","TARGET_STATE_READ","data",data);}

    void respond(String id,Object result) {respond(id,result,graph.evidence);}
    void respond(String id,Object result,CommandEvidence.Frame frame) {network.emitResponse(id,CommandEvidence.withReceipt(frame,result));}
    void emitNativeEvent(Map<String,Object> event,boolean critical) {
        if(!NativeEventEnvelope.validIdentity(extensionInstanceId,buildId))return;
        network.emit(NativeEventEnvelope.wrap(event,extensionInstanceId,buildId),critical);
    }
    void pump() {
        if(!running)return; long now=System.currentTimeMillis();pumpTick++;
        try {
            // A reconnect may occur entirely between two controller ticks.
            // Old check callbacks can contain later stages of a write sequence.
            // Never continue them on a new connection or manufacture a receipt.
            if(pending!=null&&(network.client==null||pending.connection!=network.client))pending=null;
            if(network.client!=eventConnection){eventConnection=network.client;nativeEvents.reset();if(eventConnection!=null){nativeEvents.reseed();graph.changed.addAll(nativeEvents.valueBindings());selections.changed.addAll(selections.observations.keySet());}}
            if(pending!=null){Pending p=pending;Object receipt=CommandEvidence.pending(p.check,p.response,p.deadline,now,p.evidence);if(receipt!=null){pending=null;respond(p.id,receipt,p.evidence);}}
            // Leave an undispatched request queued during known event loss. Existing
            // maintenance below announces/reseeds the gap; pending checks still run
            // before maintenance and retain their original fail-closed behavior.
            if(pending==null&&!graph.eventObservationGap) {JsonObject request=network.commands.poll();if(request!=null) execute(request);}
            if(graph.eventObservationGap){graph.eventObservationGap=false;nativeEvents.reset();nativeEvents.reseed();graph.changed.clear();graph.changed.addAll(nativeEvents.valueBindings());selections.changed.addAll(selections.observations.keySet());}
            // Detect stale queued callbacks before announcing the gap. New value
            // and selection baselines must follow it, rather than be erased by it.
            List<Map<String,Object>> directEvents=List.of();
            try {directEvents=nativeEvents.drain(32);Map<String,Object> gap=nativeEvents.gapMessage();if(gap!=null){
                // Every announced gap invalidates semantic value/selection baselines,
                // including gaps originating in direct-parameter callbacks. Values
                // that remain unchanged will not get another observer callback.
                graph.changed.addAll(nativeEvents.valueBindings());
                selections.changed.addAll(selections.observations.keySet());
                emitNativeEvent(gap,true);
            }}catch(IllegalArgumentException ignored){}
            if(now-lastEvents>=100){int emitted=0;for(Iterator<String> it=graph.changed.iterator();it.hasNext()&&emitted<32;){String path=it.next();it.remove();try{String event=path.startsWith("transport.")?"transport.value_changed":path.startsWith("tracks.")?"track.value_changed":path.startsWith("devices.")?"device.value_changed":path.startsWith("popupBrowser.")?"browser.value_changed":"state.value_changed";emitNativeEvent(Map.of("event",event,"data",ScopedEvents.value(graph,path)),true);emitted++;}catch(Exception ignored){}}lastEvents=now;}
            if(now-lastSelectionEvents>=100){List<Object> updates=selections.events(graph);if(!updates.isEmpty())emitNativeEvent(Map.of("event","track.selection_changed","data",nativeEvents.selection(updates)),true);lastSelectionEvents=now;}
            try {
                for(Map<String,Object> event:directEvents)emitNativeEvent(event,true);
                if(now-lastEvents<50)emitNativeEvent(Map.of("event","device.selection_changed","data",nativeEvents.selectedDevice()),true);
            }catch(IllegalArgumentException ignored){}
            if(now-lastState>=1000) {
                Map<String,Object> state=new LinkedHashMap<>();state.put("apiVersion",getHost().getHostApiVersion());state.put("requiredApiVersion",25);state.put("extensionVersion","0.1.0");state.put("trackCount",tracks.itemCount().get());state.put("trackWindow",TRACK_WINDOW);state.put("deviceWindow",DEVICE_WINDOW);state.put("projectName",application.projectName().get());state.put("playing",transport.isPlaying().get());state.put("pendingCommands",network.commands.size()+(pending!=null?1:0));state.put("handles",graph.nodes.size());state.put("bitwigVersion",getHost().getHostVersion());state.put("observedAt",now);
                state.put("observationQueue",graph.observationQueueStatus());
                state.put("clipPlaybackGuardVersion",ClipPlayRangeBindings.VERSION);
                state.put("launcherFileImportVersion",LauncherFileImport.VERSION);
                state.put("directParameterIncrementVersion",1);
                state.put("sendControlsVersion",SendControlsState.VERSION);
                state.put("editorSelectionGuardVersion",ActionSelectionScope.VERSION);
                state.put("editorSelectionGuardCapacity",ActionSelectionScope.CAPACITY);
                state.put("initialWindows",graph.initDimensions);state.put("extensionInstanceId",extensionInstanceId);state.put("buildId",buildId);try{state.put("selectedTrackId",selections.primary(graph));}catch(IllegalArgumentException ignored){state.put("selectedTrackId",null);}emitNativeEvent(Map.of("event","state","data",state),false);lastState=now;
            }
        } catch(Exception e) {if(pending!=null){respond(pending.id,CommandEvidence.failedRead(pending.evidence,e),pending.evidence);pending=null;}}
        controllerHost.scheduleTask(this::pump,50);
    }
    Object requestConnection(JsonObject request){return request==dispatchedRequest?dispatchedConnection:network.client;}
    void waitFor(JsonObject request,BooleanSupplier condition,Supplier<Object> response) {pending=new Pending(request.get("id").getAsString(),Math.min(request.get("deadline").getAsLong(),System.currentTimeMillis()+4000),condition,response,graph.evidence,requestConnection(request));}
    void selectTrack(JsonObject request){
        String path=str(request,"path",""),mode=str(request,"selectionMode","editor"),id=str(request,"trackId","");
        if(!flag(request,"confirm"))throw new IllegalArgumentException("CONFIRM_REQUIRED");
        if(!Set.of("editor","mixer").contains(mode)||!path.matches("(?:tracks\\.\\d+|master)")||!request.has("preconditions")||id.isBlank())throw new IllegalArgumentException("INVALID_TARGET");
        checkPreconditions(graph,request.getAsJsonArray("preconditions"));
        Channel channel=(Channel)graph.require(path);Map<String,Object> before=selections.read(graph,path);
        if(!id.equals(before.get("id")))throw new IllegalArgumentException("STALE_TARGET");
        long revision=((Number)before.get(mode+"Revision")).longValue();
        boolean unchanged=Boolean.TRUE.equals(before.get(mode+"Selected"))&&(!mode.equals("editor")||id.equals(selections.primary(graph)));
        if(flag(request,"dryRun")){respond(str(request,"id",""),Map.of("success",true,"verified",false,"executed",false,"state","DRY_RUN","before",before,"trackId",id,"selectionMode",mode));return;}
        if(!unchanged){Map<String,Object> dispatched=SelectionScopes.dispatch(channel,mode);if(!Boolean.TRUE.equals(dispatched.get("executed"))){respond(str(request,"id",""),dispatched);return;}}
        waitFor(request,()->Boolean.TRUE.equals(selections.targetState(graph,request,revision,unchanged).get("verified")),()->{Map<String,Object> result=selections.targetState(graph,request,revision,unchanged);result.put("executed",!unchanged);result.put("before",before);return result;});
    }
    void selectScene(JsonObject r){
        Map<String,Object> before=sceneSelections.guard(graph,r);long revision=((Number)before.get("revision")).longValue();boolean unchanged=Boolean.TRUE.equals(before.get("selected"));
        if(flag(r,"dryRun")){respond(str(r,"id",""),Map.of("success",true,"verified",false,"executed",false,"state","DRY_RUN","before",before));return;}
        if(!unchanged){Map<String,Object> receipt=SceneSelections.dispatch((Scene)graph.require("sceneSource.scene"));if(!Boolean.TRUE.equals(receipt.get("executed"))){respond(str(r,"id",""),receipt);return;}}
        JsonObject verification=r.deepCopy();verification.addProperty("observationPath",before.get("scopePath").toString());
        waitFor(r,()->Boolean.TRUE.equals(sceneSelections.targetState(graph,verification,revision,unchanged).get("verified")),()->{Map<String,Object> out=new LinkedHashMap<>(sceneSelections.targetState(graph,verification,revision,unchanged));out.put("executed",!unchanged);out.put("before",before);return out;});
    }
    void execute(JsonObject r) {
        dispatchedRequest=r;dispatchedConnection=network.client;
        String id=str(r,"id","");graph.evidence=CommandEvidence.start(r);
        try {
            if(!r.has("deadline")||r.get("deadline").getAsLong()<System.currentTimeMillis()) {respond(id,graph.evidence!=null?graph.evidence.failure("TIMEOUT","ExpiredBeforeRequestedApiCall"):error("TIMEOUT","Expired command not executed"));return;}
            String op=str(r,"op",""),path=str(r,"path",""),mode=str(r,"mode","normalized");
            if(!op.equals("bindNoteCursor")&&!Set.of("capabilities","handles","inspect").contains(op)&&!(op.equals("browserControl")&&r.has("includeWildcard"))&&!op.equals("browserFilters")&&!op.equals("launcherClipBrowser")&&!op.equals("trackChainBrowser")&&!op.equals("trackChainBrowserState")&&!op.equals("browserDeviceCommit")&&!op.equals("browserResults")&&!op.equals("deviceContainerNavigation")&&!op.equals("deviceContainerWindow")&&!op.equals("deviceSiblingChain")&&!op.equals("launcherActivity")&&!op.equals("masterRecording")&&!op.equals("launcherDefaults")&&!op.equals("workspaceUi")&&!op.equals("cueStructure")&&!op.equals("cueLaunch")&&!op.equals("transportRestart")&&!op.equals("transportContinue")&&!op.equals("chainSelector")&&!op.equals("sceneCapture")&&!op.equals("clipPlaybackSettings")&&!op.equals("noteSelection")&&!op.equals("clipPlayhead")&&!op.equals("clipContentDuplicate")&&!op.equals("cursorDeviceControls")&&!op.equals("drumPadControl")&&!op.equals("drumPadMix")&&!op.equals("grooveProfile")&&!op.equals("projectMix")&&!op.equals("transportNavigation")&&!(op.equals("midi")&&MidiNoteLifecycle.ACTIONS.contains(str(r,"action","")))&&ApiFailurePolicy.publicCall(()->application.projectName().get()).isEmpty())throw new IllegalArgumentException("PROJECT_NOT_READY");
            switch(op) {
                case "read" -> {Map<String,Object> result;if(r.has("scopeProbe")){if(!r.get("scopeProbe").isJsonPrimitive()||!r.getAsJsonPrimitive("scopeProbe").isBoolean()||!r.get("scopeProbe").getAsBoolean())throw new IllegalArgumentException("INVALID_SCOPE_PROBE");result=graph.scopeProbeValue(path,mode);}else result=graph.value(path,mode);result.put("success",true);result.put("verified",true);result.put("executed",graph.evidence.executed());result.put("executionUnknown",false);result.put("executionScope","requested_public_getter_only");result.put("enteredApiCalls",graph.evidence.entered);result.put("returnedApiCalls",graph.evidence.returned);respond(id,result);}
                case "inspect" -> respond(id,path.equals("application")?graph.inspectApplicationReceipt():graph.inspectReceipt(path));
                case "handles" -> respond(id,success(graph.nodes.keySet().stream().filter(p->p.startsWith(path)).toList()));
                case "snapshot" -> respond(id,success(graph.snapshot(path)));
                case "sessionSnapshot" -> {SessionSnapshotRanged.Operation operation=new SessionSnapshotRanged.Operation(graph,r,pumpTick);if(operation.pending())waitFor(r,()->operation.advance(pumpTick),operation::result);else respond(id,operation.result());}
                case "capabilities" -> respond(id,RuntimeCapabilities.receipt(graph,r));
                case "midi" -> respond(id,midi.handle(graph,r,extensionInstanceId,controllerHost));
                case "set" -> set(r,path,mode);
                case "clipPlayRangeBinding" -> {checkExtensionInstance(r);respond(id,ClipPlayRangeBindings.binding(graph,r,clip,launcherSelection));}
                case "invoke" -> invoke(r,path);
                case "query" -> respond(id,QueryResults.receipt(graph,r));
                case "rangedValue" -> {RangedGetterState.Operation operation=new RangedGetterState.Operation(graph,r,pumpTick);waitFor(r,()->operation.advance(pumpTick),operation::result);}
                case "parameterModulationSamples" -> {ParameterModulationSamples.Operation operation=new ParameterModulationSamples.Operation(graph,r,pumpTick);waitFor(r,()->operation.advance(pumpTick),operation::result);}
                case "sendValue" -> {SendValueState.Operation operation=new SendValueState.Operation(graph,r,pumpTick,extensionInstanceId);if(flag(r,"dryRun"))respond(id,operation.result());else waitFor(r,()->operation.advance(pumpTick),operation::result);}
                case "launcherItems", "launcherPlaybackItems", "launcherWindow" -> {LauncherWindow.Operation operation=new LauncherWindow.Operation(graph,r,pumpTick,buildId,extensionInstanceId);if(operation.done)respond(id,operation.result());else waitFor(r,()->operation.advance(pumpTick),operation::result);}
                  case "scenePlaybackScope" -> respond(id,success(ScenePlaybackScopes.snapshot(graph)));
                  case "sceneStopTrack" -> respond(id,SceneStopScopes.dispatch(graph,r));
                case "scenePlayback" -> respond(id,ScenePlaybackScopes.dispatch(graph,r));
                case "launcherBindTrack" -> launcherBindTrack(r);
                case "launcherSlotState" -> respond(id,success(LauncherScopes.snapshot(graph,LauncherScopes.scope(r))));
                case "mutateLauncherClip" -> mutateLauncherClip(r);
                case "importLauncherFile" -> {checkExtensionInstance(r);LauncherFileImport.Operation operation=new LauncherFileImport.Operation(graph,r,pumpTick);if(flag(r,"dryRun")){respond(id,Map.of("success",true,"verified",false,"executed",false,"state","DRY_RUN"));}else{operation.dispatch();waitFor(r,()->operation.advance(pumpTick),operation::result);}}
                case "bindNoteCursor" -> {if(str(r,"cursor","track").equals("selection")){SelectionNoteBinding binding=new SelectionNoteBinding(graph,r,launcherSelection);waitFor(r,binding::advance,binding::result);}else if(str(r,"cursor","track").equals("track")){NoteBinding binding=new NoteBinding(graph,r,clip,launcherSelection);waitFor(r,binding::advance,binding::result);}else throw new IllegalArgumentException("INVALID_NOTE_CURSOR");}
                case "deviceBankItems" -> respond(id,success(Traversal.bankItems(graph,r)));
                case "trackWindow" -> legacyTrackWindow(r);
                case "trackSelectionWindow" -> {SelectionWindow operation=new SelectionWindow(graph,selections,r,pumpTick,buildId,extensionInstanceId);if(operation.window.done)respond(id,operation.result());else waitFor(r,()->operation.advance(pumpTick),operation::result);}
                case "selectTrack" -> selectTrack(r);
                case "captureDevice" -> captureDevice(r);
                case "moveBindTrack" -> moveBindTrack(r);
                case "moveCaptureDevice" -> moveCaptureDevice(r);
                case "moveSelectSlot" -> moveSelectSlot(r);
                case "selectDeviceSlot" -> selectDeviceSlot(r);
                case "targetTrack" -> targetTrack(r);
                case "tracks" -> legacyTrackWindow(r);
                case "master" -> {MasterWindow.Operation operation=new MasterWindow.Operation(graph,pumpTick,buildId,extensionInstanceId,Extension.str(r,"rowFreshness","callbacks"));if(operation.done)respond(id,operation.result());else waitFor(r,()->operation.advance(pumpTick),operation::result);}
                case "devices", "deviceBankWindow" -> {DeviceBankWindow.Operation operation=new DeviceBankWindow.Operation(graph,r,pumpTick,buildId,extensionInstanceId);if(operation.done)respond(id,operation.result());else waitFor(r,()->operation.advance(pumpTick),operation::result);}
                case "parameters" -> respond(id,success(parameters(r)));
                case "boundParameters" -> {graph.require(path);if(!boundDirect.containsKey(path))throw new IllegalArgumentException("DEVICE_NOT_BOUND");respond(id,success(Map.of("parameters",new ArrayList<>(boundDirect.get(path).values()),"context",graph.context(path))));}
                case "readDirect" -> {graph.require(path);String context=graph.context(path);if(r.has("context")&&!context.equals(str(r,"context","")))throw new IllegalArgumentException("STALE_TARGET");Map<String,Object> p=boundDirect.getOrDefault(path,Map.of()).get(str(r,"parameterId",""));if(p==null||!p.containsKey("normalized"))throw new IllegalArgumentException("PARAMETER_NOT_FOUND");Map<String,Object> result=new LinkedHashMap<>(p);result.put("value",p.get("normalized"));result.put("context",context);result.put("success",true);result.put("verified",true);respond(id,result);}
                case "parameterReset" -> {checkExtensionInstance(r);String action=str(r,"action","");if(action.equals("state"))respond(id,success(ParameterReset.snapshot(graph,path).data));else if(action.equals("reset")){ParameterReset.Operation operation=new ParameterReset.Operation(graph,r,pumpTick);if(operation.dry)respond(id,operation.result());else waitFor(r,()->operation.advance(pumpTick),operation::result);}else throw new IllegalArgumentException("INVALID_ARGUMENTS");}
                case "parameterAutomation" -> {String action=str(r,"action","");if(action.equals("state"))respond(id,success(ParameterAutomation.snapshot(graph,path).data));else if(action.equals("clear")){ParameterAutomation.Operation operation=new ParameterAutomation.Operation(graph,r,pumpTick);if(operation.dry)respond(id,operation.result());else waitFor(r,()->operation.advance(pumpTick),operation::result);}else throw new IllegalArgumentException("INVALID_ARGUMENTS");}
                case "increment" -> {checkExtensionInstance(r);ValueIncrement.Operation operation=new ValueIncrement.Operation(graph,r,pumpTick,sceneSelections);if(operation.dry)respond(id,operation.result());else waitFor(r,()->operation.advance(pumpTick),operation::result);}
                case "setDirect" -> setDirect(r);
                case "incrementDirect" -> setDirect(r);
                case "sendControlsState" -> {checkExtensionInstance(r);respond(id,SendControlsState.read(graph,r));}
                case "meters" -> respond(id,ChannelMeterBinding.receipt(graph,r));
                case "projectMix" -> {ProjectMix.Operation operation=new ProjectMix.Operation(graph,r,pumpTick);if(operation.done)respond(id,operation.result());else waitFor(r,()->operation.advance(pumpTick),operation::result);}
                case "grooveProfile" -> {GrooveProfile.Operation operation=new GrooveProfile.Operation(graph,r,pumpTick);if(operation.done)respond(id,operation.result());else waitFor(r,()->operation.advance(pumpTick),operation::result);}
                case "drumPadMix" -> {DrumPadMix.Operation operation=new DrumPadMix.Operation(graph,r,pumpTick);if(operation.done)respond(id,operation.result());else waitFor(r,()->operation.advance(pumpTick),operation::result);}
                case "deviceSiblingChain" -> respond(id,new SiblingCommitChain.Operation(graph).result());
                case "launcherActivity" -> {var activity=new LauncherActivity.Operation(graph,r,pumpTick);if(activity.done)respond(id,activity.result());else waitFor(r,()->activity.advance(pumpTick),activity::result);}
                case "clipPlaybackSettings" -> {ClipPlaybackSettings.Operation operation=new ClipPlaybackSettings.Operation(graph,r,pumpTick);if(operation.done)respond(id,operation.result());else waitFor(r,()->operation.advance(pumpTick),operation::result);}
                case "masterRecording" -> {MasterRecording.Operation operation=new MasterRecording.Operation(graph,r,pumpTick,buildId,extensionInstanceId);if(operation.done)respond(id,operation.result());else waitFor(r,()->operation.advance(pumpTick),operation::result);}
                case "trackBankWindow" -> {TrackBankWindow.Operation operation=new TrackBankWindow.Operation(graph,r,pumpTick,buildId,extensionInstanceId);if(operation.done)respond(id,operation.result());else waitFor(r,()->operation.advance(pumpTick),operation::result);}
                case "launcherDefaults" -> {LauncherDefaults.Operation operation=new LauncherDefaults.Operation(graph,r,pumpTick,buildId,extensionInstanceId);if(operation.done)respond(id,operation.result());else waitFor(r,()->operation.advance(pumpTick),operation::result);}
                case "workspaceUi" -> {WorkspaceUi.Operation operation=new WorkspaceUi.Operation(graph,r,pumpTick,buildId,extensionInstanceId);if(operation.done)respond(id,operation.result());else waitFor(r,()->operation.advance(pumpTick),operation::result);}
                case "chainSelector" -> {ChainSelectorControl.Operation operation=new ChainSelectorControl.Operation(graph,r,pumpTick,buildId,extensionInstanceId);if(operation.done)respond(id,operation.result());else waitFor(r,()->operation.advance(pumpTick),operation::result);}
                case "transportContinue" -> {TransportContinue.Operation operation=new TransportContinue.Operation(graph,r,pumpTick,buildId,extensionInstanceId);if(operation.done)respond(id,operation.result());else waitFor(r,()->operation.advance(pumpTick),operation::result);}
                case "transportRestart" -> {TransportRestart.Operation operation=new TransportRestart.Operation(graph,r,pumpTick,buildId,extensionInstanceId);if(operation.done)respond(id,operation.result());else waitFor(r,()->operation.advance(pumpTick),operation::result);}
                case "cueLaunch" -> {CueLaunch.Operation operation=new CueLaunch.Operation(graph,r,pumpTick,buildId,extensionInstanceId);if(operation.done)respond(id,operation.result());else waitFor(r,()->operation.advance(pumpTick),operation::result);}
                case "cueStructure" -> {CueStructure.Operation operation=new CueStructure.Operation(graph,r,pumpTick,buildId,extensionInstanceId);if(operation.done)respond(id,operation.result());else waitFor(r,()->operation.advance(pumpTick),operation::result);}
                case "sceneCapture" -> {SceneCapture.Operation operation=new SceneCapture.Operation(graph,r,pumpTick);if(operation.done)respond(id,operation.result());else waitFor(r,()->operation.advance(pumpTick),operation::result);}
                case "deviceContainerWindow" -> {DeviceContainerWindow.Operation operation=new DeviceContainerWindow.Operation(graph,r,pumpTick);if(operation.done)respond(id,operation.result());else waitFor(r,()->operation.advance(pumpTick),operation::result);}
                case "deviceContainerNavigation" -> {DeviceContainerNavigation.Operation operation=new DeviceContainerNavigation.Operation(graph,r,pumpTick);if(operation.done)respond(id,operation.result());else waitFor(r,()->operation.advance(pumpTick),operation::result);}
                case "cursorDeviceControls" -> {CursorDeviceControls.Operation operation=new CursorDeviceControls.Operation(graph,r,pumpTick);if(operation.done)respond(id,operation.result());else waitFor(r,()->operation.advance(pumpTick),operation::result);}
                case "launcherClipBrowser" -> {LauncherClipBrowser.Operation operation=new LauncherClipBrowser.Operation(graph,r,pumpTick,buildId,extensionInstanceId);if(operation.done)respond(id,operation.result());else waitFor(r,()->operation.advance(pumpTick),operation::result);}
                case "trackChainBrowser" -> {TrackChainBrowser.Operation operation=new TrackChainBrowser.Operation(graph,r,pumpTick,buildId,extensionInstanceId);if(operation.done)respond(id,operation.result());else waitFor(r,()->operation.advance(pumpTick),operation::result);}
                case "trackChainBrowserState" -> respond(id,TrackChainBrowserState.state(graph,r,buildId,extensionInstanceId));
                case "browserDeviceCommit" -> {BrowserDeviceCommit.Operation operation=new BrowserDeviceCommit.Operation(graph,r,pumpTick);if(operation.done)respond(id,operation.result());else waitFor(r,()->operation.advance(pumpTick),operation::result);}
                case "browserResults" -> {BrowserResults.Operation operation=new BrowserResults.Operation(graph,r,pumpTick);if(operation.done)respond(id,operation.result());else waitFor(r,()->operation.advance(pumpTick),operation::result);}
                case "drumPadControl" -> {DrumPadControl.Operation operation=new DrumPadControl.Operation(graph,r,pumpTick);if(operation.done)respond(id,operation.result());else waitFor(r,()->operation.advance(pumpTick),operation::result);}
                case "transportNavigation" -> {TransportNavigation.Operation operation=new TransportNavigation.Operation(graph,r,pumpTick);if(operation.done)respond(id,operation.result());else waitFor(r,()->operation.advance(pumpTick),operation::result);}
                case "transportAutomation" -> {TransportAutomation.Operation operation=new TransportAutomation.Operation(graph,r,pumpTick);waitFor(r,()->operation.advance(pumpTick),operation::result);}
                case "cueMarkers" -> {CueMarkers.Operation operation=new CueMarkers.Operation(graph,r,pumpTick);waitFor(r,()->operation.advance(pumpTick),operation::result);}
                case "browserFilters" -> {BrowserFilters.Operation operation=new BrowserFilters.Operation(graph,r,pumpTick);if(operation.done)respond(id,operation.result());else waitFor(r,()->operation.advance(pumpTick),operation::result);}
                case "browserControl" -> {if(r.has("includeWildcard")){if(!str(r,"action","").equals("filterWindow")||!BrowserControls.bool(r,"includeWildcard"))throw new IllegalArgumentException("INVALID_ARGUMENTS");BrowserFilters.Operation operation=new BrowserFilters.Operation(graph,r,pumpTick);respond(id,operation.result());}else {BrowserControls.Operation operation=new BrowserControls.Operation(graph,r,pumpTick);waitFor(r,()->operation.advance(pumpTick),operation::result);}
                }
                case "devicePresets" -> {DevicePresets.Operation operation=graph.presets.new Operation(graph,r,pumpTick);waitFor(r,()->operation.advance(pumpTick),operation::result);}
                case "sendBankState" -> respond(id,SendBankState.read(graph,r));
                case "projectIdentity" -> respond(id,success(ProjectIdentity.snapshot(graph)));
                case "sceneMutation" -> respond(id,SceneScopes.dispatch(graph,r));
                case "sceneScopeState" -> respond(id,success(SceneStructureScopes.snapshot(graph,str(r,"scope",""))));
                case "sceneSelectionWindow" -> respond(id,success(sceneSelections.window(graph,r)));
                case "sceneSelectionScope" -> respond(id,success(Map.of("scene",SceneStructureScopes.snapshot(graph,"sceneSource"),"observation",sceneSelections.boundRead(graph))));
                case "selectScene" -> selectScene(r);
                case "validateSceneAppend" -> respond(id,SceneStructureScopes.validateAppend(graph,r));
                case "mutateSceneStructure" -> respond(id,SceneStructureScopes.dispatch(graph,r));
                case "notes" -> readNoteGrid(r);
                case "transformNotes" -> transformNotes(r);
                case "moveNoteOnsets" -> moveNoteOnsets(r);
                case "timeSignatureState" -> {TimeSignatureState.Operation operation=new TimeSignatureState.Operation(graph,r,pumpTick,buildId,extensionInstanceId);if(operation.done)respond(id,operation.result());else waitFor(r,()->operation.advance(pumpTick),operation::result);}
                case "performanceMix" -> {PerformanceMixState.Operation operation=new PerformanceMixState.Operation(graph,r,pumpTick,buildId,extensionInstanceId);if(operation.done)respond(id,operation.result());else waitFor(r,()->operation.advance(pumpTick),operation::result);}
                case "trackMonitoring" -> {TrackMonitoringState.Operation operation=new TrackMonitoringState.Operation(graph,r,pumpTick,buildId,extensionInstanceId);if(operation.done)respond(id,operation.result());else waitFor(r,()->operation.advance(pumpTick),operation::result);}
                case "punchRecordingRegion" -> {PunchRecordingRegion.Operation operation=new PunchRecordingRegion.Operation(graph,r,pumpTick,buildId,extensionInstanceId);if(operation.done)respond(id,operation.result());else waitFor(r,()->operation.advance(pumpTick),operation::result);}
                case "transportPreferences" -> {TransportPreferences.Operation operation=new TransportPreferences.Operation(graph,r,pumpTick,buildId,extensionInstanceId);if(operation.done)respond(id,operation.result());else waitFor(r,()->operation.advance(pumpTick),operation::result);}
                case "arrangerLoopState" -> {ArrangerLoopState.Operation operation=new ArrangerLoopState.Operation(graph,r,pumpTick,buildId,extensionInstanceId);if(operation.done)respond(id,operation.result());else waitFor(r,()->operation.advance(pumpTick),operation::result);}
                case "clipContentDuplicate" -> {ClipContentDuplicate.Operation operation=new ClipContentDuplicate.Operation(graph,r,pumpTick);if(operation.done)respond(id,operation.result());else waitFor(r,()->operation.advance(pumpTick),operation::result);}
                case "clipPlayhead" -> {ClipPlayhead.Operation operation=new ClipPlayhead.Operation(graph,r,pumpTick);if(operation.done)respond(id,operation.result());else waitFor(r,()->operation.advance(pumpTick),operation::result);}
                case "noteSelection" -> {NoteSelection.Operation operation=new NoteSelection.Operation(graph,r,pumpTick);if(operation.done)respond(id,operation.result());else waitFor(r,()->operation.advance(pumpTick),operation::result);}
                case "writeNotes" -> writeNotes(r);
                case "writeAbsoluteMidiNote" -> writeAbsoluteMidiNote(r);
                case "editNotes", "deleteNotes" -> editNotes(r,op.equals("deleteNotes"));
                case "actions" -> respond(id,success(Arrays.stream(application.getActions()).map(a->Map.of("id",a.getId(),"name",a.getName(),"menu",a.getMenuItemText())).toList()));
                case "action" -> respond(id,invokeAction(graph,application,r,selections,actionSelections));
                default -> respond(id,error("UNKNOWN_OPERATION",op));
            }
        } catch(BankRegistration.ReadUnknown e){Map<String,Object> rejected=new LinkedHashMap<>();rejected.put("success",false);rejected.put("verified",false);rejected.put("executed",graph.evidence==null?false:graph.evidence.executed());rejected.put("executionUnknown",graph.evidence!=null&&graph.evidence.executed()==null);rejected.put("guardExecutionUnknown",true);rejected.put("noAutomaticRetry",true);rejected.put("state","GUARD_READ_UNKNOWN");rejected.put("error",Map.of("code","GUARD_READ_UNKNOWN","message","Bank-/Parametergetter unbestätigt; keine automatische Folgeaktion."));respond(id,rejected);} catch(Exception e) {respond(id,ApiFailurePolicy.rejected(e,graph.evidence,str(r,"op","")));}finally{graph.evidence=null;}
    }
    void selectDeviceSlot(JsonObject r){
        DeviceSlotSelection selection=new DeviceSlotSelection(graph,r,"cursorDevice","deviceSlot",pumpTick);
        waitFor(r,()->selection.readback.advance(pumpTick),selection::result);
    }
    void launcherBindTrack(JsonObject r){
        String key=LauncherScopes.scope(r),id=str(r,"trackId","");if(!cursor.exists().get()||!cursor.channelId().get().equals(id))throw new IllegalArgumentException("STALE_TARGET");
        CursorTrack target=(CursorTrack)graph.nodes.get(key+".track");target.selectChannel(cursor);
        BooleanSupplier check=()->target.exists().get()&&target.channelId().get().equals(id);
        waitFor(r,check,()->Map.of("success",check.getAsBoolean(),"verified",check.getAsBoolean(),"trackId",target.channelId().get()));
    }
    void mutateLauncherClip(JsonObject r){
        long sourceRevision=graph.revisions.getOrDefault("launcherSource.slot.hasContent",0L),targetRevision=graph.revisions.getOrDefault("launcherTarget.slot.hasContent",0L);
        com.bitwig.extension.api.Color[] sourceColor={null};
        Map<String,Object> dispatch;try{dispatch=LauncherScopes.dispatch(graph,r,color->sourceColor[0]=color);}catch(IllegalArgumentException e){Map<String,Object> rejected=new LinkedHashMap<>(error(e.getMessage(),"Launcher-Vorbedingungen vor Ausführung abgewiesen."));rejected.put("executed",false);respond(str(r,"id",""),rejected);return;}
        if(flag(r,"dryRun")||Boolean.TRUE.equals(dispatch.get("executionUnknown"))){respond(str(r,"id",""),dispatch);return;}
        boolean[] colorDispatched={false},colorUnknown={false};long[] colorRevision={0};
        BooleanSupplier check=()->{
            if(colorUnknown[0])return true;
            if(!LauncherScopes.copied(graph,r,sourceRevision,targetRevision,false))return false;
            Object expectedColor=plain(r.getAsJsonObject("beforeSource").get("color"));
            if(!colorDispatched[0]&&!equal(graph.read("launcherTarget.slot.color","normalized"),expectedColor,1e-6)){
                colorDispatched[0]=true;colorRevision[0]=graph.revisions.getOrDefault("launcherTarget.slot.color",0L);
                try{LauncherScopes.preserveColor(graph,sourceColor[0]);}catch(RuntimeException e){colorUnknown[0]=true;}return false;
            }
            return LauncherScopes.copied(graph,r,sourceRevision,targetRevision)&&(!colorDispatched[0]||graph.revisions.getOrDefault("launcherTarget.slot.color",0L)>colorRevision[0]);
        };
        waitFor(r,check,()->{boolean ok=!colorUnknown[0]&&LauncherScopes.copied(graph,r,sourceRevision,targetRevision)&&(!colorDispatched[0]||graph.revisions.getOrDefault("launcherTarget.slot.color",0L)>colorRevision[0]);Map<String,Object> out=new LinkedHashMap<>();out.put("success",ok);out.put("verified",ok);out.put("executed",colorUnknown[0]?null:true);out.put("state",colorUnknown[0]?"EXECUTION_UNKNOWN":ok?"TARGET_STATE_VERIFIED":"READBACK_MISMATCH");out.put("verifiedScope","slot_identity_content_presence_name_color");out.put("contentVerified",false);out.put("colorPolicy","preserve_observed_rgba");out.put("colorMutationExecuted",colorUnknown[0]?null:colorDispatched[0]);out.put("slotMutationExecuted",true);out.put("apiCall",str(r,"action","").equals("copy")?"InsertionPoint.copySlotsOrScenes":"InsertionPoint.moveSlotsOrScenes");if(colorUnknown[0])out.put("executionUnknown",true);if(!ok)out.put("error",Map.of("code",colorUnknown[0]?"EXECUTION_UNKNOWN":"READBACK_MISMATCH","message","Quell-/Zielslot oder neue Farb-/Inhaltsbeobachtung nicht bestätigt. Bereits ausgeführte Slot-Mutation nicht wiederholen."));return out;});
    }
    void moveBindTrack(JsonObject r){
        String key=str(r,"scope",""),id=str(r,"trackId","");if(!MoveScopes.KEYS.contains(key))throw new IllegalArgumentException("INVALID_MOVE_SCOPE");
        if(!cursor.exists().get()||!cursor.channelId().get().equals(id))throw new IllegalArgumentException("STALE_TARGET");
        CursorTrack moving=(CursorTrack)graph.nodes.get(key+".track");moving.selectChannel(cursor);
        String project=application.projectName().get();BooleanSupplier check=()->project.equals(application.projectName().get())&&moving.exists().get()&&id.equals(moving.channelId().get());
        waitFor(r,check,()->Map.of("success",check.getAsBoolean(),"verified",check.getAsBoolean(),"executed",true,"scope",key,"trackId",moving.channelId().get(),"state",check.getAsBoolean()?"TARGET_STATE_VERIFIED":"READBACK_MISMATCH"));
    }
    void moveCaptureDevice(JsonObject r){
        String movingPath=str(r,"cursorPath",""),targetPath=str(r,"path","");
        if(!Set.of("moveOrigin.owner","moveTarget.owner","moveReference").contains(movingPath))throw new IllegalArgumentException("INVALID_MOVE_SCOPE");
        if(!(graph.require(targetPath) instanceof Device target))throw new IllegalArgumentException("INVALID_DEVICE_TARGET");
        String context=graph.context(targetPath);if(!context.equals(str(r,"context","")))throw new IllegalArgumentException("STALE_TARGET");
        if(!Boolean.TRUE.equals(graph.read(movingPath+".isPinned","normalized")))throw new IllegalArgumentException("PROBE_NOT_PINNED");
        String equality=movingPath+".equals."+targetPath;
        if(!(graph.nodes.get(equality) instanceof BooleanValue))throw new IllegalArgumentException("DEVICE_EQUALS_UNAVAILABLE");
        PinnableCursorDevice moving=(PinnableCursorDevice)graph.nodes.get(movingPath);
        CursorTrack track=(CursorTrack)graph.nodes.get(movingPath.startsWith("moveTarget")?"moveTarget.track":"moveOrigin.track");
        BooleanSupplier navigation=Traversal.navigate(moving,target,track);
        BooleanSupplier check=()->context.equals(graph.context(targetPath))&&navigation.getAsBoolean()&&Boolean.TRUE.equals(graph.read(equality,"normalized"));
        waitFor(r,check,()->Map.of("success",check.getAsBoolean(),"verified",check.getAsBoolean(),"executed",true,"state",check.getAsBoolean()?"TARGET_STATE_VERIFIED":"READBACK_MISMATCH","target",targetPath,"context",graph.context(movingPath)));
    }
    void moveSelectSlot(JsonObject r){
        String key=str(r,"scope","");if(!MoveScopes.KEYS.contains(key))throw new IllegalArgumentException("INVALID_MOVE_SCOPE");
        DeviceSlotSelection selection=new DeviceSlotSelection(graph,r,key+".owner",key+".slot",pumpTick);
        waitFor(r,()->selection.readback.advance(pumpTick),selection::result);
    }
    void captureDevice(JsonObject r){
        String path=str(r,"path","");Object candidate=graph.require(path);if(!(candidate instanceof Device target)||path.equals("deviceProbe"))throw new IllegalArgumentException("INVALID_DEVICE_TARGET");
        String context=graph.context(path);if(!r.has("context")||!context.equals(str(r,"context","")))throw new IllegalArgumentException("STALE_TARGET");
        if(!Boolean.TRUE.equals(graph.read("deviceProbe.isPinned","normalized")))throw new IllegalArgumentException("PROBE_NOT_PINNED");
        String equality="deviceProbe.equals."+path;
        if(!(graph.nodes.get(equality) instanceof BooleanValue))throw new IllegalArgumentException("DEVICE_EQUALS_UNAVAILABLE");
        // The pre-created cursor can be empty after its former target was
        // deleted. Selecting a new existing target is navigation on that cursor.
        PinnableCursorDevice probe=Traversal.probeForNavigation(graph);
        // An empty cursor can retain the deleted device's chain. Re-anchor it
        // in the explicitly targeted track before selecting the existing target.
        BooleanSupplier navigation=Traversal.navigate(probe,target,cursor);
        BooleanSupplier check=()->{
            if(!context.equals(graph.context(path)))return false;
            return navigation.getAsBoolean()&&Boolean.TRUE.equals(graph.read(equality,"normalized"));
        };
        waitFor(r,check,()->Map.of("success",check.getAsBoolean(),"verified",check.getAsBoolean(),"executed",true,"state",check.getAsBoolean()?"TARGET_STATE_VERIFIED":"READBACK_MISMATCH","target",path,"probeContext",graph.context("deviceProbe"),"verification","pinned_probe_object_equals"));
    }
    void set(JsonObject r,String path,String mode) {
        TrackBankGuards.set(graph,path);
        if(r.has("expectedExtensionInstanceId")&&!extensionInstanceId.equals(str(r,"expectedExtensionInstanceId","")))throw new IllegalArgumentException("STALE_EXTENSION_INSTANCE");
        ClipPlayRangeBindings.Guard clipPlayback=ClipPlayRangeBindings.forSet(graph,r,path,clip,launcherSelection);
        Object previous=graph.read(path,mode),requested=plain(r.get("value"));if(graph.evidence!=null)graph.evidence.previous(previous);String context=graph.context(path);
        if(r.has("context")&&!context.equals(r.get("context").getAsString()))throw new IllegalArgumentException("STALE_TARGET");
        checkPreconditions(graph,r.has("preconditions")?r.getAsJsonArray("preconditions"):new JsonArray());ClipSlotBindingGuard.forMutation(graph,r);
        double requestedTolerance=tolerance(r);
        if(r.has("expectedCurrent")&&!equal(previous,plain(r.get("expectedCurrent")),requestedTolerance))throw new IllegalArgumentException("CONCURRENT_CHANGE");
        Map<String,Object> validation=SetValuePreflight.check(graph,path,r.get("value"),mode);
        ColorReadbackPolicy.Plan colorPolicy=ColorReadbackPolicy.prepare(graph,path,r,mode);Object expected=colorPolicy==null?requested:colorPolicy.effective();double tol=colorPolicy==null?requestedTolerance:Math.min(requestedTolerance,1e-6);
        SceneNameScope sceneName=SceneNameScope.forSet(graph,path);
        if(flag(r,"dryRun")){Map<String,Object> plan=new LinkedHashMap<>(Map.of("success",true,"verified",false,"executed",false,"state","DRY_RUN","target",path,"previous",previous,"requested",requested,"context",context));plan.putAll(validation);if(colorPolicy!=null)colorPolicy.describe(plan,null,false,tol);if(sceneName!=null)sceneName.describe(plan);respond(str(r,"id",""),plan);return;}
        long revision=graph.revisions.getOrDefault(path,0L),displayRevision=graph.revisions.getOrDefault(path+".displayedValue",0L);boolean unchanged=equal(previous,expected,tol);
        LaterReadback readback=new LaterReadback(graph,pumpTick,()->(colorPolicy==null||colorPolicy.current(graph,path))&&ClipSlotBindingGuard.current(graph,r)&&(clipPlayback==null||clipPlayback.current())&&(sceneName==null?context.equals(graph.context(path)):sceneName.current()),()->equal(graph.read(path,mode),expected,tol)&&(unchanged||graph.revisions.getOrDefault(path,0L)>revision)&&(!flag(r,"requiresDisplay")||unchanged||graph.revisions.getOrDefault(path+".displayedValue",0L)>displayRevision));
        if(!unchanged){if(Set.of("scenes.scrollPosition","sceneSource.bank.scrollPosition").contains(path)&&expected instanceof Number n&&Double.isFinite(n.doubleValue())&&n.doubleValue()==n.intValue()&&n.intValue()>=0)sceneSelections.preparePage(graph,path,n.intValue());graph.set(path,r.get("value"),mode);}
        waitFor(r,()->readback.advance(pumpTick),()->{
            Object actual=graph.read(path,mode);boolean verified=(colorPolicy==null||colorPolicy.current(graph,path))&&ClipSlotBindingGuard.current(graph,r)&&readback.verified()&&equal(actual,expected,tol)&&(unchanged||graph.revisions.getOrDefault(path,0L)>revision)&&(!flag(r,"requiresDisplay")||unchanged||graph.revisions.getOrDefault(path+".displayedValue",0L)>displayRevision);
            Map<String,Object> out=new LinkedHashMap<>(graph.value(path,mode));out.put("success",verified);out.put("verified",verified);out.put("executed",!unchanged);out.put("state",readback.state(verified));out.put("getterPasses",readback.passes);out.put("verificationScope","requested_observed_value_and_bound_project_scope");out.put("previous",previous);out.put("requested",requested);out.put("actual",actual);out.put("mode",mode);out.put("apiCall",mode.equals("raw")?"setRaw":"setImmediately/set");if(colorPolicy!=null)colorPolicy.describe(out,actual,verified,tol);if(clipPlayback!=null)out.put("clipPlaybackGuardVerified",clipPlayback.current());if(sceneName!=null)sceneName.describe(out);if(!verified)out.put("error",Map.of("code",readback.state(false),"message","Two later observations, project/target scope or observer revision did not confirm request"));return out;});
    }
    void invoke(JsonObject r,String path) throws Exception {
        if(!flag(r,"confirm"))throw new IllegalArgumentException("CONFIRM_REQUIRED");
        JsonArray args=r.has("args")?r.getAsJsonArray("args"):new JsonArray();Method m=graph.resolveMethod(path,str(r,"method",""),args,str(r,"signature",""));
        TrackBankGuards.arguments(graph,m.getName(),MethodArguments.prepare(graph,m,args));
        LegacyModulationScopes.guardInvoke(graph,path,m.getName(),r);
        Object noteTarget=graph.methodTarget(path,m.getName());TrackBankWindow.guardActionAccessor(graph,noteTarget,m.getName());TrackBankGuards.invoke(graph,path,noteTarget,m.getName());if((noteTarget instanceof NoteStep||noteTarget instanceof Clip&&(NoteGridScopes.METHODS.contains(m.getName())||NoteTransforms.CONTEXT_METHODS.contains(m.getName())))&&!r.has("context"))throw new IllegalArgumentException("NOTE_CONTEXT_REQUIRED");
        String context=graph.context(path);if(r.has("context")&&!context.equals(r.get("context").getAsString()))throw new IllegalArgumentException("STALE_TARGET");
        checkPreconditions(graph,r.has("preconditions")?r.getAsJsonArray("preconditions"):new JsonArray());ClipSlotBindingGuard.forMutation(graph,r);
        if(flag(r,"dryRun")){respond(str(r,"id",""),Map.of("success",true,"verified",false,"executed",false,"state","DRY_RUN","apiCall",m.toGenericString(),"context",context));return;}
        String verifyPath=str(r,"verifyPath","");Object expected=plain(r.get("expected"));double tol=tolerance(r);
        boolean normalized=NormalizedInvocations.related(graph,path,m,args,verifyPath,str(r,"verifyMode","normalized"),r.get("expected"));
        NormalizedInvocations.Binding normalizedBinding=normalized?new NormalizedInvocations.Binding(graph,path):null;
        boolean related=normalized||relatedVerification(path,m.getName(),args,verifyPath,r.get("expected"));
        boolean clipRenameAnchor=graph.noteOwnerInitAttempted&&path.equals("clip")&&m.getName().equals("setName")&&related;
        String anchorPath=m.getName().equals("selectDevice")&&args.size()==1?args.get(0).getAsJsonObject().get("handle").getAsString():path;String targetAnchor=graph.anchor(anchorPath,clipRenameAnchor);
        Object previous=verifyPath.isEmpty()?null:graph.read(verifyPath,str(r,"verifyMode","normalized"));long rev=graph.revisions.getOrDefault(verifyPath,0L);if(graph.evidence!=null&&!verifyPath.isEmpty())graph.evidence.previous(previous);
        if(m.getName().equals("createEmptyClip")&&Boolean.TRUE.equals(previous))throw new IllegalArgumentException("CLIP_ALREADY_EXISTS");
        LaterReadback readback=verifyPath.isEmpty()||!related?null:new LaterReadback(graph,pumpTick,()->ClipSlotBindingGuard.current(graph,r)&&(normalizedBinding==null||normalizedBinding.current())&&targetAnchor.equals(graph.anchor(anchorPath,clipRenameAnchor)),()->equal(graph.read(verifyPath,str(r,"verifyMode","normalized")),expected,tol)&&(equal(previous,expected,tol)||graph.revisions.getOrDefault(verifyPath,0L)>rev));
        BooleanSupplier navigation=()->true;Object data;
        if(related&&path.equals("cursorDevice")&&m.getName().equals("selectDevice")&&graph.nodes.get(path) instanceof PinnableCursorDevice moving&&!moving.exists().get()){
            Device target=(Device)graph.require(args.get(0).getAsJsonObject().get("handle").getAsString());
            if(graph.evidence!=null)graph.evidence.deferred(path,"Traversal.navigate deferred public cursor");
            navigation=Traversal.navigate(moving,target,cursor);data=null;
        }else data=graph.invoke(path,m,args);
        if(verifyPath.isEmpty()||!related){Map<String,Object> result=new LinkedHashMap<>();result.put("success",false);result.put("verified",false);result.put("executed",true);result.put("state","COMMAND_EXECUTED");result.put("data",data);result.put("apiCall",m.toGenericString());result.put("reason","No trusted API method to observable target relationship; arbitrary unrelated readback cannot prove success.");respond(str(r,"id",""),result);return;}
        BooleanSupplier navigationReady=navigation;
        waitFor(r,()->navigationReady.getAsBoolean()&&readback.advance(pumpTick),()->{Object actual=graph.read(verifyPath,str(r,"verifyMode","normalized"));boolean ok=ClipSlotBindingGuard.current(graph,r)&&readback.verified()&&equal(actual,expected,tol)&&(equal(previous,expected,tol)||graph.revisions.getOrDefault(verifyPath,0L)>rev);Map<String,Object> out=new LinkedHashMap<>();out.put("success",ok);out.put("verified",ok);out.put("executed",true);out.put("state",readback.state(ok));out.put("target",verifyPath);out.put("previous",previous);out.put("actual",actual);out.put("requested",expected);out.put("apiCall",m.toGenericString());out.put("getterPasses",readback.passes);out.put("verificationScope","trusted_method_observed_value_and_bound_project_scope");if(!ok)out.put("error",Map.of("code",readback.state(false),"message","Two later observations or bound scope did not confirm method effect."));return out;});
    }
    static boolean relatedVerification(String path,String method,JsonArray args,String verifyPath,JsonElement expected) {
        if(expected==null)return false;
        if(LegacyModulationScopes.related(path,method,args,verifyPath,expected))return true;
        if(path.equals("transport")) {
            if(Set.of("play","continuePlayback").contains(method))return verifyPath.equals("transport.isPlaying")&&expected.getAsBoolean();
            if(method.equals("stop"))return verifyPath.equals("transport.isPlaying")&&!expected.getAsBoolean();
            if(method.equals("setPosition"))return verifyPath.equals("transport.playPosition")&&args.size()==1&&expected.equals(args.get(0));
        }
        if(method.equals("setName"))return verifyPath.equals(path.equals("clip")?"clip.clipLauncherSlot.name":path.equals("launcherSelection")?"launcherSelection.slot.name":path+".name")&&args.size()==1&&expected.equals(args.get(0));
        if(method.equals("deleteObject")&&path.matches("(?:cursorTrack|tracks\\.\\d+|master)\\.clips\\.\\d+"))return verifyPath.equals(path+".hasContent")&&!expected.getAsBoolean();
        if(method.equals("selectDevice")&&path.equals("cursorDevice"))return args.size()==1&&verifyPath.equals("cursorDevice.equals."+args.get(0).getAsJsonObject().get("handle").getAsString())&&expected.getAsBoolean();
        if(method.equals("selectSlot")&&path.equals("deviceSlot"))return args.size()==1&&verifyPath.equals("deviceSlot.name")&&expected.equals(args.get(0));
        if(method.equals("setPanelLayout")&&path.equals("application"))return verifyPath.equals("application.panelLayout")&&args.size()==1&&expected.equals(args.get(0));
        if(method.equals("launch"))return verifyPath.equals(path+".isPlaying")&&expected.getAsBoolean();
        if(method.equals("record"))return verifyPath.equals(path+".isRecording")&&expected.getAsBoolean();
        if(method.equals("select"))return verifyPath.equals(path+".isSelected")&&expected.getAsBoolean();
        if(method.equals("createEmptyClip"))return verifyPath.equals(path+".hasContent")&&expected.getAsBoolean();
        if(method.equals("browse")&&path.endsWith("InsertionPoint"))return verifyPath.equals("popupBrowser.exists")&&expected.getAsBoolean();
        if(method.equals("cancel")&&path.equals("popupBrowser"))return verifyPath.equals("popupBrowser.exists")&&!expected.getAsBoolean();
        if(method.equals("stop"))return verifyPath.equals(path+".isStopped")&&expected.getAsBoolean();
        return false;
    }
    static void checkPreconditions(Graph graph,JsonArray conditions) {
        if(conditions.size()>32)throw new IllegalArgumentException("INVALID_PRECONDITIONS");
        for(JsonElement item:conditions){
            JsonObject condition=item.getAsJsonObject();String path=str(condition,"path",""),mode=str(condition,"mode","normalized");
            if(path.isEmpty()||path.length()>1024||!condition.has("value")||!Set.of("normalized","raw").contains(mode))throw new IllegalArgumentException("INVALID_PRECONDITIONS");
            Object actual=graph.read(path,mode);
            if(condition.has("observedRevision")){
                JsonElement requested=condition.get("observedRevision");long revision;
                try{if(!requested.isJsonPrimitive()||!requested.getAsJsonPrimitive().isNumber())throw new ArithmeticException();revision=requested.getAsBigDecimal().longValueExact();if(revision<0||revision>9007199254740991L)throw new ArithmeticException();}catch(RuntimeException e){throw new IllegalArgumentException("INVALID_PRECONDITIONS");}
                if(!graph.revisions.containsKey(path))throw new IllegalArgumentException("OBSERVATION_NOT_READY");
                if(graph.revisions.get(path)!=revision)throw new IllegalArgumentException("CONCURRENT_CHANGE");
            }
            if(condition.has("context")&&!graph.context(path).equals(condition.get("context").getAsString()))throw new IllegalArgumentException("STALE_TARGET");
            if(!equal(actual,plain(condition.get("value")),0))throw new IllegalArgumentException("CONCURRENT_CHANGE");
        }
    }
    static Map<String,Object> launcherItems(Graph graph,JsonObject request) {
        String kind=str(request,"kind","");if(!Set.of("clips","scenes").contains(kind))throw new IllegalArgumentException("INVALID_VALUE");
        String trackPath=str(request,"trackPath","cursorTrack");if(kind.equals("clips")&&!trackPath.matches("(?:cursorTrack|tracks\\.\\d+|master)"))throw new IllegalArgumentException("INVALID_TRACK_SCOPE");
        String bank=kind.equals("clips")?trackPath+".clipLauncherSlotBank":"scenes",items=kind.equals("clips")?trackPath+".clips":"scenes";
        int offset=launcherInteger(request,"offset"),limit=launcherInteger(request,"limit");if(offset<0||limit<1||limit>16)throw new IllegalArgumentException("VALUE_OUT_OF_RANGE");
        Bank receiver=(Bank)graph.require(bank);if(kind.equals("clips")?!(receiver instanceof ClipLauncherSlotBank):!(receiver instanceof SceneBank))throw new IllegalArgumentException("INVALID_TRACK_SCOPE");BankRegistration.Bounds bounds=BankRegistration.bounds(receiver);
        int count=((Number)graph.read(bank+".itemCount","normalized")).intValue(),start=((Number)graph.read(bank+".scrollPosition","normalized")).intValue();
        if(request.has("expectedCount")&&launcherInteger(request,"expectedCount")!=count)throw new IllegalArgumentException("SNAPSHOT_INCOMPLETE");
        if(offset<start||(long)offset+limit>(long)start+bounds.size()||(long)offset+limit>count)throw new IllegalArgumentException("STALE_TARGET");
        if(kind.equals("clips")&&(!request.has("trackId")||!graph.read(trackPath+".channelId","normalized").equals(request.get("trackId").getAsString())))throw new IllegalArgumentException("STALE_TARGET");
        List<String> fields=kind.equals("clips")?List.of("name","color","hasContent","isSelected","isPlaying","isPlaybackQueued","isRecording","isRecordingQueued","isStopQueued"):List.of("name","color","clipCount");
        List<Object> result=new ArrayList<>();for(int index=offset;index<offset+limit;index++){
            String path=items+"."+(index-start);if(BankRegistration.item(receiver,index-start,bounds.size())!=graph.require(path))throw new IllegalArgumentException("STALE_TARGET");if(((Number)graph.read(path+".sceneIndex","normalized")).intValue()!=index)throw new IllegalArgumentException("STALE_TARGET");
            Map<String,Object> entry=new LinkedHashMap<>();entry.put("sceneIndex",index);
            boolean empty=kind.equals("clips")&&!((Boolean)graph.read(path+".hasContent","normalized"));
            for(String field:fields){if(empty&&field.equals("color")){entry.put("color",null);entry.put("colorState","NO_CLIP_CONTENT");}else entry.put(field,graph.read(path+"."+field,"normalized"));}result.add(entry);
        }
        if(!bounds.equals(BankRegistration.bounds(receiver)))throw new IllegalArgumentException("BANK_WINDOW_CHANGED");
        return Map.of("items",result,"totalItems",count);
    }
    static int launcherInteger(JsonObject request,String key){try{if(!request.has(key)||!request.get(key).isJsonPrimitive()||!request.getAsJsonPrimitive(key).isNumber())throw new ArithmeticException();return request.get(key).getAsBigDecimal().intValueExact();}catch(RuntimeException e){throw new IllegalArgumentException("INVALID_VALUE");}}
    void legacyTrackWindow(JsonObject request){LegacyTrackWindow operation=new LegacyTrackWindow(graph,request,pumpTick,buildId,extensionInstanceId);if(operation.window.done)respond(str(request,"id",""),operation.result());else waitFor(request,()->operation.advance(pumpTick),operation::result);}
    Map<String,Object> trackInfo(Track t,String handle){Map<String,Object> m=new LinkedHashMap<>();m.put("id",t.channelId().get());m.put("index",t.position().get());m.put("name",t.name().get());m.put("type",t.trackType().get());m.put("handle",handle);m.put("context",graph.context(handle));m.put("volume",t.volume().value().get());m.put("volumeDisplay",t.volume().value().displayedValue().get());m.put("pan",t.pan().value().get());m.put("panDisplay",t.pan().value().displayedValue().get());m.put("mute",t.mute().get());m.put("solo",t.solo().get());m.put("arm",t.arm().get());m.put("isMaster",handle.equals("master"));return m;}
    void targetTrack(JsonObject r){
        boolean guarded=flag(r,"inventoryGuard");
        if(guarded){if(!r.has("preconditions")||!r.has("expectedIsGroup")||!r.has("expectedName")||!r.has("expectedType")||str(r,"expectedParentTrackId","").isBlank())throw new IllegalArgumentException("INVALID_PRECONDITIONS");checkPreconditions(graph,r.getAsJsonArray("preconditions"));}
        String target=str(r,"trackId","");Track found=null;
        int size=tracks.getSizeOfBank();if(size<0||size>tracks.getCapacityOfBank()||size>256)throw new IllegalArgumentException("TRACK_BANK_WINDOW_INVALID");
        for(int i=0;i<size;i++){Track t=(Track)tracks.getItemAt(i);if(t.exists().get()&&t.channelId().get().equals(target)){if(found!=null)throw new IllegalArgumentException("AMBIGUOUS_TRACK");found=t;}}
        Track master=(Track)graph.nodes.get("master");if(master.exists().get()&&master.channelId().get().equals(target))found=master;
        if(found==null)throw new IllegalArgumentException("TRACK_NOT_FOUND");
        CommandEvidence.Frame frame=graph.evidence;Track destination=found;
        if(guarded){
            Map<String,Object> observed=TrackScopes.focusedState(graph,r);
            if(Boolean.TRUE.equals(observed.get("success"))){respond(str(r,"id",""),TrackScopes.targetReceipt(frame,observed));return;}
            if(!cursor.channelId().get().equals(target))CommandEvidence.dispatch(frame,"cursorTrack","CursorTrack.selectChannel",()->cursor.selectChannel(destination));
            waitFor(r,()->Boolean.TRUE.equals(TrackScopes.focusedState(graph,r).get("success")),()->TrackScopes.targetReceipt(frame,TrackScopes.focusedState(graph,r)));return;
        }
        CommandEvidence.dispatch(frame,"cursorTrack","CursorTrack.selectChannel",()->cursor.selectChannel(destination));
        waitFor(r,()->cursor.channelId().get().equals(target),()->{boolean ok=cursor.channelId().get().equals(target);return TrackScopes.targetReceipt(frame,Map.of("success",ok,"verified",ok,"trackId",cursor.channelId().get(),"context",graph.context("cursorTrack")));});
    }
    List<Object> listDevices(){List<Object> list=new ArrayList<>();BankRegistration.Bounds bounds=BankRegistration.bounds(devices);int size=Math.min(bounds.size(),DEVICE_WINDOW);for(int i=0;i<size;i++){Device d=(Device)BankRegistration.item(devices,i,bounds.size());if(graph.nodes.get("devices."+i)!=d)throw new IllegalArgumentException("STALE_TARGET");if(!d.exists().get())continue;list.add(Map.of("id",cursor.channelId().get()+"/device/"+d.position().get(),"index",d.position().get(),"name",d.name().get(),"type",d.deviceType().get(),"handle","devices."+i,"slot",i,"context",graph.context("devices."+i),"idStability","contextual; invalidate after chain changes"));}if(!bounds.equals(BankRegistration.bounds(devices)))throw new IllegalArgumentException("BANK_WINDOW_CHANGED");return list;}
    Collection<?> parameters(JsonObject r){int slot=launcherInteger(r,"slot");BankRegistration.Bounds bounds=BankRegistration.bounds(devices);if(slot<0||slot>=Math.min(bounds.size(),DEVICE_WINDOW))throw new IllegalArgumentException("DEVICE_NOT_FOUND");if(graph.require("devices."+slot)!=BankRegistration.item(devices,slot,bounds.size()))throw new IllegalArgumentException("STALE_TARGET");if(!direct.containsKey(slot))throw new IllegalArgumentException("DEVICE_NOT_FOUND");if(r.has("context")&&!graph.context("devices."+slot).equals(r.get("context").getAsString()))throw new IllegalArgumentException("STALE_TARGET");if(!bounds.equals(BankRegistration.bounds(devices)))throw new IllegalArgumentException("BANK_WINDOW_CHANGED");return new ArrayList<>(direct.get(slot).values());}
    void checkExtensionInstance(JsonObject r){if(r.has("expectedExtensionInstanceId")&&!extensionInstanceId.equals(str(r,"expectedExtensionInstanceId","")))throw new IllegalArgumentException("STALE_EXTENSION_INSTANCE");}
    void setDirect(JsonObject r){
        boolean relative=str(r,"op","").equals("incrementDirect");
        if(relative){
            if(!flag(r,"confirm"))throw new IllegalArgumentException("CONFIRM_REQUIRED");
            for(String key:List.of("delta","expectedCurrent","expectedParameterRevision"))if(!r.has(key)||!r.get(key).isJsonPrimitive()||!r.get(key).getAsJsonPrimitive().isNumber())throw new IllegalArgumentException("INVALID_PRECONDITIONS");
            if(!r.has("expectedExtensionInstanceId")||!r.has("preconditions"))throw new IllegalArgumentException("INVALID_PRECONDITIONS");
            for(String key:List.of(LaterReadback.ROOT,"application.projectName")){
                boolean found=false;for(JsonElement item:r.getAsJsonArray("preconditions")){JsonObject condition=item.getAsJsonObject();if(str(condition,"path","").equals(key)&&condition.has("value")&&condition.has("observedRevision"))found=true;}
                if(!found)throw new IllegalArgumentException("INVALID_PRECONDITIONS");
            }
        }
        checkExtensionInstance(r);checkPreconditions(graph,r.has("preconditions")?r.getAsJsonArray("preconditions"):new JsonArray());
        String path=r.has("path")?r.get("path").getAsString():"devices."+r.get("slot").getAsInt(),id=str(r,"parameterId","");graph.require(path);String context=graph.context(path);
        if(!r.has("context")||!context.equals(r.get("context").getAsString()))throw new IllegalArgumentException("STALE_TARGET");
        if(!boundDirect.containsKey(path))throw new IllegalArgumentException("DEVICE_NOT_BOUND");Map<String,Object> p=boundDirect.get(path).get(id);if(p==null||!p.containsKey("normalized"))throw new IllegalArgumentException("PARAMETER_NOT_FOUND");
        if(r.has("expectedParameterRevision")){
            JsonElement wanted=r.get("expectedParameterRevision");long rev;
            try{if(!wanted.isJsonPrimitive()||!wanted.getAsJsonPrimitive().isNumber())throw new ArithmeticException();rev=wanted.getAsBigDecimal().longValueExact();if(rev<0||rev>9007199254740991L)throw new ArithmeticException();}catch(RuntimeException e){throw new IllegalArgumentException("INVALID_PRECONDITIONS");}
            if(!p.containsKey("revision"))throw new IllegalArgumentException("OBSERVATION_NOT_READY");
            if(number(p,"revision")!=rev)throw new IllegalArgumentException("CONCURRENT_CHANGE");
        }
        double previous=((Number)p.get("normalized")).doubleValue(),delta=relative?r.get("delta").getAsDouble():0,expected=relative?previous+delta:r.get("value").getAsDouble(),tol=tolerance(r);
        if(!Double.isFinite(previous)||!Double.isFinite(delta)||relative&&Math.abs(delta)>1||!Double.isFinite(expected)||expected<0||expected>1)throw new IllegalArgumentException("VALUE_OUT_OF_RANGE");
        if(relative&&(!Double.isFinite(r.get("expectedCurrent").getAsDouble())||tol!=1e-6))throw new IllegalArgumentException("INVALID_PRECONDITIONS");
        if(r.has("expectedParameterName")&&!Objects.equals(p.get("name"),str(r,"expectedParameterName","")))throw new IllegalArgumentException("STALE_TARGET");
        if(r.has("expectedCurrent")&&!equal(previous,plain(r.get("expectedCurrent")),tol))throw new IllegalArgumentException("CONCURRENT_CHANGE");
        if(flag(r,"dryRun")){respond(str(r,"id",""),Map.of("success",true,"verified",false,"executed",false,"state","DRY_RUN","previous",previous,"requested",expected,"target",path+"/"+id));return;}
        // API contract: value is 0..resolution-1. Resolution 1 is invalid.
        long revision=number(p,"revision"),displayRevision=number(p,"displayRevision");boolean unchanged=relative?delta==0:equal(previous,expected,tol);LaterReadback readback=new LaterReadback(graph,pumpTick,()->context.equals(graph.context(path))&&boundDirect.getOrDefault(path,Map.of()).get(id)==p,()->p.get("normalized")!=null&&equal(p.get("normalized"),expected,tol)&&(unchanged||number(p,"revision")>revision)&&(!flag(r,"requiresDisplay")||unchanged||number(p,"displayRevision")>displayRevision));if(graph.evidence!=null)graph.evidence.previous(previous);if(!unchanged){Device target=(Device)graph.require(path);CommandEvidence.dispatch(graph.evidence,path+"/"+id,relative?"Device.incDirectParameterValueNormalized":"Device.setDirectParameterValueNormalized",()->{if(relative)target.incDirectParameterValueNormalized(id,delta*1048575.0,1048576);else target.setDirectParameterValueNormalized(id,expected*1048575.0,1048576);});}
        waitFor(r,()->readback.advance(pumpTick),()->{boolean ok=readback.verified()&&equal(p.get("normalized"),expected,tol)&&(unchanged||number(p,"revision")>revision)&&(!flag(r,"requiresDisplay")||unchanged||number(p,"displayRevision")>displayRevision);Map<String,Object> out=new LinkedHashMap<>(p);out.put("success",ok);out.put("verified",ok);out.put("executed",!unchanged);out.put("state",readback.state(ok));out.put("getterPasses",readback.passes);out.put("verificationScope","direct_parameter_observation_and_bound_project_scope");if(!ok)out.put("error",Map.of("code",readback.state(false),"message","Two later parameter observations or bound scope did not confirm setter effect."));out.put("previous",previous);out.put("requested",expected);out.put("actual",p.get("normalized"));out.put("target",path+"/"+id);out.put("context",context);return out;});
    }
    List<Object> readNotes(NoteCursorScope scope,int channel){if(channel<0||channel>15)throw new IllegalArgumentException("INVALID_NOTE");List<Object> notes=new ArrayList<>();Clip clip=scope.clip();graph.require(scope.path());for(int x=0;x<NOTE_WINDOW;x++)for(int y=0;y<128;y++){NoteStep step=clip.getStep(channel,x,y);if(!step.state().toString().equals("NoteOn"))continue;notes.add(Notes.read(step));}return notes;}
    void transformNotes(JsonObject r){
        if(Set.of("velocityTargets","durationTargets").contains(str(r,"action","")))throw new IllegalArgumentException("NOTE_TRANSFORM_TYPED_TOOL_REQUIRED");
        NoteCursorScope scope=NoteCursorScope.resolve(graph,r,this.clip,launcherSelection,true);
        NoteTransforms.Operation operation=new NoteTransforms.Operation(graph,scope,r,pumpTick,System.nanoTime());
        if(operation.done){respond(str(r,"id",""),operation.result());return;}
        waitFor(r,()->operation.observe(pumpTick,System.nanoTime()),operation::result);
    }
    void moveNoteOnsets(JsonObject r){
        if(!r.has("requireGenerationGuards")||!flag(r,"requireGenerationGuards")||!Set.of("moveStep","velocityTargets","durationTargets").contains(str(r,"action","")))throw new IllegalArgumentException("INVALID_PRECONDITIONS");
        NoteGenerationGuards.check(graph,r,extensionInstanceId);
        NoteCursorScope scope=NoteCursorScope.resolve(graph,r,this.clip,launcherSelection,true);
        Runnable rootNoteGuard;
        try{rootNoteGuard=NoteRootGuard.prepare(scope,r);}
        catch(IllegalArgumentException error){respond(str(r,"id",""),NoteTransforms.failed(error.getMessage(),"Wurzelnote oder vollständiger Vorwert vor dem ersten Move nicht bestätigt.",false));return;}
        catch(RuntimeException error){Map<String,Object> out=NoteTransforms.failed("NOTE_ANCHOR_READ_UNKNOWN","Öffentlicher Wurzelnoten-Getter vor dem ersten Move unbestätigt; kein Setter betreten.",false);out.put("guardExecutionUnknown",true);out.put("executionUnknown",false);out.put("nativeSetterCallsEntered",0);respond(str(r,"id",""),out);return;}
        NoteTransforms.Operation operation=new NoteTransforms.Operation(graph,scope,r,pumpTick,System.nanoTime(),()->{rootNoteGuard.run();NoteGenerationGuards.check(graph,r,extensionInstanceId);});
        if(operation.done){respond(str(r,"id",""),operation.result());return;}
        waitFor(r,()->operation.observe(pumpTick,System.nanoTime()),operation::result);
    }
    void readNoteGrid(JsonObject r){
        List<NoteGridScopes.Cell> cells=NoteGridScopes.requestedCells(r);
        NoteCursorScope scope=NoteCursorScope.resolve(graph,r,this.clip,launcherSelection,r.has("navigate"));
        int channel=r.has("channel")?r.get("channel").getAsInt():0;if(channel<0||channel>15)throw new IllegalArgumentException("INVALID_NOTE");
        Map<String,Object> navigation=r.has("navigate")?NoteGridScopes.navigate(graph,scope,r):null;
        if(navigation!=null&&Boolean.TRUE.equals(navigation.get("executionUnknown"))){Map<String,Object> out=new LinkedHashMap<>(navigation);out.put("success",false);out.put("error",Map.of("code","EXECUTION_UNKNOWN","message","Raster-API-Aufruf warf eine Exception; alter Notenkontext wurde vor Eintritt ungültig.","solution","Neuen Kontext unabhängig lesen; Navigation nicht wiederholen."));respond(str(r,"id",""),out);return;}
        NoteGridScopes.Readback readback=new NoteGridScopes.Readback(graph,scope,channel,pumpTick,System.nanoTime(),cells);
        waitFor(r,()->readback.observe(pumpTick,System.nanoTime()),()->readback.result(navigation));
    }
    void writeNotes(JsonObject r){
        NoteGenerationGuards.check(graph,r,extensionInstanceId);
        if(!flag(r,"confirm"))throw new IllegalArgumentException("CONFIRM_REQUIRED");NoteCursorScope scope=NoteCursorScope.resolve(graph,r,this.clip,launcherSelection,true);Clip clip=scope.clip();String context=scope.context();
        JsonArray notes=r.getAsJsonArray("notes");if(notes.size()<1||notes.size()>1024)throw new IllegalArgumentException("VALUE_OUT_OF_RANGE");
        Set<String> coordinates=new HashSet<>();for(JsonElement element:notes){JsonObject n=element.getAsJsonObject();int ch=Notes.channel(n),x=n.get("step").getAsInt(),y=n.get("pitch").getAsInt(),vel=n.get("velocity").getAsInt();double duration=n.get("duration").getAsDouble();if(x<0||x>=NOTE_WINDOW||y<0||y>127||vel<1||vel>127||!Double.isFinite(duration)||duration<=0)throw new IllegalArgumentException("INVALID_NOTE");if(!coordinates.add(ch+":"+x+":"+y))throw new IllegalArgumentException("DUPLICATE_NOTE_TARGET");if(!clip.getStep(ch,x,y).state().toString().equals("Empty"))throw new IllegalArgumentException("NOTE_OVERWRITE_REQUIRES_CLEAR");}
        if(flag(r,"dryRun")){respond(str(r,"id",""),Map.of("success",true,"verified",false,"executed",false,"state","DRY_RUN","count",notes.size()));return;}
        NoteGenerationGuards.check(graph,r,extensionInstanceId);if(r.has("requireGenerationGuards")&&!scope.current(graph))throw new IllegalArgumentException("STALE_TARGET");
        long rev=graph.revisions.getOrDefault(scope.path()+".notes",0L);
        for(JsonElement element:notes){JsonObject n=element.getAsJsonObject();NoteGenerationGuards.check(graph,r,extensionInstanceId);if(r.has("requireGenerationGuards")){if(!scope.current(graph))throw new IllegalArgumentException("STALE_TARGET");if(!clip.getStep(Notes.channel(n),n.get("step").getAsInt(),n.get("pitch").getAsInt()).state().toString().equals("Empty"))throw new IllegalArgumentException("NOTE_OVERWRITE_REQUIRES_CLEAR");}TrackedNoteCalls.writeStep(clip,n,graph.evidence,scope.path());}
        Notes.Readback written=new Notes.Readback(pumpTick,System.nanoTime());
        BooleanSupplier check=()->{boolean same=scope.current(graph);boolean match=same&&graph.revisions.getOrDefault(scope.path()+".notes",0L)>rev;if(match)for(JsonElement element:notes){JsonObject n=element.getAsJsonObject();NoteStep step=clip.getStep(Notes.channel(n),n.get("step").getAsInt(),n.get("pitch").getAsInt());if(!step.state().toString().equals("NoteOn")||!equal(step.velocity(),n.get("velocity").getAsDouble()/127.0,1e-5)||!equal(step.duration(),n.get("duration").getAsDouble(),1e-5))match=false;}boolean ok=written.observe(pumpTick,System.nanoTime(),same,match);return written.contextLost||ok;};
        waitFor(r,check,()->{boolean same=scope.current(graph),ok=same&&!written.contextLost&&written.matches>=2;List<Object> actual=new ArrayList<>();if(same&&!written.contextLost)for(JsonElement e:notes){JsonObject n=e.getAsJsonObject();Map<String,Object> value=Notes.read(clip.getStep(Notes.channel(n),n.get("step").getAsInt(),n.get("pitch").getAsInt()));actual.add(value);ok=ok&&value.get("state").equals("NoteOn")&&equal(value.get("velocity"),n.get("velocity").getAsDouble()/127.0,1e-5)&&equal(value.get("duration"),n.get("duration").getAsDouble(),1e-5);}same=same&&scope.current(graph);if(!same){ok=false;actual.clear();}Map<String,Object> result=new LinkedHashMap<>(Map.of("success",ok,"verified",ok,"executed",true,"state",ok?"TARGET_STATE_VERIFIED":"READBACK_MISMATCH","notes",actual,"context",context,"matchingReadTicks",written.matches,"contextUnchanged",same&&!written.contextLost,"verificationSource","public_getters_two_later_controller_ticks"));if(!same||written.contextLost)result.put("error",Map.of("code","STALE_TARGET","message","Noten-Cursorbindung während des Rücklesens geändert.","solution","Neue Bindung und Noten unabhängig lesen; keine Wiederholung oder Rollback."));return result;});
    }
    void writeAbsoluteMidiNote(JsonObject r)throws Exception{
        if(!flag(r,"confirm"))throw new IllegalArgumentException("CONFIRM_REQUIRED");
        if(!r.has("expectedExtensionInstanceId")||str(r,"expectedExtensionInstanceId","").isBlank())throw new IllegalArgumentException("INVALID_PRECONDITIONS");
        if(!str(r,"cursor","track").equals("track"))throw new IllegalArgumentException("INVALID_NOTE_CURSOR");
        checkExtensionInstance(r);if(r.has("preconditions"))checkPreconditions(graph,r.getAsJsonArray("preconditions"));
        AbsoluteMidiNote.Target target=AbsoluteMidiNote.parse(r);
        NoteCursorScope scope=NoteCursorScope.resolve(graph,r,this.clip,launcherSelection,true);
        if(!scope.cursor().equals("track")||scope.clip()!=this.clip||!(scope.clip() instanceof PinnableCursorClip pinned))throw new IllegalArgumentException("INVALID_NOTE_CURSOR");
        NoteOwnerScope.bound(graph,pinned);String path=scope.path(),anchor=graph.anchor(path),inputContext=scope.context();
        if(!inputContext.equals(str(r,"context","")))throw new IllegalArgumentException("STALE_TARGET");
        if(flag(r,"dryRun")){respond(str(r,"id",""),Map.of("success",true,"verified",false,"executed",false,"state","DRY_RUN","midiNote",target.midiNote(),"gridCoordinate",Map.of("step",target.step(),"pitch",target.gridY()),"keyOriginWouldBe","Clip.scrollToKey(midiNote) maps midiNote to y=0"));return;}

        boolean[] ownGridNavigationReturned={false};
        BooleanSupplier stable=()->absoluteMidiScopeCurrent(r,path,anchor,pinned,ownGridNavigationReturned[0]);
        if(!stable.getAsBoolean())throw new IllegalArgumentException("STALE_TARGET");
        invokeNoteKeyOrigin(path,scope.clip(),target.midiNote());
        NoteGridScopes.KeyOrigin writeOrigin=graph.noteGrids.keyOriginAtY0(scope.clip());
        if(writeOrigin==null||writeOrigin.midiNote()!=target.midiNote())throw new IllegalArgumentException("KEY_ORIGIN_UNKNOWN");
        ownGridNavigationReturned[0]=true;
        if(!stable.getAsBoolean()||!graph.noteGrids.keyOriginMatches(scope.clip(),target.midiNote(),writeOrigin.revision()))throw new IllegalArgumentException("STALE_TARGET");
        if(!scope.clip().getStep(target.channel(),target.step(),target.gridY()).state().toString().equals("Empty"))throw new IllegalArgumentException("NOTE_OVERWRITE_REQUIRES_CLEAR");
        if(!stable.getAsBoolean()||!graph.noteGrids.keyOriginMatches(scope.clip(),target.midiNote(),writeOrigin.revision()))throw new IllegalArgumentException("STALE_TARGET");

        long notesRevision=graph.revisions.getOrDefault(path+".notes",0L);
        TrackedNoteCalls.writeStep(scope.clip(),target.gridWrite(),graph.evidence,path);
        if(!stable.getAsBoolean()){
            Map<String,Object> result=new LinkedHashMap<>();result.put("success",false);result.put("verified",false);result.put("executed",true);result.put("state","SCOPE_CHANGED_AFTER_WRITE");result.put("midiNote",target.midiNote());
            result.put("absolutePitchContractMatched",false);result.put("absolutePitchIndependentlyRead",false);result.put("localCellReadbackVerified",false);result.put("noAutomaticRetry",true);result.put("context",graph.context(path));
            result.put("error",Map.of("code","STALE_TARGET","message","Noten-Setter kehrte zurück, aber der gepinnte Clip-Scope änderte sich.","solution","Zielzustand unabhängig lesen; nicht automatisch wiederholen."));respond(str(r,"id",""),result);return;
        }
        // Re-anchor after the write. Later NoteStep reads at y=0 now have a fresh,
        // documented absolute-key origin rather than reusing the write cursor claim.
        invokeNoteKeyOrigin(path,scope.clip(),target.midiNote());
        NoteGridScopes.KeyOrigin readOrigin=graph.noteGrids.keyOriginAtY0(scope.clip());
        if(readOrigin==null||readOrigin.midiNote()!=target.midiNote())throw new IllegalArgumentException("KEY_ORIGIN_UNKNOWN");
        long readOriginRevision=readOrigin.revision();String readContext=graph.context(path);
        Notes.Readback readback=new Notes.Readback(pumpTick,System.nanoTime());
        BooleanSupplier check=()->{
            boolean same=stable.getAsBoolean()&&readContext.equals(graph.context(path))&&graph.noteGrids.keyOriginMatches(scope.clip(),target.midiNote(),readOriginRevision);
            if(!same)readback.contextLost=true;
            boolean matches=same&&graph.revisions.getOrDefault(path+".notes",0L)>notesRevision&&target.matches(scope.clip().getStep(target.channel(),target.step(),target.gridY()));
            boolean observed=readback.observe(pumpTick,System.nanoTime(),same,matches);
            return readback.contextLost||observed;
        };
        waitFor(r,check,()->{
            boolean same=stable.getAsBoolean()&&readContext.equals(graph.context(path))&&graph.noteGrids.keyOriginMatches(scope.clip(),target.midiNote(),readOriginRevision);
            NoteStep actualStep=same?scope.clip().getStep(target.channel(),target.step(),target.gridY()):null;
            boolean ok=same&&!readback.contextLost&&readback.matches>=2&&graph.revisions.getOrDefault(path+".notes",0L)>notesRevision&&target.matches(actualStep);
            Map<String,Object> result=AbsoluteMidiNote.readbackResult(ok);
            result.put("midiNote",target.midiNote());result.put("gridCoordinate",Map.of("step",target.step(),"pitch",target.gridY()));result.put("actual",same?target.read(actualStep):null);
            result.put("absolutePitchContractMatched",ok);result.put("absolutePitchIndependentlyRead",false);result.put("localCellReadbackVerified",ok);
            result.put("keyOriginEvidence",Map.of("method","Clip.scrollToKey","midiNoteAtY0",target.midiNote(),"invocationReturned",true,"reanchoredAfterWrite",true,"originRevision",readOriginRevision,"independentlyRead",false));
            result.put("matchingReadTicks",readback.matches);result.put("context",graph.context(path));result.put("verificationSource","pinned_track_scope_plus_key_origin_plus_two_later_public_NoteStep_getters");
            result.put("independentCursorVerified",false);result.put("persistenceVerified",false);result.put("audioVerified",false);result.put("noAutomaticRetry",true);
            if(!same||readback.contextLost)result.put("error",Map.of("code","STALE_TARGET","message","Key-Origin oder gepinnter Clip-Scope änderte sich während des Readbacks.","solution","Notenkontext neu lesen; nicht automatisch wiederholen."));
            return result;
        });
    }
    void invokeNoteKeyOrigin(String path,Clip target,int midiNote)throws Exception{
        JsonArray args=new JsonArray();args.add(midiNote);NoteGridScopes.validate("scrollToKey",args);
        Method method=graph.resolveMethod(path,"scrollToKey",args,"");graph.invoke(path,method,args);
    }
    boolean absoluteMidiScopeCurrent(JsonObject request,String path,String anchor,PinnableCursorClip pinned,boolean ownGridNavigationReturned){
        try{
            checkExtensionInstance(request);
            if(request.has("preconditions")){
                JsonArray conditions=request.getAsJsonArray("preconditions");
                if(ownGridNavigationReturned)conditions=NoteGridScopes.rebaseOwnGridRevision(conditions,graph::context);
                checkPreconditions(graph,conditions);
            }
            if(graph.trackNoteBindingInvalidated||graph.nodes.get(path)!=pinned||!pinned.isPinned().get())return false;
            NoteOwnerScope.bound(graph,pinned);return anchor.equals(graph.anchor(path));
        }
        catch(RuntimeException error){return false;}
    }
    boolean noteEditGuardsCurrent(JsonObject r){
        try{checkExtensionInstance(r);checkPreconditions(graph,r.has("preconditions")?r.getAsJsonArray("preconditions"):new JsonArray());return true;}
        catch(IllegalArgumentException error){return false;}
    }
    void editNotes(JsonObject r,boolean delete){
        if(!flag(r,"confirm"))throw new IllegalArgumentException("CONFIRM_REQUIRED");
        checkExtensionInstance(r);checkPreconditions(graph,r.has("preconditions")?r.getAsJsonArray("preconditions"):new JsonArray());
        NoteCursorScope scope=NoteCursorScope.resolve(graph,r,this.clip,launcherSelection,true);Clip clip=scope.clip();String context=scope.context();
        JsonArray changes=r.getAsJsonArray("notes");if(changes.size()<1||changes.size()>256)throw new IllegalArgumentException("INVALID_NOTE");List<NoteStep> targets=new ArrayList<>();List<Object> previous=new ArrayList<>();Set<String> coordinates=new HashSet<>();
        for(JsonElement element:changes){JsonObject item=element.getAsJsonObject();int channel=Notes.channel(item),x=item.get("step").getAsInt(),y=item.get("pitch").getAsInt();if(x<0||x>=NOTE_WINDOW||y<0||y>127)throw new IllegalArgumentException("INVALID_NOTE");if(!coordinates.add(channel+":"+x+":"+y))throw new IllegalArgumentException("DUPLICATE_NOTE_TARGET");NoteStep target=clip.getStep(channel,x,y);if(!target.state().toString().equals("NoteOn"))throw new IllegalArgumentException("NOTE_NOT_FOUND");Map<String,Object> before=Notes.read(target);if(!item.has("expectedCurrent")||item.getAsJsonObject("expectedCurrent").size()==0||!Notes.matches(before,item.getAsJsonObject("expectedCurrent")))throw new IllegalArgumentException("CONCURRENT_CHANGE");if(item.getAsJsonObject("expectedCurrent").has("pressure")&&!equal(before.get("pressure"),plain(item.getAsJsonObject("expectedCurrent").get("pressure")),0.0))throw new IllegalArgumentException("CONCURRENT_CHANGE");if(!delete)Notes.validate(item.getAsJsonObject("changes"));targets.add(target);previous.add(before);}
        JsonArray effectiveChanges=delete?changes:Notes.withPreservedPressure(changes,previous);
        JsonArray gainTransitions=delete?new JsonArray():Notes.gainTransitions(effectiveChanges,previous);
        if(flag(r,"dryRun")){respond(str(r,"id",""),Map.of("success",true,"verified",false,"executed",false,"state","DRY_RUN","previous",previous,"context",context,"effectiveChanges",plain(effectiveChanges),"gainTransitions",plain(gainTransitions)));return;}
        long rev=graph.revisions.getOrDefault(scope.path()+".notes",0L);
        if(graph.evidence!=null){graph.evidence.previous(previous);if(delete)graph.evidence.beforeUntrackedMutation();}
        Notes.EditSequence sequence=delete?null:new Notes.EditSequence(clip,effectiveChanges,gainTransitions,pumpTick,System.nanoTime(),graph.evidence,scope.path());
        Map<String,Object> dispatch=delete?Notes.dispatchEdit(clip,targets,changes,true):sequence.unknown==null?Map.of("executed",true):sequence.unknown;
        if(Boolean.TRUE.equals(dispatch.get("executionUnknown"))){Map<String,Object> unknown=new LinkedHashMap<>(dispatch);unknown.put("previous",previous);unknown.put("requested",plain(changes));unknown.put("gainTransitions",plain(gainTransitions));unknown.put("context",context);unknown.put("target",scope.path()+".notes");unknown.put("apiCall",delete?"Clip.clearStep(channel,x,y)":"NoteStep.set<Property>");respond(str(r,"id",""),unknown);return;}
        Notes.Readback readback=new Notes.Readback(pumpTick,System.nanoTime());
        BooleanSupplier check=()->{boolean sameContext=scope.current(graph)&&noteEditGuardsCurrent(r);if(sequence!=null)return sequence.observe(pumpTick,System.nanoTime(),sameContext,System.currentTimeMillis()+250<r.get("deadline").getAsLong());boolean fieldsMatch=sameContext;if(sameContext)for(NoteStep old:targets)if(!clip.getStep(old.channel(),old.x(),old.y()).state().toString().equals("Empty"))fieldsMatch=false;boolean ok=readback.observe(pumpTick,System.nanoTime(),sameContext,fieldsMatch);return readback.contextLost||ok;};
        Supplier<Object> response=()->{
            // A deadline response must only read; it cannot dispatch the next property.
            boolean sameContext=scope.current(graph),verified=sequence==null?readback.matches>=2&&!readback.contextLost&&sameContext:sequence.verified&&sameContext;List<Object> actual=new ArrayList<>(),mismatches=new ArrayList<>();
            if(sameContext&&!(sequence==null?readback:sequence.readback).contextLost)for(int i=0;i<targets.size();i++){
                NoteStep n=targets.get(i);Map<String,Object> values=Notes.read(clip.getStep(n.channel(),n.x(),n.y()));actual.add(values);
                List<Object> fields=delete?values.get("state").equals("Empty")?List.of():List.of(Map.of("property","state","requested","Empty","actual",values.get("state"))):Notes.differences(values,effectiveChanges.get(i).getAsJsonObject().getAsJsonObject("changes"));
                if(!fields.isEmpty())mismatches.add(Map.of("channel",n.channel(),"step",n.x(),"pitch",n.y(),"fields",fields));
            }
            sameContext=sameContext&&scope.current(graph);if(!sameContext){actual.clear();mismatches.clear();}verified=verified&&sameContext&&mismatches.isEmpty();
            Map<String,Object> result=new LinkedHashMap<>();result.put("success",verified);result.put("verified",verified);result.put("executed",true);result.put("state",verified?"TARGET_STATE_VERIFIED":"READBACK_MISMATCH");result.put("previous",previous);result.put("requested",plain(changes));result.put("actual",actual);result.put("context",context);result.put("contextUnchanged",sameContext);result.put("mismatches",mismatches);result.put("target",scope.path()+".notes");result.put("apiCall",delete?"Clip.clearStep(channel,x,y)":"NoteStep.set<Property>");
            result.put("effectiveChanges",plain(effectiveChanges));
            result.put("gainTransitions",plain(gainTransitions));
            Notes.Readback proof=sequence==null?readback:sequence.readback;result.put("verificationSource","public_getters_two_later_controller_ticks");result.put("matchingReadTicks",proof.matches);result.put("noteGridObserverAdvanced",graph.revisions.getOrDefault(scope.path()+".notes",0L)>rev);if(sequence!=null){result.put("propertyStagesDispatched",sequence.index+1);result.put("propertyStagesPlanned",sequence.keys.size());if(sequence.unknown!=null){result.putAll(sequence.unknown);return result;}}
            if(!verified)result.put("error",Map.of("code",sameContext&&!proof.contextLost?"READBACK_MISMATCH":"STALE_TARGET","message",sameContext&&!proof.contextLost?"Die angeforderten Notenwerte wurden nicht in zwei späteren Controller-Zyklen bestätigt.":"Der Clip-Kontext hat sich während der Prüfung geändert.","solution","Aktuelle Notenwerte und Clip-Kontext lesen; Feldabweichungen prüfen. Bereits gesendete Änderungen werden nicht zurückgerollt oder wiederholt."));
            Notes.restrictCursorVerification(result,effectiveChanges,delete);
            return result;
        };
        pending=new Pending(r.get("id").getAsString(),Math.min(r.get("deadline").getAsLong()-100,System.currentTimeMillis()+9000),check,response,graph.evidence,requestConnection(r));
    }
    static Map<String,Object> invokeAction(Graph graph,Application application,JsonObject r){
        return invokeAction(graph,application,r,null);
    }
    static Map<String,Object> invokeAction(Graph graph,Application application,JsonObject r,SelectionScopes selections){
        return invokeAction(graph,application,r,selections,null);
    }
    static Map<String,Object> invokeAction(Graph graph,Application application,JsonObject r,SelectionScopes selections,ActionSelectionScope actionSelections){
        Action action;
        Map<String,Object> selectionProof=Map.of();
        try{if(!flag(r,"confirm"))throw new IllegalArgumentException("CONFIRM_REQUIRED");checkPreconditions(graph,r.has("preconditions")?r.getAsJsonArray("preconditions"):new JsonArray());if(r.has("editorSelectionGuard")){if(selections==null)throw new IllegalArgumentException("BINDING_NOT_CONFIGURED");selectionProof=actionSelections!=null?actionSelections.guard(graph,selections,r.getAsJsonObject("editorSelectionGuard")):selections.actionGuard(graph,r.getAsJsonObject("editorSelectionGuard"));}action=ApiFailurePolicy.publicCall(()->application.getAction(str(r,"actionId","")));if(action==null)throw new IllegalArgumentException("ACTION_NOT_FOUND");}
        catch(Exception e){return ApiFailurePolicy.rejected(e,null,"action");}
        if(flag(r,"dryRun"))return Map.of("success",true,"verified",false,"executed",false,"state","DRY_RUN","action",action.getId(),"selectionGuard",selectionProof);
        try{action.invoke();return Map.of("success",false,"verified",false,"executed",true,"state","COMMAND_EXECUTED","selectionGuard",selectionProof,"reason","Action has no provable target state; inspect its specific effect.");}
        catch(Exception e){Map<String,Object> result=new LinkedHashMap<>();result.put("success",false);result.put("verified",false);result.put("state","EXECUTION_UNKNOWN");result.put("executed",null);result.put("executionUnknown",true);result.put("error",Map.of("code","EXECUTION_UNKNOWN","message","Action dispatch failed; inspect target state before another mutation."));return result;}
    }
    @Override public void flush() {}
    @Override public void exit(){running=false;midi.closeLifecycle();network.close();}
}
