package de.jextcy.bitwigmcp;

import com.bitwig.extension.callback.*;
import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.lang.reflect.*;
import java.net.Socket;
import java.util.*;

/** Offline API-25 proxy coverage for Extension.execute -> temporal clip playhead reads. */
public final class ClipPlayheadApi25ProxyTest {
    private static final String PROJECT = "Offline Clip Playhead API-25 Proxy";
    private static final String ROOT_ID = "offline-clip-playhead-root";
    private static final String TRACK_ID = "offline-clip-playhead-track";
    private static final String CURSOR = "selection";
    private static final String CLIP_PATH = "launcherSelection";
    private static final String SLOT_PATH = CLIP_PATH + ".slot";
    private static final String PLAYHEAD_PATH = CLIP_PATH + ".playingStep";
    private static final String REQUEST_ID = "offline-clip-playhead-api25-proxy";
    private static final int WINDOW_STEPS = 16;
    private static final int WINDOW_KEYS = 128;

    private record Call(String path, String method) {}

    private static void check(boolean condition, String message) {
        if (!condition) throw new AssertionError(message);
    }

    private static boolean isObjectMethod(String name) {
        return Set.of("toString", "hashCode", "equals").contains(name);
    }

    private static Object objectMethod(Object receiver, Method method, Object[] args, String label) {
        return switch (method.getName()) {
            case "toString" -> label;
            case "hashCode" -> System.identityHashCode(receiver);
            case "equals" -> receiver == (args == null ? null : args[0]);
            default -> throw new AssertionError("Unexpected object method: " + method.getName());
        };
    }

    @SuppressWarnings("unchecked")
    private static <T> T proxy(Class<T> api, InvocationHandler handler) {
        return (T)Proxy.newProxyInstance(
            ClipPlayheadApi25ProxyTest.class.getClassLoader(), new Class<?>[] {api}, handler);
    }

    private static final class ValueState {
        final String path;
        final List<Object> observers = new ArrayList<>();
        final List<Call> calls;
        final Object displayedValue;
        Object current;

        ValueState(String path, Object current, Object displayedValue, List<Call> calls) {
            this.path = path;
            this.current = current;
            this.displayedValue = displayedValue;
            this.calls = calls;
        }

        void publish(Object value) {
            current = value;
            for (Object observer : List.copyOf(observers)) {
                if (observer instanceof BooleanValueChangedCallback callback)
                    callback.valueChanged((Boolean)value);
                else if (observer instanceof IntegerValueChangedCallback callback)
                    callback.valueChanged(((Number)value).intValue());
                else if (observer instanceof DoubleValueChangedCallback callback)
                    callback.valueChanged(((Number)value).doubleValue());
                else if (observer instanceof StringValueChangedCallback callback)
                    callback.valueChanged((String)value);
                else if (observer instanceof EnumValueChangedCallback callback)
                    callback.valueChanged((String)value);
                else throw new AssertionError("Unexpected synthetic observer at " + path + ": " + observer.getClass());
            }
        }
    }

    private static final class Fixture implements AutoCloseable {
        final Extension extension;
        final Graph graph;
        final Map<String,ValueState> states = new LinkedHashMap<>();
        final List<Call> apiCalls = new ArrayList<>();

