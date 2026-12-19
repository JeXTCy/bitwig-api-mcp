package de.jextcy.bitwigmcp;

import com.bitwig.extension.callback.*;
import com.bitwig.extension.controller.api.*;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import java.lang.reflect.*;
import java.net.Socket;
import java.util.*;

/** Synthetic API-25 proxy coverage for launcher defaults through Extension.execute. */
public final class LauncherDefaultsApi25ProxyTest {
    private static final int BANK_SIZE = 16;
    private static final String PROJECT = "Synthetic launcher defaults project";
    private static final String ROOT_ID = "synthetic-launcher-defaults-root";
    private static final String BUILD = "d".repeat(64);
    private static final String INSTANCE = "33333333-3333-4333-8333-333333333333";
    private static final String TARGET_PATH = "transport.defaultLaunchQuantization";
    private static int checks;

    private static void check(boolean condition, String message) {
        checks++;
        if (!condition) throw new AssertionError(message);
    }

    private static Object objectMethod(Object proxy, Method method, Object[] args, String label) {
        return switch (method.getName()) {
            case "toString" -> label;
            case "hashCode" -> System.identityHashCode(proxy);
            case "equals" -> proxy == (args == null ? null : args[0]);
            default -> throw new AssertionError("Unexpected Object method: " + method.getName());
        };
    }

    @SuppressWarnings("unchecked")
    private static <T> T proxy(Class<T> api, InvocationHandler handler) {
        return (T) Proxy.newProxyInstance(LauncherDefaultsApi25ProxyTest.class.getClassLoader(),
            new Class<?>[] {api}, handler);
    }

    private static final class ValueCell implements InvocationHandler {
        final Class<?> api;
        final String path;
        final List<Object> observers = new ArrayList<>();
        Object current;
        Object proxy;
        int getterCalls;
        int emitSameOnGetterCall = -1;
        boolean allowSet;
        boolean suppressSetCallback;
        int setCalls;

        ValueCell(Class<?> api, String path, Object current) {
            this.api = api;
            this.path = path;
            this.current = current;
            proxy = Proxy.newProxyInstance(LauncherDefaultsApi25ProxyTest.class.getClassLoader(),
                new Class<?>[] {api}, this);
        }

        @Override public Object invoke(Object receiver, Method method, Object[] args) {
            if (method.getDeclaringClass() == Object.class)
                return objectMethod(receiver, method, args, "synthetic " + api.getSimpleName() + " " + path);
            return switch (method.getName()) {
                case "markInterested" -> null;
                case "addValueObserver" -> {
                    observers.add(args[0]);
                    publishOne(args[0], current);
                    yield null;
                }
                case "get" -> {
                    getterCalls++;
                    Object value = current;
                    if (getterCalls == emitSameOnGetterCall) {
                        emitSameOnGetterCall = -1;
                        publish(current);
                    }
                    yield value;
                }
                case "set" -> {
                    if (!allowSet) throw new AssertionError("Unexpected synthetic launcher-default setter: " + path);
                    setCalls++;
                    current = args[0];
                    if (!suppressSetCallback) publish(current);
                    yield null;
                }
                case "setImmediately", "inc", "incImmediately" ->
                    throw new AssertionError("Unexpected launcher fixture mutation: " + path + "." + method.getName());
                default -> throw new AssertionError("Unexpected " + api.getSimpleName() + " call at " + path + ": " + method.getName());
            };
        }

        void change(Object value) {
            current = value;
            publish(value);
        }

        void publishCurrent() { publish(current); }

        private void publish(Object value) {
            for (Object observer : observers) publishOne(observer, value);
        }

        private static void publishOne(Object observer, Object value) {
            if (observer instanceof BooleanValueChangedCallback callback) callback.valueChanged((Boolean) value);
            else if (observer instanceof IntegerValueChangedCallback callback) callback.valueChanged((Integer) value);
            else if (observer instanceof DoubleValueChangedCallback callback) callback.valueChanged(((Number) value).doubleValue());
            else if (observer instanceof EnumValueChangedCallback callback) callback.valueChanged((String) value);
            else if (observer instanceof StringValueChangedCallback callback) callback.valueChanged((String) value);
            else throw new AssertionError("Unexpected synthetic observer type: " + observer.getClass().getName());
        }
    }

