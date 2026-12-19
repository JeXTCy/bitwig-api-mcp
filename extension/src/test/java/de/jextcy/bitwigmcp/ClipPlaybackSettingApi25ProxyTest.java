package de.jextcy.bitwigmcp;

import com.bitwig.extension.callback.*;
import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.lang.reflect.*;
import java.net.Socket;
import java.util.*;

/**
 * Offline API-25 proxy coverage for Extension.execute -> one shuffle setter.
 * All controller handles and later observations in this fixture are synthetic.
 */
public final class ClipPlaybackSettingApi25ProxyTest {
    private static final String PROJECT = "Offline Clip Playback Setting API-25 Proxy";
    private static final String ROOT_ID = "offline-clip-settings-root";
    private static final String TRACK_ID = "offline-clip-settings-track";
    private static final String CURSOR = "selection";
    private static final String CLIP_PATH = "launcherSelection";
    private static final String SLOT_PATH = CLIP_PATH + ".slot";
    private static final String SHUFFLE_PATH = CLIP_PATH + ".getShuffle";
    private static final String REQUEST_ID = "offline-set-clip-shuffle-api25-proxy";
    private static final double INITIAL_ACCENT = 0.5d;

    private record SetterCall(String path, Method method, Object[] arguments) {}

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
            ClipPlaybackSettingApi25ProxyTest.class.getClassLoader(), new Class<?>[] {api}, handler);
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
        final List<SetterCall> setterCalls = new ArrayList<>();
        final ClipPlaybackSettings.Bindings binding;
        final SettableBooleanValue shuffle;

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
            Track root = object(Track.class, Map.of(
                "exists", rootExists,
                "channelId", rootId,
                "name", rootName), "synthetic project root Track");
            BooleanValue projectExists = unregisteredValue("project.exists", BooleanValue.class, true);
            Project project = object(Project.class, Map.of("exists", projectExists), "synthetic Project");
            Application application = object(Application.class, Map.of("projectName", projectName), "synthetic Application");
            Transport transport = object(Transport.class, Map.of(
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
            Track track = object(Track.class, Map.of(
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
            ClipLauncherSlot slot = object(ClipLauncherSlot.class, Map.of(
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
            shuffle = unregisteredValue(SHUFFLE_PATH, SettableBooleanValue.class, false);
            StringValue accentDisplay = unregisteredValue(
                CLIP_PATH + ".getAccent.displayedValue", StringValue.class, "50%");
            SettableRangedValue accent = unregisteredValue(
                CLIP_PATH + ".getAccent", SettableRangedValue.class, INITIAL_ACCENT, accentDisplay);
            Clip clip = object(Clip.class, Map.of(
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

            // Deliver baseline observations after every path has its registered observers.
            for (ValueState state : List.copyOf(states.values())) state.publish(state.current);

            // Extension.respond only needs a non-null local queue marker; no listener is started.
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
            T handle = proxy(api, (receiver, method, args) -> {
                if (isObjectMethod(method.getName()))
                    return objectMethod(receiver, method, args, "synthetic " + api.getSimpleName() + " " + path);
                return switch (method.getName()) {
                    case "markInterested" -> null;
                    case "addValueObserver" -> {
                        state.observers.add(args[0]);
                        yield null;
                    }
                    case "get", "getRaw" -> state.current;
                    case "displayedValue" -> {
                        check(displayedValue != null, "Only the accent range has a display value");
                        yield displayedValue;
                    }
                    case "set" -> {
                        check(path.equals(SHUFFLE_PATH),
                            "Only the requested Clip shuffle handle may receive a public setter: " + path);
                        check(args != null && args.length == 1 && args[0] instanceof Boolean,
                            "Shuffle must receive one boolean value");
                        setterCalls.add(new SetterCall(path, method, args.clone()));
                        state.publish(args[0]);
                        yield null;
                    }
                    default -> throw new AssertionError(
                        "Unexpected " + api.getSimpleName() + " call for " + path + ": " + method.getName());
                };
            });
            return handle;
        }

        private <T> T object(Class<T> api, Map<String,Object> methods, String label) {
            return proxy(api, (receiver, method, args) -> {
                if (isObjectMethod(method.getName())) return objectMethod(receiver, method, args, label);
                if (!methods.containsKey(method.getName()))
                    throw new AssertionError("Unexpected " + api.getSimpleName() + " call: " + method.getName());
                return methods.get(method.getName());
            });
        }

        JsonObject setRequest(ClipPlaybackSettings.Sample before) {
            JsonObject request = new JsonObject();
            request.addProperty("id", REQUEST_ID);
            request.addProperty("deadline", System.currentTimeMillis() + 30_000L);
            request.addProperty("op", "clipPlaybackSettings");
            request.addProperty("action", "set");
            request.addProperty("cursor", CURSOR);
            request.addProperty("context", before.context());
            request.addProperty("property", "shuffle");
            request.addProperty("value", true);
            request.addProperty("expectedCurrent", false);
            request.addProperty("confirm", true);
            request.addProperty("allowUnverifiedAudibleImpact", true);
            request.addProperty("dryRun", false);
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

    private static void executeOneShuffleSetterAndVerifyLaterSyntheticReads() throws Exception {
        try (Fixture fixture = new Fixture()) {
            ClipPlaybackSettings.Sample before = ClipPlaybackSettings.snapshot(
                fixture.graph, fixture.binding, new CommandEvidence.Frame(new JsonObject()));
            check(Boolean.FALSE.equals(before.settings().get("shuffle")),
                "The synthetic precondition must have shuffle disabled");
            check(Boolean.FALSE.equals(before.values().get("transport.isPlaying"))
                    && Boolean.FALSE.equals(before.values().get("transport.isArrangerRecordEnabled"))
                    && Boolean.FALSE.equals(before.values().get("transport.isArrangerAutomationWriteEnabled"))
                    && Boolean.FALSE.equals(before.values().get("transport.isClipLauncherAutomationWriteEnabled")),
                "The synthetic transport must be stopped with recording and automation writes off");
            check(Boolean.FALSE.equals(before.values().get(SLOT_PATH + ".isPlaying"))
                    && Boolean.FALSE.equals(before.values().get(SLOT_PATH + ".isPlaybackQueued"))
                    && Boolean.FALSE.equals(before.values().get(SLOT_PATH + ".isRecording"))
                    && Boolean.FALSE.equals(before.values().get(SLOT_PATH + ".isRecordingQueued"))
                    && Boolean.FALSE.equals(before.values().get(SLOT_PATH + ".isStopQueued")),
                "The synthetic destination slot must not be playing, recording, or queued");

            JsonObject request = fixture.setRequest(before);
            fixture.extension.execute(request);
            Extension.Pending pending = fixture.extension.pending;
            check(pending != null,
                "Extension.execute must dispatch one public shuffle setter and wait for later readback");
            check(fixture.extension.network.output.isEmpty(),
                "No response may be emitted before two later synthetic getter ticks");

            check(fixture.setterCalls.size() == 1,
                "Exactly one public setter may be entered: " + fixture.setterCalls);
            SetterCall call = fixture.setterCalls.getFirst();
            check(SHUFFLE_PATH.equals(call.path()), "The setter target must be Clip.getShuffle()");
            check(call.method().getName().equals("set")
                    && call.method().getParameterTypes().length == 1
                    && call.method().getParameterTypes()[0] == boolean.class
                    && call.method().getDeclaringClass() == SettableBooleanValue.class,
                "The only public API call must be SettableBooleanValue.set(boolean)");
            check(call.arguments().length == 1 && Boolean.TRUE.equals(call.arguments()[0]),
                "The public shuffle setter must receive only true");

            long dispatchTick = fixture.extension.pumpTick;
            fixture.extension.pumpTick = dispatchTick + 1;
            check(!pending.check().getAsBoolean(),
                "One later synthetic getter tick must not satisfy the two-frame readback");
            check(fixture.extension.network.output.isEmpty(),
                "The first later getter tick must not produce an Extension response");
            fixture.extension.pumpTick = dispatchTick + 2;
            check(pending.check().getAsBoolean(),
                "The second later synthetic getter tick should complete the setter receipt");

            Object raw = pending.response().get();
            fixture.extension.pending = null;
            fixture.extension.respond(pending.id(), raw, pending.evidence());
            String line = fixture.extension.network.output.poll();
            check(line != null && fixture.extension.network.output.isEmpty(),
                "Exactly one local Extension response must be serialized after the second tick");
            JsonObject envelope = JsonParser.parseString(line).getAsJsonObject();
            check(REQUEST_ID.equals(envelope.get("id").getAsString()), "The request ID must be preserved");
            JsonObject receipt = envelope.getAsJsonObject("result");

            check(receipt.get("success").getAsBoolean() && receipt.get("verified").getAsBoolean()
                    && receipt.get("executed").getAsBoolean() && !receipt.get("executionUnknown").getAsBoolean(),
                "The bounded two-frame synthetic receipt must report a returned and verified API call");
            check("TARGET_STATE_VERIFIED".equals(receipt.get("state").getAsString()),
                "The synthetic receipt must report its bounded target value state");
            check(receipt.get("getterPasses").getAsInt() == 2,
                "The receipt must count exactly two later synthetic getter passes");
            check(Boolean.FALSE.equals(receipt.get("clipSettingsWritesUncertain").getAsBoolean())
                    && Boolean.TRUE.equals(receipt.get("noAutomaticRetry").getAsBoolean())
                    && Boolean.FALSE.equals(receipt.get("rollbackPerformed").getAsBoolean()),
                "The receipt must preserve the bounded no-retry/no-rollback write scope");

            JsonObject beforeData = receipt.getAsJsonObject("before");
            JsonObject actualData = receipt.getAsJsonObject("actual");
            JsonObject beforeSettings = beforeData.getAsJsonObject("settings");
            JsonObject actualSettings = actualData.getAsJsonObject("settings");
            check(Boolean.FALSE.equals(beforeSettings.get("shuffle").getAsBoolean())
                    && Boolean.TRUE.equals(actualSettings.get("shuffle").getAsBoolean()),
                "The synthetic getter readback must reflect only the requested shuffle change");
            for (String sibling : List.of("launchQuantization", "launchMode", "quantizeToLoopStart", "accentNormalized"))
                check(beforeSettings.get(sibling).equals(actualSettings.get(sibling)),
                    "Unrequested playback setting changed: " + sibling);

            JsonObject beforeValues = beforeData.getAsJsonObject("values");
            JsonObject actualValues = actualData.getAsJsonObject("values");
            for (var entry : beforeValues.entrySet()) {
                if (entry.getKey().equals(SHUFFLE_PATH)) continue;
                check(entry.getValue().equals(actualValues.get(entry.getKey())),
                    "A non-target transport/project/track/slot/clip value changed: " + entry.getKey());
            }
            check(PROJECT.equals(actualValues.get("application.projectName").getAsString())
                    && ROOT_ID.equals(actualValues.get(ProjectIdentity.ROOT + ".channelId").getAsString())
                    && TRACK_ID.equals(actualValues.get(CLIP_PATH + ".track.channelId").getAsString())
                    && "Offline Scene 1".equals(actualValues.get(SLOT_PATH + ".name").getAsString())
                    && actualValues.get(SLOT_PATH + ".sceneIndex").getAsInt() == 0,
                "The synthetic project, root, track, and launcher slot scope must remain stable");

            JsonObject beforeRevisions = beforeData.getAsJsonObject("observedRevisions");
            JsonObject actualRevisions = actualData.getAsJsonObject("observedRevisions");
            for (var entry : beforeRevisions.entrySet()) {
                if (entry.getKey().equals(SHUFFLE_PATH)) continue;
                check(entry.getValue().equals(actualRevisions.get(entry.getKey())),
                    "An unrelated public value revision changed: " + entry.getKey());
            }
            check(actualRevisions.get(SHUFFLE_PATH).getAsLong() > beforeRevisions.get(SHUFFLE_PATH).getAsLong(),
                "The requested shuffle callback must advance its observed revision");

            Map<String,Object> references = fixture.binding.refs();
            for (String path : List.of("project", ProjectIdentity.ROOT, "application", "transport",
                    CLIP_PATH, CLIP_PATH + ".track", SLOT_PATH, SHUFFLE_PATH)) {
                check(references.containsKey(path) && fixture.graph.nodes.get(path) == references.get(path),
                    "The public project/clip/track/slot binding must remain on its original receiver: " + path);
            }
            JsonObject apiEvidence = receipt.getAsJsonObject("nativeCallEvidence");
            check(apiEvidence != null && apiEvidence.get("available").getAsBoolean()
                    && apiEvidence.get("entered").getAsInt() == 1
                    && apiEvidence.get("returned").getAsInt() == 1,
                "The Extension response must carry exactly one returned public API call record");
            JsonArray effects = apiEvidence.getAsJsonArray("effects");
            check(effects != null && effects.size() == 1,
                "The public API evidence must contain exactly one setter effect");
            JsonObject effect = effects.get(0).getAsJsonObject();
            check(SHUFFLE_PATH.equals(effect.get("target").getAsString())
                    && "SettableBooleanValue.set(boolean)".equals(effect.get("apiCall").getAsString())
                    && effect.get("returned").getAsBoolean(),
                "The recorded setter effect must name one returned SettableBooleanValue.set(boolean)");

            check(!receipt.has("nativeBitwigVerified")
                    && Boolean.FALSE.equals(receipt.get("audioVerified").getAsBoolean())
                    && Boolean.FALSE.equals(receipt.get("launchPerformed").getAsBoolean())
                    && Boolean.FALSE.equals(receipt.get("clipContentVerifiedUnchanged").getAsBoolean())
                    && Boolean.FALSE.equals(receipt.get("persistentClipIdentityVerified").getAsBoolean())
                    && Boolean.FALSE.equals(receipt.get("arrangerTimelineVerified").getAsBoolean()),
                "The synthetic proxy receipt must not claim native, audio, launch, clip-content, timeline, or persistence proof");
        }
    }

    public static void main(String[] args) throws Exception {
        executeOneShuffleSetterAndVerifyLaterSyntheticReads();
        System.out.println("ClipPlaybackSettingApi25ProxyTest: Extension.execute dispatches one public "
            + "SettableBooleanValue.set(boolean) for shuffle; two later synthetic getter ticks preserve "
            + "other settings and project/track/slot bindings; no native/audio/launch/content/persistence proof");
    }
}
