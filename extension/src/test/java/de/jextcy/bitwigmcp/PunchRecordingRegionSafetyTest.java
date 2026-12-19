package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.bitwig.extension.callback.*;
import com.google.gson.*;
import java.io.IOException;
import java.lang.reflect.InvocationHandler;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.net.Socket;
import java.util.*;

/** Offline API-25 guard and bounded synthetic-setter regression for the shared loop/punch selector. */
public final class PunchRecordingRegionSafetyTest {
    private static final String PROJECT = "Offline Punch Region Test";
    private static final String ROOT_ID = "offline-punch-root";
    private static final String BUILD = "a".repeat(64);
    private static final String INSTANCE = "11111111-1111-4111-8111-111111111111";

    private static void check(boolean condition, String message) {
        if (!condition) throw new AssertionError(message);
    }

    private static void checkEquals(Object expected, Object actual, String message) {
        if (!Objects.equals(expected, actual)) {
            throw new AssertionError(message + ": expected=" + expected + ", actual=" + actual);
        }
    }

    @SuppressWarnings("unchecked")
    private static <T> T apiProxy(Class<T> api, InvocationHandler handler) {
        return (T)Proxy.newProxyInstance(PunchRecordingRegionSafetyTest.class.getClassLoader(), new Class<?>[]{api}, handler);
    }

    private static Object objectMethod(Object proxy, Method method, Object[] args, String label) {
        return switch (method.getName()) {
            case "toString" -> label;
            case "hashCode" -> System.identityHashCode(proxy);
            case "equals" -> proxy == (args == null ? null : args[0]);
            default -> null;
        };
    }

    private static final class Fixture implements AutoCloseable {
        final Extension extension;
        final Graph graph;
        final Map<String,Object> values = new LinkedHashMap<>();
        final Map<String,Object> handles = new LinkedHashMap<>();
        final Map<String,Integer> setterCalls = new LinkedHashMap<>();
        final Map<String,List<Object>> observers = new LinkedHashMap<>();
        final List<String> setterPaths = new ArrayList<>();
        Socket responseQueueMarker;

        Fixture() {
            this(true);
        }

