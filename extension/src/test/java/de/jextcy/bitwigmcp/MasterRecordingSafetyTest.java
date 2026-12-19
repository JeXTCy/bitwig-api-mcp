package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.bitwig.extension.callback.BooleanValueChangedCallback;
import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import java.net.Socket;
import java.lang.reflect.InvocationHandler;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.util.LinkedHashMap;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;

/** Offline API-25 regression: master recording requires explicit file-unverified acknowledgement. */
public final class MasterRecordingSafetyTest {
    private static final String BUILD_ID = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
    private static final String EXTENSION_INSTANCE = "11111111-1111-4111-8111-111111111111";
    private static final String ACK_ERROR = "MASTER_RECORDING_ACK_REQUIRED";

    private static void check(boolean condition, String message) {
        if (!condition) throw new AssertionError(message);
    }

    @SuppressWarnings("unchecked")
    private static <T> T proxy(Class<T> api, InvocationHandler handler) {
        return (T) Proxy.newProxyInstance(
            MasterRecordingSafetyTest.class.getClassLoader(), new Class<?>[] {api}, handler);
    }

    private static boolean isObjectMethod(String name) {
        return Set.of("toString", "hashCode", "equals").contains(name);
    }

    private static Object objectMethod(Object target, Method method, Object[] args, String label) {
        return switch (method.getName()) {
            case "toString" -> label;
            case "hashCode" -> System.identityHashCode(target);
            case "equals" -> target == (args == null ? null : args[0]);
            default -> throw new AssertionError("Unexpected object method: " + method.getName());
        };
    }

    private static <T> T observedValue(Class<T> api, Object current, String path) {
        return proxy(api, (p, m, a) -> {
            if (isObjectMethod(m.getName())) return objectMethod(p, m, a, "synthetic " + api.getSimpleName());
            return switch (m.getName()) {
                case "get" -> current;
                default -> throw new AssertionError("Unexpected " + api.getSimpleName() + " call for " + path + ": " + m.getName());
            };
        });
    }

    private static <T> void bind(Graph graph, String path, T value) {
        graph.nodes.put(path, value);
        graph.revisions.put(path, 1L);
    }