    private static final class Fixture implements AutoCloseable {
        final Extension extension;
        final Graph graph;
        final Map<String, ValueCell> values = new LinkedHashMap<>();
        final Map<String,Object> transportAccessorOverrides = new HashMap<>();
        final Track[] trackItems = new Track[BANK_SIZE];
        final Scene[] sceneItems = new Scene[BANK_SIZE];
        final ClipLauncherSlot[][] slotItems = new ClipLauncherSlot[BANK_SIZE][BANK_SIZE];
        final int[] itemGetterCalls = {0};
        final int[] dimensionGetterCalls = {0};
        final int[] mutatingCalls = {0};
        final TrackBank trackBank;
        final SceneBank sceneBank;
        Socket responseQueueMarker;

        Fixture() {
            ControllerHost host = proxy(ControllerHost.class, (p, m, a) -> {
                if (m.getDeclaringClass() == Object.class) return objectMethod(p, m, a, "synthetic ControllerHost");
                if (m.getName().equals("scheduleTask")) return null;
                return unexpected("ControllerHost", m.getName());
            });
            extension = new Extension(new Definition(), host);
            graph = extension.graph;
            extension.buildId = BUILD;

            add("application.projectName", StringValue.class, PROJECT);
            add(ProjectIdentity.ROOT + ".exists", BooleanValue.class, true);
            add(ProjectIdentity.ROOT + ".channelId", StringValue.class, ROOT_ID);
            for (String path : List.of("transport.exists", "transport.isPlaying", "transport.isArrangerRecordEnabled",
                    "transport.isArrangerAutomationWriteEnabled", "transport.isClipLauncherAutomationWriteEnabled")) {
                add(path, path.equals("transport.exists") ? BooleanValue.class : SettableBooleanValue.class,
                    path.equals("transport.exists"));
            }
            add(TARGET_PATH, SettableEnumValue.class, "none");
            values.get(TARGET_PATH).allowSet = true;
            add("transport.clipLauncherPostRecordingAction", SettableEnumValue.class, "return_to_arrangement");
            add("transport.getClipLauncherPostRecordingTimeOffset", SettableBeatTimeValue.class, 2.5d);
            addBankValues("tracks", 1, 0, true);
            addBankValues("scenes", 1, 0, true);

            for (int i = 0; i < BANK_SIZE; i++) {
                String trackPath = "tracks." + i;
                boolean trackExists = i == 0;
                add(trackPath + ".exists", BooleanValue.class, trackExists);
                add(trackPath + ".channelId", StringValue.class, trackExists ? "synthetic-track-0" : "");
                add(trackPath + ".name", SettableStringValue.class, trackExists ? "Synthetic Track" : "");
                add(trackPath + ".isGroup", BooleanValue.class, false);
                addBankValues(trackPath + ".clipLauncherSlotBank", 1, 0, trackExists);
                add(trackPath + ".clipLauncherSlotBank.isMasterTrackContentShownOnTrackGroups", SettableBooleanValue.class, false);

                for (int j = 0; j < BANK_SIZE; j++) {
                    String slotPath = trackPath + ".clips." + j;
                    boolean slotExists = trackExists && j == 0;
                    add(slotPath + ".exists", BooleanValue.class, slotExists);
                    add(slotPath + ".sceneIndex", IntegerValue.class, j);
                    add(slotPath + ".name", SettableStringValue.class, slotExists ? "Synthetic Clip" : "");
                    for (String field : List.of("hasContent", "isPlaying", "isPlaybackQueued", "isRecording", "isRecordingQueued", "isStopQueued"))
                        add(slotPath + "." + field, BooleanValue.class, false);
                    slotItems[i][j] = slot(slotPath);
                }
                trackItems[i] = track(trackPath);
            }

            for (int i = 0; i < BANK_SIZE; i++) {
                String scenePath = "scenes." + i;
                boolean sceneExists = i == 0;
                add(scenePath + ".exists", BooleanValue.class, sceneExists);
                add(scenePath + ".sceneIndex", IntegerValue.class, i);
                add(scenePath + ".name", SettableStringValue.class, sceneExists ? "Synthetic Scene" : "");
                add(scenePath + ".clipCount", IntegerValue.class, sceneExists ? 1 : 0);
                sceneItems[i] = scene(scenePath);
            }

            sceneBank = bank(SceneBank.class, "scenes", null, sceneItems);
            trackBank = bank(TrackBank.class, "tracks", sceneBank, trackItems);
            graph.nodes.put("application", proxy(Application.class, (p, m, a) -> {
                if (m.getDeclaringClass() == Object.class) return objectMethod(p, m, a, "synthetic Application");
                if (m.getName().equals("projectName")) return ref("application.projectName");
                return unexpected("Application", m.getName());
            }));
            graph.nodes.put("project", proxy(Project.class, (p, m, a) -> {
                if (m.getDeclaringClass() == Object.class) return objectMethod(p, m, a, "synthetic Project");
                return unexpected("Project", m.getName());
            }));
            graph.nodes.put("transport", proxy(Transport.class, (p, m, a) -> {
                if (m.getDeclaringClass() == Object.class) return objectMethod(p, m, a, "synthetic Transport");
                if (transportAccessorOverrides.containsKey(m.getName())) return transportAccessorOverrides.get(m.getName());
                String path = "transport." + m.getName();
                if (values.containsKey(path)) return ref(path);
                return unexpected("Transport", m.getName());
            }));
            graph.nodes.put(ProjectIdentity.ROOT, trackRoot());
            extension.application = (Application) graph.nodes.get("application");
            extension.transport = (Transport) graph.nodes.get("transport");
            graph.nodes.put("project", proxy(Project.class, (p, m, a) -> {
                if (m.getDeclaringClass() == Object.class) return objectMethod(p, m, a, "synthetic Project");
                return unexpected("Project", m.getName());
            }));

            for (String path : LauncherActivity.GLOBAL) graph.register(path, ref(path), 0);
            LauncherActivity.install(graph, trackBank);
            if (graph.launcherActivity == null) {
                throw new AssertionError("Synthetic API-25 launcher bank binding was not installed; warnings="
                    + graph.initializationWarnings);
            }
            LauncherDefaults.install(graph);
            if (graph.launcherDefaultsBinding == null) {
                throw new AssertionError("Synthetic API-25 launcher defaults binding was not installed; warnings="
                    + graph.initializationWarnings);
            }
            check(true, "Synthetic API-25 launcher bank binding installed");
        }