        Fixture(boolean transportPlaying) {
            ControllerHost host = apiProxy(ControllerHost.class, (proxy, method, args) -> {
                if (Set.of("toString", "hashCode", "equals").contains(method.getName()))
                    return objectMethod(proxy, method, args, "synthetic ControllerHost");
                if (method.getName().equals("scheduleTask")) return null;
                throw new AssertionError("Unexpected ControllerHost call: " + method.getName());
            });
            extension = new Extension(new Definition(), host);
            graph = extension.graph;
            extension.buildId = BUILD;

            value("application.projectName", StringValue.class, PROJECT, false);
            value(ProjectIdentity.ROOT + ".channelId", StringValue.class, ROOT_ID, false);
            value(ProjectIdentity.ROOT + ".exists", BooleanValue.class, true, false);

            for (String path : TimeSignatureState.GUARDS) {
                if (handles.containsKey(path)) continue;
                if (path.equals("application.projectName")) {
                    value(path, StringValue.class, PROJECT, false);
                } else if (path.equals(ProjectIdentity.ROOT + ".channelId")) {
                    value(path, StringValue.class, ROOT_ID, false);
                } else if (path.equals("transport.exists")) {
                    value(path, BooleanValue.class, true, false);
                } else {
                    value(path, SettableBooleanValue.class, path.equals("transport.isPlaying") && transportPlaying, false);
                }
            }
            value("transport.preRoll", SettableEnumValue.class, "NONE", false);
            for (String path : List.of("transport.isArrangerOverdubEnabled", "transport.isClipLauncherOverdubEnabled")) {
                value(path, SettableBooleanValue.class, false, false);
            }

            value("transport.arrangerLoopStart", SettableBeatTimeValue.class, 4.0, true);
            value("transport.arrangerLoopDuration", SettableBeatTimeValue.class, 8.0, true);
            value("transport.isArrangerLoopEnabled", SettableBooleanValue.class, true, false);
            value("transport.getInPosition", SettableBeatTimeValue.class, 4.0, true);
            value("transport.getOutPosition", SettableBeatTimeValue.class, 12.0, true);
            value("transport.isPunchInEnabled", SettableBooleanValue.class, false, true);
            value("transport.isPunchOutEnabled", SettableBooleanValue.class, false, true);

            Transport transport = apiProxy(Transport.class, this::transportCall);
            Application application = apiProxy(Application.class, this::applicationCall);
            extension.transport = transport;
            extension.application = application;
            graph.nodes.put("transport", transport);
            graph.nodes.putIfAbsent(ProjectIdentity.ROOT, apiProxy(Track.class, (p,m,a) -> objectMethod(p,m,a,"synthetic root track")));
            graph.nodes.put("application", application);
            for (var entry : handles.entrySet()) {
                graph.nodes.put(entry.getKey(), entry.getValue());
                graph.interestedValues.add((Value)entry.getValue());
                graph.revisions.put(entry.getKey(), 1L);
            }

            List<String> requiredPaths = new ArrayList<>(TimeSignatureState.GUARDS);
            requiredPaths.addAll(List.of("transport.preRoll", "transport.isArrangerOverdubEnabled", "transport.isClipLauncherOverdubEnabled"));
            requiredPaths.addAll(PunchRecordingRegion.FIELDS.stream().map(PunchRecordingRegion.PATHS::get).toList());
            for (String path : requiredPaths) {
                Object ref = graph.nodes.get(path);
                if (!(ref instanceof Value) || !graph.interestedValues.contains(ref)) {
                    throw new AssertionError("invalid synthetic observed value at " + path + ": " + ref);
                }
            }

            PunchRecordingRegion.install(graph);
            check(graph.punchRecordingBinding != null, "punch-region binding fixture failed: " + graph.initializationWarnings);
            for (PunchRecordingRegion.Observed observed : graph.punchRecordingBinding.guards.values()) {
                observed.value = values.get(observed.path);
                observed.epoch = 1;
            }
            for (PunchRecordingRegion.Observed observed : graph.punchRecordingBinding.values.values()) {
                observed.value = values.get(observed.path);
                observed.epoch = 1;
            }
        }

        private Object applicationCall(Object proxy, Method method, Object[] args) {
            if (method.getName().equals("projectName")) return handles.get("application.projectName");
            return objectMethod(proxy, method, args, "synthetic application");
        }

        private void publishValue(String path, Object value) {
            values.put(path, value);
            graph.revisions.compute(path, (key, revision) -> revision == null ? 1L : revision + 1L);
            for (Object observer : List.copyOf(observers.getOrDefault(path, List.of()))) {
                if (observer instanceof BooleanValueChangedCallback callback)
                    callback.valueChanged((Boolean)value);
                else if (observer instanceof DoubleValueChangedCallback callback)
                    callback.valueChanged(((Number)value).doubleValue());
                else
                    throw new AssertionError("Unexpected synthetic observer at " + path + ": " + observer.getClass());
            }
        }

        private void applySyntheticSetter(String path, Object value) {
            setterCalls.compute(path, (key, count) -> count + 1);
            setterPaths.add(path);
            if (path.equals("transport.arrangerLoopStart")) {
                double start = ((Number)value).doubleValue();
                double duration = ((Number)values.get("transport.arrangerLoopDuration")).doubleValue();
                publishValue(path, start);
                publishValue("transport.getInPosition", start);
                publishValue("transport.getOutPosition", start + duration);
            } else if (path.equals("transport.arrangerLoopDuration")) {
                double duration = ((Number)value).doubleValue();
                double start = ((Number)values.get("transport.arrangerLoopStart")).doubleValue();
                publishValue(path, duration);
                publishValue("transport.getOutPosition", start + duration);
            } else {
                publishValue(path, value);
            }
        }

