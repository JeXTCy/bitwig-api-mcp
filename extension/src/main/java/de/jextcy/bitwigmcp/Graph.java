package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.bitwig.extension.controller.api.Parameter;
import com.bitwig.extension.callback.*;
import com.google.gson.*;
import java.lang.reflect.*;
import java.util.*;
import java.util.function.Supplier;

/** Only documented public API interfaces; never implementation classes or arbitrary classes. */
final class Graph {
    NoteOwnerScope.Binding noteOwnerBinding;boolean noteOwnerInitAttempted;
    final Map<String,ChannelMeterBinding.Binding> channelMeterBindings=new LinkedHashMap<>();
    PunchRecordingRegion.Binding punchRecordingBinding;boolean punchRecordingInitAttempted,punchRecordingWritesUncertain;
    final Set<Object> guardedPunchRecordingValues=Collections.newSetFromMap(new IdentityHashMap<>());
    TrackMonitoringState.Binding trackMonitoringBinding;boolean trackMonitoringInitAttempted,trackMonitoringWritesUncertain;
    final Set<Object> guardedTrackMonitoringValues=Collections.newSetFromMap(new IdentityHashMap<>());
    final Map<String,Map<String,Object>> initDimensions=new LinkedHashMap<>();
    MasterWindow.Binding masterWindow;boolean masterWindowInitAttempted;
    DeviceBankWindow.Binding deviceBankWindow;boolean deviceBankWindowInitAttempted;DeviceBankWindow.InitEvidence deviceBankInitEvidence;
    TimeSignatureState.Binding timeSignatureBinding;boolean timeSignatureInitAttempted,timeSignatureWritesUncertain;
    final Map<String,PerformanceMixState.Binding> performanceMixBindings=new LinkedHashMap<>();boolean performanceMixInitAttempted,performanceMixWritesUncertain;
    final Set<Object> guardedPerformanceMixValues=Collections.newSetFromMap(new IdentityHashMap<>());
    TransportPreferences.Binding transportPreferences;boolean transportPreferencesInitAttempted,transportPreferenceWritesUncertain;
    final Set<Object> guardedTransportPreferenceValues=Collections.newSetFromMap(new IdentityHashMap<>());
    ArrangerLoopState.Binding arrangerLoopBinding;boolean arrangerLoopInitAttempted,arrangerLoopWritesUncertain;
    final Set<Object> guardedArrangerLoopValues=Collections.newSetFromMap(new IdentityHashMap<>());
    final Set<Object> guardedDeviceBanks=Collections.newSetFromMap(new IdentityHashMap<>()),guardedDeviceBankValues=Collections.newSetFromMap(new IdentityHashMap<>());
    final Set<Object> guardedTrackBanks=Collections.newSetFromMap(new IdentityHashMap<>()),guardedTrackBankValues=Collections.newSetFromMap(new IdentityHashMap<>());
    TrackBankWindow.Bindings trackBankWindows;
    LauncherWindow.Bindings launcherWindows;boolean launcherWindowInitAttempted;
    boolean trackBankWindowInitAttempted;
    MasterRecording.Binding masterRecordingBinding;
    boolean masterRecordingInitAttempted,masterRecordingWritesUncertain;
    LauncherDefaults.Binding launcherDefaultsBinding;
    boolean launcherDefaultsWritesUncertain;
    WorkspaceUi.Binding workspaceUiBinding;
    boolean workspaceUiWritesUncertain;
    ChainSelectorControl.Binding chainSelectorBinding;boolean chainSelectorInitAttempted,chainSelectorWritesUncertain,chainSelectorContextConsumed;
    long chainSelectorReadGeneration;String chainSelectorLastContext;
    final Set<Object> chainSelectorGuardedValues=Collections.newSetFromMap(new IdentityHashMap<>());
    TransportContinue.Binding transportContinueBinding;boolean transportContinueWritesUncertain,transportContinueContextConsumed;
    long transportContinueReadGeneration;String transportContinueLastContext;
    TransportRestart.Binding transportRestartBinding;
    boolean transportRestartWritesUncertain,transportRestartContextConsumed;
    long transportRestartReadGeneration;String transportRestartLastContext;
    RangedValue cueLaunchTempoValue;
    boolean cueLaunchWritesUncertain,cueLaunchContextConsumed;
    long cueLaunchReadGeneration;String cueLaunchLastContext;
    CueStructure.Binding cueStructureBinding;
    boolean cueStructureWritesUncertain;
    final Set<String> cueStructureUsedContexts=new LinkedHashSet<>();
    long browserQueryRevision;
    boolean browserResultWritesUncertain;
    LauncherActivity.Bindings launcherActivity;
    boolean sceneCaptureWritesUncertain;
    final Set<String> sceneCaptureUsedContexts=new LinkedHashSet<>();
    final Map<String,ClipPlaybackSettings.Bindings> clipPlaybackSettings=new LinkedHashMap<>();
    boolean clipPlaybackSettingsWritesUncertain;
    boolean noteSelectionWritesUncertain;
    boolean clipDuplicateWritesUncertain;
    final Set<String> clipDuplicateUsedContexts=new LinkedHashSet<>();
    final Map<String,ClipContentDuplicate.Binding> clipContentDuplicates=new LinkedHashMap<>();
    final Map<String,ClipPlayhead.Binding> clipPlayheads=new LinkedHashMap<>();
    LauncherClipBrowser.Binding launcherClipBrowser;
    LauncherClipBrowser.Ticket launcherClipBrowserTicket;
    long launcherClipBrowserGeneration;boolean launcherClipBrowserWritesUncertain;
    TrackChainBrowserState.Binding trackChainBrowserBinding;
    boolean trackChainBrowserReadUnknown,trackChainBrowserWritesUncertain;
    long trackChainBrowserGeneration;
    TrackChainBrowser.Ticket trackChainBrowserTicket;
    TrackChainBrowser.Origin trackChainBrowserOrigin;
    BrowserDeviceCommit.Origin browserCommitOrigin;
    ExtendedCommitChain.Bindings extendedCommitChain;
    SiblingCommitChain.Bindings siblingCommitChain;
    DeviceContainerNavigation.Bindings deviceContainerBindings;
    boolean deviceContainerWritesUncertain;
    final Map<String,DeviceContainerWindow.Epoch> deviceContainerWindowEpochs=new LinkedHashMap<>();
    final DrumPadControl.Observations drumPadObservations=new DrumPadControl.Observations();
    final String drumPadMixSessionId=UUID.randomUUID().toString();
    final Map<String,DrumPadMix.BindingIdentity> drumPadMixBindingIdentities=new HashMap<>();
    final String grooveProfileSessionId=UUID.randomUUID().toString();
    final Map<String,GrooveProfile.Binding> grooveProfileBindings=new HashMap<>();
    final String projectMixSessionId=UUID.randomUUID().toString();
    final Map<String,ProjectMix.BindingIdentity> projectMixBindingIdentities=new HashMap<>();
    final String transportNavigationSessionId=UUID.randomUUID().toString();
    final String parameterResetSessionId=UUID.randomUUID().toString();
    final String markerBindingSessionId=UUID.randomUUID().toString();
    CommandEvidence.Frame evidence;
    final Map<String,Object> nodes = new LinkedHashMap<>();
    final Map<String,Long> revisions = new HashMap<>();
    final Map<String,Integer> depths = new HashMap<>();
    final Set<Object> channelsWithSends=Collections.newSetFromMap(new IdentityHashMap<>());
    final Set<Value> interestedValues=Collections.newSetFromMap(new IdentityHashMap<>());
    final Set<String> changed = new LinkedHashSet<>();
    final List<String> initializationWarnings = new ArrayList<>();
    final Gson json = new GsonBuilder().serializeNulls().create();
    static final String API = "com.bitwig.extension.controller.api.";
    // The measured native topology already has 31,474 handles before the late
    // bounded chain/container initializers. LateInitBudgetTest covers their
    // combined allocation and verifies that real overflow remains fail closed.
    static final int MAX_HANDLES=36000;
    boolean trackNoteBindingInvalidated;
    final NoteGridScopes noteGrids=new NoteGridScopes();
    final DevicePresets presets=new DevicePresets();
    boolean eventObservationGap;
    // Bounded for registered callback paths plus one direct-parameter-list path
    // per registered device and the two explicit note observer paths. Drain rate,
    // revision tracking and real overflow failure remain unchanged.
    static final int EVENT_PATH_CAPACITY=2*MAX_HANDLES+2;
    long droppedChangeNotifications;int changedPendingHighWater;
    Map<String,Object> observationQueueStatus(){
        return Map.of("pending",changed.size(),"capacity",EVENT_PATH_CAPACITY,
            "pendingHighWater",Math.max(changedPendingHighWater,changed.size()),
            "droppedChangeNotifications",droppedChangeNotifications,
            "eventObservationGap",eventObservationGap,
            "coverage","Graph.bump outbound path queue only; no full callback or delivery coverage");
    }