        private Object unexpected(String api, String method) {
            if (method.startsWith("set") || method.startsWith("create") || method.startsWith("launch")
                    || method.startsWith("stop") || method.startsWith("scroll")) mutatingCalls[0]++;
            throw new AssertionError("Unexpected " + api + " API call: " + method);
        }

        private void add(String path, Class<?> api, Object current) {
            values.put(path, new ValueCell(api, path, current));
        }

        private void addBankValues(String path, int count, int offset, boolean exists) {
            add(path + ".exists", BooleanValue.class, exists);
            add(path + ".itemCount", IntegerValue.class, count);
            add(path + ".scrollPosition", SettableIntegerValue.class, offset);
        }

        private Object ref(String path) {
            ValueCell cell = values.get(path);
            if (cell == null) throw new AssertionError("Missing fixture value: " + path);
            return cell.proxy;
        }

        void enableExecuteResponse() {
            responseQueueMarker = new Socket();
            extension.network.client = responseQueueMarker;
        }

        @Override public void close() throws Exception {
            if (responseQueueMarker != null) responseQueueMarker.close();
        }

        private Track trackRoot() {
            return proxy(Track.class, (p, m, a) -> {
                if (m.getDeclaringClass() == Object.class) return objectMethod(p, m, a, "synthetic project root");
                if (m.getName().equals("clipLauncherSlotBank")) return unexpected("root Track", m.getName());
                String path = ProjectIdentity.ROOT + "." + m.getName();
                if (values.containsKey(path)) return ref(path);
                return unexpected("root Track", m.getName());
            });
        }

        private Track track(String path) {
            ClipLauncherSlotBank slots = bank(ClipLauncherSlotBank.class, path + ".clipLauncherSlotBank", null, slotItems[Integer.parseInt(path.substring(path.lastIndexOf('.') + 1))]);
            return proxy(Track.class, (p, m, a) -> {
                if (m.getDeclaringClass() == Object.class) return objectMethod(p, m, a, "synthetic " + path);
                if (m.getName().equals("clipLauncherSlotBank")) return slots;
                String valuePath = path + "." + m.getName();
                if (values.containsKey(valuePath)) return ref(valuePath);
                return unexpected("Track " + path, m.getName());
            });
        }