    private static MasterRecording.Binding validBinding(Graph graph, AtomicInteger starts, AtomicInteger stops) {
        StringValue projectName = observedValue(StringValue.class, "Offline Project", "application.projectName");
        BooleanValue projectExists = observedValue(BooleanValue.class, true, "project.exists");
        StringValue rootChannelId = observedValue(StringValue.class, "synthetic-root", ProjectIdentity.ROOT + ".channelId");
        BooleanValue rootExists = observedValue(BooleanValue.class, true, ProjectIdentity.ROOT + ".exists");
        BooleanValue transportExists = observedValue(BooleanValue.class, true, "transport.exists");
        SettableBooleanValue isPlaying = observedValue(SettableBooleanValue.class, false, "transport.isPlaying");
        SettableBooleanValue arrangerRecord = observedValue(SettableBooleanValue.class, false, "transport.isArrangerRecordEnabled");
        SettableBooleanValue arrangerAutomationWrite = observedValue(SettableBooleanValue.class, false, "transport.isArrangerAutomationWriteEnabled");
        SettableBooleanValue clipLauncherAutomationWrite = observedValue(SettableBooleanValue.class, false, "transport.isClipLauncherAutomationWriteEnabled");

        bind(graph, "application.projectName", projectName);
        bind(graph, "project.exists", projectExists);
        bind(graph, ProjectIdentity.ROOT + ".channelId", rootChannelId);
        bind(graph, ProjectIdentity.ROOT + ".exists", rootExists);
        bind(graph, "transport.exists", transportExists);
        bind(graph, "transport.isPlaying", isPlaying);
        bind(graph, "transport.isArrangerRecordEnabled", arrangerRecord);
        bind(graph, "transport.isArrangerAutomationWriteEnabled", arrangerAutomationWrite);
        bind(graph, "transport.isClipLauncherAutomationWriteEnabled", clipLauncherAutomationWrite);

        Application application = proxy(Application.class, (p, m, a) -> {
            if (isObjectMethod(m.getName())) return objectMethod(p, m, a, "synthetic Application");
            return switch (m.getName()) {
                case "projectName" -> projectName;
                default -> throw new AssertionError("Unexpected Application call: " + m.getName());
            };
        });
        Project project = proxy(Project.class, (p, m, a) -> {
            if (isObjectMethod(m.getName())) return objectMethod(p, m, a, "synthetic Project");
            return switch (m.getName()) {
                case "exists" -> projectExists;
                default -> throw new AssertionError("Unexpected Project call: " + m.getName());
            };
        });
        Track root = proxy(Track.class, (p, m, a) -> {
            if (isObjectMethod(m.getName())) return objectMethod(p, m, a, "synthetic root Track");
            return switch (m.getName()) {
                case "channelId" -> rootChannelId;
                case "exists" -> rootExists;
                default -> throw new AssertionError("Unexpected root Track call: " + m.getName());
            };
        });
        Transport transport = proxy(Transport.class, (p, m, a) -> {
            if (isObjectMethod(m.getName())) return objectMethod(p, m, a, "synthetic Transport");
            return switch (m.getName()) {
                case "exists" -> transportExists;
                case "isPlaying" -> isPlaying;
                case "isArrangerRecordEnabled" -> arrangerRecord;
                case "isArrangerAutomationWriteEnabled" -> arrangerAutomationWrite;
                case "isClipLauncherAutomationWriteEnabled" -> clipLauncherAutomationWrite;
                default -> throw new AssertionError("Unexpected Transport call: " + m.getName());
            };
        });
        BooleanValue active = observedValue(BooleanValue.class, false, MasterRecording.ACTIVE);
        IntegerValue duration = observedValue(IntegerValue.class, 0, MasterRecording.DURATION);
        MasterRecorder recorder = proxy(MasterRecorder.class, (p, m, a) -> {
            if (isObjectMethod(m.getName())) return objectMethod(p, m, a, "synthetic MasterRecorder");
            return switch (m.getName()) {
                case "start" -> { starts.incrementAndGet(); yield null; }
                case "stop" -> { stops.incrementAndGet(); yield null; }
                case "isActive" -> active;
                case "duration" -> duration;
                default -> throw new AssertionError("Unexpected MasterRecorder call: " + m.getName());
            };
        });

        graph.nodes.put("application", application);
        graph.nodes.put("project", project);
        graph.nodes.put(ProjectIdentity.ROOT, root);
        graph.nodes.put("transport", transport);
        graph.nodes.put(MasterRecording.ROOT, recorder);
        bind(graph, MasterRecording.ACTIVE, active);
        bind(graph, MasterRecording.DURATION, duration);

        MasterRecording.Observation<Boolean> activeObservation = new MasterRecording.Observation<>();
        activeObservation.accept(false);
        MasterRecording.Observation<Integer> durationObservation = new MasterRecording.Observation<>();
        durationObservation.accept(0);
        Map<String, Object> refs = new LinkedHashMap<>();
        for (String path : MasterRecording.PATHS) refs.put(path, graph.nodes.get(path));
        graph.masterRecordingInitAttempted = true;
        return new MasterRecording.Binding(
            recorder, active, duration, application, project, root, transport,
            Map.copyOf(refs), activeObservation, durationObservation);
    }

    private static final class PendingHarness {
        final Extension extension;

        PendingHarness(Extension extension) { this.extension = extension; }

        JsonObject complete(String expectedId) throws Exception {
            Extension.Pending pending = extension.pending;
            check(pending != null, "Extension.execute must leave the operation pending until later samples");
            long dispatchTick = extension.pumpTick;
            extension.pumpTick = dispatchTick + 1;
            check(!pending.check().getAsBoolean(),
                "The first later synthetic controller tick must not complete the two-frame readback");
            check(extension.network.output.isEmpty(), "No response may be emitted after only one later sample");
            extension.pumpTick = dispatchTick + 2;
            check(pending.check().getAsBoolean(),
                "The second distinct later synthetic controller tick should complete the readback");

            Object raw = pending.response().get();
            extension.pending = null;
            extension.respond(pending.id(), raw, pending.evidence());
            String line = extension.network.output.poll();
            check(line != null && extension.network.output.isEmpty(), "Exactly one serialized MCP response is expected");
            JsonObject envelope = JsonParser.parseString(line).getAsJsonObject();
            check(expectedId.equals(envelope.get("id").getAsString()), "The response must preserve the MCP request ID");
            check(envelope.has("result") && envelope.get("result").isJsonObject(), "The response must contain a result object");
            return envelope.getAsJsonObject("result");
        }
    }

    private static JsonObject executeStateRead(Extension extension, PendingHarness pending, String id) throws Exception {
        JsonObject request = new JsonObject();
        request.addProperty("id", id);
        request.addProperty("deadline", System.currentTimeMillis() + 30_000L);
        request.addProperty("op", "masterRecording");
        request.addProperty("action", "state");
        extension.execute(request);
        return pending.complete(id);
    }