        Fixture(boolean publishInitialPlayhead) {
            ControllerHost host = proxy(ControllerHost.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName()))
                    return objectMethod(receiver, method, args, "synthetic ControllerHost");
                if (method.getName().equals("scheduleTask")) return null;
                throw new AssertionError("Unexpected ControllerHost call: " + method.getName());
            });
            extension = new Extension(new Definition(), host);
            graph = extension.graph;

            StringValue projectName = registerValue("application.projectName", StringValue.class, PROJECT);
            BooleanValue rootExists = registerValue(ProjectIdentity.ROOT + ".exists", BooleanValue.class, true);
            StringValue rootId = registerValue(ProjectIdentity.ROOT + ".channelId", StringValue.class, ROOT_ID);
            BooleanValue transportExists = registerValue("transport.exists", BooleanValue.class, true);
            SettableBooleanValue playing = registerValue("transport.isPlaying", SettableBooleanValue.class, false);
            SettableBooleanValue arrangerRecord = registerValue(
                "transport.isArrangerRecordEnabled", SettableBooleanValue.class, false);
            SettableBooleanValue arrangerAutomation = registerValue(
                "transport.isArrangerAutomationWriteEnabled", SettableBooleanValue.class, false);
            SettableBooleanValue launcherAutomation = registerValue(
                "transport.isClipLauncherAutomationWriteEnabled", SettableBooleanValue.class, false);

            SettableStringValue rootName = unregisteredValue(
                "project.root.name", SettableStringValue.class, "Root", null);
            Track root = object(Track.class, ProjectIdentity.ROOT, Map.of(
                "exists", rootExists,
                "channelId", rootId,
                "name", rootName), "synthetic project root Track");
            BooleanValue projectExists = unregisteredValue("project.exists", BooleanValue.class, true, null);
            Project project = object(Project.class, "project", Map.of("exists", projectExists), "synthetic Project");
            Application application = object(Application.class, "application", Map.of(
                "projectName", projectName), "synthetic Application");
            Transport transport = object(Transport.class, "transport", Map.of(
                "exists", transportExists,
                "isPlaying", playing,
                "isArrangerRecordEnabled", arrangerRecord,
                "isArrangerAutomationWriteEnabled", arrangerAutomation,
                "isClipLauncherAutomationWriteEnabled", launcherAutomation), "synthetic Transport");
            graph.register("project", project, 0);
            graph.register(ProjectIdentity.ROOT, root, 0);
            graph.register("application", application, 0);
            graph.register("transport", transport, 0);
            extension.application = application;
            extension.transport = transport;

            BooleanValue clipExists = unregisteredValue(CLIP_PATH + ".exists", BooleanValue.class, true, null);
            BooleanValue trackExists = unregisteredValue(CLIP_PATH + ".track.exists", BooleanValue.class, true, null);
            StringValue trackId = unregisteredValue(CLIP_PATH + ".track.channelId", StringValue.class, TRACK_ID, null);
            SettableStringValue trackName = unregisteredValue(
                CLIP_PATH + ".track.name", SettableStringValue.class, "Offline Clip Track", null);
            Track track = object(Track.class, CLIP_PATH + ".track", Map.of(
                "exists", trackExists,
                "channelId", trackId,
                "name", trackName), "synthetic clip Track");

            BooleanValue slotExists = unregisteredValue(SLOT_PATH + ".exists", BooleanValue.class, true, null);
            IntegerValue slotSceneIndex = unregisteredValue(SLOT_PATH + ".sceneIndex", IntegerValue.class, 0, null);
            StringValue slotName = unregisteredValue(SLOT_PATH + ".name", StringValue.class, "Offline Scene 1", null);
            BooleanValue slotHasContent = unregisteredValue(SLOT_PATH + ".hasContent", BooleanValue.class, true, null);
            BooleanValue slotPlaying = unregisteredValue(SLOT_PATH + ".isPlaying", BooleanValue.class, false, null);
            BooleanValue slotPlaybackQueued = unregisteredValue(SLOT_PATH + ".isPlaybackQueued", BooleanValue.class, false, null);
            BooleanValue slotRecording = unregisteredValue(SLOT_PATH + ".isRecording", BooleanValue.class, false, null);
            BooleanValue slotRecordingQueued = unregisteredValue(SLOT_PATH + ".isRecordingQueued", BooleanValue.class, false, null);
            BooleanValue slotStopQueued = unregisteredValue(SLOT_PATH + ".isStopQueued", BooleanValue.class, false, null);
            ClipLauncherSlot slot = object(ClipLauncherSlot.class, SLOT_PATH, Map.of(
                "exists", slotExists,
                "sceneIndex", slotSceneIndex,
                "name", slotName,
                "hasContent", slotHasContent,
                "isPlaying", slotPlaying,
                "isPlaybackQueued", slotPlaybackQueued,
                "isRecording", slotRecording,
                "isRecordingQueued", slotRecordingQueued,
                "isStopQueued", slotStopQueued), "synthetic ClipLauncherSlot");

            IntegerValue playingStep = unregisteredValue(PLAYHEAD_PATH, IntegerValue.class, 2, null);
            BooleanValue canScrollStepsBackwards = unregisteredValue(
                CLIP_PATH + ".canScrollStepsBackwards", BooleanValue.class, false, null);
            BooleanValue canScrollStepsForwards = unregisteredValue(
                CLIP_PATH + ".canScrollStepsForwards", BooleanValue.class, true, null);
            BooleanValue canScrollKeysDown = unregisteredValue(
                CLIP_PATH + ".canScrollKeysDown", BooleanValue.class, false, null);
            BooleanValue canScrollKeysUp = unregisteredValue(
                CLIP_PATH + ".canScrollKeysUp", BooleanValue.class, false, null);
            SettableEnumValue launchQuantization = unregisteredValue(
                CLIP_PATH + ".launchQuantization", SettableEnumValue.class, "default", null);
            SettableEnumValue launchMode = unregisteredValue(
                CLIP_PATH + ".launchMode", SettableEnumValue.class, "default", null);
            SettableBooleanValue quantizeToLoopStart = unregisteredValue(
                CLIP_PATH + ".useLoopStartAsQuantizationReference", SettableBooleanValue.class, false, null);
            SettableBooleanValue shuffle = unregisteredValue(CLIP_PATH + ".getShuffle", SettableBooleanValue.class, false, null);
            StringValue accentDisplay = unregisteredValue(
                CLIP_PATH + ".getAccent.displayedValue", StringValue.class, "50%", null);
            SettableRangedValue accent = unregisteredValue(
                CLIP_PATH + ".getAccent", SettableRangedValue.class, 0.5d, accentDisplay);
            Map<String,Object> clipMethods = new LinkedHashMap<>();
            clipMethods.put("exists", clipExists);
            clipMethods.put("getTrack", track);
            clipMethods.put("clipLauncherSlot", slot);
            clipMethods.put("playingStep", playingStep);
            clipMethods.put("canScrollStepsBackwards", canScrollStepsBackwards);
            clipMethods.put("canScrollStepsForwards", canScrollStepsForwards);
            clipMethods.put("canScrollKeysDown", canScrollKeysDown);
            clipMethods.put("canScrollKeysUp", canScrollKeysUp);
            clipMethods.put("launchQuantization", launchQuantization);
            clipMethods.put("launchMode", launchMode);
            clipMethods.put("useLoopStartAsQuantizationReference", quantizeToLoopStart);
            clipMethods.put("getShuffle", shuffle);
            clipMethods.put("getAccent", accent);
            Clip clip = object(Clip.class, CLIP_PATH, clipMethods, "synthetic selection Clip");

            ClipPlaybackSettings.install(graph, CURSOR, clip);
            check(graph.clipPlaybackSettings.containsKey(CURSOR),
                "The synthetic public selection clip and playback-settings bindings must install: "
                    + graph.initializationWarnings);
            graph.noteGrids.attach(clip, WINDOW_STEPS, WINDOW_KEYS, 0.25d);
            ClipPlayhead.install(graph, CURSOR);
            check(graph.clipPlayheads.containsKey(CURSOR),
                "The synthetic playingStep callback binding must install");

            for (var entry : List.copyOf(states.entrySet())) {
                if (publishInitialPlayhead || !entry.getKey().equals(PLAYHEAD_PATH))
                    entry.getValue().publish(entry.getValue().current);
            }
            // Ignore the binding-time factory calls; assertions cover Extension.execute only.
            apiCalls.clear();
            extension.network.client = new Socket();
        }

        private <T> T registerValue(String path, Class<T> api, Object initial) {
            T handle = unregisteredValue(path, api, initial, null);
            graph.register(path, handle, 0);
            return handle;
        }

        private <T> T unregisteredValue(String path, Class<T> api, Object initial, Object displayedValue) {
            ValueState state = new ValueState(path, initial, displayedValue, apiCalls);
            states.put(path, state);
            return proxy(api, (receiver, method, args) -> {
                if (isObjectMethod(method.getName()))
                    return objectMethod(receiver, method, args, "synthetic " + api.getSimpleName() + " " + path);
                if (method.getName().equals("markInterested")) return null;
                if (method.getName().equals("addValueObserver")) {
                    state.observers.add(args[0]);
                    return null;
                }
                apiCalls.add(new Call(path, method.getName()));
                return switch (method.getName()) {
                    case "get", "getRaw" -> state.current;
                    case "displayedValue" -> {
                        check(displayedValue != null, "Only the synthetic accent range has a displayed value");
                        yield displayedValue;
                    }
                    case "set", "setImmediately" -> throw new AssertionError(
                        "Read-only clip playhead operation must not call a setter at " + path + ": " + method.getName());
                    default -> throw new AssertionError(
                        "Unexpected " + api.getSimpleName() + " call at " + path + ": " + method.getName());
                };
            });
        }

        private <T> T object(Class<T> api, String path, Map<String,Object> methods, String label) {
            return proxy(api, (receiver, method, args) -> {
                if (isObjectMethod(method.getName())) return objectMethod(receiver, method, args, label);
                apiCalls.add(new Call(path, method.getName()));
                if (!methods.containsKey(method.getName()))
                    throw new AssertionError("Unexpected " + api.getSimpleName() + " call: " + method.getName());
                return methods.get(method.getName());
            });
        }

        JsonObject request() {
            JsonObject request = new JsonObject();
            request.addProperty("id", REQUEST_ID);
            request.addProperty("deadline", System.currentTimeMillis() + 30_000L);
            request.addProperty("op", "clipPlayhead");
            request.addProperty("cursor", CURSOR);
            request.addProperty("context", graph.context(CLIP_PATH));
            return request;
        }

        JsonObject takeResponse() {
            String line = extension.network.output.poll();
            check(line != null && extension.network.output.isEmpty(),
                "Extension.execute should emit exactly one local response");
            return JsonParser.parseString(line).getAsJsonObject();
        }

        @Override public void close() {
            try { extension.network.client.close(); }
            catch (Exception error) {
                throw new AssertionError("Could not close the disconnected local response-queue marker", error);
            }
            extension.network.client = null;
        }
    }

    private static void executeReadAndVerifyTwoLaterCallbackBoundSamples() {
        try (Fixture fixture = new Fixture(true)) {
            fixture.extension.execute(fixture.request());
            Extension.Pending pending = fixture.extension.pending;
            check(pending != null, "Extension.execute must defer the read for two later controller ticks");
            check(fixture.extension.network.output.isEmpty(),
                "No response may be emitted before both later playhead getter samples");
            ClipPlayhead.Binding binding = fixture.graph.clipPlayheads.get(CURSOR);
            ValueState playingStep = fixture.states.get(PLAYHEAD_PATH);
            long dispatchTick = fixture.extension.pumpTick;
            long firstRevision = fixture.graph.revisions.get(PLAYHEAD_PATH);
            long firstCallbackVersion = binding.callbacks;

            fixture.extension.pumpTick = dispatchTick + 1;
            check(!pending.check().getAsBoolean(), "One later controller tick must not complete the two-sample read");
            check(fixture.extension.network.output.isEmpty(), "The first sample must not emit an early response");
            check(fixture.apiCalls.stream().filter(call -> call.path().equals(PLAYHEAD_PATH)
                    && call.method().equals("get")).count() == 1,
                "The first later tick must make exactly one public IntegerValue.get() call");

            playingStep.publish(7);
            long secondRevision = fixture.graph.revisions.get(PLAYHEAD_PATH);
            long secondCallbackVersion = binding.callbacks;
            check(secondRevision > firstRevision && secondCallbackVersion > firstCallbackVersion,
                "A later synthetic callback must advance both the graph revision and callback version");
            fixture.extension.pumpTick = dispatchTick + 2;
            check(pending.check().getAsBoolean(), "The second later controller tick should complete the read");
            check(fixture.extension.network.output.isEmpty(),
                "The pending checker must leave response serialization to Extension.respond");

            Object raw = pending.response().get();
            fixture.extension.pending = null;
            fixture.extension.respond(pending.id(), raw, pending.evidence());
            JsonObject envelope = fixture.takeResponse();
            check(REQUEST_ID.equals(envelope.get("id").getAsString()), "The request ID must be preserved");
            JsonObject receipt = envelope.getAsJsonObject("result");
            check(receipt.get("success").getAsBoolean() && receipt.get("verified").getAsBoolean()
                    && Boolean.FALSE.equals(receipt.get("executed").getAsBoolean())
                    && Boolean.FALSE.equals(receipt.get("executionUnknown").getAsBoolean()),
                "Two callback-bound synthetic samples must report a verified read with no executed mutation");
            check("OBSERVED_TEMPORAL_PLAYHEAD_SAMPLES".equals(receipt.get("state").getAsString())
                    && receipt.get("getterPasses").getAsInt() == 2
                    && Boolean.TRUE.equals(receipt.get("temporalValuesMayDiffer").getAsBoolean())
                    && Boolean.FALSE.equals(receipt.get("samePositionAcrossSamples").getAsBoolean()),
                "The receipt must retain two distinct temporal samples without requiring equal positions");

            JsonArray samples = receipt.getAsJsonArray("samples");
            check(samples.size() == 2, "Exactly two later playhead samples must be returned");
            JsonObject first = samples.get(0).getAsJsonObject();
            JsonObject second = samples.get(1).getAsJsonObject();
            check(first.get("rawPlayingStep").getAsInt() == 2
                    && first.get("observedRevision").getAsLong() == firstRevision
                    && first.get("callbackVersion").getAsLong() == firstCallbackVersion
                    && first.get("controllerTick").getAsLong() == dispatchTick + 1,
                "The first getter must match its callback value, revision, and later controller tick");
            check(second.get("rawPlayingStep").getAsInt() == 7
                    && second.get("observedRevision").getAsLong() == secondRevision
                    && second.get("callbackVersion").getAsLong() == secondCallbackVersion
                    && second.get("controllerTick").getAsLong() == dispatchTick + 2,
                "The second getter must match its newer callback value, revision, and distinct later tick");
            check(Boolean.TRUE.equals(first.get("withinConfiguredGrid").getAsBoolean())
                    && Boolean.TRUE.equals(second.get("withinConfiguredGrid").getAsBoolean())
                    && first.get("stepCoordinate").getAsInt() == 2
                    && second.get("stepCoordinate").getAsInt() == 7,
                "In-window public integers must remain unchanged current-grid coordinates");
            check(receipt.get("context").getAsString().equals(fixture.graph.context(CLIP_PATH))
                    && receipt.get("bindingScopeContext").getAsString().length() > 0
                    && first.get("sampledAt").getAsLong() > 0
                    && second.get("sampledAt").getAsLong() > 0,
                "The public clip scope must remain current across both samples");
            JsonObject grid = receipt.getAsJsonObject("grid");
            check(grid.get("windowSteps").getAsInt() == WINDOW_STEPS
                    && grid.get("windowKeys").getAsInt() == WINDOW_KEYS
                    && grid.get("coordinateRevision").getAsLong() == 1
                    && Boolean.FALSE.equals(grid.get("navigationExecutionUnknown").getAsBoolean()),
                "The clip grid window and revision must stay stable and locally scoped");
            check(first.get("positionInterpretation").getAsString().equals("CURRENT_CURSOR_GRID_STEP")
                    && second.get("positionInterpretation").getAsString().equals("CURRENT_CURSOR_GRID_STEP")
                    && receipt.get("playingStepReceiverIdentity").getAsString().length() > 0,
                "The receipt must preserve raw cursor-grid interpretation and bound receiver identity");

            check(fixture.apiCalls.stream().filter(call -> call.path().equals(PLAYHEAD_PATH)
                    && call.method().equals("get")).count() == 2,
                "The complete Extension.execute tick path must make exactly two playingStep value getter calls");
            check(fixture.apiCalls.stream().noneMatch(call -> Set.of("set", "setImmediately", "launch", "select",
                    "showInEditor", "scrollToStep", "scrollToKey", "setStepSize").contains(call.method())),
                "The clip playhead read must not invoke setters, launch, selection, or navigation methods");
            JsonObject guard = receipt.getAsJsonObject("guardCallEvidence");
            check(guard.get("available").getAsBoolean()
                    && guard.get("entered").getAsInt() == guard.get("returned").getAsInt()
                    && !guard.get("untrackedMutationPossible").getAsBoolean(),
                "Every synthetic public guard/getter call must have a returned, non-mutating receipt");
            for (String key : List.of("atomic", "absoluteCoordinatesVerified", "stepSizeObserved",
                    "absoluteBeatTimeVerified", "arrangerTimelineVerified", "audioVerified", "noteTriggerVerified",
                    "fullClipVerified", "persistentClipIdentityVerified", "navigationPerformed", "launchPerformed"))
                check(Boolean.FALSE.equals(receipt.get(key).getAsBoolean()),
                    "Synthetic playhead evidence must not claim unsupported scope: " + key);
            check(!receipt.has("nativeBitwigVerified"),
                "The synthetic proxy receipt must not claim native Bitwig verification");
        }
    }

    private static void rejectReadWhenNoInitialObserverCallbackExists() {
        try (Fixture fixture = new Fixture(false)) {
            fixture.extension.execute(fixture.request());
            check(fixture.extension.pending == null,
                "Missing initial observer evidence must fail closed immediately without pending retries");
            JsonObject envelope = fixture.takeResponse();
            check(REQUEST_ID.equals(envelope.get("id").getAsString()), "The rejected request ID must be preserved");
            JsonObject receipt = envelope.getAsJsonObject("result");
            check(Boolean.FALSE.equals(receipt.get("success").getAsBoolean())
                    && Boolean.FALSE.equals(receipt.get("verified").getAsBoolean())
                    && receipt.get("getterPasses").getAsInt() == 0
                    && "OBSERVATION_NOT_READY".equals(receipt.get("state").getAsString()),
                "A playhead without a prior callback/revision must not produce a successful observation");
            check(fixture.apiCalls.stream().noneMatch(call -> call.path().equals(PLAYHEAD_PATH)
                    && call.method().equals("get")),
                "The playhead IntegerValue getter must not run before an observed callback exists");
            check(fixture.apiCalls.stream().noneMatch(call -> Set.of("set", "setImmediately", "launch", "select",
                    "showInEditor", "scrollToStep", "scrollToKey", "setStepSize").contains(call.method())),
                "The fail-closed path must not attempt any mutation or navigation");
        }
    }

    public static void main(String[] args) {
        executeReadAndVerifyTwoLaterCallbackBoundSamples();
        rejectReadWhenNoInitialObserverCallbackExists();
        System.out.println("ClipPlayheadApi25ProxyTest: Extension.execute returns two later callback-bound "
            + "synthetic playingStep getter samples with stable clip/grid scope; missing initial observation fails closed; "
            + "no native, launch, navigation, audio, or persistence proof");
    }
}