        private ClipLauncherSlot slot(String path) {
            return proxy(ClipLauncherSlot.class, (p, m, a) -> {
                if (m.getDeclaringClass() == Object.class) return objectMethod(p, m, a, "synthetic " + path);
                String valuePath = path + "." + m.getName();
                if (values.containsKey(valuePath)) return ref(valuePath);
                return unexpected("ClipLauncherSlot " + path, m.getName());
            });
        }

        private Scene scene(String path) {
            return proxy(Scene.class, (p, m, a) -> {
                if (m.getDeclaringClass() == Object.class) return objectMethod(p, m, a, "synthetic " + path);
                String valuePath = path + "." + m.getName();
                if (values.containsKey(valuePath)) return ref(valuePath);
                return unexpected("Scene " + path, m.getName());
            });
        }

        private <T> T bank(Class<T> api, String path, SceneBank scenes, Object[] items) {
            return proxy(api, (p, m, a) -> {
                if (m.getDeclaringClass() == Object.class) return objectMethod(p, m, a, "synthetic " + api.getSimpleName() + " " + path);
                return switch (m.getName()) {
                    case "exists" -> ref(path + ".exists");
                    case "itemCount" -> ref(path + ".itemCount");
                    case "scrollPosition" -> ref(path + ".scrollPosition");
                    case "getCapacityOfBank" -> { dimensionGetterCalls[0]++; yield BANK_SIZE; }
                    case "getSizeOfBank" -> { dimensionGetterCalls[0]++; yield BANK_SIZE; }
                    case "getItemAt" -> {
                        itemGetterCalls[0]++;
                        int index = (Integer) a[0];
                        if (index < 0 || index >= items.length) throw new AssertionError("Out-of-range public bank getter: " + path + "[" + index + "]");
                        yield items[index];
                    }
                    case "sceneBank" -> {
                        if (scenes == null) throw new AssertionError("Only the TrackBank owns the synthetic SceneBank");
                        yield scenes;
                    }
                    case "isMasterTrackContentShownOnTrackGroups" -> ref(path + ".isMasterTrackContentShownOnTrackGroups");
                    default -> unexpected(api.getSimpleName() + " " + path, m.getName());
                };
            });
        }

        JsonObject request(String freshness) {
            JsonObject request = new JsonObject();
            request.addProperty("op", "launcherActivity");
            request.addProperty("id", "launcher-api25-proxy");
            request.addProperty("deadline", 100_000L);
            request.addProperty("valueFreshness", freshness);
            return request;
        }

        Map<String, Object> operationResult(LauncherActivity.Operation operation) {
            return operation.result();
        }

        void requireNoMutation(String scenario) {
            check(mutatingCalls[0] == 0, scenario + " entered a launcher mutator");
        }
    }

    private static JsonObject request(Fixture fixture, String id, String action) {
        JsonObject request = new JsonObject();
        request.addProperty("op", "launcherDefaults");
        request.addProperty("id", id);
        request.addProperty("deadline", System.currentTimeMillis() + 30_000L);
        request.addProperty("action", action);
        if (action.equals("state")) request.addProperty("valueFreshness", "callbacks");
        return request;
    }

    private static JsonObject setRequest(String id, JsonObject state) {
        JsonObject actual = state.getAsJsonObject("actual");
        JsonObject scope = new JsonObject();
        for (String key : List.of("project", "projectRootId", "buildId", "extensionInstanceId"))
            scope.add(key, actual.get(key).deepCopy());
        JsonObject target = new JsonObject();
        target.addProperty("property", "defaultLaunchQuantization");
        target.addProperty("value", "1/4");
        target.addProperty("expectedCurrent", "none");
        JsonObject request = new JsonObject();
        request.addProperty("op", "launcherDefaults");
        request.addProperty("id", id);
        request.addProperty("deadline", System.currentTimeMillis() + 30_000L);
        request.addProperty("action", "set");
        request.add("expectedScope", scope);
        request.add("context", actual.get("context").deepCopy());
        request.add("target", target);
        request.addProperty("confirm", true);
        request.addProperty("acknowledgeAffectsFutureLauncherOperations", true);
        request.addProperty("acknowledgeUnverifiedProjectLauncherQueues", true);
        request.addProperty("dryRun", false);
        return request;
    }