    private static JsonObject setRequest(Extension extension, JsonObject priorState, String id, boolean value) {
        JsonObject actual = priorState.getAsJsonObject("actual");
        JsonObject request = new JsonObject();
        request.addProperty("id", id);
        request.addProperty("deadline", System.currentTimeMillis() + 30_000L);
        request.addProperty("op", "masterRecording");
        request.addProperty("action", "set");
        request.addProperty("confirm", true);
        request.addProperty("acknowledgeProjectMasterRecordingAndUnverifiedFile", true);
        request.addProperty("dryRun", false);
        request.addProperty("context", actual.get("context").getAsString());
        request.addProperty("value", value);
        request.addProperty("expectedCurrent", actual.get("active").getAsBoolean());
        JsonObject scope = new JsonObject();
        scope.addProperty("project", actual.get("project").getAsString());
        scope.addProperty("projectRootId", actual.get("projectRootId").getAsString());
        scope.addProperty("buildId", actual.get("buildId").getAsString());
        scope.addProperty("extensionInstanceId", actual.get("extensionInstanceId").getAsString());
        request.add("expectedScope", scope);
        check(actual.get("buildId").getAsString().equals(extension.buildId),
            "The set request must be bound to the Extension build returned by the fresh state read");
        check(actual.get("extensionInstanceId").getAsString().equals(extension.extensionInstanceId),
            "The set request must be bound to the Extension instance returned by the fresh state read");
        return request;
    }

    private static void assertSetReceipt(JsonObject result, String apiMethod, boolean before, boolean requested) {
        check(result.get("success").getAsBoolean() && result.get("verified").getAsBoolean(),
            "The positive set receipt must verify the public Active value: " + result);
        check(result.get("executed").getAsBoolean() && !result.get("executionUnknown").getAsBoolean()
                && !result.get("guardExecutionUnknown").getAsBoolean(),
            "The set receipt must distinguish known execution from unknown execution: " + result);
        check("set".equals(result.get("action").getAsString())
                && "TARGET_STATE_VERIFIED".equals(result.get("state").getAsString())
                && result.get("requested").getAsBoolean() == requested
                && !result.get("noOp").getAsBoolean(),
            "The set receipt must report the requested state transition: " + result);

        JsonObject prior = result.getAsJsonObject("before");
        JsonObject actual = result.getAsJsonObject("actual");
        JsonArray samples = result.getAsJsonArray("samples");
        check(prior.get("active").getAsBoolean() == before
                && actual.get("active").getAsBoolean() == requested
                && actual.get("activeRevision").getAsLong() > prior.get("activeRevision").getAsLong()
                && actual.get("activeCallbackEpoch").getAsLong() > prior.get("activeCallbackEpoch").getAsLong(),
            "The receipt must show the callback-backed Active value and a fresh revision/epoch");
        check(result.get("getterPasses").getAsInt() == 2 && samples.size() == 2
                && samples.get(0).getAsJsonObject().get("active").getAsBoolean() == requested
                && samples.get(1).getAsJsonObject().get("active").getAsBoolean() == requested,
            "Two distinct later synthetic getter frames must confirm the requested Active value");
        for (String path : List.of("transport.isPlaying", "transport.isArrangerRecordEnabled",
                "transport.isArrangerAutomationWriteEnabled", "transport.isClipLauncherAutomationWriteEnabled")) {
            check(Boolean.FALSE.equals(actual.getAsJsonObject("transportState").get(path).getAsBoolean()),
                "The stop/no-record/no-automation transport guards must remain false: " + path);
        }
        check(!result.get("writesUncertainUntilReload").getAsBoolean(),
            "A verified two-frame target readback must release the synthetic uncertain-write quarantine");
        check(!result.get("recordingFileVerified").getAsBoolean()
                && !result.get("audioVerified").getAsBoolean()
                && !result.get("persistenceVerified").getAsBoolean(),
            "The API-25 proxy receipt must not claim file, audio, or persistence outcomes");

        JsonObject evidence = result.getAsJsonObject("nativeCallEvidence");
        check(evidence.get("available").getAsBoolean()
                && evidence.get("entered").getAsInt() == 1
                && evidence.get("returned").getAsInt() == 1,
            "The Extension.execute receipt must report exactly one entered and returned Recorder call");
        JsonArray effects = evidence.getAsJsonArray("effects");
        check(effects.size() == 1, "The Recorder receipt must contain exactly one bounded API effect");
        JsonObject effect = effects.get(0).getAsJsonObject();
        check(MasterRecording.ROOT.equals(effect.get("target").getAsString())
                && (requested ? "MasterRecorder.start()" : "MasterRecorder.stop()").equals(effect.get("apiCall").getAsString())
                && effect.get("returned").getAsBoolean(),
            "The API effect must match the requested one-shot start/stop dispatch: " + effect);
    }

