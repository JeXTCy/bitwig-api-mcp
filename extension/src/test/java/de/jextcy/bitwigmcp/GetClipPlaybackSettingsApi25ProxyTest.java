package de.jextcy.bitwigmcp;

import com.bitwig.extension.callback.*;
import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.lang.reflect.*;
import java.net.Socket;
import java.util.*;

/** Offline API-25 proxy coverage for Extension.execute -> clip playback settings read. */
public final class GetClipPlaybackSettingsApi25ProxyTest {
    private static final String PROJECT = "Offline Clip Playback Settings Read API-25 Proxy";
    private static final String ROOT_ID = "offline-clip-settings-read-root";
    private static final String TRACK_ID = "offline-clip-settings-read-track";
    private static final String CURSOR = "selection";
    private static final String CLIP_PATH = "launcherSelection";
    private static final String SLOT_PATH = CLIP_PATH + ".slot";
    private static final String REQUEST_ID = "offline-read-clip-settings-api25-proxy";
    private static final double ACCENT = 0.5d;

    private record Call(String path, String method) {}
    private record ExpectedCall(String path, String apiCall) {}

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
            GetClipPlaybackSettingsApi25ProxyTest.class.getClassLoader(), new Class<?>[] {api}, handler);
    }

    private static final class ValueState {
        final String path;
        final List<Object> observers = new ArrayList<>();
        Object current;

        ValueState(String path, Object current) {
            this.path = path;
            this.current = current;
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
        final ClipPlaybackSettings.Bindings binding;

        Fixture() {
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

            SettableStringValue rootName = unregisteredValue("project.root.name", SettableStringValue.class, "Root");
            Track root = object(Track.class, ProjectIdentity.ROOT, Map.of(
                "exists", rootExists,
                "channelId", rootId,
                "name", rootName), "synthetic project root Track");
            BooleanValue projectExists = unregisteredValue("project.exists", BooleanValue.class, true);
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

            BooleanValue clipExists = unregisteredValue(CLIP_PATH + ".exists", BooleanValue.class, true);
            BooleanValue trackExists = unregisteredValue(CLIP_PATH + ".track.exists", BooleanValue.class, true);
            StringValue trackId = unregisteredValue(CLIP_PATH + ".track.channelId", StringValue.class, TRACK_ID);
            SettableStringValue trackName = unregisteredValue(
                CLIP_PATH + ".track.name", SettableStringValue.class, "Offline Clip Track");
            Track track = object(Track.class, CLIP_PATH + ".track", Map.of(
                "exists", trackExists,
                "channelId", trackId,
                "name", trackName), "synthetic clip Track");

            BooleanValue slotExists = unregisteredValue(SLOT_PATH + ".exists", BooleanValue.class, true);
            IntegerValue slotSceneIndex = unregisteredValue(SLOT_PATH + ".sceneIndex", IntegerValue.class, 0);
            StringValue slotName = unregisteredValue(SLOT_PATH + ".name", StringValue.class, "Offline Scene 1");
            BooleanValue slotHasContent = unregisteredValue(SLOT_PATH + ".hasContent", BooleanValue.class, true);
            BooleanValue slotPlaying = unregisteredValue(SLOT_PATH + ".isPlaying", BooleanValue.class, false);
            BooleanValue slotPlaybackQueued = unregisteredValue(SLOT_PATH + ".isPlaybackQueued", BooleanValue.class, false);
            BooleanValue slotRecording = unregisteredValue(SLOT_PATH + ".isRecording", BooleanValue.class, false);
            BooleanValue slotRecordingQueued = unregisteredValue(SLOT_PATH + ".isRecordingQueued", BooleanValue.class, false);
            BooleanValue slotStopQueued = unregisteredValue(SLOT_PATH + ".isStopQueued", BooleanValue.class, false);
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

            SettableEnumValue launchQuantization = unregisteredValue(
                CLIP_PATH + ".launchQuantization", SettableEnumValue.class, "default");
            SettableEnumValue launchMode = unregisteredValue(
                CLIP_PATH + ".launchMode", SettableEnumValue.class, "default");
            SettableBooleanValue quantizeToLoopStart = unregisteredValue(
                CLIP_PATH + ".useLoopStartAsQuantizationReference", SettableBooleanValue.class, false);
            SettableBooleanValue shuffle = unregisteredValue(CLIP_PATH + ".getShuffle", SettableBooleanValue.class, false);
            StringValue accentDisplay = unregisteredValue(
                CLIP_PATH + ".getAccent.displayedValue", StringValue.class, "50%");
            SettableRangedValue accent = unregisteredValue(
                CLIP_PATH + ".getAccent", SettableRangedValue.class, ACCENT, accentDisplay);
            Clip clip = object(Clip.class, CLIP_PATH, Map.of(
                "exists", clipExists,
                "getTrack", track,
                "clipLauncherSlot", slot,
                "launchQuantization", launchQuantization,
                "launchMode", launchMode,
                "useLoopStartAsQuantizationReference", quantizeToLoopStart,
                "getShuffle", shuffle,
                "getAccent", accent), "synthetic selection Clip");

            ClipPlaybackSettings.install(graph, CURSOR, clip);
            check(graph.clipPlaybackSettings.containsKey(CURSOR),
                "The synthetic public Clip and launcher bindings must install");
            binding = ClipPlaybackSettings.require(graph, CURSOR);

            for (ValueState state : List.copyOf(states.values())) state.publish(state.current);
            // Ignore the binding-time factory calls; assertions cover Extension.execute only.
            apiCalls.clear();
            extension.network.client = new Socket();
        }

        private <T> T registerValue(String path, Class<T> api, Object initial) {
            T handle = unregisteredValue(path, api, initial);
            graph.register(path, handle, 0);
            return handle;
        }

        private <T> T unregisteredValue(String path, Class<T> api, Object initial) {
            return unregisteredValue(path, api, initial, null);
        }

        private <T> T unregisteredValue(String path, Class<T> api, Object initial, Object displayedValue) {
            ValueState state = new ValueState(path, initial);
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
                        check(displayedValue != null, "Only the accent range has a display value");
                        yield displayedValue;
                    }
                    case "set", "setImmediately" -> throw new AssertionError(
                        "Read-only Extension.execute must not call a setter at " + path + ": " + method.getName());
                    default -> throw new AssertionError(
                        "Unexpected " + api.getSimpleName() + " call for " + path + ": " + method.getName());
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

        JsonObject readRequest() {
            JsonObject request = new JsonObject();
            request.addProperty("id", REQUEST_ID);
            request.addProperty("deadline", System.currentTimeMillis() + 30_000L);
            request.addProperty("op", "clipPlaybackSettings");
            request.addProperty("action", "read");
            request.addProperty("cursor", CURSOR);
            return request;
        }

        @Override public void close() {
            try { extension.network.client.close(); }
            catch (Exception error) {
                throw new AssertionError("Could not close the disconnected local response-queue marker", error);
            }
            extension.network.client = null;
        }
    }

    private static List<ExpectedCall> expectedCallsPerSnapshot() {
        List<ExpectedCall> expected = new ArrayList<>();
        add(expected, "application.projectName", "StringValue.get()");
        add(expected, ProjectIdentity.ROOT + ".exists", "BooleanValue.get()");
        add(expected, ProjectIdentity.ROOT + ".channelId", "StringValue.get()");
        add(expected, "transport.exists", "BooleanValue.get()");
        add(expected, "transport.isPlaying", "BooleanValue.get()");
        add(expected, "transport.isArrangerRecordEnabled", "BooleanValue.get()");
        add(expected, "transport.isArrangerAutomationWriteEnabled", "BooleanValue.get()");
        add(expected, "transport.isClipLauncherAutomationWriteEnabled", "BooleanValue.get()");
        add(expected, CLIP_PATH + ".exists", "BooleanValue.get()");
        add(expected, CLIP_PATH + ".track.exists", "BooleanValue.get()");
        add(expected, CLIP_PATH + ".track.channelId", "StringValue.get()");
        add(expected, CLIP_PATH + ".track.name", "StringValue.get()");
        add(expected, SLOT_PATH + ".exists", "BooleanValue.get()");
        add(expected, SLOT_PATH + ".sceneIndex", "IntegerValue.get()");
        add(expected, SLOT_PATH + ".name", "StringValue.get()");
        for (String field : List.of("hasContent", "isPlaying", "isPlaybackQueued", "isRecording",
                "isRecordingQueued", "isStopQueued"))
            add(expected, SLOT_PATH + "." + field, "BooleanValue.get()");
        add(expected, CLIP_PATH + ".launchQuantization", "EnumValue.get()");
        add(expected, CLIP_PATH + ".launchMode", "EnumValue.get()");
        add(expected, CLIP_PATH + ".useLoopStartAsQuantizationReference", "BooleanValue.get()");
        add(expected, CLIP_PATH + ".getShuffle", "BooleanValue.get()");
        add(expected, CLIP_PATH + ".getAccent", "RangedValue.get()");
        add(expected, CLIP_PATH + ".getAccent.displayedValue", "StringValue.get()");

        // Object calls are logged against their synthetic API receiver path,
        // while the previous block records Value calls against Graph paths.
        add(expected, ProjectIdentity.ROOT, "Track.exists()");
        add(expected, ProjectIdentity.ROOT, "Track.channelId()");
        add(expected, "application", "Application.projectName()");
        add(expected, "transport", "Transport.exists()");
        add(expected, "transport", "Transport.isPlaying()");
        add(expected, "transport", "Transport.isArrangerRecordEnabled()");
        add(expected, "transport", "Transport.isArrangerAutomationWriteEnabled()");
        add(expected, "transport", "Transport.isClipLauncherAutomationWriteEnabled()");
        add(expected, CLIP_PATH, "Clip.exists()");
        add(expected, CLIP_PATH, "Clip.getTrack()");
        add(expected, CLIP_PATH, "Clip.clipLauncherSlot()");
        add(expected, CLIP_PATH + ".track", "Track.exists()");
        add(expected, CLIP_PATH + ".track", "Track.channelId()");
        add(expected, CLIP_PATH + ".track", "Track.name()");
        add(expected, SLOT_PATH, "ClipLauncherSlot.exists()");
        add(expected, SLOT_PATH, "ClipLauncherSlot.sceneIndex()");
        add(expected, SLOT_PATH, "ClipLauncherSlot.name()");
        add(expected, SLOT_PATH, "ClipLauncherSlot.hasContent()");
        add(expected, SLOT_PATH, "ClipLauncherSlot.isPlaying()");
        add(expected, SLOT_PATH, "ClipLauncherSlot.isPlaybackQueued()");
        add(expected, SLOT_PATH, "ClipLauncherSlot.isRecording()");
        add(expected, SLOT_PATH, "ClipLauncherSlot.isRecordingQueued()");
        add(expected, SLOT_PATH, "ClipLauncherSlot.isStopQueued()");
        add(expected, CLIP_PATH, "Clip.launchQuantization()");
        add(expected, CLIP_PATH, "Clip.launchMode()");
        add(expected, CLIP_PATH,
            "Clip.useLoopStartAsQuantizationReference()");
        add(expected, CLIP_PATH, "Clip.getShuffle()");
        add(expected, CLIP_PATH, "Clip.getAccent()");
        add(expected, CLIP_PATH + ".getAccent", "RangedValue.displayedValue()");
        return List.copyOf(expected);
    }

    private static void add(List<ExpectedCall> expected, String path, String apiCall) {
        expected.add(new ExpectedCall(path, apiCall));
    }

    private static String methodName(String apiCall) {
        int dot = apiCall.lastIndexOf('.');
        int parentheses = apiCall.indexOf('(', dot + 1);
        return apiCall.substring(dot + 1, parentheses);
    }

    private static Map<Call,Integer> expectedProxyCounts(List<ExpectedCall> expected) {
        Map<Call,Integer> counts = new HashMap<>();
        for (ExpectedCall call : expected)
            counts.merge(new Call(call.path(), methodName(call.apiCall())), 2, Integer::sum);
        return counts;
    }

    private static Map<Call,Integer> actualProxyCounts(List<Call> calls) {
        Map<Call,Integer> counts = new HashMap<>();
        for (Call call : calls) counts.merge(call, 1, Integer::sum);
        return counts;
    }

    private static void executeReadAndVerifySyntheticScope() throws Exception {
        try (Fixture fixture = new Fixture()) {
            fixture.extension.execute(fixture.readRequest());
            check(fixture.extension.pending == null,
                "The read-only settings operation should complete synchronously inside Extension.execute");

            String line = fixture.extension.network.output.poll();
            check(line != null && fixture.extension.network.output.isEmpty(),
                "Extension.execute should emit exactly one local read response");
            JsonObject envelope = JsonParser.parseString(line).getAsJsonObject();
            check(REQUEST_ID.equals(envelope.get("id").getAsString()), "The request ID must be preserved");
            JsonObject receipt = envelope.getAsJsonObject("result");
            check(receipt.get("success").getAsBoolean() && receipt.get("verified").getAsBoolean()
                    && Boolean.FALSE.equals(receipt.get("executed").getAsBoolean())
                    && Boolean.FALSE.equals(receipt.get("executionUnknown").getAsBoolean()),
                "The synthetic read should report an observed state and no mutation execution");
            check("OBSERVED_STATE_READ".equals(receipt.get("state").getAsString())
                    && CURSOR.equals(receipt.get("cursor").getAsString())
                    && receipt.get("getterPasses").getAsInt() == 2,
                "The read receipt should retain its bounded selection-cursor scope");

            JsonObject before = receipt.getAsJsonObject("before");
            JsonObject actual = receipt.getAsJsonObject("actual");
            JsonObject beforeValues = before.getAsJsonObject("values");
            JsonObject actualValues = actual.getAsJsonObject("values");
            JsonObject settings = actual.getAsJsonObject("settings");
            check(beforeValues.equals(actualValues)
                    && before.getAsJsonObject("observedRevisions").equals(actual.getAsJsonObject("observedRevisions"))
                    && before.get("context").equals(actual.get("context")),
                "The two synchronous synthetic samples must preserve values, revisions, and scope");
            check("default".equals(settings.get("launchQuantization").getAsString())
                    && "default".equals(settings.get("launchMode").getAsString())
                    && Boolean.FALSE.equals(settings.get("quantizeToLoopStart").getAsBoolean())
                    && Boolean.FALSE.equals(settings.get("shuffle").getAsBoolean())
                    && Double.compare(ACCENT, settings.get("accentNormalized").getAsDouble()) == 0,
                "All five public clip inspector values must match their synthetic initial state");
            check(PROJECT.equals(actualValues.get("application.projectName").getAsString())
                    && ROOT_ID.equals(actualValues.get(ProjectIdentity.ROOT + ".channelId").getAsString())
                    && TRACK_ID.equals(actualValues.get(CLIP_PATH + ".track.channelId").getAsString())
                    && "Offline Clip Track".equals(actualValues.get(CLIP_PATH + ".track.name").getAsString())
                    && "Offline Scene 1".equals(actualValues.get(SLOT_PATH + ".name").getAsString())
                    && actualValues.get(SLOT_PATH + ".sceneIndex").getAsInt() == 0
                    && "50%".equals(actualValues.get(CLIP_PATH + ".getAccent.displayedValue").getAsString()),
                "The observed values must stay bound to the synthetic project, track, slot, and accent display");

            List<ExpectedCall> expected = expectedCallsPerSnapshot();
            check(actualProxyCounts(fixture.apiCalls).equals(expectedProxyCounts(expected)),
                "Extension.execute must call exactly the expected public getters and guard methods twice; actual="
                    + actualProxyCounts(fixture.apiCalls));
            check(fixture.apiCalls.stream().noneMatch(call -> Set.of("set", "setImmediately").contains(call.method())),
                "The read operation must not enter any setter");

            JsonObject guardEvidence = receipt.getAsJsonObject("guardCallEvidence");
            check(guardEvidence.get("available").getAsBoolean()
                    && guardEvidence.get("entered").getAsInt() == expected.size() * 2
                    && guardEvidence.get("returned").getAsInt() == expected.size() * 2
                    && guardEvidence.get("effectsTruncated").getAsBoolean(),
                "Guard evidence should report every returned call while exposing its bounded effect list");
            JsonArray effects = guardEvidence.getAsJsonArray("effects");
            check(effects.size() == 16, "The evidence receipt should expose only its bounded first 16 effects");
            for (int i = 0; i < effects.size(); i++) {
                JsonObject effect = effects.get(i).getAsJsonObject();
                Call call = fixture.apiCalls.get(i);
                check(effect.get("returned").getAsBoolean()
                        && effect.get("target").getAsString().equals(call.path())
                        && methodName(effect.get("apiCall").getAsString()).equals(call.method()),
                    "Each instrumented effect must match the corresponding actual public getter call at index " + i);
            }

            check(Boolean.FALSE.equals(receipt.get("audioVerified").getAsBoolean())
                    && Boolean.FALSE.equals(receipt.get("launchPerformed").getAsBoolean())
                    && Boolean.FALSE.equals(receipt.get("clipContentVerifiedUnchanged").getAsBoolean())
                    && Boolean.FALSE.equals(receipt.get("persistentClipIdentityVerified").getAsBoolean())
                    && Boolean.FALSE.equals(receipt.get("arrangerTimelineVerified").getAsBoolean())
                    && !receipt.has("nativeBitwigVerified"),
                "Synthetic API-25 proxy evidence must not claim native, audio, launch, content, timeline, or persistence proof");
        }
    }

    public static void main(String[] args) throws Exception {
        executeReadAndVerifySyntheticScope();
        System.out.println("GetClipPlaybackSettingsApi25ProxyTest: Extension.execute reads the synthetic selection clip "
            + "through the expected public getters and guards twice without setters; no native/audio/launch/content/persistence proof");
    }
}