    private static JsonObject collectImmediate(Fixture fixture, String id) {
        check(fixture.extension.pending == null, "Expected an immediate fail-closed API-25 response");
        return takeResponse(fixture, id);
    }

    private static JsonObject executeForTwoLaterFrames(Fixture fixture, JsonObject request, String scenario) {
        fixture.extension.execute(request);
        Extension.Pending pending = fixture.extension.pending;
        check(pending != null && fixture.extension.network.output.isEmpty(), scenario + " should wait for later public getter frames");
        long startTick = fixture.extension.pumpTick;
        fixture.extension.pumpTick = startTick + 1;
        check(!pending.check().getAsBoolean(), scenario + " completed after only one later getter frame");
        fixture.extension.pumpTick = startTick + 2;
        check(pending.check().getAsBoolean(), scenario + " did not complete after two later getter frames");
        finishPending(fixture, pending);
        return takeResponse(fixture, request.get("id").getAsString());
    }

    private static Extension.Pending executePending(Fixture fixture, JsonObject request, String scenario) {
        fixture.extension.execute(request);
        Extension.Pending pending = fixture.extension.pending;
        check(pending != null && fixture.extension.network.output.isEmpty(), scenario + " should retain a pending API-25 operation");
        return pending;
    }

    private static void finishPending(Fixture fixture, Extension.Pending pending) {
        Object raw = pending.response().get();
        fixture.extension.pending = null;
        fixture.extension.respond(pending.id(), raw, pending.evidence());
    }

    private static JsonObject takeResponse(Fixture fixture, String id) {
        String line = fixture.extension.network.output.poll();
        check(line != null && fixture.extension.network.output.isEmpty(), "Expected exactly one local Extension.execute response");
        JsonObject envelope = JsonParser.parseString(line).getAsJsonObject();
        check(id.equals(envelope.get("id").getAsString()), "Extension.execute changed the request ID");
        return envelope.getAsJsonObject("result");
    }

    private static JsonObject readState(Fixture fixture, String id) {
        return executeForTwoLaterFrames(fixture, request(fixture, id, "state"), id);
    }