        private Object transportCall(Object proxy, Method method, Object[] args) {
            String path = switch (method.getName()) {
                case "exists" -> "transport.exists";
                case "isPlaying" -> "transport.isPlaying";
                case "isArrangerRecordEnabled" -> "transport.isArrangerRecordEnabled";
                case "isArrangerAutomationWriteEnabled" -> "transport.isArrangerAutomationWriteEnabled";
                case "isClipLauncherAutomationWriteEnabled" -> "transport.isClipLauncherAutomationWriteEnabled";
                case "preRoll" -> "transport.preRoll";
                case "isArrangerOverdubEnabled" -> "transport.isArrangerOverdubEnabled";
                case "isClipLauncherOverdubEnabled" -> "transport.isClipLauncherOverdubEnabled";
                case "arrangerLoopStart" -> "transport.arrangerLoopStart";
                case "arrangerLoopDuration" -> "transport.arrangerLoopDuration";
                case "isArrangerLoopEnabled" -> "transport.isArrangerLoopEnabled";
                case "getInPosition" -> "transport.getInPosition";
                case "getOutPosition" -> "transport.getOutPosition";
                case "isPunchInEnabled" -> "transport.isPunchInEnabled";
                case "isPunchOutEnabled" -> "transport.isPunchOutEnabled";
                default -> null;
            };
            return path == null ? objectMethod(proxy, method, args, "synthetic transport") : handles.get(path);
        }

        private <T> T value(String path, Class<T> api, Object initial, boolean settable) {
            values.put(path, initial);
            setterCalls.put(path, 0);
            T handle = apiProxy(api, (proxy, method, args) -> switch (method.getName()) {
                case "get", "getRaw" -> values.get(path);
                case "markInterested" -> null;
                case "addValueObserver" -> {
                    observers.computeIfAbsent(path, key -> new ArrayList<>()).add(args[0]);
                    yield null;
                }
                case "set" -> {
                    if (!settable) throw new AssertionError("Unexpected setter on read-only proxy: " + path);
                    check(args != null && args.length == 1, "Synthetic setter must receive one value at " + path);
                    applySyntheticSetter(path, args[0]);
                    yield null;
                }
                default -> objectMethod(proxy, method, args, "synthetic value " + path);
            });
            handles.put(path, handle);
            return handle;
        }

        JsonObject scope() {
            return scope(INSTANCE);
        }

        JsonObject scope(String instance) {
            JsonObject scope = new JsonObject();
            scope.addProperty("project", PROJECT);
            scope.addProperty("projectRootId", ROOT_ID);
            scope.addProperty("buildId", BUILD);
            scope.addProperty("extensionInstanceId", instance);
            return scope;
        }

        JsonObject expectedCurrent() {
            JsonObject current = new JsonObject();
            current.addProperty("startBeats", 4.0);
            current.addProperty("durationBeats", 8.0);
            current.addProperty("loopEnabled", true);
            current.addProperty("inBeats", 4.0);
            current.addProperty("outBeats", 12.0);
            current.addProperty("punchIn", false);
            current.addProperty("punchOut", false);
            return current;
        }

        void enableExecuteResponse() throws IOException {
            responseQueueMarker = new Socket();
            extension.network.client = responseQueueMarker;
        }

        @Override public void close() throws IOException {
            if (responseQueueMarker != null) responseQueueMarker.close();
        }
    }

