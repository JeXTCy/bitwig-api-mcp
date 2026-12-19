package de.jextcy.bitwigmcp;

import com.bitwig.extension.callback.*;
import com.bitwig.extension.controller.api.*;
import com.bitwig.extension.controller.api.Parameter;
import com.google.gson.*;
import java.io.IOException;
import java.lang.reflect.*;
import java.net.Socket;
import java.util.*;

/** Offline API-25 proxy coverage for Extension.execute -> performanceMix state and setter paths. */
public final class PerformanceMixStateApi25ProxyTest {
    private static final String PROJECT = "Offline Track Crossfade State API-25 Proxy";
    private static final String ROOT_ID = "offline-crossfade-root";
    private static final String TRACK_ID = "offline-crossfade-track";
    private static final String TRACK_PATH = "cursorTrack";
    private static final String MODE_PATH = TRACK_PATH + ".crossFadeMode";
    private static final String MODE = "AB";
    private static final String BUILD = "c".repeat(64);
    private static final String REQUEST_ID = "offline-track-crossfade-state-api25";

    private record Call(String path, String method) {}
    private record SetterCall(String path, String method, Class<?> declaringClass, Object[] arguments) {}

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
            PerformanceMixStateApi25ProxyTest.class.getClassLoader(), new Class<?>[] {api}, handler);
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
        final Map<Call,Integer> calls = new LinkedHashMap<>();
        final Map<String,Object> handles = new LinkedHashMap<>();
        final List<SetterCall> setterCalls = new ArrayList<>();
        final Map<String,Object> stagedCallbacks = new LinkedHashMap<>();
        final Application application;
        final CursorTrack track;
        private final boolean allowCrossfadeSetter;

        Fixture() {
            this(false);
        }

        Fixture(boolean allowCrossfadeSetter) {
            this.allowCrossfadeSetter = allowCrossfadeSetter;
            ControllerHost host = proxy(ControllerHost.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName()))
                    return objectMethod(receiver, method, args, "synthetic ControllerHost");
                if (method.getName().equals("scheduleTask")) return null;
                throw new AssertionError("Unexpected ControllerHost call: " + method.getName());
            });
            extension = new Extension(new Definition(), host);
            graph = extension.graph;
            extension.buildId = BUILD;

            StringValue projectName = registerValue("application.projectName", StringValue.class, PROJECT);
            application = proxy(Application.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName()))
                    return objectMethod(receiver, method, args, "synthetic Application");
                if (method.getName().equals("projectName")) {
                    called("application", method.getName());
                    return projectName;
                }
                throw new AssertionError("Unexpected Application API call: " + method.getName());
            });
            extension.application = application;
            graph.register("application", application, 0);

            registerValue(ProjectIdentity.ROOT + ".channelId", StringValue.class, ROOT_ID);
            registerValue(ProjectIdentity.ROOT + ".exists", BooleanValue.class, true);
            registerValue("transport.exists", BooleanValue.class, true);
            registerValue("transport.isPlaying", BooleanValue.class, false);
            registerValue("transport.isArrangerRecordEnabled", BooleanValue.class, false);
            registerValue("transport.isArrangerAutomationWriteEnabled", BooleanValue.class, false);
            registerValue("transport.isClipLauncherAutomationWriteEnabled", BooleanValue.class, false);

            registerValue(TRACK_PATH + ".channelId", StringValue.class, TRACK_ID);
            registerValue(TRACK_PATH + ".exists", BooleanValue.class, true);
            registerValue(TRACK_PATH + ".name", SettableStringValue.class, "Synthetic Bound Track");
            registerValue(TRACK_PATH + ".position", IntegerValue.class, 2);
            SettableEnumValue crossFadeMode = registerValue(MODE_PATH, SettableEnumValue.class, MODE);

            track = proxy(CursorTrack.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName()))
                    return objectMethod(receiver, method, args, "synthetic bound CursorTrack");
                called(TRACK_PATH, method.getName());
                return switch (method.getName()) {
                    case "exists" -> handles.get(TRACK_PATH + ".exists");
                    case "channelId" -> handles.get(TRACK_PATH + ".channelId");
                    case "name" -> handles.get(TRACK_PATH + ".name");
                    case "position" -> handles.get(TRACK_PATH + ".position");
                    case "crossFadeMode" -> crossFadeMode;
                    default -> throw new AssertionError(
                        "Unexpected CursorTrack API call: " + method.getName());
                };
            });
            graph.register(TRACK_PATH, track, 0);

            // Bind only the requested track profile. The public values and identity guards
            // are all registered and observed before Operation samples them.
            graph.performanceMixBindings.put("track", new PerformanceMixState.Binding(graph, "track"));
            states.get(MODE_PATH).publish(MODE);
            // Exclude graph registration and binding construction from execute-only call counts.
            calls.clear();

            // A disconnected, local response marker lets Extension.execute queue a JSON receipt.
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
                        if (!allowCrossfadeSetter || !path.equals(MODE_PATH)
                                || method.getDeclaringClass() != SettableEnumValue.class
                                || args == null || args.length != 1 || !(args[0] instanceof String))
                            throw new AssertionError(
                                "Unexpected performance-mix setter at " + path + ": " + method);
                        setterCalls.add(new SetterCall(path, method.getName(), method.getDeclaringClass(),
                            args.clone()));
                        stagedCallbacks.put(path, args[0]);
                        return null;
                    }
                    case "setImmediately" ->
                        throw new AssertionError("Unexpected performance-mix setter at " + path + ": " + method);
                    default -> throw new AssertionError(
                        "Unexpected " + api.getSimpleName() + " call at " + path + ": " + method.getName());
                }
            });
            handles.put(path, handle);
            graph.register(path, handle, 0);
            state.publish(initial);
            return handle;
        }

        private void called(String path, String method) {
            calls.merge(new Call(path, method), 1, Integer::sum);
        }

        JsonObject request() {
            return request("track", "state");
        }

        JsonObject request(String profile, String action) {
            JsonObject request = new JsonObject();
            request.addProperty("id", REQUEST_ID);
            request.addProperty("deadline", System.currentTimeMillis() + 30_000L);
            request.addProperty("op", "performanceMix");
            request.addProperty("profile", profile);
            request.addProperty("action", action);
            return request;
        }

        void publishStagedCallbacks() {
            for (var entry : stagedCallbacks.entrySet()) {
                ValueState state = states.get(entry.getKey());
                check(state != null, "A synthetic setter may publish only its registered callback path");
                state.publish(entry.getValue());
            }
            stagedCallbacks.clear();
        }

        int calls(String path, String method) {
            return calls.getOrDefault(new Call(path, method), 0);
        }

        @Override public void close() throws IOException {
            responseQueueMarker.close();
        }
    }

    /** Synthetic public Transport/Parameter graph for the project performance-mix profile. */
    private static final class ProjectFixture implements AutoCloseable {
        private static final String PROJECT_PATH = "Offline Project Performance Mix API-25 Proxy";
        private static final String CROSSFADE_PATH = "transport.crossfade";
        private static final String DISPLAY_PATH = CROSSFADE_PATH + ".displayedValue";
        private static final String FILL_PATH = "transport.isFillModeActive";
        private static final double INITIAL_CROSSFADE = 0.42d;
        private static final String INITIAL_DISPLAY = "42%";

        final Extension extension;
        final Graph graph;
        final Socket responseQueueMarker = new Socket();
        final Map<String,ValueState> states = new LinkedHashMap<>();
        final Map<Call,Integer> calls = new LinkedHashMap<>();
        final Map<String,Object> handles = new LinkedHashMap<>();
        final List<SetterCall> setterCalls = new ArrayList<>();
        final Map<String,Object> stagedCallbacks = new LinkedHashMap<>();
        final boolean allowCrossfadeSetter;
        final Parameter crossfadeParameter;

        ProjectFixture(boolean allowCrossfadeSetter) {
            this.allowCrossfadeSetter = allowCrossfadeSetter;
            ControllerHost host = proxy(ControllerHost.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName()))
                    return objectMethod(receiver, method, args, "synthetic ControllerHost");
                if (method.getName().equals("scheduleTask")) return null;
                throw new AssertionError("Unexpected ControllerHost call: " + method.getName());
            });
            extension = new Extension(new Definition(), host);
            graph = extension.graph;
            extension.buildId = BUILD;

            StringValue projectName = registerValue("application.projectName", StringValue.class, PROJECT_PATH);
            Application application = proxy(Application.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName()))
                    return objectMethod(receiver, method, args, "synthetic Application");
                if (method.getName().equals("projectName")) {
                    called("application", method.getName());
                    return projectName;
                }
                throw new AssertionError("Unexpected Application API call: " + method.getName());
            });
            extension.application = application;
            graph.register("application", application, 0);

            registerValue(ProjectIdentity.ROOT + ".channelId", StringValue.class, ROOT_ID);
            registerValue(ProjectIdentity.ROOT + ".exists", BooleanValue.class, true);
            registerValue("transport.exists", BooleanValue.class, true);
            registerValue("transport.isPlaying", BooleanValue.class, false);
            registerValue("transport.isArrangerRecordEnabled", BooleanValue.class, false);
            registerValue("transport.isArrangerAutomationWriteEnabled", BooleanValue.class, false);
            registerValue("transport.isClipLauncherAutomationWriteEnabled", BooleanValue.class, false);
            registerValue("transport.crossfade.exists", BooleanValue.class, true);
            SettableBooleanValue fillActive = registerValue(FILL_PATH, SettableBooleanValue.class, false);
            StringValue display = registerValue(DISPLAY_PATH, StringValue.class, INITIAL_DISPLAY);

            ValueState crossfadeState = new ValueState(CROSSFADE_PATH, INITIAL_CROSSFADE);
            states.put(CROSSFADE_PATH, crossfadeState);
            SettableRangedValue crossfadeValue = proxy(SettableRangedValue.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName()))
                    return objectMethod(receiver, method, args, "synthetic SettableRangedValue " + CROSSFADE_PATH);
                switch (method.getName()) {
                    case "markInterested" -> { return null; }
                    case "addValueObserver" -> { crossfadeState.observers.add(args[0]); return null; }
                    case "get" -> {
                        called(CROSSFADE_PATH, method.getName());
                        return crossfadeState.current;
                    }
                    case "displayedValue" -> {
                        called(CROSSFADE_PATH, method.getName());
                        return display;
                    }
                    case "setImmediately" -> {
                        if (!allowCrossfadeSetter || method.getDeclaringClass() != SettableRangedValue.class
                                || args == null || args.length != 1 || !(args[0] instanceof Number))
                            throw new AssertionError("Unexpected synthetic crossfade setter: " + method);
                        setterCalls.add(new SetterCall(CROSSFADE_PATH, method.getName(),
                            method.getDeclaringClass(), args.clone()));
                        stagedCallbacks.put(CROSSFADE_PATH, ((Number)args[0]).doubleValue());
                        return null;
                    }
                    case "set" -> throw new AssertionError(
                        "The public crossfade path must use setImmediately(double), not set(double)");
                    default -> throw new AssertionError(
                        "Unexpected SettableRangedValue call at " + CROSSFADE_PATH + ": " + method.getName());
                }
            });
            crossfadeParameter = proxy(Parameter.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName()))
                    return objectMethod(receiver, method, args, "synthetic Parameter " + CROSSFADE_PATH);
                return switch (method.getName()) {
                    case "value" -> {
                        called(CROSSFADE_PATH, method.getName());
                        yield crossfadeValue;
                    }
                    case "exists" -> handles.get("transport.crossfade.exists");
                    default -> throw new AssertionError(
                        "Unexpected Parameter API call: " + method.getName());
                };
            });
            handles.put(CROSSFADE_PATH, crossfadeParameter);

            Transport transport = proxy(Transport.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName()))
                    return objectMethod(receiver, method, args, "synthetic Transport");
                called("transport", method.getName());
                return switch (method.getName()) {
                    case "exists" -> handles.get("transport.exists");
                    case "isPlaying" -> handles.get("transport.isPlaying");
                    case "isArrangerRecordEnabled" -> handles.get("transport.isArrangerRecordEnabled");
                    case "isArrangerAutomationWriteEnabled" -> handles.get("transport.isArrangerAutomationWriteEnabled");
                    case "isClipLauncherAutomationWriteEnabled" -> handles.get("transport.isClipLauncherAutomationWriteEnabled");
                    case "crossfade" -> crossfadeParameter;
                    case "isFillModeActive" -> fillActive;
                    default -> throw new AssertionError(
                        "Unexpected Transport API call: " + method.getName());
                };
            });
            graph.register("transport", transport, 0);
            graph.register(CROSSFADE_PATH, crossfadeParameter, 0);
            graph.performanceMixBindings.put("project", new PerformanceMixState.Binding(graph, "project"));

            // Publish synthetic callbacks only after Graph and Operation observers exist.
            for (var entry : states.entrySet()) entry.getValue().publish(entry.getValue().current);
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
                    case "set", "setImmediately" ->
                        throw new AssertionError("Unexpected synthetic setter at " + path + ": " + method);
                    default -> throw new AssertionError(
                        "Unexpected " + api.getSimpleName() + " call at " + path + ": " + method.getName());
                }
            });
            handles.put(path, handle);
            graph.register(path, handle, 0);
            state.publish(initial);
            return handle;
        }

        private void called(String path, String method) {
            calls.merge(new Call(path, method), 1, Integer::sum);
        }

        JsonObject request(String action) {
            JsonObject request = new JsonObject();
            request.addProperty("id", REQUEST_ID);
            request.addProperty("deadline", System.currentTimeMillis() + 30_000L);
            request.addProperty("op", "performanceMix");
            request.addProperty("profile", "project");
            request.addProperty("action", action);
            return request;
        }

        void publishStagedCallbacks() {
            for (var entry : stagedCallbacks.entrySet()) {
                ValueState state = states.get(entry.getKey());
                check(state != null, "A synthetic setter may publish only its registered callback path");
                state.publish(entry.getValue());
                if (entry.getKey().equals(CROSSFADE_PATH)) {
                    ValueState displayState = states.get(DISPLAY_PATH);
                    check(displayState != null, "The synthetic crossfade display path must remain registered");
                    double normalized = ((Number)entry.getValue()).doubleValue();
                    displayState.publish(String.format(Locale.ROOT, "%.0f%%", normalized * 100.0));
                }
            }
            stagedCallbacks.clear();
        }

        int calls(String path, String method) {
            return calls.getOrDefault(new Call(path, method), 0);
        }

        @Override public void close() throws IOException {
            responseQueueMarker.close();
        }
    }

    private static JsonObject takeResponse(Extension extension) {
        String line = extension.network.output.poll();
        check(line != null && extension.network.output.isEmpty(),
            "Extension.execute should queue exactly one local read receipt");
        JsonObject envelope = JsonParser.parseString(line).getAsJsonObject();
        check(REQUEST_ID.equals(envelope.get("id").getAsString()),
            "The response ID must match the read request");
        return envelope.getAsJsonObject("result");
    }

    private static JsonObject executeStableStateRead(Extension extension, JsonObject request) throws Exception {
        extension.execute(request);
        Extension.Pending pending = extension.pending;
        check(pending != null && extension.network.output.isEmpty(),
            "A state read must wait for later public getter frames");
        long startTick = extension.pumpTick;
        extension.pumpTick = startTick + 1;
        check(!pending.check().getAsBoolean(),
            "One later synthetic controller tick must not complete a stable state read");
        extension.pumpTick = startTick + 2;
        check(pending.check().getAsBoolean(),
            "The second distinct later synthetic controller tick should complete the state read");
        Object raw = pending.response().get();
        extension.pending = null;
        extension.respond(pending.id(), raw, pending.evidence());
        return takeResponse(extension);
    }

    private static JsonObject executeStableWrite(Extension extension, Runnable publishSyntheticCallbacks)
            throws Exception {
        Extension.Pending pending = extension.pending;
        check(pending != null && extension.network.output.isEmpty(),
            "A setter path must wait for later public getter frames");
        long dispatchTick = extension.pumpTick;
        extension.pumpTick = dispatchTick + 1;
        check(!pending.check().getAsBoolean(),
            "The setter receipt must not complete on the first later synthetic tick");
        publishSyntheticCallbacks.run();
        extension.pumpTick = dispatchTick + 2;
        check(!pending.check().getAsBoolean(),
            "One synthetic callback frame after the setter is not a stable readback");
        extension.pumpTick = dispatchTick + 3;
        check(pending.check().getAsBoolean(),
            "Two distinct later synthetic getter frames should complete the setter receipt");
        Object raw = pending.response().get();
        extension.pending = null;
        extension.respond(pending.id(), raw, pending.evidence());
        return takeResponse(extension);
    }

    private static JsonObject performanceMixSetRequest(JsonObject stateReceipt, String field, JsonElement desired) {
        JsonObject state = stateReceipt.getAsJsonObject("actual");
        JsonObject request = new JsonObject();
        request.addProperty("id", REQUEST_ID);
        request.addProperty("deadline", System.currentTimeMillis() + 30_000L);
        request.addProperty("op", "performanceMix");
        request.addProperty("profile", state.get("profile").getAsString());
        request.addProperty("action", "set");
        request.addProperty("context", state.get("context").getAsString());
        request.add("expectedScope", state.getAsJsonObject("expectedScope").deepCopy());
        request.add("expectedCurrent", state.getAsJsonObject("values").deepCopy());
        if (state.has("trackId")) request.addProperty("expectedTrackId", state.get("trackId").getAsString());
        JsonObject changes = new JsonObject();
        changes.add(field, desired.deepCopy());
        request.add("changes", changes);
        request.addProperty("confirm", true);
        request.addProperty("acknowledgePerformanceMixChange", true);
        request.addProperty("dryRun", false);
        return request;
    }

    private static JsonObject executeProjectStateRead(ProjectFixture fixture) throws Exception {
        JsonObject receipt = executeStableStateRead(fixture.extension, fixture.request("state"));
        check(receipt.get("success").getAsBoolean() && receipt.get("verified").getAsBoolean()
                && Boolean.FALSE.equals(receipt.get("executed").getAsBoolean())
                && Boolean.FALSE.equals(receipt.get("executionUnknown").getAsBoolean())
                && "TARGET_STATE_VERIFIED".equals(receipt.get("state").getAsString())
                && "project".equals(receipt.get("profile").getAsString())
                && receipt.get("getterPasses").getAsInt() == 2,
            "The project state receipt must report only two later synthetic public getter frames");
        JsonObject before = receipt.getAsJsonObject("before");
        JsonObject actual = receipt.getAsJsonObject("actual");
        JsonObject beforeValues = before.getAsJsonObject("values");
        JsonObject actualValues = actual.getAsJsonObject("values");
        check(beforeValues.size() == 2 && actualValues.size() == 2
                && Double.compare(beforeValues.get("crossfadeNormalized").getAsDouble(),
                    ProjectFixture.INITIAL_CROSSFADE) == 0
                && Double.compare(actualValues.get("crossfadeNormalized").getAsDouble(),
                    ProjectFixture.INITIAL_CROSSFADE) == 0
                && Boolean.FALSE.equals(beforeValues.get("fillActive").getAsBoolean())
                && Boolean.FALSE.equals(actualValues.get("fillActive").getAsBoolean()),
            "The project profile must read the public crossfade and fill values only");
        JsonObject beforeScope = before.getAsJsonObject("scope");
        JsonObject actualScope = actual.getAsJsonObject("scope");
        check(ProjectFixture.PROJECT_PATH.equals(actualScope.get("application.projectName").getAsString())
                && ROOT_ID.equals(actualScope.get(ProjectIdentity.ROOT + ".channelId").getAsString())
                && Boolean.TRUE.equals(actualScope.get("transport.crossfade.exists").getAsBoolean())
                && beforeScope.equals(actualScope),
            "The project profile must retain the same project, root, transport, and crossfade binding");
        check(ProjectFixture.INITIAL_DISPLAY.equals(actual.get("crossfadeDisplay").getAsString())
                && Boolean.FALSE.equals(actual.get("displayCorrelationVerified").getAsBoolean())
                && Boolean.FALSE.equals(actual.get("crossfadeCurveOrMixLawVerified").getAsBoolean())
                && Boolean.FALSE.equals(receipt.get("audioVerified").getAsBoolean())
                && Boolean.FALSE.equals(receipt.get("persistenceVerified").getAsBoolean())
                && !receipt.has("nativeBitwigVerified"),
            "The synthetic project read must not claim display correlation, curve, audio, persistence, or native proof");
        check(fixture.calls("transport", "crossfade") == 5
                && fixture.calls("transport", "isFillModeActive") == 5
                && fixture.calls(ProjectFixture.CROSSFADE_PATH, "get") == 5
                && fixture.calls(ProjectFixture.FILL_PATH, "get") == 5
                && fixture.setterCalls.isEmpty(),
            "Five project captures must use public getters only and must not enter a setter");
        return receipt;
    }

    private static void executeProjectStateReadAndVerifyScope() throws Exception {
        try (ProjectFixture fixture = new ProjectFixture(false)) {
            JsonObject receipt = executeProjectStateRead(fixture);
            check(fixture.extension.network.output.isEmpty(),
                "The project state request should queue exactly one local response that the helper consumed");
        }
    }

    private static void executeProjectCrossfadeSetAndVerifyLaterReadback() throws Exception {
        try (ProjectFixture fixture = new ProjectFixture(true)) {
            JsonObject beforeReceipt = executeProjectStateRead(fixture);
            fixture.calls.clear();
            JsonObject request = performanceMixSetRequest(
                beforeReceipt, "crossfadeNormalized", new JsonPrimitive(0.75d));
            fixture.extension.execute(request);
            Extension.Pending pending = fixture.extension.pending;
            check(pending != null && fixture.extension.network.output.isEmpty(),
                "Extension.execute should retain the project crossfade operation for later public getter frames");
            check(fixture.setterCalls.size() == 1,
                "Exactly one project crossfade setter should be dispatched: " + fixture.setterCalls);
            SetterCall setter = fixture.setterCalls.getFirst();
            check(ProjectFixture.CROSSFADE_PATH.equals(setter.path())
                    && "setImmediately".equals(setter.method())
                    && setter.declaringClass() == SettableRangedValue.class
                    && setter.arguments().length == 1
                    && setter.arguments()[0] instanceof Number
                    && Double.compare(((Number)setter.arguments()[0]).doubleValue(), 0.75d) == 0,
                "The public API dispatch must be exactly SettableRangedValue.setImmediately(0.75)");
            check(Double.compare(((Number)fixture.states.get(ProjectFixture.CROSSFADE_PATH).current).doubleValue(),
                    ProjectFixture.INITIAL_CROSSFADE) == 0
                    && fixture.stagedCallbacks.size() == 1,
                "The synthetic target value must remain unchanged until a later callback is published");

            JsonObject receipt = executeStableWrite(fixture.extension, fixture::publishStagedCallbacks);
            JsonObject before = receipt.getAsJsonObject("before");
            JsonObject actual = receipt.getAsJsonObject("actual");
            JsonObject actualValues = actual.getAsJsonObject("values");
            check(receipt.get("success").getAsBoolean() && receipt.get("verified").getAsBoolean()
                    && Boolean.TRUE.equals(receipt.get("executed").getAsBoolean())
                    && Boolean.FALSE.equals(receipt.get("executionUnknown").getAsBoolean())
                    && "TARGET_STATE_VERIFIED".equals(receipt.get("state").getAsString())
                    && "project".equals(receipt.get("profile").getAsString())
                    && receipt.get("verifiedStages").getAsInt() == 1
                    && receipt.getAsJsonArray("plannedSetters").size() == 1
                    && "crossfadeNormalized".equals(receipt.getAsJsonArray("plannedSetters").get(0).getAsString()),
                "The project config receipt must acknowledge one setter and a later bounded state readback");
            check(Double.compare(actualValues.get("crossfadeNormalized").getAsDouble(), 0.75d) == 0
                    && Boolean.FALSE.equals(actualValues.get("fillActive").getAsBoolean())
                    && "75%".equals(actual.get("crossfadeDisplay").getAsString())
                    && before.getAsJsonObject("scope").equals(actual.getAsJsonObject("scope")),
                "The later synthetic capture must read the requested value and unchanged fill/project scope");
            check(receipt.get("getterPasses").getAsInt() == 2
                    && Boolean.FALSE.equals(receipt.get("audioVerified").getAsBoolean())
                    && Boolean.FALSE.equals(receipt.get("persistenceVerified").getAsBoolean())
                    && Boolean.FALSE.equals(receipt.get("atomic").getAsBoolean())
                    && !receipt.has("nativeBitwigVerified"),
                "The fixture must not promote synthetic readback to audio, persistence, atomicity, or native proof");
            check(fixture.setterCalls.size() == 1 && fixture.extension.network.output.isEmpty(),
                "The local execute request should produce one setter call and one consumed response");
        }
    }

    private static void executeTrackCrossfadeSetAndVerifyLaterReadback() throws Exception {
        try (Fixture fixture = new Fixture(true)) {
            JsonObject beforeReceipt = executeStableStateRead(fixture.extension, fixture.request());
            fixture.calls.clear();
            JsonObject request = performanceMixSetRequest(
                beforeReceipt, "crossFadeMode", new JsonPrimitive("B"));
            fixture.extension.execute(request);
            Extension.Pending pending = fixture.extension.pending;
            check(pending != null && fixture.extension.network.output.isEmpty(),
                "Extension.execute should retain the track crossfade operation for later public getter frames");
            check(fixture.setterCalls.size() == 1,
                "Exactly one track crossfade setter should be dispatched: " + fixture.setterCalls);
            SetterCall setter = fixture.setterCalls.getFirst();
            check(MODE_PATH.equals(setter.path()) && "set".equals(setter.method())
                    && setter.declaringClass() == SettableEnumValue.class
                    && setter.arguments().length == 1 && "B".equals(setter.arguments()[0]),
                "The public API dispatch must be exactly SettableEnumValue.set(\"B\")");
            check(MODE.equals(fixture.states.get(MODE_PATH).current)
                    && fixture.stagedCallbacks.size() == 1,
                "The synthetic enum value must remain unchanged until a later callback is published");

            JsonObject receipt = executeStableWrite(fixture.extension, fixture::publishStagedCallbacks);
            JsonObject before = receipt.getAsJsonObject("before");
            JsonObject actual = receipt.getAsJsonObject("actual");
            check(receipt.get("success").getAsBoolean() && receipt.get("verified").getAsBoolean()
                    && Boolean.TRUE.equals(receipt.get("executed").getAsBoolean())
                    && Boolean.FALSE.equals(receipt.get("executionUnknown").getAsBoolean())
                    && "TARGET_STATE_VERIFIED".equals(receipt.get("state").getAsString())
                    && "track".equals(receipt.get("profile").getAsString())
                    && receipt.get("verifiedStages").getAsInt() == 1,
                "The track config receipt must acknowledge one setter and a later bounded state readback");
            check("AB".equals(before.getAsJsonObject("values").get("crossFadeMode").getAsString())
                    && "B".equals(actual.getAsJsonObject("values").get("crossFadeMode").getAsString())
                    && TRACK_ID.equals(actual.get("trackId").getAsString())
                    && before.getAsJsonObject("scope").equals(actual.getAsJsonObject("scope")),
                "The later synthetic capture must read the requested enum on the same bound project/track scope");
            check(receipt.get("getterPasses").getAsInt() == 2
                    && Boolean.FALSE.equals(receipt.get("audioVerified").getAsBoolean())
                    && Boolean.FALSE.equals(receipt.get("persistenceVerified").getAsBoolean())
                    && !receipt.has("nativeBitwigVerified"),
                "The track fixture must not promote enum readback to audio, persistence, or native proof");
            check(fixture.setterCalls.size() == 1 && fixture.extension.network.output.isEmpty(),
                "The local execute request should produce one setter call and one consumed response");
        }
    }

    private static void executeTrackStateReadAndVerifyScope() throws Exception {
        try (Fixture fixture = new Fixture()) {
            fixture.extension.execute(fixture.request());
            Extension.Pending pending = fixture.extension.pending;
            check(pending != null,
                "Extension.execute must wait for later stable public getter frames");
            check(fixture.extension.network.output.isEmpty(),
                "No state receipt may be emitted before the later getter frames");

            long startTick = fixture.extension.pumpTick;
            fixture.extension.pumpTick = startTick + 1;
            check(!pending.check().getAsBoolean(),
                "One later synthetic controller tick must not complete the stable state read");
            fixture.extension.pumpTick = startTick + 2;
            check(pending.check().getAsBoolean(),
                "The second distinct later synthetic controller tick should complete the read");

            Object raw = pending.response().get();
            fixture.extension.pending = null;
            fixture.extension.respond(pending.id(), raw, pending.evidence());
            JsonObject receipt = takeResponse(fixture.extension);

            check(receipt.get("success").getAsBoolean() && receipt.get("verified").getAsBoolean()
                    && Boolean.FALSE.equals(receipt.get("executed").getAsBoolean())
                    && Boolean.FALSE.equals(receipt.get("executionUnknown").getAsBoolean()),
                "The API-25 fixture must report only the bounded read and no mutation");
            check("TARGET_STATE_VERIFIED".equals(receipt.get("state").getAsString())
                    && "track".equals(receipt.get("profile").getAsString())
                    && receipt.get("getterPasses").getAsInt() == 2,
                "The read receipt must preserve the track profile and two later stable getter frames");

            JsonObject before = receipt.getAsJsonObject("before");
            JsonObject actual = receipt.getAsJsonObject("actual");
            check(before.get("context").equals(actual.get("context")),
                "The selected track's scoped state must remain identical across the later read frames");
            JsonObject beforeValues = before.getAsJsonObject("values");
            JsonObject actualValues = actual.getAsJsonObject("values");
            check(beforeValues.size() == 1 && actualValues.size() == 1
                    && MODE.equals(beforeValues.get("crossFadeMode").getAsString())
                    && MODE.equals(actualValues.get("crossFadeMode").getAsString()),
                "Only the bound public crossFadeMode enum value should be sampled");

            JsonObject beforeScope = before.getAsJsonObject("scope");
            JsonObject actualScope = actual.getAsJsonObject("scope");
            check(PROJECT.equals(actualScope.get("application.projectName").getAsString())
                    && ROOT_ID.equals(actualScope.get(ProjectIdentity.ROOT + ".channelId").getAsString())
                    && TRACK_ID.equals(actualScope.get(TRACK_PATH + ".channelId").getAsString())
                    && "Synthetic Bound Track".equals(actualScope.get(TRACK_PATH + ".name").getAsString())
                    && actualScope.get(TRACK_PATH + ".position").getAsInt() == 2
                    && Boolean.TRUE.equals(actualScope.get(TRACK_PATH + ".exists").getAsBoolean()),
                "The result must retain the requested track and project identity guards");
            check(beforeScope.equals(actualScope),
                "Project, root, transport, and bound track guards must be unchanged between samples");
            check(TRACK_ID.equals(actual.get("trackId").getAsString()),
                "The receipt track ID must come from the exact registered cursorTrack binding");

            check(fixture.calls(TRACK_PATH, "crossFadeMode") == 5,
                "The bound CursorTrack.crossFadeMode() handle must be rebound in all five execute-time captures");
            check(fixture.calls(MODE_PATH, "get") == 5,
                "The public EnumValue getter must run once in the initial and each of four later captures");
            for (String method : List.of("channelId", "exists", "name", "position"))
                check(fixture.calls(TRACK_PATH, method) >= 5,
                    "The bound Track identity API must be rechecked on all five captures: " + method);
            check(fixture.calls("application", "projectName") == 1
                    && fixture.calls("application.projectName", "get") == 6,
                "Preflight plus five sample captures should read the bound Application.projectName value six times");

            JsonObject getterEvidence = receipt.getAsJsonObject("getterReadEvidence");
            check(getterEvidence.get("entered").getAsInt() > 0
                    && getterEvidence.get("entered").getAsInt() == getterEvidence.get("returned").getAsInt()
                    && !getterEvidence.get("executionUnknown").getAsBoolean(),
                "Every instrumented public guard getter should return within this synthetic fixture");
            check(Boolean.FALSE.equals(actual.get("crossfadeCurveOrMixLawVerified").getAsBoolean())
                    && Boolean.FALSE.equals(receipt.get("allTrackAssignmentsVerified").getAsBoolean())
                    && Boolean.FALSE.equals(receipt.get("audioVerified").getAsBoolean())
                    && Boolean.FALSE.equals(receipt.get("persistenceVerified").getAsBoolean())
                    && !receipt.has("nativeBitwigVerified"),
                "The proxy read must not claim routing, audio, all-track, persistence, or native verification");
            check(fixture.extension.network.output.isEmpty(),
                "Only one local API-25 proxy response should be queued");
        }
    }

    public static void main(String[] args) throws Exception {
        executeTrackStateReadAndVerifyScope();
        executeProjectStateReadAndVerifyScope();
        executeProjectCrossfadeSetAndVerifyLaterReadback();
        executeTrackCrossfadeSetAndVerifyLaterReadback();
        System.out.println("PerformanceMixStateApi25ProxyTest: Extension.execute reads project/track performanceMix state and dispatches one project ranged setter plus one bound track enum setter with later synthetic readbacks; no routing, audio, persistence, or native proof");
    }
}