    private static void positiveEnumSetUsesPublicReceiverAndTwoLaterFrames() throws Exception {
        try (Fixture fixture = new Fixture()) {
            fixture.enableExecuteResponse();
            JsonObject before = readState(fixture, "launcher-defaults-state-api25");
            check(before.get("success").getAsBoolean() && before.get("verified").getAsBoolean()
                    && Boolean.FALSE.equals(before.get("executed").getAsBoolean()),
                "The preparatory public state read should be verified without mutation");
            JsonObject set = setRequest("launcher-defaults-set-api25", before);
            JsonObject receipt = executeForTwoLaterFrames(fixture, set, "launcher-defaults enum set");

            check(receipt.get("success").getAsBoolean() && receipt.get("verified").getAsBoolean()
                    && receipt.get("executed").getAsBoolean() && Boolean.FALSE.equals(receipt.get("executionUnknown").getAsBoolean()),
                "Extension.execute should report the public enum setter and later verified state");
            check("TARGET_STATE_VERIFIED".equals(receipt.get("state").getAsString())
                    && receipt.get("getterPasses").getAsInt() == 2,
                "The set receipt should require two separate later getter frames");
            check("SettableEnumValue.set(String)".equals(receipt.getAsJsonObject("nativeCallEvidence")
                    .getAsJsonArray("effects").get(0).getAsJsonObject().get("apiCall").getAsString()),
                "The API-25 receipt should identify the documented public enum setter");
            JsonObject nativeCallEvidence = receipt.getAsJsonObject("nativeCallEvidence");
            check(nativeCallEvidence.getAsJsonArray("effects").size() == 1
                    && TARGET_PATH.equals(nativeCallEvidence.getAsJsonArray("effects").get(0)
                    .getAsJsonObject().get("target").getAsString()),
                "The Extension.execute receipt should contain exactly one setter effect for the bound preference");
            JsonObject beforeState = receipt.getAsJsonObject("before");
            JsonObject actualState = receipt.getAsJsonObject("actual");
            check(beforeState.get("project").getAsString().equals(PROJECT)
                    && beforeState.get("projectRootId").getAsString().equals(ROOT_ID)
                    && beforeState.get("buildId").getAsString().equals(BUILD)
                    && beforeState.get("extensionInstanceId").getAsString().equals(fixture.extension.extensionInstanceId),
                "The set must remain bound to the prepared project, root, build, and extension instance");
            check(actualState.get("project").equals(beforeState.get("project"))
                    && actualState.get("projectRootId").equals(beforeState.get("projectRootId"))
                    && actualState.get("buildId").equals(beforeState.get("buildId"))
                    && actualState.get("extensionInstanceId").equals(beforeState.get("extensionInstanceId")),
                "The verified set should retain the same four scope identities");
            check("none".equals(beforeState.getAsJsonObject("values").get("defaultLaunchQuantization").getAsString())
                    && "1/4".equals(actualState.getAsJsonObject("values").get("defaultLaunchQuantization").getAsString()),
                "The public launch-quantization enum should read back none → 1/4");
            check("return_to_arrangement".equals(actualState.getAsJsonObject("values")
                    .get("clipLauncherPostRecordingAction").getAsString())
                    && Double.compare(2.5d, actualState.getAsJsonObject("values")
                    .get("getClipLauncherPostRecordingTimeOffset").getAsDouble()) == 0,
                "The two unrelated recording defaults must remain unchanged");
            long beforeRevision = beforeState.getAsJsonObject("observedRevisions").get(TARGET_PATH).getAsLong();
            long actualRevision = actualState.getAsJsonObject("observedRevisions").get(TARGET_PATH).getAsLong();
            check(actualRevision > beforeRevision,
                "The target value callback should advance its observed Graph revision");
            check(fixture.values.get(TARGET_PATH).setCalls == 1
                    && fixture.values.get("transport.clipLauncherPostRecordingAction").setCalls == 0
                    && fixture.values.get("transport.getClipLauncherPostRecordingTimeOffset").setCalls == 0,
                "Exactly one bound preference setter should run");
            check(Boolean.FALSE.equals(actualState.getAsJsonObject("transportState").get("transport.isPlaying").getAsBoolean())
                    && actualState.getAsJsonObject("launcherWindow").getAsJsonArray("playingSlots").isEmpty()
                    && actualState.getAsJsonObject("launcherWindow").getAsJsonArray("recordingSlots").isEmpty()
                    && actualState.getAsJsonObject("launcherWindow").getAsJsonArray("queuedSlots").isEmpty(),
                "The synthetic fixture should prove an inactive visible launcher and stopped transport");
            check(fixture.itemGetterCalls[0] > 0 && fixture.dimensionGetterCalls[0] > 0,
                "The operation should read the actual public 16×16 bank window and item receivers");
            check(Boolean.FALSE.equals(receipt.get("launcherBehaviourVerified").getAsBoolean())
                    && Boolean.FALSE.equals(receipt.get("futureRecordingOutcomeVerified").getAsBoolean())
                    && Boolean.FALSE.equals(receipt.get("audioVerified").getAsBoolean())
                    && Boolean.FALSE.equals(receipt.get("persistenceVerified").getAsBoolean()),
                "The offline proxy receipt must not claim future behavior, audio, or persistence");
        }
    }

    private static void staleLauncherCallbackBlocksSetBeforeDispatch() throws Exception {
        try (Fixture fixture = new Fixture()) {
            fixture.enableExecuteResponse();
            JsonObject state = readState(fixture, "launcher-defaults-stale-callback-state");
            String path = "tracks.0.clips.0.name";
            TrackBankWindow.Observed observed = fixture.graph.launcherActivity.observations.get(path);
            check(observed != null && observed.epoch > 0, "Fixture lacks a live callback observation for the target launcher window");
            fixture.graph.launcherActivity.minimumEpochs.put(path, observed.epoch);
            JsonObject set = setRequest("launcher-defaults-stale-callback-set", state);
            fixture.extension.execute(set);
            JsonObject receipt = collectImmediate(fixture, set.get("id").getAsString());
            check(Boolean.FALSE.equals(receipt.get("success").getAsBoolean())
                    && Boolean.FALSE.equals(receipt.get("verified").getAsBoolean())
                    && "LAUNCHER_CALLBACK_NOT_FRESH".equals(receipt.getAsJsonObject("error").get("code").getAsString()),
                "A pre-fence launcher callback must fail closed");
            check(fixture.values.get(TARGET_PATH).setCalls == 0
                    && Boolean.FALSE.equals(receipt.get("executed").getAsBoolean()),
                "A stale callback must be rejected before the preference setter");
        }
    }