    private static void extensionExecuteReadsBoundPunchRegion() throws Exception {
        try (Fixture fixture = new Fixture()) {
            fixture.enableExecuteResponse();
            JsonObject request = new JsonObject();
            request.addProperty("id", "offline-punch-region-state-api25");
            request.addProperty("deadline", System.currentTimeMillis() + 30_000L);
            request.addProperty("op", "punchRecordingRegion");
            request.addProperty("action", "state");
            fixture.extension.execute(request);

            Extension.Pending pending = fixture.extension.pending;
            check(pending != null && fixture.extension.network.output.isEmpty(),
                "Extension.execute should defer the bounded punch-region read until later public getter frames");
            long startTick = fixture.extension.pumpTick;
            fixture.extension.pumpTick = startTick + 1;
            check(!pending.check().getAsBoolean(), "One later public getter frame must not finish the read");
            fixture.extension.pumpTick = startTick + 2;
            check(pending.check().getAsBoolean(), "Two later stable public getter frames should finish the read");

            Object raw = pending.response().get();
            fixture.extension.pending = null;
            fixture.extension.respond(pending.id(), raw, pending.evidence());
            String line = fixture.extension.network.output.poll();
            check(line != null && fixture.extension.network.output.isEmpty(),
                "Exactly one local MCP response should follow the second getter frame");
            JsonObject envelope = JsonParser.parseString(line).getAsJsonObject();
            check("offline-punch-region-state-api25".equals(envelope.get("id").getAsString()),
                "The response should preserve the request ID");
            JsonObject receipt = envelope.getAsJsonObject("result");
            check(receipt.get("success").getAsBoolean() && receipt.get("verified").getAsBoolean()
                    && Boolean.FALSE.equals(receipt.get("executed").getAsBoolean())
                    && Boolean.FALSE.equals(receipt.get("executionUnknown").getAsBoolean()),
                "The API-25 execute receipt should report an observed read with no setter execution");
            check("TARGET_STATE_VERIFIED".equals(receipt.get("state").getAsString())
                    && receipt.get("getterPasses").getAsInt() == 2,
                "The receipt should show only two later stable synthetic getter frames");
            JsonObject before = receipt.getAsJsonObject("before");
            JsonObject actual = receipt.getAsJsonObject("actual");
            check(before.get("values").equals(actual.get("values"))
                    && before.get("context").equals(actual.get("context"))
                    && before.get("expectedScope").equals(actual.get("expectedScope")),
                "The punch region values and project/build/extension scope should remain stable");
            check(before.get("positionsMatchLoopSelectorObserved").getAsBoolean()
                    && before.get("nonEmptyRegionObserved").getAsBoolean(),
                "The public in/out positions should correlate with the observed nonempty arranger loop");
            check(Boolean.FALSE.equals(receipt.get("recordingStartedVerified").getAsBoolean())
                    && Boolean.FALSE.equals(receipt.get("audioVerified").getAsBoolean())
                    && Boolean.FALSE.equals(receipt.get("persistenceVerified").getAsBoolean()),
                "The read receipt must not claim recording, audio, or persisted state");
            for (var entry : fixture.setterCalls.entrySet())
                checkEquals(0, entry.getValue(), "the state read must not call a setter for " + entry.getKey());
        }
    }

