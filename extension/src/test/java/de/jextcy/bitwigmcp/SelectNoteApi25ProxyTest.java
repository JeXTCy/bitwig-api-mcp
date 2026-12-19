package de.jextcy.bitwigmcp;

import com.bitwig.extension.callback.*;
import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.lang.reflect.*;
import java.net.Socket;
import java.util.*;

/**
 * Offline API-25 proxy coverage for Extension.execute -> noteSelection.
 * Every controller handle and later getter sample in this fixture is synthetic.
 */
public final class SelectNoteApi25ProxyTest {
    private static final String PROJECT = "Offline Select Note API-25 Proxy";
    private static final String ROOT_ID = "offline-select-note-root";
    private static final String TRACK_ID = "offline-select-note-track";
    private static final String CURSOR = "selection";
    private static final String CLIP_PATH = "launcherSelection";
    private static final String SLOT_PATH = CLIP_PATH + ".slot";
    private static final int CHANNEL = 2;
    private static final int STEP = 5;
    private static final int PITCH = 67;
    private static final boolean CLEAR_CURRENT_SELECTION = true;
    private static final String REQUEST_ID = "offline-select-note-api25-proxy";

    private record Note(int channel, int step, int pitch) {}
    private record SelectCall(Clip receiver, Method method, Object[] arguments) {}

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
        return (T) Proxy.newProxyInstance(
            SelectNoteApi25ProxyTest.class.getClassLoader(), new Class<?>[] {api}, handler);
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
                    callback.valueChanged((Boolean) value);
                else if (observer instanceof IntegerValueChangedCallback callback)
                    callback.valueChanged(((Number) value).intValue());
                else if (observer instanceof DoubleValueChangedCallback callback)
                    callback.valueChanged(((Number) value).doubleValue());
                else if (observer instanceof StringValueChangedCallback callback)
                    callback.valueChanged((String) value);
                else if (observer instanceof EnumValueChangedCallback callback)
                    callback.valueChanged((String) value);
                else throw new AssertionError(
                    "Unexpected synthetic observer at " + path + ": " + observer.getClass());
            }
        }
    }

    private static Object stepState(String name) {
        try {
            return Arrays.stream(Class.forName("com.bitwig.extension.controller.api.NoteStep$State")
                    .getEnumConstants())
                .filter(state -> state.toString().equals(name)).findFirst().orElseThrow();
        } catch (ClassNotFoundException error) {
            throw new AssertionError("API-25 NoteStep.State enum is unavailable", error);
        }
    }

    private static final class Fixture implements AutoCloseable {
        final Extension extension;
        final Graph graph;
        final Map<String, ValueState> states = new LinkedHashMap<>();
        final List<SelectCall> selectCalls = new ArrayList<>();
        final List<Boolean> preDispatchSelectionReads = new ArrayList<>();
        final Clip clip;
        final ClipPlaybackSettings.Bindings binding;
        boolean selected;
        int targetStepReads;
        int selectionGetterReads;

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

            SettableStringValue rootName = unregisteredValue(
                "project.root.name", SettableStringValue.class, "Root");
            Track root = object(Track.class, Map.of(
                "exists", rootExists,
                "channelId", rootId,
                "name", rootName), "synthetic project root Track");
            BooleanValue projectExists = unregisteredValue("project.exists", BooleanValue.class, true);
            Project project = object(Project.class, Map.of("exists", projectExists), "synthetic Project");
            Application application = object(
                Application.class, Map.of("projectName", projectName), "synthetic Application");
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
                CLIP_PATH + ".track.name", SettableStringValue.class, "Offline Selection Track");
            Track track = object(Track.class, Map.of(
                "exists", trackExists,
                "channelId", trackId,
                "name", trackName), "synthetic clip Track");

            BooleanValue slotExists = unregisteredValue(SLOT_PATH + ".exists", BooleanValue.class, true);
            IntegerValue slotSceneIndex = unregisteredValue(SLOT_PATH + ".sceneIndex", IntegerValue.class, 3);
            StringValue slotName = unregisteredValue(SLOT_PATH + ".name", StringValue.class, "Offline Note Clip");
            BooleanValue slotHasContent = unregisteredValue(SLOT_PATH + ".hasContent", BooleanValue.class, true);
            BooleanValue slotPlaying = unregisteredValue(SLOT_PATH + ".isPlaying", BooleanValue.class, false);
            BooleanValue slotPlaybackQueued = unregisteredValue(
                SLOT_PATH + ".isPlaybackQueued", BooleanValue.class, false);
            BooleanValue slotRecording = unregisteredValue(SLOT_PATH + ".isRecording", BooleanValue.class, false);
            BooleanValue slotRecordingQueued = unregisteredValue(
                SLOT_PATH + ".isRecordingQueued", BooleanValue.class, false);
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
            SettableBooleanValue shuffle = unregisteredValue(CLIP_PATH + ".getShuffle", SettableBooleanValue.class, false);
            StringValue accentDisplay = unregisteredValue(
                CLIP_PATH + ".getAccent.displayedValue", StringValue.class, "50%");
            SettableRangedValue accent = unregisteredValue(
                CLIP_PATH + ".getAccent", SettableRangedValue.class, 0.5d, accentDisplay);

            clip = proxy(Clip.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName()))
                    return objectMethod(receiver, method, args, "synthetic selection Clip");
                return switch (method.getName()) {
                    case "exists" -> clipExists;
                    case "getTrack" -> track;
                    case "clipLauncherSlot" -> slot;
                    case "launchQuantization" -> launchQuantization;
                    case "launchMode" -> launchMode;
                    case "useLoopStartAsQuantizationReference" -> quantizeToLoopStart;
                    case "getShuffle" -> shuffle;
                    case "getAccent" -> accent;
                    case "getStep" -> getStep(args);
                    case "selectStepContents" -> selectStepContents(receiver, method, args);
                    default -> throw new AssertionError("Unexpected Clip call: " + method.getName());
                };
            });
            extension.launcherSelection = clip;
            ClipPlaybackSettings.install(graph, CURSOR, clip);
            check(graph.clipPlaybackSettings.containsKey(CURSOR),
                "The synthetic selection Clip and launcher bindings must install");
            binding = ClipPlaybackSettings.require(graph, CURSOR);

            // Deliver baseline observations after all public values have registered observers.
            for (ValueState state : List.copyOf(states.values())) state.publish(state.current);

            // Extension.execute records the current connection in its deferred response only.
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
                    default -> throw new AssertionError(
                        "Unexpected " + api.getSimpleName() + " call for " + path + ": " + method.getName());
                };
            });
        }

        private <T> T object(Class<T> api, Map<String, Object> methods, String label) {
            return proxy(api, (receiver, method, args) -> {
                if (isObjectMethod(method.getName())) return objectMethod(receiver, method, args, label);
                if (!methods.containsKey(method.getName()))
                    throw new AssertionError("Unexpected " + api.getSimpleName() + " call: " + method.getName());
                return methods.get(method.getName());
            });
        }

        private NoteStep getStep(Object[] args) {
            check(args != null && args.length == 3
                    && args[0].equals(CHANNEL) && args[1].equals(STEP) && args[2].equals(PITCH),
                "Only the explicit target NoteOn cell may be read");
            targetStepReads++;
            Note note = new Note(CHANNEL, STEP, PITCH);
            return proxy(NoteStep.class, (receiver, method, values) -> {
                if (isObjectMethod(method.getName()))
                    return objectMethod(receiver, method, values, "synthetic target NoteStep");
                return switch (method.getName()) {
                    case "state" -> stepState("NoteOn");
                    case "channel" -> note.channel();
                    case "x" -> note.step();
                    case "y" -> note.pitch();
                    case "velocity" -> 0.75d;
                    case "releaseVelocity", "velocitySpread", "pan", "timbre", "pressure", "transpose",
                         "chance", "repeatCurve", "repeatVelocityEnd", "repeatVelocityCurve" -> 0.0d;
                    case "duration" -> 0.5d;
                    case "gain" -> 1.0d;
                    case "isMuted", "isChanceEnabled", "isOccurrenceEnabled", "isRecurrenceEnabled",
                         "isRepeatEnabled" -> false;
                    case "occurrence" -> NoteOccurrence.ALWAYS;
                    case "recurrenceLength", "recurrenceMask", "repeatCount" -> 0;
                    case "isIsSelected" -> {
                        selectionGetterReads++;
                        if (selectCalls.isEmpty()) preDispatchSelectionReads.add(selected);
                        yield selected;
                    }
                    default -> throw new AssertionError(
                        "Unexpected NoteStep API call: " + method.getName());
                };
            });
        }

        private Object selectStepContents(Object receiver, Method method, Object[] args) {
            check(method.getReturnType() == void.class,
                "Clip.selectStepContents must remain the API-25 void operation");
            check(Arrays.equals(method.getParameterTypes(),
                    new Class<?>[] {int.class, int.class, int.class, boolean.class}),
                "Clip.selectStepContents must use the exact API-25 signature");
            check(args != null && Arrays.equals(args,
                    new Object[] {CHANNEL, STEP, PITCH, CLEAR_CURRENT_SELECTION}),
                "Clip.selectStepContents received the wrong target or clear-current-selection argument: "
                    + Arrays.toString(args));
            check(selectCalls.isEmpty(), "Clip.selectStepContents must be entered exactly once");
            selectCalls.add(new SelectCall((Clip) receiver, method, args.clone()));
            selected = true;
            return null;
        }

        JsonObject request() {
            JsonObject request = new JsonObject();
            request.addProperty("id", REQUEST_ID);
            request.addProperty("deadline", System.currentTimeMillis() + 30_000L);
            request.addProperty("op", "noteSelection");
            request.addProperty("cursor", CURSOR);
            request.addProperty("context", graph.context(binding.path()));
            request.addProperty("channel", CHANNEL);
            request.addProperty("step", STEP);
            request.addProperty("pitch", PITCH);
            request.addProperty("expectedCurrent", false);
            request.addProperty("clearCurrentSelection", CLEAR_CURRENT_SELECTION);
            request.addProperty("allowUnverifiedSelectionOutsideTarget", true);
            request.addProperty("confirm", true);
            return request;
        }

        @Override public void close() {
            Socket client = extension.network.client;
            extension.network.client = null;
            if (client != null) {
                try { client.close(); }
                catch (Exception error) { throw new AssertionError("Could not close local response marker", error); }
            }
        }
    }

    private static void executeOneSelectionAndVerifyTwoLaterSyntheticSamples() throws Exception {
        try (Fixture fixture = new Fixture()) {
            ClipPlaybackSettings.Sample scopeBefore = ClipPlaybackSettings.snapshot(
                fixture.graph, fixture.binding, new CommandEvidence.Frame(new JsonObject()));
            check(PROJECT.equals(scopeBefore.values().get("application.projectName")),
                "The synthetic precondition must identify the bound project");
            check(Boolean.FALSE.equals(scopeBefore.values().get("transport.isPlaying"))
                    && Boolean.FALSE.equals(scopeBefore.values().get("transport.isArrangerRecordEnabled"))
                    && Boolean.FALSE.equals(scopeBefore.values().get("transport.isArrangerAutomationWriteEnabled"))
                    && Boolean.FALSE.equals(scopeBefore.values().get("transport.isClipLauncherAutomationWriteEnabled")),
                "The synthetic transport must be stopped with recording and automation writes off");
            check(Boolean.FALSE.equals(scopeBefore.values().get(SLOT_PATH + ".isPlaying"))
                    && Boolean.FALSE.equals(scopeBefore.values().get(SLOT_PATH + ".isPlaybackQueued"))
                    && Boolean.FALSE.equals(scopeBefore.values().get(SLOT_PATH + ".isRecording"))
                    && Boolean.FALSE.equals(scopeBefore.values().get(SLOT_PATH + ".isRecordingQueued"))
                    && Boolean.FALSE.equals(scopeBefore.values().get(SLOT_PATH + ".isStopQueued")),
                "The synthetic destination slot must be stopped and unqueued");

            fixture.extension.execute(fixture.request());
            Extension.Pending pending = fixture.extension.pending;
            check(pending != null,
                "Extension.execute must dispatch noteSelection and wait for later public getter samples");
            check(fixture.extension.network.output.isEmpty(),
                "No Extension response may be emitted before the two later samples");
            check(fixture.preDispatchSelectionReads.equals(List.of(false, false)),
                "The preflight must observe the existing target note as unselected twice");
            check(fixture.targetStepReads == 2,
                "Preflight must read only the explicit target cell twice before dispatch");
            check(fixture.selectCalls.size() == 1,
                "Exactly one Clip.selectStepContents call may be entered");

            SelectCall call = fixture.selectCalls.getFirst();
            check(call.receiver() == fixture.clip, "Selection must target the original bound Clip receiver");
            check("selectStepContents".equals(call.method().getName())
                    && Arrays.equals(call.method().getParameterTypes(),
                        new Class<?>[] {int.class, int.class, int.class, boolean.class})
                    && call.method().getReturnType() == void.class,
                "The entered public call must be Clip.selectStepContents(int,int,int,boolean)");
            check(Arrays.equals(call.arguments(),
                    new Object[] {CHANNEL, STEP, PITCH, CLEAR_CURRENT_SELECTION}),
                "The recorded public call must preserve exact target and clear arguments");

            long dispatchTick = fixture.extension.pumpTick;
            fixture.extension.pumpTick = dispatchTick + 1;
            check(!pending.check().getAsBoolean(),
                "One later selected getter sample must not satisfy two-frame readback");
            check(fixture.extension.network.output.isEmpty(),
                "The first later sample must not produce an Extension response");
            fixture.extension.pumpTick = dispatchTick + 2;
            check(pending.check().getAsBoolean(),
                "The second matching later selected getter sample must finish the operation");

            Object raw = pending.response().get();
            fixture.extension.pending = null;
            fixture.extension.respond(pending.id(), raw, pending.evidence());
            String line = fixture.extension.network.output.poll();
            check(line != null && fixture.extension.network.output.isEmpty(),
                "Exactly one local Extension response must be serialized after the second sample");
            JsonObject envelope = JsonParser.parseString(line).getAsJsonObject();
            check(REQUEST_ID.equals(envelope.get("id").getAsString()), "The request ID must be preserved");
            JsonObject receipt = envelope.getAsJsonObject("result");

            check(receipt.get("success").getAsBoolean() && receipt.get("verified").getAsBoolean()
                    && receipt.get("executed").getAsBoolean()
                    && !receipt.get("executionUnknown").getAsBoolean(),
                "The bounded synthetic receipt must report the returned call and target getter verification");
            check("TARGET_STATE_VERIFIED".equals(receipt.get("state").getAsString())
                    && receipt.get("getterPasses").getAsInt() == 2,
                "The receipt must report exactly two later matching getter samples");
            check(receipt.get("channel").getAsInt() == CHANNEL
                    && receipt.get("step").getAsInt() == STEP
                    && receipt.get("pitch").getAsInt() == PITCH
                    && receipt.get("clearCurrentSelection").getAsBoolean() == CLEAR_CURRENT_SELECTION,
                "The Extension receipt must retain the exact requested target and clear argument");

            JsonObject before = receipt.getAsJsonObject("before");
            JsonObject actual = receipt.getAsJsonObject("actual");
            check(!before.get("selected").getAsBoolean() && actual.get("selected").getAsBoolean(),
                "The synthetic public getter must report the target changing from unselected to selected");
            check(before.getAsJsonObject("note").equals(actual.getAsJsonObject("note")),
                "Selection must preserve the target note's public expression values");
            check(fixture.selectionGetterReads == 4 && fixture.targetStepReads == 4,
                "Only the two preflight and two later target-cell getter samples may run");
            check(ClipPlaybackSettings.require(fixture.graph, CURSOR) == fixture.binding
                    && fixture.binding.clip() == fixture.clip
                    && fixture.graph.nodes.get(CLIP_PATH) == fixture.clip,
                "Both later samples must retain the original Clip and selection-scope bindings");

            check("explicit_current_grid_target_selection_and_its_public_expression_getters_only"
                        .equals(receipt.get("verificationScope").getAsString())
                    && Boolean.TRUE.equals(receipt.get("noAutomaticRetry").getAsBoolean())
                    && Boolean.FALSE.equals(receipt.get("rollbackPerformed").getAsBoolean()),
                "The receipt must retain its bounded selection scope without retry or rollback");
            for (String unsupported : List.of("selectionOutsideTargetVerified", "fullEditorSelectionVerified",
                    "fullClipVerified", "persistentClipIdentityVerified", "audioVerified")) {
                check(Boolean.FALSE.equals(receipt.get(unsupported).getAsBoolean()),
                    "The synthetic test must not claim broader selection, persistence, or audio proof: " + unsupported);
            }

            JsonObject apiEvidence = receipt.getAsJsonObject("nativeCallEvidence");
            check(apiEvidence != null && apiEvidence.get("available").getAsBoolean()
                    && apiEvidence.get("entered").getAsInt() == 1
                    && apiEvidence.get("returned").getAsInt() == 1,
                "The Extension response must carry exactly one returned public API call record");
            JsonArray effects = apiEvidence.getAsJsonArray("effects");
            check(effects != null && effects.size() == 1,
                "The public API evidence must contain exactly one selection effect");
            JsonObject effect = effects.get(0).getAsJsonObject();
            check((CLIP_PATH + ".notes").equals(effect.get("target").getAsString())
                    && "Clip.selectStepContents(int,int,int,boolean)".equals(effect.get("apiCall").getAsString())
                    && effect.get("returned").getAsBoolean(),
                "The API receipt must identify the returned selection call on the bound target clip");
        }
    }

    public static void main(String[] args) throws Exception {
        executeOneSelectionAndVerifyTwoLaterSyntheticSamples();
        System.out.println("SelectNoteApi25ProxyTest: Extension.execute dispatches exactly one "
            + "Clip.selectStepContents(2,5,67,true); two later synthetic public getter samples confirm only "
            + "the explicit target note selection; no full editor, persistence, native Bitwig, or audio proof");
    }
}
