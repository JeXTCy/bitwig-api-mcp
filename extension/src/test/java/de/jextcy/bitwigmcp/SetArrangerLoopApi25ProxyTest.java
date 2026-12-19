package de.jextcy.bitwigmcp;

import com.bitwig.extension.callback.*;
import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.lang.reflect.*;
import java.net.Socket;
import java.util.*;

/**
 * Offline API-25 proxy coverage for arranger-loop state reads and one guarded
 * start setter. Synthetic callbacks and getters do not establish native state.
 */
public final class SetArrangerLoopApi25ProxyTest {
    private static final String PROJECT = "Offline Arranger Loop API-25 Proxy Test";
    private static final String ROOT_ID = "offline-arranger-loop-root";
    private static final String BUILD = "a".repeat(64);
    private static final String START_PATH = "transport.arrangerLoopStart";
    private static final String DURATION_PATH = "transport.arrangerLoopDuration";
    private static final String ENABLED_PATH = "transport.isArrangerLoopEnabled";
    private static final double INITIAL_START = 0.0d;
    private static final double INITIAL_DURATION = 16.0d;
    private static final double REQUESTED_START = 8.0d;
    private static final double REQUESTED_END = 24.0d;

    private record SetterCall(String path, Method method, Object[] arguments) {}

    private static void check(boolean condition, String message) {
        if (!condition) throw new AssertionError(message);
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
            SetArrangerLoopApi25ProxyTest.class.getClassLoader(), new Class<?>[] {api}, handler);
    }

    private static boolean isObjectMethod(String name) {
        return Set.of("toString", "hashCode", "equals").contains(name);
    }

    private static final class Fixture implements AutoCloseable {
        final Extension extension;
        final Graph graph;
        final Map<String,Object> values = new LinkedHashMap<>();
        final Map<String,Object> handles = new LinkedHashMap<>();
        final Map<String,List<Object>> observers = new LinkedHashMap<>();
        final List<SetterCall> setters = new ArrayList<>();
        final StringValue projectName;
        final StringValue rootId;
        final SettableBeatTimeValue start;
        final SettableBeatTimeValue duration;
        final SettableBooleanValue enabled;

        Fixture() {
            ControllerHost host = proxy(ControllerHost.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName()))
                    return objectMethod(receiver, method, args, "synthetic ControllerHost");
                throw new AssertionError("Unexpected ControllerHost call: " + method.getName());
            });
            extension = new Extension(new Definition(), host);
            extension.buildId = BUILD;
            graph = extension.graph;

            projectName = registerValue("application.projectName", StringValue.class, PROJECT);
            rootId = registerValue(ProjectIdentity.ROOT + ".channelId", StringValue.class, ROOT_ID);
            registerValue(ProjectIdentity.ROOT + ".exists", BooleanValue.class, true);
            registerValue("transport.exists", BooleanValue.class, true);
            registerValue("transport.isPlaying", SettableBooleanValue.class, false);
            registerValue("transport.isArrangerRecordEnabled", SettableBooleanValue.class, false);
            registerValue("transport.isArrangerAutomationWriteEnabled", SettableBooleanValue.class, false);
            registerValue("transport.isClipLauncherAutomationWriteEnabled", SettableBooleanValue.class, false);

            start = registerValue(START_PATH, SettableBeatTimeValue.class, INITIAL_START);
            duration = registerValue(DURATION_PATH, SettableBeatTimeValue.class, INITIAL_DURATION);
            enabled = registerValue(ENABLED_PATH, SettableBooleanValue.class, false);

            Application application = proxy(Application.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName()))
                    return objectMethod(receiver, method, args, "synthetic Application");
                if (method.getName().equals("projectName")) return projectName;
                throw new AssertionError("Unexpected Application call: " + method.getName());
            });
            extension.application = application;

            Transport transport = proxy(Transport.class, this::transportCall);
            extension.transport = transport;
            graph.register("transport", transport, 0);

            ArrangerLoopState.install(graph);
            check(graph.arrangerLoopBinding != null,
                "The synthetic Transport handles must initialize the guarded arranger-loop binding: "
                    + graph.initializationWarnings);

            // Seed the callbacks that the controller host normally delivers after init.
            for (String path : List.copyOf(handles.keySet())) notifyObservers(path);

            // The unconnected socket is only a marker that enables the in-memory response queue.
            // This fixture does not start a listener or contact Bitwig/MCP.
            extension.network.client = new Socket();
        }

        private Object transportCall(Object receiver, Method method, Object[] args) {
            if (isObjectMethod(method.getName()))
                return objectMethod(receiver, method, args, "synthetic Transport");
            Object value = switch (method.getName()) {
                case "exists" -> handles.get("transport.exists");
                case "isPlaying" -> handles.get("transport.isPlaying");
                case "isArrangerRecordEnabled" -> handles.get("transport.isArrangerRecordEnabled");
                case "isArrangerAutomationWriteEnabled" -> handles.get("transport.isArrangerAutomationWriteEnabled");
                case "isClipLauncherAutomationWriteEnabled" -> handles.get("transport.isClipLauncherAutomationWriteEnabled");
                case "arrangerLoopStart" -> start;
                case "arrangerLoopDuration" -> duration;
                case "isArrangerLoopEnabled" -> enabled;
                default -> throw new AssertionError("Unexpected Transport call: " + method.getName());
            };
            return value;
        }

        private <T> T registerValue(String path, Class<T> api, Object initial) {
            values.put(path, initial);
            observers.put(path, new ArrayList<>());
            T handle = proxy(api, (receiver, method, args) -> {
                if (isObjectMethod(method.getName()))
                    return objectMethod(receiver, method, args, "synthetic " + api.getSimpleName() + " " + path);
                return switch (method.getName()) {
                    case "markInterested" -> null;
                    case "addValueObserver" -> {
                        observers.get(path).add(args[0]);
                        yield null;
                    }
                    case "get" -> values.get(path);
                    case "set" -> {
                        check(START_PATH.equals(path),
                            "Only the arrangerLoopStart setter may be called in this fixture; got " + path);
                        check(args != null && args.length == 1 && args[0] instanceof Number,
                            "The start setter must receive one numeric API value");
                        setters.add(new SetterCall(path, method, args.clone()));
                        values.put(path, ((Number)args[0]).doubleValue());
                        notifyObservers(path);
                        yield null;
                    }
                    default -> throw new AssertionError(
                        "Unexpected " + api.getSimpleName() + " call for " + path + ": " + method.getName());
                };
            });
            handles.put(path, handle);
            graph.register(path, handle, 0);
            return handle;
        }

        private void notifyObservers(String path) {
            Object current = values.get(path);
            for (Object observer : List.copyOf(observers.getOrDefault(path, List.of()))) {
                if (observer instanceof StringValueChangedCallback callback)
                    callback.valueChanged((String)current);
                else if (observer instanceof BooleanValueChangedCallback callback)
                    callback.valueChanged((Boolean)current);
                else if (observer instanceof DoubleValueChangedCallback callback)
                    callback.valueChanged(((Number)current).doubleValue());
                else throw new AssertionError("Unexpected observer type for " + path + ": " + observer.getClass());
            }
        }

        ArrangerLoopState.Sample currentSample() {
            JsonObject request = new JsonObject();
            request.addProperty("op", "arrangerLoopState");
            request.addProperty("action", "state");
            ArrangerLoopState.Operation operation = new ArrangerLoopState.Operation(
                graph, request, extension.pumpTick, BUILD, extension.extensionInstanceId);
            check(operation.failure == null && operation.before != null,
                "The synthetic public Transport getters must provide a complete initial loop sample: "
                    + operation.result());
            return operation.before;
        }

        JsonObject setRequest(ArrangerLoopState.Sample before) {
            JsonObject expectedScope = new JsonObject();
            expectedScope.addProperty("project", (String)before.scope().get("application.projectName"));
            expectedScope.addProperty("projectRootId",
                (String)before.scope().get(ProjectIdentity.ROOT + ".channelId"));
            expectedScope.addProperty("buildId", BUILD);
            expectedScope.addProperty("extensionInstanceId", extension.extensionInstanceId);

            JsonObject expectedCurrent = new JsonObject();
            expectedCurrent.addProperty("startBeats", INITIAL_START);
            expectedCurrent.addProperty("durationBeats", INITIAL_DURATION);
            expectedCurrent.addProperty("enabled", false);

            JsonObject request = new JsonObject();
            request.addProperty("id", "offline-set-arranger-loop-api25-proxy");
            request.addProperty("deadline", System.currentTimeMillis() + 30_000L);
            request.addProperty("op", "arrangerLoopState");
            request.addProperty("action", "set");
            request.addProperty("context", before.context());
            request.add("expectedScope", expectedScope);
            request.add("expectedCurrent", expectedCurrent);
            request.addProperty("startBeats", REQUESTED_START);
            request.addProperty("endBeats", REQUESTED_END);
            request.addProperty("enabled", false);
            request.addProperty("confirm", true);
            request.addProperty("acknowledgeArrangerLoopChange", true);
            request.addProperty("dryRun", false);
            return request;
        }

        @Override public void close() {
            try { extension.network.client.close(); }
            catch (Exception error) {
                throw new AssertionError("Could not close the disconnected response-queue marker", error);
            }
            extension.network.client = null;
        }
    }

    private static void positiveStartSetterAndLaterReadback() throws Exception {
        try (Fixture fixture = new Fixture()) {
            ArrangerLoopState.Sample before = fixture.currentSample();
            check(before.loop().equals(Map.of(
                    "startBeats", INITIAL_START,
                    "durationBeats", INITIAL_DURATION,
                    "enabled", false)),
                "The initial synthetic loop state must match the guarded precondition");

            JsonObject request = fixture.setRequest(before);
            fixture.extension.execute(request);
            Extension.Pending pending = fixture.extension.pending;
            check(pending != null,
                "Extension.execute must dispatch the start setter and await readback");
            check(fixture.extension.network.output.isEmpty(),
                "The operation must wait for the two later getter samples");

            check(fixture.setters.size() == 1,
                "Only one public setter may be entered: " + fixture.setters);
            SetterCall call = fixture.setters.getFirst();
            check(START_PATH.equals(call.path()), "The single setter target must be arrangerLoopStart");
            check(call.method().getName().equals("set")
                    && call.method().getParameterTypes().length == 1
                    && call.method().getParameterTypes()[0] == double.class
                    && call.method().getDeclaringClass() == SettableDoubleValue.class,
                "The setter must use the exact public SettableDoubleValue.set(double) signature");
            check(call.arguments().length == 1
                    && call.arguments()[0] instanceof Number
                    && Double.compare(((Number)call.arguments()[0]).doubleValue(), REQUESTED_START) == 0,
                "The public API setter must receive only the requested start value");
            check(Double.compare((Double)fixture.values.get(DURATION_PATH), INITIAL_DURATION) == 0
                    && Boolean.FALSE.equals(fixture.values.get(ENABLED_PATH)),
                "The duration and enabled siblings must remain unchanged at dispatch");

            long dispatchTick = fixture.extension.pumpTick;
            fixture.extension.pumpTick = dispatchTick + 1;
            check(!pending.check().getAsBoolean(),
                "One later synthetic public getter tick is insufficient");
            check(fixture.extension.network.output.isEmpty(),
                "The first later getter tick must not produce a response");
            fixture.extension.pumpTick = dispatchTick + 2;
            check(pending.check().getAsBoolean(),
                "The second distinct later synthetic getter tick should finish the receipt");
            Object raw = pending.response().get();
            fixture.extension.pending = null;
            fixture.extension.respond(pending.id(), raw, pending.evidence());

            String serialized = fixture.extension.network.output.poll();
            check(serialized != null, "Expected one serialized Extension response");
            JsonObject envelope = JsonParser.parseString(serialized).getAsJsonObject();
            check("offline-set-arranger-loop-api25-proxy".equals(envelope.get("id").getAsString()),
                "Response ID must be preserved");
            check(fixture.extension.network.output.isEmpty(), "Expected exactly one response");
            JsonObject receipt = envelope.getAsJsonObject("result");

            check(receipt.get("success").getAsBoolean() && receipt.get("verified").getAsBoolean(),
                "Two later synthetic getter frames should verify the requested loop values: " + receipt);
            check("TARGET_STATE_VERIFIED".equals(receipt.get("state").getAsString()),
                "The receipt must identify the bounded verified state");
            check(receipt.get("executed").getAsBoolean()
                    && !receipt.get("executionUnknown").getAsBoolean(),
                "The one returned public setter must have known execution evidence");
            check(Boolean.FALSE.equals(receipt.get("writesUncertainUntilReload").getAsBoolean()),
                "A fully verified fixture write must not leave the uncertainty latch set");
            check(Boolean.TRUE.equals(receipt.get("noAutomaticRetry").getAsBoolean())
                    && Boolean.FALSE.equals(receipt.get("atomic").getAsBoolean()),
                "The receipt must preserve its no-retry and non-atomic scope");
            check(receipt.get("getterPasses").getAsInt() == 2
                    && receipt.get("totalGetterPasses").getAsInt() == 2,
                "The positive receipt must count exactly two later getter passes");
            check(receipt.get("verifiedStages").getAsInt() == 1
                    && receipt.getAsJsonArray("plannedSetters").size() == 1
                    && "startBeats".equals(receipt.getAsJsonArray("plannedSetters").get(0).getAsString()),
                "Only the startBeats stage may be planned and verified");

            JsonObject actual = receipt.getAsJsonObject("actual");
            JsonObject actualLoop = actual;
            JsonObject beforeState = receipt.getAsJsonObject("before");
            check(Double.compare(actualLoop.get("startBeats").getAsDouble(), REQUESTED_START) == 0,
                "The later synthetic getter sample must contain the requested start");
            check(Double.compare(actualLoop.get("durationBeats").getAsDouble(), INITIAL_DURATION) == 0
                    && Double.compare(beforeState.get("durationBeats").getAsDouble(), INITIAL_DURATION) == 0,
                "The loop duration must be unchanged in the later readback");
            check(Boolean.FALSE.equals(actualLoop.get("enabled").getAsBoolean())
                    && Boolean.FALSE.equals(beforeState.get("enabled").getAsBoolean()),
                "The loop enabled state must be unchanged in the later readback");
            check(Double.compare(actual.get("endBeats").getAsDouble(), REQUESTED_END) == 0,
                "The derived end must reflect the requested start plus unchanged duration");

            check(beforeState.getAsJsonObject("scope").equals(actual.getAsJsonObject("scope"))
                    && beforeState.getAsJsonObject("expectedScope").equals(actual.getAsJsonObject("expectedScope"))
                    && beforeState.get("scopeAnchor").equals(actual.get("scopeAnchor")),
                "Project root, project name, build, extension instance, and guard revisions must remain stable");
            JsonObject expectedScope = actual.getAsJsonObject("expectedScope");
            check(PROJECT.equals(expectedScope.get("project").getAsString())
                    && ROOT_ID.equals(expectedScope.get("projectRootId").getAsString())
                    && BUILD.equals(expectedScope.get("buildId").getAsString())
                    && fixture.extension.extensionInstanceId.equals(
                        expectedScope.get("extensionInstanceId").getAsString()),
                "The final scope must retain the exact synthetic project/root/build/instance binding");
            check(PROJECT.equals(fixture.projectName.get()) && ROOT_ID.equals(fixture.rootId.get()),
                "The independent synthetic project and root handles must remain unchanged");

            JsonObject apiEvidence = receipt.getAsJsonObject("nativeCallEvidence");
            check(apiEvidence != null && apiEvidence.get("available").getAsBoolean()
                    && apiEvidence.get("entered").getAsInt() == 1
                    && apiEvidence.get("returned").getAsInt() == 1,
                "The serialized receipt must report exactly one returned public API call");
            JsonArray effects = apiEvidence.getAsJsonArray("effects");
            check(effects != null && effects.size() == 1,
                "The public API evidence must contain exactly one effect");
            JsonObject effect = effects.get(0).getAsJsonObject();
            check(START_PATH.equals(effect.get("target").getAsString())
                    && "SettableDoubleValue.set(double)".equals(effect.get("apiCall").getAsString())
                    && effect.get("returned").getAsBoolean(),
                "The receipt must identify the one returned SettableDoubleValue.set(double) call");

            check(!receipt.has("nativeBitwigVerified")
                    && Boolean.FALSE.equals(receipt.get("audioVerified").getAsBoolean())
                    && Boolean.FALSE.equals(receipt.get("persistenceVerified").getAsBoolean())
                    && Boolean.FALSE.equals(receipt.get("playheadUnchangedVerified").getAsBoolean())
                    && Boolean.FALSE.equals(receipt.get("clipTimelineUnchangedVerified").getAsBoolean()),
                "The proxy receipt must not claim native, audio, persistence, playhead, or clip-timeline verification");
        }
    }

    private static void readOnlyStateThroughExtensionExecuteAndLaterFrames() throws Exception {
        try (Fixture fixture = new Fixture()) {
            JsonObject request = new JsonObject();
            request.addProperty("id", "offline-get-arranger-loop-api25-proxy");
            request.addProperty("deadline", System.currentTimeMillis() + 30_000L);
            request.addProperty("op", "arrangerLoopState");
            request.addProperty("action", "state");

            fixture.extension.execute(request);
            Extension.Pending pending = fixture.extension.pending;
            check(pending != null,
                "Extension.execute must route the read-only arranger-loop state operation through its pending readback path");
            check(fixture.extension.network.output.isEmpty(),
                "The API-25 state request must wait for later public getter frames");
            check(fixture.setters.isEmpty(),
                "The read-only arranger-loop state path must not enter any setter");

            long requestTick = fixture.extension.pumpTick;
            fixture.extension.pumpTick = requestTick + 1;
            check(!pending.check().getAsBoolean(),
                "One later synthetic getter frame must not complete the stable-state read");
            check(fixture.extension.network.output.isEmpty(),
                "The first later getter frame must not emit a response");
            fixture.extension.pumpTick = requestTick + 2;
            check(pending.check().getAsBoolean(),
                "The second distinct later synthetic getter frame should complete the read-only state request");

            Object raw = pending.response().get();
            fixture.extension.pending = null;
            fixture.extension.respond(pending.id(), raw, pending.evidence());
            String serialized = fixture.extension.network.output.poll();
            check(serialized != null && fixture.extension.network.output.isEmpty(),
                "The Extension.execute read path should emit exactly one response");
            JsonObject envelope = JsonParser.parseString(serialized).getAsJsonObject();
            check("offline-get-arranger-loop-api25-proxy".equals(envelope.get("id").getAsString()),
                "The read-only request ID must be preserved");
            JsonObject receipt = envelope.getAsJsonObject("result");
            check(receipt.get("success").getAsBoolean() && receipt.get("verified").getAsBoolean()
                    && Boolean.FALSE.equals(receipt.get("executed").getAsBoolean())
                    && Boolean.FALSE.equals(receipt.get("executionUnknown").getAsBoolean()),
                "The state read should return a verified receipt without any mutation execution");
            check(receipt.get("getterPasses").getAsInt() == 2
                    && receipt.get("totalGetterPasses").getAsInt() == 2
                    && Boolean.FALSE.equals(receipt.get("actualAfterLastSetterSampleAvailable").getAsBoolean()),
                "The read receipt should count exactly two later synthetic getter frames and no setter readback");

            JsonObject before = receipt.getAsJsonObject("before");
            JsonObject actual = receipt.getAsJsonObject("actual");
            for (JsonObject state : List.of(before, actual)) {
                check(Double.compare(state.get("startBeats").getAsDouble(), INITIAL_START) == 0
                        && Double.compare(state.get("durationBeats").getAsDouble(), INITIAL_DURATION) == 0
                        && Boolean.FALSE.equals(state.get("enabled").getAsBoolean())
                        && Double.compare(state.get("endBeats").getAsDouble(),
                            INITIAL_START + INITIAL_DURATION) == 0
                        && "quarter_notes_regardless_of_time_signature".equals(state.get("unit").getAsString()),
                    "Both read samples must preserve the synthetic arranger-loop values and quarter-note unit");
            }
            check(before.getAsJsonObject("scope").equals(actual.getAsJsonObject("scope"))
                    && before.getAsJsonObject("expectedScope").equals(actual.getAsJsonObject("expectedScope"))
                    && before.get("scopeAnchor").equals(actual.get("scopeAnchor"))
                    && before.get("context").equals(actual.get("context")),
                "The two later frames must retain project, root, build, extension, guard, and loop context");
            JsonObject expectedScope = actual.getAsJsonObject("expectedScope");
            check(PROJECT.equals(expectedScope.get("project").getAsString())
                    && ROOT_ID.equals(expectedScope.get("projectRootId").getAsString())
                    && BUILD.equals(expectedScope.get("buildId").getAsString())
                    && fixture.extension.extensionInstanceId.equals(
                        expectedScope.get("extensionInstanceId").getAsString()),
                "The readback scope must retain the exact synthetic project/root/build/extension identity");

            JsonObject getterEvidence = receipt.getAsJsonObject("getterReadEvidence");
            check(getterEvidence.get("entered").getAsInt() > 0
                    && getterEvidence.get("entered").getAsInt() == getterEvidence.get("returned").getAsInt()
                    && !getterEvidence.get("executionUnknown").getAsBoolean(),
                "Public getter calls must all have returned without an unknown read");
            JsonObject apiEvidence = receipt.getAsJsonObject("nativeCallEvidence");
            check(apiEvidence.get("available").getAsBoolean()
                    && apiEvidence.get("entered").getAsInt() == 0
                    && apiEvidence.get("returned").getAsInt() == 0
                    && fixture.setters.isEmpty(),
                "The API call receipt and fixture must show a read-only path with no public setter entry");
            check(Boolean.FALSE.equals(receipt.get("audioVerified").getAsBoolean())
                    && Boolean.FALSE.equals(receipt.get("persistenceVerified").getAsBoolean())
                    && Boolean.FALSE.equals(receipt.get("playheadUnchangedVerified").getAsBoolean())
                    && Boolean.FALSE.equals(receipt.get("clipTimelineUnchangedVerified").getAsBoolean())
                    && !receipt.has("nativeBitwigVerified"),
                "Synthetic read evidence must not claim native, audio, persistence, playhead, or clip-timeline proof");
        }
    }

    public static void main(String[] args) throws Exception {
        readOnlyStateThroughExtensionExecuteAndLaterFrames();
        positiveStartSetterAndLaterReadback();
        System.out.println("SetArrangerLoopApi25ProxyTest: Extension.execute read-only arranger-loop state uses two later synthetic getter frames, project/root/build/extension scope, and zero setters; positive start setter separately verifies two synthetic readback ticks; no native/audio/persistence proof");
    }
}