    private static void activePlaybackBlocksAllSetters() {
        Fixture fixture = new Fixture();
        JsonObject stateRequest = new JsonObject();
        stateRequest.addProperty("action", "state");
        PunchRecordingRegion.Operation state = new PunchRecordingRegion.Operation(fixture.graph, stateRequest, 10, BUILD, INSTANCE);
        Map<String,Object> observedState = state.state(state.before);
        check(observedState != null, "valid loop/punch state snapshot could not be formed");
        check(Boolean.TRUE.equals(observedState.get("positionsMatchLoopSelectorObserved")),
            "fixture did not establish a correlated punch region: " + observedState);

        JsonObject request = new JsonObject();
        request.addProperty("op", "punchRecordingRegion");
        request.addProperty("action", "set");
        request.add("expectedScope", fixture.scope());
        request.addProperty("context", (String)observedState.get("context"));
        request.add("expectedCurrent", fixture.expectedCurrent());
        request.addProperty("startBeats", 8.0);
        request.addProperty("endBeats", 16.0);
        request.addProperty("punchIn", true);
        request.addProperty("punchOut", false);
        request.addProperty("confirm", true);
        request.addProperty("acknowledgeSharedLoopSelectorChange", true);
        CommandEvidence.Frame mutation = new CommandEvidence.Frame(request);
        fixture.graph.evidence = mutation;

        PunchRecordingRegion.Operation operation = new PunchRecordingRegion.Operation(fixture.graph, request, 20, BUILD, INSTANCE);
        Map<String,Object> result = operation.result();
        checkEquals("TRANSPORT_WRITE_ACTIVE", result.get("state"), "active playback must fail closed");
        checkEquals("TRANSPORT_WRITE_ACTIVE", ((Map<?,?>)result.get("error")).get("code"), "failure code must identify active transport");
        check(Boolean.FALSE.equals(result.get("success")), "active playback must not report success");
        check(Boolean.FALSE.equals(result.get("verified")), "active playback must not report a verified write");
        checkEquals(Boolean.FALSE, result.get("executed"), "no setter call must be reported as not executed");
        check(Boolean.FALSE.equals(result.get("executionUnknown")), "preflight rejection must not be execution-unknown");
        check(Boolean.FALSE.equals(result.get("guardExecutionUnknown")), "synthetic guard reads must have known execution evidence");

        for (var entry : fixture.setterCalls.entrySet()) {
            checkEquals(0, entry.getValue(), "setter must not run for " + entry.getKey());
        }
        checkEquals(0, mutation.entered, "mutation evidence must contain no setter/API entry");
        check(mutation.returned == 0, "mutation evidence must contain no completed setter/API call");
        check(((Map<?,?>)result.get("getterReadEvidence")).get("entered") instanceof Integer entered && entered > 0,
            "guard getter execution evidence should be present");
    }

    private static JsonObject setRequest(Fixture fixture, String context, String instance) {
        JsonObject request = new JsonObject();
        request.addProperty("id", "offline-punch-region-set-api25");
        request.addProperty("deadline", System.currentTimeMillis() + 30_000L);
        request.addProperty("op", "punchRecordingRegion");
        request.addProperty("action", "set");
        request.add("expectedScope", fixture.scope(instance));
        request.addProperty("context", context);
        request.add("expectedCurrent", fixture.expectedCurrent());
        request.addProperty("startBeats", 8.0);
        request.addProperty("endBeats", 16.0);
        request.addProperty("punchIn", true);
        request.addProperty("punchOut", false);
        request.addProperty("confirm", true);
        request.addProperty("acknowledgeSharedLoopSelectorChange", true);
        request.addProperty("dryRun", false);
        return request;
    }