    private static void setterWithoutFreshCallbackCannotBeVerified() throws Exception {
        try (Fixture fixture = new Fixture()) {
            fixture.enableExecuteResponse();
            JsonObject before = readState(fixture, "launcher-defaults-missing-write-callback-state");
            fixture.values.get(TARGET_PATH).suppressSetCallback = true;
            JsonObject set = setRequest("launcher-defaults-missing-write-callback-set", before);
            Extension.Pending pending = executePending(fixture, set, "setter without callback");
            long startTick = fixture.extension.pumpTick;
            fixture.extension.pumpTick = startTick + 1;
            check(!pending.check().getAsBoolean(), "A value without a fresh callback must not verify on its first later frame");
            fixture.extension.pumpTick = startTick + 2;
            check(!pending.check().getAsBoolean(), "A getter value without a revision callback must remain unverified");
            finishPending(fixture, pending);
            JsonObject receipt = takeResponse(fixture, set.get("id").getAsString());
            check(Boolean.FALSE.equals(receipt.get("success").getAsBoolean())
                    && Boolean.FALSE.equals(receipt.get("verified").getAsBoolean())
                    && "READBACK_MISMATCH".equals(receipt.getAsJsonObject("error").get("code").getAsString())
                    && receipt.get("writesUncertainUntilReload").getAsBoolean(),
                "Missing setter callback evidence must remain unverified and fence further writes");
            check(fixture.values.get(TARGET_PATH).setCalls == 1 && receipt.get("executed").getAsBoolean(),
                "The missing-callback case should retain the single known setter attempt");
        }
    }

    private static void accessorReceiverSwitchFailsClosed() throws Exception {
        try (Fixture fixture = new Fixture()) {
            fixture.enableExecuteResponse();
            JsonObject before = readState(fixture, "launcher-defaults-receiver-state");
            JsonObject set = setRequest("launcher-defaults-receiver-set", before);
            Extension.Pending pending = executePending(fixture, set, "transport accessor receiver fence");
            SettableEnumValue replacement = proxy(SettableEnumValue.class, (p, m, a) -> {
                if (m.getDeclaringClass() == Object.class) return objectMethod(p, m, a, "replacement quantization receiver");
                if (m.getName().equals("get")) return "1/4";
                if (m.getName().equals("set")) throw new AssertionError("Rebound receiver must never receive a setter");
                if (m.getName().equals("addValueObserver") || m.getName().equals("markInterested")) return null;
                throw new AssertionError("Unexpected replacement receiver call: " + m.getName());
            });
            fixture.transportAccessorOverrides.put("defaultLaunchQuantization", replacement);
            fixture.extension.pumpTick++;
            check(pending.check().getAsBoolean(), "Accessor receiver replacement should terminate the pending operation");
            finishPending(fixture, pending);
            JsonObject receipt = takeResponse(fixture, set.get("id").getAsString());
            check(Boolean.FALSE.equals(receipt.get("verified").getAsBoolean())
                    && "STALE_TARGET".equals(receipt.getAsJsonObject("error").get("code").getAsString())
                    && fixture.values.get(TARGET_PATH).setCalls == 1,
                "A receiver switch after dispatch must fail closed without rebinding or retrying");
        }
    }

    private static void projectScopeChangeFailsClosed() throws Exception {
        try (Fixture fixture = new Fixture()) {
            fixture.enableExecuteResponse();
            JsonObject before = readState(fixture, "launcher-defaults-scope-state");
            JsonObject set = setRequest("launcher-defaults-scope-set", before);
            Extension.Pending pending = executePending(fixture, set, "project scope fence");
            fixture.values.get("application.projectName").change("Different synthetic project");
            fixture.extension.pumpTick++;
            check(pending.check().getAsBoolean(), "A project identity change should terminate the pending operation");
            finishPending(fixture, pending);
            JsonObject receipt = takeResponse(fixture, set.get("id").getAsString());
            String failureCode = receipt.getAsJsonObject("error").get("code").getAsString();
            check(Boolean.FALSE.equals(receipt.get("verified").getAsBoolean())
                    && Set.of("STALE_TARGET", "LAUNCHER_CALLBACK_NOT_FRESH").contains(failureCode)
                    && fixture.values.get(TARGET_PATH).setCalls == 1,
                "A scope deviation after dispatch must fail closed without retry: " + receipt);
        }
    }