    private static void executePositiveSetThroughExtension() throws Exception {
        ControllerHost host = proxy(ControllerHost.class, (p, m, a) -> {
            if (isObjectMethod(m.getName())) return objectMethod(p, m, a, "synthetic ControllerHost");
            if (m.getName().equals("scheduleTask")) return null;
            throw new AssertionError("Unexpected ControllerHost call in positive master-recording test: " + m.getName());
        });
        Extension extension = new Extension(new Definition(), host);
        extension.buildId = BUILD_ID;
        Graph graph = extension.graph;
        AtomicInteger starts = new AtomicInteger();
        AtomicInteger stops = new AtomicInteger();
        MasterRecording.Binding base = validBinding(graph, starts, stops);

        AtomicBoolean currentActive = new AtomicBoolean(false);
        List<BooleanValueChangedCallback> activeCallbacks = new ArrayList<>();
        BooleanValue active = proxy(BooleanValue.class, (p, m, a) -> {
            if (isObjectMethod(m.getName())) return objectMethod(p, m, a, "synthetic mutable master-recorder Active");
            return switch (m.getName()) {
                case "get" -> currentActive.get();
                case "markInterested" -> null;
                case "addValueObserver" -> { activeCallbacks.add((BooleanValueChangedCallback) a[0]); yield null; }
                default -> throw new AssertionError("Unexpected BooleanValue call in positive master-recording test: " + m.getName());
            };
        });
        MasterRecording.Observation<Boolean> activeObservation = new MasterRecording.Observation<>();
        activeObservation.accept(false);
        active.addValueObserver((BooleanValueChangedCallback) activeObservation::accept);
        active.addValueObserver((BooleanValueChangedCallback) value -> graph.bump(MasterRecording.ACTIVE));

        MasterRecorder recorder = proxy(MasterRecorder.class, (p, m, a) -> {
            if (isObjectMethod(m.getName())) return objectMethod(p, m, a, "synthetic MasterRecorder");
            return switch (m.getName()) {
                case "start" -> { starts.incrementAndGet(); yield null; }
                case "stop" -> { stops.incrementAndGet(); yield null; }
                case "isActive" -> active;
                case "duration" -> base.duration();
                default -> throw new AssertionError("Unexpected MasterRecorder call in positive test: " + m.getName());
            };
        });
        graph.nodes.put(MasterRecording.ROOT, recorder);
        graph.revisions.put(MasterRecording.ROOT, 1L);
        graph.nodes.put(MasterRecording.ACTIVE, active);
        graph.revisions.put(MasterRecording.ACTIVE, 1L);
        graph.masterRecordingBinding = new MasterRecording.Binding(
            recorder, active, base.duration(), base.application(), base.project(), base.root(), base.transport(),
            base.refs(), activeObservation, base.durationObservation());
        extension.application = base.application();
        extension.transport = base.transport();

        try (Socket responseQueueMarker = new Socket()) {
            extension.network.client = responseQueueMarker;
            PendingHarness pending = new PendingHarness(extension);

            JsonObject initial = executeStateRead(extension, pending, "offline-master-recording-before-start");
            check(initial.get("success").getAsBoolean() && initial.get("verified").getAsBoolean()
                    && Boolean.FALSE.equals(initial.getAsJsonObject("actual").get("active").getAsBoolean()),
                "A fresh Extension.execute state read must bind the initial inactive value");
            JsonObject startRequest = setRequest(extension, initial, "offline-master-recording-start", true);
            extension.execute(startRequest);
            check(extension.pending != null && extension.network.output.isEmpty(),
                "The positive start must await later observer/getter frames before responding");
            check(starts.get() == 1 && stops.get() == 0,
                "A request for Active=true must dispatch exactly one start and no stop");
            check(graph.masterRecordingWritesUncertain,
                "The synthetic write must remain quarantined until later target readback succeeds");
            check(extension.pending.evidence().entered == 1 && extension.pending.evidence().returned == 1,
                "The start API call must have one known entry and return before target-state verification");
            currentActive.set(true);
            for (BooleanValueChangedCallback callback : List.copyOf(activeCallbacks)) callback.valueChanged(true);
            JsonObject started = pending.complete("offline-master-recording-start");
            assertSetReceipt(started, "MasterRecorder.start()", false, true);
            check(starts.get() == 1 && stops.get() == 0, "The start must not be retried or paired with a stop");

            JsonObject beforeStop = executeStateRead(extension, pending, "offline-master-recording-before-stop");
            check(beforeStop.get("success").getAsBoolean() && beforeStop.get("verified").getAsBoolean()
                    && Boolean.TRUE.equals(beforeStop.getAsJsonObject("actual").get("active").getAsBoolean()),
                "A separate fresh state read must observe the active value before stop");
            JsonObject stopRequest = setRequest(extension, beforeStop, "offline-master-recording-stop", false);
            extension.execute(stopRequest);
            check(extension.pending != null && extension.network.output.isEmpty(),
                "The positive stop must await later observer/getter frames before responding");
            check(starts.get() == 1 && stops.get() == 1,
                "A request for Active=false must dispatch exactly one stop and no additional start");
            check(graph.masterRecordingWritesUncertain,
                "The stop must remain quarantined until its later target readback succeeds");
            check(extension.pending.evidence().entered == 1 && extension.pending.evidence().returned == 1,
                "The stop API call must have one known entry and return before target-state verification");
            currentActive.set(false);
            for (BooleanValueChangedCallback callback : List.copyOf(activeCallbacks)) callback.valueChanged(false);
            JsonObject stopped = pending.complete("offline-master-recording-stop");
            assertSetReceipt(stopped, "MasterRecorder.stop()", true, false);
            check(starts.get() == 1 && stops.get() == 1,
                "The stop must not be retried or paired with another Recorder call");
            System.out.println("MasterRecordingSafetyTest PASS: positive Extension.execute start/stop each dispatch once, use explicit ACK/scope/transport guards, and verify two later synthetic callback-backed getter ticks; file/audio/persistence remain unverified");
        }
    }