    private static void extensionExecuteSetsSharedLoopAndPunchValuesWithLaterSyntheticFrames() throws Exception {
        try (Fixture fixture = new Fixture(false)) {
            JsonObject stateRequest = new JsonObject();
            stateRequest.addProperty("action", "state");
            PunchRecordingRegion.Operation initial = new PunchRecordingRegion.Operation(
                fixture.graph, stateRequest, 10, BUILD, fixture.extension.extensionInstanceId);
            check(initial.before != null, "fixture could not form an initial public punch-region snapshot");
            fixture.enableExecuteResponse();
            JsonObject request = setRequest(fixture, initial.before.context(), fixture.extension.extensionInstanceId);
            fixture.extension.execute(request);

            Extension.Pending pending = fixture.extension.pending;
            check(pending != null && fixture.extension.network.output.isEmpty(),
                "Extension.execute should defer the staged shared loop/punch setters until later getter frames; pending="
                    + (pending != null) + ", queued=" + fixture.extension.network.output);
            check(fixture.setterPaths.equals(List.of("transport.arrangerLoopStart")),
                "The first API call should be only the requested loop-start setter: " + fixture.setterPaths);

            long startTick = fixture.extension.pumpTick;
            boolean done = false;
            for (int i = 1; i <= 4; i++) {
                fixture.extension.pumpTick = startTick + i;
                done = pending.check().getAsBoolean();
                if (i < 4) check(!done, "Each staged setter requires two later synthetic getter frames");
            }
            check(done, "Two staged setters should complete after four later stable synthetic getter frames");
            check(fixture.setterPaths.equals(List.of("transport.arrangerLoopStart", "transport.isPunchInEnabled")),
                "Only the requested loop-start and punch-in public setters should be dispatched: " + fixture.setterPaths);

            Object raw = pending.response().get();
            fixture.extension.pending = null;
            fixture.extension.respond(pending.id(), raw, pending.evidence());
            String line = fixture.extension.network.output.poll();
            check(line != null && fixture.extension.network.output.isEmpty(),
                "Exactly one local Extension response should follow the final later getter frame");
            JsonObject envelope = JsonParser.parseString(line).getAsJsonObject();
            check("offline-punch-region-set-api25".equals(envelope.get("id").getAsString()),
                "The response should preserve the request ID");
            JsonObject receipt = envelope.getAsJsonObject("result");
            check(receipt.get("success").getAsBoolean() && receipt.get("verified").getAsBoolean()
                    && receipt.get("executed").getAsBoolean() && !receipt.get("executionUnknown").getAsBoolean(),
                "The synthetic receipt should report returned public setters and verified later state");
            check("TARGET_STATE_VERIFIED".equals(receipt.get("state").getAsString())
                    && receipt.get("verifiedStages").getAsInt() == 2
                    && receipt.get("totalGetterPasses").getAsInt() == 4,
                "Both setter stages should require two later stable getter passes");
            JsonObject actual = receipt.getAsJsonObject("actual").getAsJsonObject("values");
            check(actual.get("startBeats").getAsDouble() == 8.0
                    && actual.get("durationBeats").getAsDouble() == 8.0
                    && actual.get("loopEnabled").getAsBoolean()
                    && actual.get("inBeats").getAsDouble() == 8.0
                    && actual.get("outBeats").getAsDouble() == 16.0
                    && actual.get("punchIn").getAsBoolean()
                    && !actual.get("punchOut").getAsBoolean(),
                "Later synthetic public getter values should match the requested shared loop/punch state");
            check(receipt.get("actual").getAsJsonObject().get("positionsMatchLoopSelectorObserved").getAsBoolean()
                    && receipt.get("actualAfterLastSetterSampleAvailable").getAsBoolean(),
                "The final sample should preserve observed loop/punch coordinate correlation");
            check(Boolean.FALSE.equals(receipt.get("recordingStartCommandDispatched").getAsBoolean())
                    && Boolean.FALSE.equals(receipt.get("recordingStartedVerified").getAsBoolean())
                    && Boolean.FALSE.equals(receipt.get("loopPlaybackEnableSetterDispatched").getAsBoolean())
                    && Boolean.FALSE.equals(receipt.get("audioVerified").getAsBoolean())
                    && Boolean.FALSE.equals(receipt.get("persistenceVerified").getAsBoolean()),
                "The proxy receipt must not claim recording, loop playback, audio, or persistence");
            check(Boolean.FALSE.equals(receipt.get("writesUncertainUntilReload").getAsBoolean()),
                "A fully observed synthetic staged write should leave no uncertain-write flag");
        }
    }

    public static void main(String[] args) throws Exception {
        activePlaybackBlocksAllSetters();
        extensionExecuteReadsBoundPunchRegion();
        extensionExecuteSetsSharedLoopAndPunchValuesWithLaterSyntheticFrames();
        System.out.println("PunchRecordingRegionSafetyTest PASS: active playback blocks writes; Extension.execute reads a bound punch region and verifies two staged synthetic setters through later getter frames");
    }
}
