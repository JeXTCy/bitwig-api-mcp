package de.jextcy.bitwigmcp;

import com.bitwig.extension.callback.*;
import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.io.IOException;
import java.lang.reflect.*;
import java.net.Socket;
import java.util.*;

/** Offline API-25 proxy coverage for Extension.execute track-monitoring state and mode dispatch. */
public final class TrackMonitoringApi25ProxyTest {
    private static final String PROJECT = "Offline Track Monitoring API-25 Proxy";
    private static final String ROOT_ID = "offline-track-monitoring-root";
    private static final String TRACK_ID = "offline-track-monitoring-track";
    private static final String OWNER = TrackMonitoringState.OWNER;
    private static final String SOURCE = TrackMonitoringState.SOURCE;
    private static final String MODE_PATH = TrackMonitoringState.PATHS.get("monitorMode");
    private static final String BUILD = "d".repeat(64);
    private static final String INITIAL_MODE = "AUTO";
    private static final String REQUESTED_MODE = "ON";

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
            TrackMonitoringApi25ProxyTest.class.getClassLoader(), new Class<?>[] {api}, handler);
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
                else if (observer instanceof StringValueChangedCallback callback)
                    callback.valueChanged((String)value);
                else if (observer instanceof EnumValueChangedCallback callback)
                    callback.valueChanged((String)value);
                else throw new AssertionError(
                    "Unexpected synthetic observer at " + path + ": " + observer.getClass());
            }
        }
    }

    private static final class Fixture implements AutoCloseable {
        final Extension extension;
        final Graph graph;
        final Socket responseQueueMarker = new Socket();
        final Map<String,ValueState> states = new LinkedHashMap<>();
        final Map<String,Object> handles = new LinkedHashMap<>();
        final Map<Call,Integer> calls = new LinkedHashMap<>();
        final List<Call> setterCalls = new ArrayList<>();
        final Application application;
        final Transport transport;
        final CursorTrack track;
        final SourceSelector source;
        String pendingMode;

        Fixture() {
            ControllerHost host = proxy(ControllerHost.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName()))
                    return objectMethod(receiver, method, args, "synthetic ControllerHost");
                if (method.getName().equals("scheduleTask")) return null;
                throw new AssertionError("Unexpected ControllerHost call: " + method.getName());
            });
            extension = new Extension(new Definition(), host);
            graph = extension.graph;
            extension.buildId = BUILD;

            for (String path : TimeSignatureState.GUARDS) {
                if (path.equals("application.projectName")) {
                    registerValue(path, StringValue.class, PROJECT);
                } else if (path.equals(ProjectIdentity.ROOT + ".channelId")) {
                    registerValue(path, StringValue.class, ROOT_ID);
                } else {
                    boolean present = path.equals(ProjectIdentity.ROOT + ".exists")
                        || path.equals("transport.exists");
                    registerValue(path, BooleanValue.class, present);
                }
            }

            registerValue(OWNER + ".channelId", StringValue.class, TRACK_ID);
            registerValue(OWNER + ".exists", BooleanValue.class, true);
            registerValue(OWNER + ".name", SettableStringValue.class, "Synthetic Bound Track");
            registerValue(OWNER + ".position", IntegerValue.class, 3);
            registerValue(OWNER + ".arm", SettableBooleanValue.class, false);
            registerValue(OWNER + ".isActivated", SettableBooleanValue.class, true);
            registerValue(SOURCE + ".exists", BooleanValue.class, true);
            registerValue(MODE_PATH, SettableEnumValue.class, INITIAL_MODE);
            registerValue(TrackMonitoringState.PATHS.get("isMonitoring"), BooleanValue.class, false);
            registerValue(TrackMonitoringState.PATHS.get("hasNoteInputSelected"), BooleanValue.class, true);
            registerValue(TrackMonitoringState.PATHS.get("hasAudioInputSelected"), BooleanValue.class, false);

            application = proxy(Application.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName()))
                    return objectMethod(receiver, method, args, "synthetic Application");
                if (method.getName().equals("projectName")) {
                    called("application", method.getName());
                    return handles.get("application.projectName");
                }
                throw new AssertionError("Unexpected Application API call: " + method.getName());
            });
            transport = proxy(Transport.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName()))
                    return objectMethod(receiver, method, args, "synthetic Transport");
                if (method.getName().equals("exists")) {
                    called("transport", method.getName());
                    return handles.get("transport.exists");
                }
                throw new AssertionError("Unexpected Transport API call: " + method.getName());
            });
            source = proxy(SourceSelector.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName()))
                    return objectMethod(receiver, method, args, "synthetic bound SourceSelector");
                called(SOURCE, method.getName());
                return switch (method.getName()) {
                    case "exists" -> handles.get(SOURCE + ".exists");
                    case "hasNoteInputSelected" -> handles.get(TrackMonitoringState.PATHS.get("hasNoteInputSelected"));
                    case "hasAudioInputSelected" -> handles.get(TrackMonitoringState.PATHS.get("hasAudioInputSelected"));
                    default -> throw new AssertionError("Unexpected SourceSelector API call: " + method.getName());
                };
            });
            track = proxy(CursorTrack.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName()))
                    return objectMethod(receiver, method, args, "synthetic bound CursorTrack");
                called(OWNER, method.getName());
                return switch (method.getName()) {
                    case "exists" -> handles.get(OWNER + ".exists");
                    case "channelId" -> handles.get(OWNER + ".channelId");
                    case "name" -> handles.get(OWNER + ".name");
                    case "position" -> handles.get(OWNER + ".position");
                    case "arm" -> handles.get(OWNER + ".arm");
                    case "isActivated" -> handles.get(OWNER + ".isActivated");
                    case "sourceSelector" -> source;
                    case "monitorMode" -> handles.get(MODE_PATH);
                    case "isMonitoring" -> handles.get(TrackMonitoringState.PATHS.get("isMonitoring"));
                    default -> throw new AssertionError("Unexpected CursorTrack API call: " + method.getName());
                };
            });

            extension.application = application;
            extension.transport = transport;
            graph.register("application", application, 0);
            graph.register("transport", transport, 0);
            graph.register(SOURCE, source, 0);
            graph.register(OWNER, track, 0);
            TrackMonitoringState.install(graph);
            check(graph.trackMonitoringBinding != null,
                "The synthetic API-25 track-monitoring binding must initialize: "
                    + graph.initializationWarnings);

            for (String path : List.copyOf(states.keySet())) publish(path);
            for (String path : TimeSignatureState.GUARDS)
                check(graph.revisions.getOrDefault(path, 0L) > 0,
                    "The guarded project/transport value must have an initial callback revision: " + path);
            for (String path : graph.trackMonitoringBinding.guards.keySet())
                check(graph.revisions.getOrDefault(path, 0L) > 0,
                    "The bound track/source guard must have an initial callback revision: " + path);
            for (String path : TrackMonitoringState.PATHS.values())
                check(graph.revisions.getOrDefault(path, 0L) > 0,
                    "The public monitoring state must have an initial callback revision: " + path);

            // Exclude graph registration/binding setup from Extension.execute call counts.
            calls.clear();
            extension.network.client = responseQueueMarker;
        }

        private <T> T registerValue(String path, Class<T> api, Object initial) {
            ValueState state = new ValueState(path, initial);
            states.put(path, state);
            T handle = proxy(api, (receiver, method, args) -> {
                if (isObjectMethod(method.getName()))
                    return objectMethod(receiver, method, args, "synthetic " + api.getSimpleName() + " " + path);
                switch (method.getName()) {
                    case "markInterested" -> { return null; }
                    case "addValueObserver" -> { state.observers.add(args[0]); return null; }
                    case "get" -> {
                        called(path, method.getName());
                        return state.current;
                    }
                    case "set" -> {
                        setterCalls.add(new Call(path, method.getName()));
                        check(path.equals(MODE_PATH) && args != null && args.length == 1
                                && REQUESTED_MODE.equals(args[0]),
                            "Only the requested monitorMode SettableEnumValue.set(String) call is allowed");
                        pendingMode = (String)args[0];
                        return null;
                    }
                    case "setImmediately", "inc", "addBinding", "reset", "toggle" ->
                        throw new AssertionError("Unexpected synthetic monitoring setter "
                            + method.getName() + " at " + path);
                    default -> throw new AssertionError(
                        "Unexpected " + api.getSimpleName() + " call at " + path + ": " + method.getName());
                }
            });
            handles.put(path, handle);
            graph.register(path, handle, 0);
            return handle;
        }

        private void called(String path, String method) {
            calls.merge(new Call(path, method), 1, Integer::sum);
        }

        private void publish(String path) {
            Object current = states.get(path).current;
            for (Object observer : List.copyOf(states.get(path).observers)) {
                if (observer instanceof BooleanValueChangedCallback callback)
                    callback.valueChanged((Boolean)current);
                else if (observer instanceof IntegerValueChangedCallback callback)
                    callback.valueChanged(((Number)current).intValue());
                else if (observer instanceof StringValueChangedCallback callback)
                    callback.valueChanged((String)current);
                else if (observer instanceof EnumValueChangedCallback callback)
                    callback.valueChanged((String)current);
                else throw new AssertionError("Unexpected observer for " + path + ": " + observer.getClass());
            }
        }

        void completePendingMode() {
            check(pendingMode != null, "The returned monitorMode setter should await a later synthetic callback");
            states.get(MODE_PATH).current = pendingMode;
            publish(MODE_PATH);
            pendingMode = null;
        }

        JsonObject request(String id, String action) {
            JsonObject request = new JsonObject();
            request.addProperty("id", id);
            request.addProperty("deadline", System.currentTimeMillis() + 30_000L);
            request.addProperty("op", "trackMonitoring");
            request.addProperty("action", action);
            return request;
        }

        int calls(String path, String method) {
            return calls.getOrDefault(new Call(path, method), 0);
        }

        @Override public void close() throws IOException {
            responseQueueMarker.close();
        }
    }

    private static JsonObject takeResponse(Extension extension, String id) {
        String line = extension.network.output.poll();
        check(line != null && extension.network.output.isEmpty(),
            "Extension.execute should queue exactly one local track-monitoring receipt");
        JsonObject envelope = JsonParser.parseString(line).getAsJsonObject();
        check(id.equals(envelope.get("id").getAsString()), "The response ID must match the request");
        return envelope.getAsJsonObject("result");
    }

    private static JsonObject completeLaterTicks(Fixture fixture, String id, boolean expectMutation) {
        Extension.Pending pending = fixture.extension.pending;
        check(pending != null,
            "Extension.execute must wait for later stable public getter frames; immediate response="
                + fixture.extension.network.output.peek());
        check(fixture.extension.network.output.isEmpty(),
            "No track-monitoring receipt may be emitted before the later getter frames");

        long startTick = fixture.extension.pumpTick;
        fixture.extension.pumpTick = startTick + 1;
        check(!pending.check().getAsBoolean(), "One later synthetic controller tick is insufficient");
        check(!pending.check().getAsBoolean(), "A duplicate controller tick cannot count twice");
        fixture.extension.pumpTick = startTick + 2;
        check(pending.check().getAsBoolean(), "The second distinct later synthetic tick should complete the operation");

        Object raw = pending.response().get();
        fixture.extension.pending = null;
        fixture.extension.respond(pending.id(), raw, pending.evidence());
        JsonObject receipt = takeResponse(fixture.extension, id);
        check(receipt.get("success").getAsBoolean() && receipt.get("verified").getAsBoolean()
                && receipt.get("executionUnknown").getAsBoolean() == false,
            "The synthetic API-25 receipt should confirm its bounded state/readback contract");
        check(receipt.get("executed").getAsBoolean() == expectMutation,
            "The receipt execution flag must match whether one public setter was requested");
        check(receipt.get("getterPasses").getAsInt() == 2,
            "Two distinct later stable getter frames must be recorded");
        return receipt;
    }

    private static JsonObject executeStateRead(Fixture fixture) {
        String id = "offline-track-monitoring-state-api25";
        fixture.extension.execute(fixture.request(id, "state"));
        JsonObject receipt = completeLaterTicks(fixture, id, false);
        check("TARGET_STATE_VERIFIED".equals(receipt.get("state").getAsString()),
            "The state action should report only the bounded synthetic state read");
        JsonObject before = receipt.getAsJsonObject("before");
        JsonObject actual = receipt.getAsJsonObject("actual");
        check(before.get("context").equals(actual.get("context")),
            "Project and bound track context must remain stable across the later getter frames");
        JsonObject values = actual.getAsJsonObject("values");
        check(values.size() == 4
                && INITIAL_MODE.equals(values.get("monitorMode").getAsString())
                && Boolean.FALSE.equals(values.get("isMonitoring").getAsBoolean())
                && Boolean.TRUE.equals(values.get("hasNoteInputSelected").getAsBoolean())
                && Boolean.FALSE.equals(values.get("hasAudioInputSelected").getAsBoolean()),
            "The state read should report the four separately observed public values");
        JsonObject scope = actual.getAsJsonObject("scope");
        check(PROJECT.equals(scope.get("application.projectName").getAsString())
                && ROOT_ID.equals(scope.get(ProjectIdentity.ROOT + ".channelId").getAsString())
                && TRACK_ID.equals(scope.get(OWNER + ".channelId").getAsString())
                && "Synthetic Bound Track".equals(scope.get(OWNER + ".name").getAsString())
                && Boolean.TRUE.equals(scope.get(OWNER + ".exists").getAsBoolean())
                && TRACK_ID.equals(actual.get("trackId").getAsString()),
            "The state receipt should remain bound to the requested synthetic track/project identity");
        check(Boolean.FALSE.equals(actual.get("monitoringStatusDerivedFromMode").getAsBoolean())
                && Boolean.FALSE.equals(actual.get("inputRoutingVerified").getAsBoolean())
                && Boolean.FALSE.equals(actual.get("signalFlowVerified").getAsBoolean())
                && Boolean.FALSE.equals(receipt.get("audioVerified").getAsBoolean())
                && Boolean.FALSE.equals(receipt.get("persistenceVerified").getAsBoolean())
                && !receipt.has("nativeBitwigVerified"),
            "The synthetic read must not claim signal flow, audio, persistence, or native Bitwig proof");
        check(fixture.setterCalls.isEmpty(), "The state-only Extension.execute path must call no setter");
        check(fixture.calls(MODE_PATH, "get") > 0
                && fixture.calls(TrackMonitoringState.PATHS.get("isMonitoring"), "get") > 0
                && fixture.calls(TrackMonitoringState.PATHS.get("hasNoteInputSelected"), "get") > 0
                && fixture.calls(TrackMonitoringState.PATHS.get("hasAudioInputSelected"), "get") > 0,
            "Every reported monitoring field must come from its separately sampled public getter");
        return receipt;
    }

    private static JsonObject executeModeChange(Fixture fixture, JsonObject stateReceipt) {
        JsonObject before = stateReceipt.getAsJsonObject("actual");
        JsonObject request = fixture.request("offline-track-monitoring-set-api25", "set");
        request.addProperty("context", before.get("context").getAsString());
        request.add("expectedScope", before.getAsJsonObject("expectedScope").deepCopy());
        request.addProperty("expectedTrackId", before.get("trackId").getAsString());
        request.add("expectedCurrent", before.getAsJsonObject("values").deepCopy());
        request.addProperty("monitorMode", REQUESTED_MODE);
        request.addProperty("confirm", true);
        request.addProperty("acknowledgeMonitoringChange", true);
        request.addProperty("dryRun", false);

        fixture.extension.execute(request);
        check(fixture.setterCalls.size() == 1
                && fixture.setterCalls.get(0).equals(new Call(MODE_PATH, "set"))
                && REQUESTED_MODE.equals(fixture.pendingMode),
            "The guarded set action should dispatch exactly one SettableEnumValue.set(String)");
        fixture.completePendingMode();
        JsonObject receipt = completeLaterTicks(fixture, "offline-track-monitoring-set-api25", true);
        JsonObject actual = receipt.getAsJsonObject("actual");
        check(REQUESTED_MODE.equals(actual.getAsJsonObject("values").get("monitorMode").getAsString())
                && Boolean.FALSE.equals(actual.getAsJsonObject("values").get("isMonitoring").getAsBoolean())
                && Boolean.TRUE.equals(actual.getAsJsonObject("values").get("hasNoteInputSelected").getAsBoolean())
                && Boolean.FALSE.equals(actual.getAsJsonObject("values").get("hasAudioInputSelected").getAsBoolean()),
            "The later synthetic getter must confirm only the requested enum change and preserve separate modalities");
        check(REQUESTED_MODE.equals(receipt.get("requestedMonitorMode").getAsString())
                && Boolean.FALSE.equals(receipt.get("audioVerified").getAsBoolean())
                && Boolean.FALSE.equals(receipt.get("inputRoutingVerified").getAsBoolean())
                && Boolean.FALSE.equals(receipt.get("persistenceVerified").getAsBoolean())
                && !receipt.has("nativeBitwigVerified"),
            "The set receipt must not claim signal flow, routing, persistence, or native Bitwig proof");
        check(Boolean.FALSE.equals(receipt.get("writesUncertainUntilReload").getAsBoolean()),
            "A fully later-confirmed synthetic callback should not leave the fixture write-uncertain");
        return receipt;
    }

    public static void main(String[] args) throws Exception {
        try (Fixture fixture = new Fixture()) {
            JsonObject state = executeStateRead(fixture);
            executeModeChange(fixture, state);
            check(fixture.setterCalls.size() == 1,
                "Exactly one monitoring mode setter should have been reached through Extension.execute");
            check(fixture.extension.network.output.isEmpty(),
                "Both API-25 requests should have returned exactly one local response each");
        }
        System.out.println("TrackMonitoringApi25ProxyTest: Extension.execute reads public monitoring values and performs one guarded monitorMode setter with two later synthetic getter ticks; no routing, signal-flow, audio, persistence, or native proof");
    }
}