    private static void wrongExtensionInstanceIsRejectedBeforeDispatch() throws Exception {
        try (Fixture fixture = new Fixture()) {
            fixture.enableExecuteResponse();
            JsonObject state = readState(fixture, "launcher-defaults-instance-state");
            JsonObject set = setRequest("launcher-defaults-instance-set", state);
            set.getAsJsonObject("expectedScope").addProperty("extensionInstanceId", "44444444-4444-4444-8444-444444444444");
            fixture.extension.execute(set);
            JsonObject receipt = collectImmediate(fixture, set.get("id").getAsString());
            check(Boolean.FALSE.equals(receipt.get("verified").getAsBoolean())
                    && "STALE_TARGET".equals(receipt.getAsJsonObject("error").get("code").getAsString())
                    && fixture.values.get(TARGET_PATH).setCalls == 0,
                "An instance mismatch must reject the target before entering the setter");
        }
    }

    private static void stateReadIsObservedWithoutSetter() throws Exception {
        try (Fixture fixture = new Fixture()) {
            fixture.enableExecuteResponse();
            JsonObject state = readState(fixture, "launcher-defaults-state-only-api25");
            check(state.get("success").getAsBoolean() && state.get("verified").getAsBoolean(),
                "The public launcher-defaults read should be verified after two later frames: " + state);
            check("OBSERVED_STATE_READ".equals(state.get("state").getAsString()),
                "A read must report an observed state, not a verified target change: " + state);
            check(Boolean.FALSE.equals(state.get("executed").getAsBoolean())
                    && Boolean.FALSE.equals(state.get("executionUnknown").getAsBoolean()),
                "A read must report no executed mutation and known execution state: " + state);
            JsonObject actual = state.getAsJsonObject("actual");
            check(actual.get("project").getAsString().equals(PROJECT)
                    && actual.get("projectRootId").getAsString().equals(ROOT_ID)
                    && actual.get("buildId").getAsString().equals(BUILD)
                    && actual.get("extensionInstanceId").getAsString().equals(fixture.extension.extensionInstanceId),
                "The read must be bound to project, root, build and extension instance");
            JsonObject values = actual.getAsJsonObject("values");
            check("none".equals(values.get("defaultLaunchQuantization").getAsString())
                    && "return_to_arrangement".equals(values.get("clipLauncherPostRecordingAction").getAsString())
                    && Double.compare(2.5d, values.get("getClipLauncherPostRecordingTimeOffset").getAsDouble()) == 0,
                "The read must return all three public launcher defaults: " + values);
            check(fixture.values.get(TARGET_PATH).setCalls == 0
                    && fixture.values.get("transport.clipLauncherPostRecordingAction").setCalls == 0
                    && fixture.values.get("transport.getClipLauncherPostRecordingTimeOffset").setCalls == 0,
                "A read must never call a launcher-default setter");
            JsonObject nativeCallEvidence = state.getAsJsonObject("nativeCallEvidence");
            check(nativeCallEvidence == null || !nativeCallEvidence.has("effects")
                    || nativeCallEvidence.getAsJsonArray("effects").isEmpty(),
                "A read must not record setter effects: " + nativeCallEvidence);
            check(fixture.itemGetterCalls[0] > 0 && fixture.dimensionGetterCalls[0] > 0,
                "The read should inspect the public 16×16 bank window and item receivers");
        }
    }

    public static void main(String[] args) throws Exception {
        stateReadIsObservedWithoutSetter();
        positiveEnumSetUsesPublicReceiverAndTwoLaterFrames();
        staleLauncherCallbackBlocksSetBeforeDispatch();
        setterWithoutFreshCallbackCannotBeVerified();
        accessorReceiverSwitchFailsClosed();
        projectScopeChangeFailsClosed();
        wrongExtensionInstanceIsRejectedBeforeDispatch();
        System.out.println("LauncherDefaultsApi25ProxyTest PASS checks=" + checks
            + " extensionExecute=true enumSetter=1 laterGetterFrames=2 callbacksReceiverScopeFences=true nativeAcceptance=false");
    }
}