    static void interfaces(Class<?> type, Set<Class<?>> result) {
        if (type == null) return;
        for (Class<?> i : type.getInterfaces()) { if (i.getName().startsWith(API)) result.add(i); interfaces(i, result); }
        interfaces(type.getSuperclass(), result);
    }
    static List<Method> methods(Object value) {
        Set<Class<?>> types = new LinkedHashSet<>(); interfaces(value.getClass(), types);
        Map<String,Method> methods = new TreeMap<>();
        for (Class<?> t : types) for (Method m : t.getMethods()) {
            if (!m.getDeclaringClass().getName().startsWith(API) || m.isBridge()) continue;
            methods.putIfAbsent(m.getName() + Arrays.toString(m.getParameterTypes()), m);
        }
        return new ArrayList<>(methods.values());
    }
    static Object valueObject(Object object) { return object instanceof Parameter parameter ? parameter.value() : object; }
    static Object receiver(Object object,Method method) {
        Object value=valueObject(object);
        return value!=object&&method.getDeclaringClass().isInstance(value)?value:object;
    }
    void register(String path, Object object, int depth) {
        if (object == null) return;
        boolean fresh=!nodes.containsKey(path);
        if(!fresh){if(depth<=depths.getOrDefault(path,0))return;object=nodes.get(path);}
        if(fresh&&nodes.size()>=MAX_HANDLES){if(!initializationWarnings.contains("HANDLE_LIMIT_EXCEEDED"))initializationWarnings.add("HANDLE_LIMIT_EXCEEDED");return;}
        depths.put(path,depth);
        if(fresh){
        nodes.put(path, object); revisions.put(path, 0L);
        TrackBankGuards.registered(this,path,object);
        if (object instanceof ObjectProxy proxy) proxy.exists().markInterested();
        if (object instanceof Channel channel) {channel.channelId().markInterested();channel.name().markInterested();}
        if (object instanceof Device device) {device.name().markInterested();device.position().markInterested();}
        if (object instanceof ClipLauncherSlotOrScene slot) {slot.sceneIndex().markInterested();slot.name().markInterested();}
        if(object instanceof Clip clip){try{clip.getTrack().channelId().markInterested();clip.clipLauncherSlot().sceneIndex().markInterested();clip.clipLauncherSlot().name().markInterested();clip.clipLauncherSlot().exists().markInterested();}catch(Exception error){initializationWarnings.add("CLIP_IDENTITY_PARTIAL: "+path);}}
        if (valueObject(object) instanceof Value value) {
            value.markInterested();
            interestedValues.add(value);
            if (value instanceof BooleanValue) value.addValueObserver((BooleanValueChangedCallback) x -> bump(path));
            else if (value instanceof IntegerValue) value.addValueObserver((IntegerValueChangedCallback) x -> bump(path));
            else if (value instanceof RangedValue) value.addValueObserver((DoubleValueChangedCallback) x -> bump(path));
            else if (value instanceof DoubleValue) value.addValueObserver((DoubleValueChangedCallback) x -> bump(path));
            else if (value instanceof StringValue) value.addValueObserver((StringValueChangedCallback) x -> bump(path));
            else if (value instanceof PlayingNoteArrayValue) value.addValueObserver((ObjectValueChangedCallback) x -> bump(path));
            else if (value instanceof StringArrayValue) value.addValueObserver((StringArrayValueChangedCallback) x -> bump(path));
            else if (value instanceof EnumValue) value.addValueObserver((EnumValueChangedCallback) x -> bump(path));
            else if (value instanceof ColorValue) value.addValueObserver((ColorValueChangedCallback) (r,g,b) -> bump(path));
            else if (value instanceof TimeSignatureValue) value.addValueObserver((StringValueChangedCallback) x -> bump(path));
            if(value instanceof RangedValue ranged)register(path+".displayedValue",ranged.displayedValue(),0);
        }
        }
        if (depth <= 0) return;
        if(object instanceof Bank bank)BankRegistration.generic(this,path,bank,depth);
        for (Method m : methods(object)) {
            if (m.getParameterCount() != 0 || !m.getReturnType().getName().startsWith(API)) continue;
            if (m.isAnnotationPresent(Deprecated.class) || m.getName().startsWith("create") || m.getName().endsWith("Action") || m.getName().contains("Binding")) continue;
            if(m.getName().equals("sendBank")&&object instanceof Channel&&!channelsWithSends.contains(object))continue;
            // Cyclic relationships and cursor factories are explicitly registered below by Extension.
            if (Set.of("deviceChain", "getDeviceChain", "getTrack", "getCursorSlot", "getPrimaryDevice", "getPrimaryInstrument").contains(m.getName())) continue;
            try { register(path + "." + m.getName(), m.invoke(receiver(object,m)), depth - 1); }
            catch (Exception e) { if (initializationWarnings.size() < 100) initializationWarnings.add(path + "." + m.getName() + ": " + e.getClass().getSimpleName()); }
        }
    }
    void bump(String path) { if(path.startsWith("browserFilters.")||path.startsWith("popupBrowser."))browserQueryRevision++;revisions.compute(path, (k,v) -> v == null ? 1L : v + 1L); if(changed.contains(path)||changed.size()<EVENT_PATH_CAPACITY)changed.add(path);else {eventObservationGap=true;if(droppedChangeNotifications<Long.MAX_VALUE)droppedChangeNotifications++;}changedPendingHighWater=Math.max(changedPendingHighWater,changed.size()); }
    Object require(String path) {
        if(path.startsWith("arrangerClip."))throw new IllegalArgumentException("TARGET_IDENTITY_UNAVAILABLE: arranger cursor descendants have no stable clip addressing in this binding");
        Object object = nodes.get(path);
        if (object == null) throw new IllegalArgumentException("HANDLE_NOT_FOUND: " + path);
        boolean metadata=Set.of("exists","isPinned","scrollPosition","itemCount").contains(path.substring(path.lastIndexOf('.')+1))||path.equals("noteOwner.channelId")&&object instanceof StringValue||(path.matches("(?:cursorDevice|deviceProbe)\\.equals\\..+")||MoveScopes.cursorEquality(path))&&object instanceof BooleanValue;
        for (String p = path; !p.isEmpty();) {
            Object ancestor = nodes.get(p);
            inspectBinding(p,ancestor);
            if (!metadata&&ancestor instanceof ObjectProxy proxy) {
                BooleanValue exists=inspectApi(p+".exists","ObjectProxy.exists()",proxy::exists);
                boolean present=inspectApi(p+".exists","BooleanValue.get()",exists::get);
                if(!present)throw new IllegalArgumentException("TARGET_NOT_FOUND: " + p);
            }
            int end = p.lastIndexOf('.'); if (end < 0) break; p = p.substring(0, end);
        }
        return object;
    }
    Object read(String path, String mode) {
        CommandEvidence.Frame frame=evidence;
        Object registered;
        try { registered=require(path); }
        catch(RuntimeException error) { if(frame!=null&&frame.genericInspect)frame.inspectProblem("CONTEXT_READ_UNAVAILABLE:"+path); throw error; }
        Object o = valueObject(registered);
        if(o instanceof Value&&revisions.getOrDefault(path,0L)==0){if(frame!=null&&frame.genericInspect)frame.inspectProblem("VALUE_NOT_READY:"+path);throw new IllegalArgumentException("OBSERVATION_NOT_READY: "+path);}
        if (o instanceof RangedValue v) return "raw".equals(mode) ? readGetter(path,"RangedValue.getRaw",v::getRaw) : readGetter(path,"RangedValue.get",v::get);
        if (o instanceof BooleanValue v) return readGetter(path,"BooleanValue.get",v::get);
        if (o instanceof IntegerValue v) return readGetter(path,"IntegerValue.get",v::get);
        if (o instanceof DoubleValue v) return readGetter(path,"DoubleValue.get",v::get);
        if (o instanceof StringValue v) return readGetter(path,"StringValue.get",v::get);
        if (o instanceof PlayingNoteArrayValue v) return PlayingNotes.snapshot(this,path,v).get("value");
        if (o instanceof StringArrayValue v) return readGetter(path,"StringArrayValue.get",v::get);
        if (o instanceof EnumValue v) return readGetter(path,"EnumValue.get",v::get);
        if (o instanceof ColorValue v) return List.of(((Number)readGetter(path,"ColorValue.red",v::red)).doubleValue(),((Number)readGetter(path,"ColorValue.green",v::green)).doubleValue(),((Number)readGetter(path,"ColorValue.blue",v::blue)).doubleValue(),((Number)readGetter(path,"ColorValue.alpha",v::alpha)).doubleValue());
        if (o instanceof TimeSignatureValue v) return readGetter(path,"TimeSignatureValue.get",v::get);
        throw new IllegalArgumentException("READBACK_UNAVAILABLE: use inspect for object handles");
    }
    /** Track requested reads plus every observed Value read made by generic Inspect context. */
    Object readGetter(String path,String api,java.util.function.Supplier<?> getter){
        CommandEvidence.Frame frame=evidence;boolean requested=frame!=null&&(frame.valueRead&&path.equals(frame.readTarget)||frame.bankRead&&(path.equals(frame.readTarget)||path.startsWith(frame.readTarget+"."))||frame.applicationInspect||frame.genericInspect);
        if(frame!=null&&frame.genericInspect){Object receiver=nodes.get(path);long revision=revisions.getOrDefault(path,0L);Object value=valueObject(receiver);if(receiver==null||!(value instanceof Value)||revision<=0||!interestedValues.contains(value)){frame.inspectProblem("VALUE_NOT_READY:"+path);throw new IllegalArgumentException("OBSERVATION_NOT_READY: "+path);}frame.observeInspectValue(path,receiver,revision);}
        if(requested)frame.enter(path,api);Object value=getter.get();if(requested)frame.returned();return value;
    }
    <T> T inspectApi(String path,String api,Supplier<T> getter){
        CommandEvidence.Frame frame=evidence;if(frame==null||!frame.genericInspect)return getter.get();
        boolean bound=nodes.containsKey(path);Object expected=bound?nodes.get(path):null;
        frame.enter(path,api);T value=getter.get();frame.returned();
        if(bound&&(value==null||!(value instanceof String)&&!(value instanceof Number)&&!(value instanceof Boolean)&&!value.getClass().isEnum()))frame.observeInspectObject(path,expected,value);
        return value;
    }
    void inspectBinding(String path,Object binding){CommandEvidence.Frame frame=evidence;if(frame!=null&&frame.genericInspect&&binding!=null)frame.observeInspectObject(path,binding,binding);}
    /** Dedicated admission sample: exactly one requested StringValue getter, no navigation/context reads. */
    Map<String,Object> scopeProbeValue(String path,String mode){
        if(!Set.of("project.getRootTrackGroup.channelId","application.projectName").contains(path)||!"normalized".equals(mode))
            throw new IllegalArgumentException("INVALID_SCOPE_PROBE");
        if(!(require(path) instanceof StringValue))throw new IllegalArgumentException("INVALID_SCOPE_PROBE_GETTER_TYPE");
        long before=revisions.getOrDefault(path,0L);
        if(before<=0)throw new IllegalArgumentException("OBSERVATION_NOT_READY: "+path);
        Object value=read(path,mode);
        if(revisions.getOrDefault(path,0L)!=before)throw new IllegalArgumentException("STALE_TARGET");
        Map<String,Object> result=new LinkedHashMap<>();
        result.put("target",path);result.put("value",value);result.put("observedRevision",before);
        result.put("readAt",System.currentTimeMillis());result.put("scopeProbe",true);
        return result;
    }
    Map<String,Object> value(String path, String mode) {
        if(valueObject(require(path)) instanceof PlayingNoteArrayValue notes)return PlayingNotes.snapshot(this,path,notes);
        Map<String,Object> result = new LinkedHashMap<>();
        result.put("target", path); result.put("value", read(path, mode)); result.put("observedRevision", revisions.get(path)); result.put("context", context(path));
        Object o = valueObject(require(path));
        if (o instanceof RangedValue r) { result.put("normalized", readGetter(path,"RangedValue.get",r::get)); result.put("raw", readGetter(path,"RangedValue.getRaw",r::getRaw)); result.put("display", readGetter(path+".displayedValue","StringValue.get",()->r.displayedValue().get())); result.put("rawRange", "undefined_by_api"); }
        result.put("readAt", System.currentTimeMillis()); return result;
    }
    void set(String path, JsonElement value, String mode) {
        if(arrangerCursorPath(path))throw new IllegalArgumentException("ARRANGER_CURSOR_READ_ONLY: arranger cursor has no stable clip addressing in this binding");
        ChainSelectorControl.genericGuard(this,nodes.get(path),"set");
        TrackBankGuards.set(this,path);
        SetValuePreflight.check(this,path,value,mode);
        Object o = valueObject(require(path));Runnable call;String api;
        if(o instanceof SettableRangedValue v){double n=value.getAsDouble();if(!Double.isFinite(n)||!"raw".equals(mode)&&(n<0||n>1))throw new IllegalArgumentException("VALUE_OUT_OF_RANGE");api="raw".equals(mode)?"SettableRangedValue.setRaw":"SettableRangedValue.setImmediately";call=()->{if("raw".equals(mode))v.setRaw(n);else v.setImmediately(n);};}
        else if(o instanceof SettableBooleanValue v){if(!value.isJsonPrimitive()||!value.getAsJsonPrimitive().isBoolean())throw new IllegalArgumentException("INVALID_VALUE");boolean b=value.getAsBoolean();api="SettableBooleanValue.set";call=()->v.set(b);}
        else if(o instanceof SettableIntegerValue v){double n=value.getAsDouble();if(n!=Math.rint(n)||n<Integer.MIN_VALUE||n>Integer.MAX_VALUE)throw new IllegalArgumentException("INVALID_VALUE");api="SettableIntegerValue.set";call=()->v.set((int)n);}
        else if(o instanceof SettableDoubleValue v){double n=value.getAsDouble();if(!Double.isFinite(n))throw new IllegalArgumentException("INVALID_VALUE");api="SettableDoubleValue.set";call=()->v.set(n);}
        else if(o instanceof SettableStringValue v){String s=value.getAsString();api="SettableStringValue.set";call=()->v.set(s);}
        else if(o instanceof SettableEnumValue v){String s=value.getAsString();api="SettableEnumValue.set";call=()->v.set(s);}
        else if(o instanceof TimeSignatureValue v){String s=value.getAsString();api="TimeSignatureValue.set";call=()->v.set(s);}
        else if(o instanceof SettableColorValue v){JsonArray a=value.getAsJsonArray();if(a.size()!=4)throw new IllegalArgumentException("INVALID_VALUE");double[] color=new double[4];for(int i=0;i<4;i++){color[i]=a.get(i).getAsDouble();if(!Double.isFinite(color[i])||color[i]<0||color[i]>1)throw new IllegalArgumentException("VALUE_OUT_OF_RANGE");}api="SettableColorValue.set";call=()->v.set(com.bitwig.extension.api.Color.fromRGBA(color[0],color[1],color[2],color[3]));}
        else throw new IllegalArgumentException("VALUE_READ_ONLY");
        CommandEvidence.dispatch(evidence,path,api,call);
    }