    private static void executeStateReadThroughExtension() throws Exception {
        ControllerHost host = proxy(ControllerHost.class, (p, m, a) -> {
            if (isObjectMethod(m.getName())) return objectMethod(p, m, a, "synthetic ControllerHost");
            if (m.getName().equals("scheduleTask")) return null;
            throw new AssertionError("Unexpected ControllerHost call: " + m.getName());
        });
        Extension extension = new Extension(new Definition(), host);
        extension.buildId = BUILD_ID;
        Graph graph = extension.graph;
        AtomicInteger starts = new AtomicInteger();
        AtomicInteger stops = new AtomicInteger();
        graph.masterRecordingBinding = validBinding(graph, starts, stops);
        Application application = (Application)graph.nodes.get("application");
        Transport transport = (Transport)graph.nodes.get("transport");
        extension.application = application;
        extension.transport = transport;

        try (Socket responseQueueMarker = new Socket()) {
            extension.network.client = responseQueueMarker;
            JsonObject request = new JsonObject();
            request.addProperty("id", "offline-master-recording-state-api25");
            request.addProperty("deadline", System.currentTimeMillis() + 30_000L);
            request.addProperty("op", "masterRecording");
            request.addProperty("action", "state");

            extension.execute(request);
            Extension.Pending pending = extension.pending;
            if (pending == null) {
                String synchronousReceipt = extension.network.output.poll();
                throw new AssertionError(
                    "Extension.execute must defer the public master-recording state read; "
                    + "synchronous receipt=" + synchronousReceipt);
            }
            check(extension.network.output.isEmpty(),
                "The state receipt must wait for two later stable getter samples");

            long dispatchTick = extension.pumpTick;
            extension.pumpTick = dispatchTick + 1;
            check(!pending.check().getAsBoolean(),
                "One later synthetic controller tick must not complete the state read");
            extension.pumpTick = dispatchTick + 2;
            check(pending.check().getAsBoolean(),
                "Two distinct later synthetic controller ticks should complete the state read");

            Object raw = pending.response().get();
            extension.pending = null;
            extension.respond(pending.id(), raw, pending.evidence());
            String line = extension.network.output.poll();
            check(line != null && extension.network.output.isEmpty(),
                "Exactly one MCP response should be queued after the later state samples");
            JsonObject envelope = JsonParser.parseString(line).getAsJsonObject();
            check("offline-master-recording-state-api25".equals(envelope.get("id").getAsString()),
                "The state receipt must preserve the MCP request ID");
            JsonObject result = envelope.getAsJsonObject("result");
            check(result.get("success").getAsBoolean() && result.get("verified").getAsBoolean()
                    && Boolean.FALSE.equals(result.get("executed").getAsBoolean())
                    && Boolean.FALSE.equals(result.get("executionUnknown").getAsBoolean())
                    && Boolean.FALSE.equals(result.get("guardExecutionUnknown").getAsBoolean()),
                "The Extension.execute state receipt must report verified read-only execution");
            check("OBSERVED_STATE_READ".equals(result.get("state").getAsString())
                    && "state".equals(result.get("action").getAsString())
                    && result.get("getterPasses").getAsInt() == 2,
                "The receipt must identify the state action and two later stable getter frames");
            JsonObject before = result.getAsJsonObject("before");
            JsonObject actual = result.getAsJsonObject("actual");
            check(Boolean.FALSE.equals(before.get("active").getAsBoolean())
                    && before.get("milliseconds").isJsonNull()
                    && Boolean.FALSE.equals(before.get("durationRelevant").getAsBoolean())
                    && before.get("context").equals(actual.get("context")),
                "The public master-recorder state must remain inactive and context-bound across samples");
            check("Offline Project".equals(actual.get("project").getAsString())
                    && "synthetic-root".equals(actual.get("projectRootId").getAsString())
                    && BUILD_ID.equals(actual.get("buildId").getAsString())
                    && extension.extensionInstanceId.equals(actual.get("extensionInstanceId").getAsString()),
                "The observed state must retain project/root/build identity and the live extension identity");
            check(Boolean.FALSE.equals(result.get("recordingFileVerified").getAsBoolean())
                    && Boolean.FALSE.equals(result.get("finalizedRecordingVerified").getAsBoolean())
                    && Boolean.FALSE.equals(result.get("audioVerified").getAsBoolean())
                    && Boolean.FALSE.equals(result.get("persistenceVerified").getAsBoolean()),
                "The state receipt must not claim a recording file, audio, or persistence verification");
            check(starts.get() == 0 && stops.get() == 0,
                "A state read must not call MasterRecorder.start() or stop()");
            System.out.println("MasterRecordingSafetyTest PASS: Extension.execute masterRecording state read uses two later synthetic getter ticks and keeps recording-file/audio/persistence unverified");
        }
    }

    public static void main(String[] args) throws Exception {
        executeStateReadThroughExtension();
        executePositiveSetThroughExtension();
        AtomicInteger starts = new AtomicInteger();
        AtomicInteger stops = new AtomicInteger();
        Graph graph = new Graph();
        graph.masterRecordingBinding = validBinding(graph, starts, stops);

        JsonObject request = new JsonObject();
        request.addProperty("op", "masterRecording");
        request.addProperty("action", "set");
        request.addProperty("confirm", true);
        request.addProperty("value", true);
        request.addProperty("expectedCurrent", false);
        // Deliberately omit acknowledgeProjectMasterRecordingAndUnverifiedFile.
        CommandEvidence.Frame mutation = new CommandEvidence.Frame(request);
        graph.evidence = mutation;

        MasterRecording.Operation operation = new MasterRecording.Operation(
            graph, request, 0L, BUILD_ID, EXTENSION_INSTANCE);
        Map<String, Object> result = operation.result();
        @SuppressWarnings("unchecked")
        Map<String, Object> error = (Map<String, Object>) result.get("error");

        check(ACK_ERROR.equals(operation.failure), "Unexpected operation failure: " + operation.failure);
        check(error != null && ACK_ERROR.equals(error.get("code")), "Receipt did not preserve the exact acknowledgement error");
        check(Boolean.FALSE.equals(result.get("executed")), "Rejected request must report executed=false");
        check(Boolean.FALSE.equals(result.get("executionUnknown")), "Rejected request must not report execution unknown");
        check(starts.get() == 0, "MasterRecorder.start() must not run without acknowledgement");
        check(stops.get() == 0, "MasterRecorder.stop() must not run without acknowledgement");
        check(mutation.entered == 0, "Mutation receipt recorded an API entry");
        check(mutation.returned == 0, "Mutation receipt recorded an API return");
        check(mutation.effects.isEmpty(), "Mutation receipt contains API effects");
        check(Boolean.FALSE.equals(mutation.executed()), "Mutation receipt must report executed=false");

        System.out.println("MasterRecordingSafetyTest PASS: missing acknowledgement blocks start/stop before API entry");
    }
}