    Map<String,Object> inspect(String path) {
        Object object = nodes.get(path); if(object==null)throw new IllegalArgumentException("HANDLE_NOT_FOUND"); List<Map<String,Object>> methods = new ArrayList<>();
        for (Method m : methods(object)) {
            methods.add(Map.of("name",m.getName(),"signature",m.toGenericString(),"returnType",m.getReturnType().getSimpleName(),"parameters",Arrays.stream(m.getParameterTypes()).map(Class::getName).toList(),"deprecated",m.isAnnotationPresent(Deprecated.class),"callable",callable(m)&&!TrackBankGuards.guarded(this,path,object,m.getName())&&!ChainSelectorControl.guarded(this,object,m.getName())&&!TransportContinue.guarded(object,m.getName())));
        }
        return Map.of("target", path, "methods", methods, "children", nodes.keySet().stream().filter(p -> p.startsWith(path + ".") && !p.substring(path.length()+1).contains(".")).toList(), "context",context(path));
    }
    Map<String,Object> inspectReceipt(String path){
        CommandEvidence.Frame frame=evidence;
        if(frame==null||!frame.genericInspect||frame.entered!=0||frame.returned!=0||!frame.effects.isEmpty())throw new IllegalArgumentException("INVALID_INSPECT_RECEIPT_SCOPE");
        Object receiver=nodes.get(path);if(receiver==null)return frame.failure("HANDLE_NOT_FOUND","InspectHandleUnavailable");
        Map<String,Object> data;
        try{data=inspect(path);}catch(RuntimeException error){return frame.failure("READBACK_FAILED",error.getClass().getSimpleName());}
        if(nodes.get(path)!=receiver)frame.inspectContextComplete=false;
        if(!frame.inspectContextComplete)return frame.failure("READBACK_FAILED",frame.inspectContextFailure==null?"InspectGetterEvidenceIncomplete":frame.inspectContextFailure);
        if(!frame.inspectBindingsCurrent(nodes,revisions))return frame.failure("READBACK_FAILED","InspectBindingOrRevisionChanged");
        if(!frame.inspectCallsComplete())return frame.failure("READBACK_FAILED","InspectContextIncomplete");
        Map<String,Object> out=new LinkedHashMap<>();out.put("success",true);out.put("verified",true);out.put("executed",frame.executed());out.put("executionUnknown",false);out.put("state","TARGET_STATE_READ");out.put("target",path);out.put("executionScope","generic_inspect_context_api_calls_only");out.put("verificationScope","generic_handle_metadata_and_complete_context_api_call_returns_only");out.put("contextComplete",true);out.put("enteredApiCalls",frame.entered);out.put("returnedApiCalls",frame.returned);out.put("data",data);return out;
    }
    /** Narrow receipt for existing inspect(application), without changing any other inspect. */
    static final List<String> APPLICATION_INSPECT_CONTEXT=List.of("project.getRootTrackGroup.channelId","application.projectName","tracks.scrollPosition","cursorTrack.channelId","devices.scrollPosition");
    static String applicationInspectGetter(String path){return path.endsWith(".scrollPosition")?"IntegerValue.get":"StringValue.get";}
    Map<String,Object> inspectApplicationReceipt(){
        CommandEvidence.Frame frame=evidence;
        if(frame==null||!frame.applicationInspect||frame.entered!=0||frame.returned!=0||!frame.effects.isEmpty())throw new IllegalArgumentException("INVALID_INSPECT_RECEIPT_SCOPE");
        Object applicationReceiver=nodes.get("application");if(!(applicationReceiver instanceof Application))throw new IllegalArgumentException("HANDLE_NOT_FOUND");
        Map<String,Object> references=new LinkedHashMap<>();Map<String,Long> epochs=new LinkedHashMap<>();
        for(String key:APPLICATION_INSPECT_CONTEXT){
            Object ref=nodes.get(key);boolean integer=key.endsWith(".scrollPosition");
            if(integer?!(ref instanceof IntegerValue):!(ref instanceof StringValue))throw new IllegalArgumentException("INSPECT_CONTEXT_GETTER_UNAVAILABLE");
            long revision=revisions.getOrDefault(key,0L);
            if(revision<=0||!interestedValues.contains(ref))throw new IllegalArgumentException("OBSERVATION_NOT_READY");
            references.put(key,ref);epochs.put(key,revision);
        }
        Map<String,Object> data;
        try{data=inspect("application");}
        catch(RuntimeException failed){return applicationInspectFailure(frame);}
        // Graph.context catches some navigation getter exceptions and continues.
        // Later successful getters can clear Frame.inFlight; never use that flag
        // alone to declare the complete inspection known or verified.
        boolean complete=frame.entered==5&&frame.returned==5&&frame.effects.size()==5&&!frame.untrackedMutationPossible&&!frame.deferred&&!frame.inFlight;
        for(int i=0;i<frame.effects.size()&&complete;i++){
            Map<String,Object> effect=frame.effects.get(i);String key=APPLICATION_INSPECT_CONTEXT.get(i);
            complete=key.equals(effect.get("target"))&&applicationInspectGetter(key).equals(effect.get("apiCall"))&&Boolean.TRUE.equals(effect.get("returned"));
        }
        if(!complete)return applicationInspectFailure(frame);
        if(nodes.get("application")!=applicationReceiver)return frame.failure("STALE_TARGET","InspectApplicationReceiverChanged");
        for(String key:APPLICATION_INSPECT_CONTEXT)if(nodes.get(key)!=references.get(key)||!Objects.equals(revisions.get(key),epochs.get(key)))return frame.failure("STALE_TARGET","InspectContextChanged");
        Map<String,Object> out=new LinkedHashMap<>();out.put("success",true);out.put("verified",true);out.put("executed",true);out.put("executionUnknown",false);
        out.put("state","TARGET_STATE_READ");out.put("executionScope","application_inspect_context_getters_only");out.put("verificationScope","inspection_metadata_and_five_observed_context_getters_only");
        out.put("enteredApiCalls",frame.entered);out.put("returnedApiCalls",frame.returned);out.put("data",data);return out;
    }
    static Map<String,Object> applicationInspectFailure(CommandEvidence.Frame frame){
        Map<String,Object> out=frame.failure("READBACK_FAILED","ApplicationInspectContextIncomplete");
        boolean unknown=frame.entered!=frame.returned||frame.effects.stream().anyMatch(effect->!Boolean.TRUE.equals(effect.get("returned")))||frame.untrackedMutationPossible||frame.deferred||frame.inFlight;
        if(unknown){out.put("executed",null);out.put("executionUnknown",true);out.put("state","EXECUTION_UNKNOWN");out.put("bindingContextReadEvidence",Map.of("executionUnknown",true));out.put("error",Map.of("code","EXECUTION_UNKNOWN","causeCode","INSPECT_CONTEXT_GETTER_UNRETURNED","message","Inspect context getter did not return; no retry or subsequent mutation is permitted."));}
        out.put("executionScope","application_inspect_context_getters_only");return out;
    }
    static boolean initFactory(Method m){return m.getName().startsWith("create")&&m.getReturnType().getName().startsWith(API)||m.getDeclaringClass()==Project.class&&m.getName().equals("getRootTrackGroup");}
    /** These public ControllerHost methods belong to controller scripts, not Java extensions. */
    static boolean controllerScriptOnly(Method m) {
        if(m.getDeclaringClass()!=ControllerHost.class||m.getParameterCount()!=1||m.getReturnType()!=void.class)return false;
        Class<?> argument=m.getParameterTypes()[0];
        return switch(m.getName()) {
            case "loadAPI" -> argument==int.class;
            case "setShouldFailOnDeprecatedUse" -> argument==boolean.class;
            case "load" -> argument==String.class;
            default -> false;
        };
    }
    static boolean callable(Method m) {
        boolean factory=initFactory(m);
        return !m.isAnnotationPresent(Deprecated.class) && !factory && !controllerScriptOnly(m) && !MidiMessages.sendingMethod(m) && !NoteSourceRoutingGuards.guarded(m) && !NoteInputConfiguration.guarded(m) && !m.getName().contains("Observer") && !Set.of("markInterested","subscribe","unsubscribe","setIsSubscribed").contains(m.getName()) && Arrays.stream(m.getParameterTypes()).allMatch(Graph::supported);
    }
    static boolean queryMethod(Method m) {
        if(m.getReturnType()==void.class||!callable(m))return false;
        if(m.getParameterCount()==0&&Value.class.isAssignableFrom(m.getReturnType()))return true;
        return m.getName().startsWith("get")||m.getName().startsWith("is")||m.getName().startsWith("can")||Set.of("x","y","pitch","channel","state","velocity","releaseVelocity","velocitySpread","duration","pan","timbre","pressure","gain","transpose","chance","occurrence","recurrenceLength","recurrenceMask","repeatCount","repeatCurve","repeatVelocityEnd","repeatVelocityCurve","red","green","blue","alpha","name","position","itemCount").contains(m.getName());
    }
    static boolean supported(Class<?> type) { return type.isPrimitive() || type == String.class || type == Number.class || type == UUID.class || type.isEnum() || type.isArray() && supported(type.componentType()) || type.getName().startsWith(API); }
    static boolean arrangerCursorPath(String path) { return path.equals("arrangerClip") || path.startsWith("arrangerClip."); }
    Object convert(JsonElement value, Class<?> type) { return MethodArguments.convert(this,value,type); }
    Object methodTarget(String path,String method){
        if(path.equals("cursorDevice")&&method.equals("selectDevice")&&nodes.get(path) instanceof CursorDevice cursor)return cursor;
        return require(path);
    }
    Method resolveMethod(String path, String method, JsonArray args, String signature) {
        if(arrangerCursorPath(path))throw new IllegalArgumentException("ARRANGER_CURSOR_READ_ONLY: generic invoke is disabled for the arranger selection cursor");
        NoteSourceRoutingGuards.check(nodes.get(path),method);
        TransportContinue.genericGuard(nodes.get(path),method);
        MasterRecording.genericGuard(nodes.get(path),method);
        TrackBankWindow.guardActionAccessor(this,nodes.get(path),method);
        if(method.equals("duplicateContent")&&methodTarget(path,method) instanceof Clip)throw new IllegalArgumentException("CLIP_DUPLICATE_TYPED_TOOL_REQUIRED");
        if(method.equals("createSceneFromPlayingLauncherClips")&&methodTarget(path,method) instanceof Project)throw new IllegalArgumentException("CAPTURE_TYPED_TOOL_REQUIRED");
        if(method.equals("sendBank")&&require(path) instanceof Channel&&!channelsWithSends.contains(require(path)))throw new IllegalArgumentException("BINDING_NOT_CONFIGURED: channel has no requested send bank");
        List<Method> found = methods(methodTarget(path,method)).stream().filter(m -> m.getName().equals(method) && m.getParameterCount()==args.size() && callable(m) && (signature.isEmpty() || m.toGenericString().equals(signature))).toList();
        if (found.size()!=1) throw new IllegalArgumentException(found.isEmpty()?"BITWIG_API_UNSUPPORTED":"AMBIGUOUS_METHOD: specify exact signature");
        return found.get(0);
    }
    Object invoke(String path, Method m, JsonArray args) throws Exception {return bindResult(path,m,invokeRaw(path,m,args));}
    Object invokeRaw(String path, Method m, JsonArray args) throws Exception {
        if(arrangerCursorPath(path))throw new IllegalArgumentException("ARRANGER_CURSOR_READ_ONLY: generic invoke is disabled for the arranger selection cursor");
        if(controllerScriptOnly(m))throw new IllegalArgumentException("BITWIG_API_UNSUPPORTED");
        // Subscription metadata does not depend on a numeric/value observer callback.
        boolean subscriptionStatus=m.getDeclaringClass()==Subscribable.class&&m.getName().equals("isSubscribed")&&m.getParameterCount()==0&&m.getReturnType()==boolean.class;
        Object target=methodTarget(path,m.getName());if(!subscriptionStatus&&valueObject(target) instanceof Value&&revisions.getOrDefault(path,0L)==0)throw new IllegalArgumentException("OBSERVATION_NOT_READY: "+path);
        if(target instanceof Project&&m.getName().equals("getRootTrackGroup"))throw new IllegalArgumentException("INIT_ONLY_API_FACTORY");
        if(target instanceof Clip&&m.getName().equals("duplicateContent"))throw new IllegalArgumentException("CLIP_DUPLICATE_TYPED_TOOL_REQUIRED");
        if(target instanceof Project&&m.getName().equals("createSceneFromPlayingLauncherClips"))throw new IllegalArgumentException("CAPTURE_TYPED_TOOL_REQUIRED");
        NoteSourceRoutingGuards.check(target,m.getName());
        CueLaunch.genericGuard(target,m.getName());
        TransportRestart.genericGuard(target,m.getName());
        TransportContinue.genericGuard(target,m.getName());
        ChainSelectorControl.genericGuard(this,target,m.getName());
        CueStructure.genericGuard(target,m.getName());
        MasterRecording.genericGuard(target,m.getName());
        TrackBankWindow.guardActionAccessor(this,target,m.getName());
        TrackBankGuards.invoke(this,path,target,m.getName());
        Object[] converted = MethodArguments.prepare(this,m,args);
        TrackBankGuards.arguments(this,m.getName(),converted);
        if(target instanceof Clip c)noteGrids.beforeInvoke(c,m.getName(),args);
        if(target instanceof Clip c&&NoteTransforms.COORDINATE_METHODS.contains(m.getName()))NoteTransforms.invalidateCoordinates(this,c);
        if(evidence!=null)evidence.enter(path,m.toGenericString());
        TrackChainBrowser.invalidateGeneric(this,target,m.getName());
        LauncherClipBrowser.invalidateGeneric(this,target,m.getName());
        Object result=m.invoke(receiver(target,m),converted);
        if(evidence!=null)evidence.returned();
        ChainSelectorControl.guardResult(this,target,m.getName(),result);
        if(target instanceof Clip c)noteGrids.completed(c,m.getName());
        return result;
    }
    Object bindResult(String path,Method m,Object result) {Map<String,Object> bindings=new LinkedHashMap<>();Object data=planResult(path,m,result,bindings);nodes.putAll(bindings);return data;}
    Object planResult(String path,Method m,Object result,Map<String,Object> bindings) {
        TrackBankGuards.result(this,path,m.getName(),result);
        if (result==null) return null;
        if(result instanceof String||result instanceof Number||result instanceof Boolean||result.getClass().isEnum()) return result;
        if(result instanceof UUID id)return id.toString();
        for(var entry:nodes.entrySet())if(entry.getValue()==result)return Map.of("handle",entry.getKey());
        String handle=path+".result."+m.getName();
        if (result.getClass().isArray()) { List<Object> values=new ArrayList<>(); for(int i=0;i<Array.getLength(result);i++) { Object item=Array.get(result,i);if(item==null||item instanceof String||item instanceof Number||item instanceof Boolean||item.getClass().isEnum()){values.add(item);continue;}String h=handle+"."+i; bindings.put(h,item); values.add(Map.of("handle",h)); } return values; }
        bindings.put(handle,result); return Map.of("handle",handle,"note","Runtime object: factories and new observers not created after init.");
    }
    String context(String path) {
        return context(path,false);
    }
    /** Meter callbacks on a fixed flat bank row belong to that row, not to unrelated cursors.
     * Caller request guards still use the complete ordinary context. Other meter owners keep it too. */
    String meterSourceContext(String path){return context(path,path.matches("tracks\\.\\d+"));}
    String context(String path,boolean fixedTrackMeter) {
        List<Object> parts=new ArrayList<>();LegacyModulationScopes.appendContext(this,parts,path);
        RemoteControlScopes.append(this,parts,path);
        appendProjectRoot(parts);
        appendTraversalOwner(parts,path);
        appendNavigationScope(parts,path,fixedTrackMeter);
        // Pinning is a property of the pre-created cursor object. Unpinning may
        // legitimately rebind its device; its new device is not the pin target.
        if(Set.of("cursorDevice.isPinned","deviceProbe.isPinned","launcherSource.track.isPinned","launcherTarget.track.isPinned").contains(path)||noteOwnerInitAttempted&&Set.of("clip.isPinned","noteOwner.isPinned").contains(path)||MoveScopes.cursorPin(path)){parts.add(List.of("cursorPin",path));return json.toJson(parts);}
        String p=path;
        while(!p.isEmpty()) {
            Object o=nodes.get(p);
            inspectBinding(p,o);
            if(o instanceof Channel c) {StringValue id=inspectApi(p+".channelId","Channel.channelId()",c::channelId);parts.add(List.of(p,readGetter(p+".channelId","StringValue.get()",id::get)));}
            else if(o instanceof Device d) {IntegerValue position=inspectApi(p+".position","Device.position()",d::position);StringValue name=inspectApi(p+".name","Device.name()",d::name);parts.add(List.of(p,readGetter(p+".position","IntegerValue.get()",position::get),readGetter(p+".name","StringValue.get()",name::get),revisions.getOrDefault(p+".parameters",0L)));if(d instanceof CursorDevice c){Channel channel=inspectApi(p+".channel","CursorDevice.channel()",c::channel);StringValue id=inspectApi(p+".channel.channelId","Channel.channelId()",channel::channelId);parts.add(readGetter(p+".channel.channelId","StringValue.get()",id::get));}}
            else if(o instanceof ClipLauncherSlotOrScene s) {IntegerValue index=inspectApi(p+".sceneIndex","ClipLauncherSlotOrScene.sceneIndex()",s::sceneIndex);StringValue name=inspectApi(p+".name","ClipLauncherSlotOrScene.name()",s::name);parts.add(List.of(p,readGetter(p+".sceneIndex","IntegerValue.get()",index::get),readGetter(p+".name","StringValue.get()",name::get)));}
            else if(o instanceof NoteStep n) parts.add(List.of(p,inspectApi(p+".channel","NoteStep.channel()",n::channel),inspectApi(p+".x","NoteStep.x()",n::x),inspectApi(p+".y","NoteStep.y()",n::y)));
            else if(o instanceof Clip c) {
                if(nodes.containsKey("project.getRootTrackGroup.channelId"))parts.add(List.of("projectRoot",NoteGridScopes.root(this),revisions.getOrDefault("project.getRootTrackGroup.channelId",0L)));
                parts.add(List.of("noteGrid",noteGrids.revision(c)));
                Track track=inspectApi(p+".track","Clip.getTrack()",c::getTrack);StringValue trackId=inspectApi(p+".track.channelId","Track.channelId()",track::channelId);parts.add(List.of(p,readGetter(p+".track.channelId","StringValue.get()",trackId::get)));
                ClipLauncherSlot slot=inspectApi(p+".clipLauncherSlot","Clip.clipLauncherSlot()",c::clipLauncherSlot);BooleanValue exists=inspectApi(p+".clipLauncherSlot.exists","ObjectProxy.exists()",slot::exists);
                if(Boolean.TRUE.equals(readGetter(p+".clipLauncherSlot.exists","BooleanValue.get()",exists::get))){IntegerValue index=inspectApi(p+".clipLauncherSlot.sceneIndex","ClipLauncherSlot.sceneIndex()",slot::sceneIndex);StringValue name=inspectApi(p+".clipLauncherSlot.name","ClipLauncherSlot.name()",slot::name);parts.add(List.of(readGetter(p+".clipLauncherSlot.sceneIndex","IntegerValue.get()",index::get),readGetter(p+".clipLauncherSlot.name","StringValue.get()",name::get)));}
            }
            int end=p.lastIndexOf('.'); if(end<0) break; p=p.substring(0,end);
        }
        return json.toJson(parts);
    }
    String anchor(String path){
        return anchor(path,false);
    }
    String anchor(String path,boolean clipRename){
        if(clipRename&&(!path.equals("clip")||!noteOwnerInitAttempted))throw new IllegalArgumentException("INVALID_TARGET");
        List<Object> parts=new ArrayList<>();LegacyModulationScopes.appendContext(this,parts,path);RemoteControlScopes.append(this,parts,path);appendProjectRoot(parts);appendTraversalOwner(parts,path);appendNavigationScope(parts,path,false,clipRename);
        String p=path;while(!p.isEmpty()){Object o=nodes.get(p);if(o instanceof Channel c)parts.add(List.of(p,c.channelId().get(),c.exists().get()));else if(o instanceof Device d){parts.add(List.of(p,d.position().get(),revisions.getOrDefault(p+".parameters",0L)));if(d instanceof CursorDevice c)parts.add(c.channel().channelId().get());}else if(o instanceof ClipLauncherSlotOrScene slot)parts.add(List.of(p,slot.sceneIndex().get()));else if(o instanceof Clip c){parts.add(List.of(p,c.getTrack().channelId().get(),c.getTrack().exists().get()));if(c.clipLauncherSlot().exists().get())parts.add(c.clipLauncherSlot().sceneIndex().get());}int end=p.lastIndexOf('.');if(end<0)break;p=p.substring(0,end);}return json.toJson(parts);
    }
    void appendNavigationScope(List<Object> parts,String path){
        appendNavigationScope(parts,path,false);
    }
    void appendNavigationScope(List<Object> parts,String path,boolean fixedTrackMeter){
        appendNavigationScope(parts,path,fixedTrackMeter,false);
    }
    void appendNavigationScope(List<Object> parts,String path,boolean fixedTrackMeter,boolean clipRename){
        // The pre-created project transport is independent of track/device
        // navigation. Keep the project-root observer epoch (including ABA)
        // and project name; retain navigation guards for every other target.
        boolean independentNote=noteOwnerInitAttempted&&NoteOwnerScope.path(path);
        if(independentNote)NoteOwnerScope.context(this,parts,path,clipRename);
        List<String> keys=independentNote||path.equals("transport")||path.startsWith("transport.")||path.equals("master")||path.startsWith("master.")
            ?List.of("application.projectName")
            :fixedTrackMeter?List.of("application.projectName","tracks.scrollPosition"):List.of("application.projectName","tracks.scrollPosition","cursorTrack.channelId","devices.scrollPosition");
        for(String key:keys){if(key.equals(path))continue;try{Object value=read(key,"normalized");parts.add(key.equals("tracks.scrollPosition")?List.of(key,value,revisions.getOrDefault(key,0L)):value);}catch(Exception ignored){}}
        if(path.equals("master")||path.startsWith("master."))for(String key:List.of("master.channelId","master.exists"))if(revisions.containsKey(key))parts.add(List.of("masterIdentityEpoch",key,revisions.get(key)));
        appendTrackBankEpochs(parts,path);
    }
    /** Existing observer epochs prevent old bank coordinates becoming valid again after ABA.
     * The offset Value's own context excludes its offset epoch so one verified page/restore
     * can complete. This is context invalidation, not a new callback/readiness assertion. */
    void appendTrackBankEpochs(List<Object> parts,String path){
        for(String bank:List.of("tracks","trackRoots","trackChildren")){
            if(!path.equals(bank)&&!path.startsWith(bank+"."))continue;
            for(String field:List.of("itemCount","exists")){String key=bank+"."+field;if(revisions.containsKey(key))parts.add(List.of("trackBankEpoch",key,revisions.get(key)));}
            if(path.startsWith(bank+".")){String suffix=path.substring(bank.length()+1),slot=suffix.split("\\.",2)[0];if(slot.matches("\\d+"))for(String field:List.of("channelId","exists")){String key=bank+"."+slot+"."+field;if(revisions.containsKey(key))parts.add(List.of("trackBankRowEpoch",key,revisions.get(key)));}}
            return;
        }
    }
    void appendProjectRoot(List<Object> parts){
        String root="project.getRootTrackGroup.channelId";
        if(nodes.containsKey(root))parts.add(List.of("projectRoot",read(root,"normalized"),revisions.getOrDefault(root,0L)));
    }
    void appendTraversalOwner(List<Object> parts,String path){
        DeviceContainerNavigation.appendContext(this,parts,path);SiblingCommitChain.appendContext(this,parts,path);
        if(path.equals("trackChildren")||path.startsWith("trackChildren.")||path.equals("trackParent")||path.startsWith("trackParent.")){
            if(nodes.get("cursorTrack") instanceof CursorTrack track){inspectBinding("cursorTrack",track);BooleanValue exists=inspectApi("cursorTrack.exists","CursorTrack.exists()",track::exists);StringValue channelId=inspectApi("cursorTrack.channelId","Channel.channelId()",track::channelId);BooleanValue group=inspectApi("cursorTrack.isGroup","CursorTrack.isGroup()",track::isGroup);parts.add(List.of("trackOwner",readGetter("cursorTrack.exists","BooleanValue.get()",exists::get),readGetter("cursorTrack.channelId","StringValue.get()",channelId::get),readGetter("cursorTrack.isGroup","BooleanValue.get()",group::get),revisions.getOrDefault("cursorTrack.exists",0L),revisions.getOrDefault("cursorTrack.channelId",0L),revisions.getOrDefault("cursorTrack.isGroup",0L)));}
            if(!path.equals("trackChildren.scrollPosition"))try{parts.add(List.of("trackChildren.scrollPosition",read("trackChildren.scrollPosition","normalized"),revisions.getOrDefault("trackChildren.scrollPosition",0L)));}catch(Exception ignored){}
        }
        if((path.equals("trackRoots")||path.startsWith("trackRoots."))&&!path.equals("trackRoots.scrollPosition"))try{parts.add(List.of("trackRoots.scrollPosition",read("trackRoots.scrollPosition","normalized"),revisions.getOrDefault("trackRoots.scrollPosition",0L)));}catch(Exception ignored){}
        for(String key:MoveScopes.KEYS)if(path.startsWith(key+".")){
            if(!MoveScopes.cursorPin(path)&&nodes.get(key+".track") instanceof CursorTrack track){inspectBinding(key+".track",track);BooleanValue exists=inspectApi(key+".track.exists","CursorTrack.exists()",track::exists);StringValue channelId=inspectApi(key+".track.channelId","Channel.channelId()",track::channelId);parts.add(List.of(key+".track",readGetter(key+".track.exists","BooleanValue.get()",exists::get),readGetter(key+".track.channelId","StringValue.get()",channelId::get)));}
            String ownerPath=MoveScopes.ownerPath(path);
            if(!ownerPath.equals("cursorDevice")&&nodes.get(ownerPath) instanceof CursorDevice owner){inspectBinding(ownerPath,owner);BooleanValue exists=inspectApi(ownerPath+".exists","ObjectProxy.exists()",owner::exists);IntegerValue position=inspectApi(ownerPath+".position","Device.position()",owner::position);StringValue name=inspectApi(ownerPath+".name","Device.name()",owner::name);Channel channel=inspectApi(ownerPath+".channel","CursorDevice.channel()",owner::channel);StringValue channelId=inspectApi(ownerPath+".channel.channelId","Channel.channelId()",channel::channelId);parts.add(List.of(ownerPath,readGetter(ownerPath+".exists","BooleanValue.get()",exists::get),readGetter(ownerPath+".position","IntegerValue.get()",position::get),readGetter(ownerPath+".name","StringValue.get()",name::get),readGetter(ownerPath+".channel.channelId","StringValue.get()",channelId::get),revisions.getOrDefault(ownerPath+".parameters",0L)));}
            return;
        }
        if(!path.matches("(?:layers|drumPads|deviceSlot|cursorSiblings)(?:\\..*)?"))return;
        if(nodes.get("cursorDevice") instanceof CursorDevice owner){inspectBinding("cursorDevice",owner);BooleanValue exists=inspectApi("cursorDevice.exists","ObjectProxy.exists()",owner::exists);IntegerValue position=inspectApi("cursorDevice.position","Device.position()",owner::position);StringValue name=inspectApi("cursorDevice.name","Device.name()",owner::name);Channel channel=inspectApi("cursorDevice.channel","CursorDevice.channel()",owner::channel);StringValue channelId=inspectApi("cursorDevice.channel.channelId","Channel.channelId()",channel::channelId);parts.add(List.of("traversalOwner",readGetter("cursorDevice.exists","BooleanValue.get()",exists::get),readGetter("cursorDevice.position","IntegerValue.get()",position::get),readGetter("cursorDevice.name","StringValue.get()",name::get),readGetter("cursorDevice.channel.channelId","StringValue.get()",channelId::get),revisions.getOrDefault("cursorDevice.parameters",0L)));}
    }
    Map<String,Object> snapshot(String prefix) {
        Map<String,Object> data=new LinkedHashMap<>();
        for(String p:nodes.keySet()) if(p.startsWith(prefix) && nodes.get(p) instanceof Value) { try { data.put(p,value(p,"normalized")); } catch(Exception ignored) {} }
        return data;
    }
}
