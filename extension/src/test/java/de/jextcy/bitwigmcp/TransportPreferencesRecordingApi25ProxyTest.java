package de.jextcy.bitwigmcp;

import com.bitwig.extension.callback.*;
import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.lang.reflect.*;
import java.net.Socket;
import java.util.*;

/** Offline API-25 proxy coverage for Extension.execute -> recording preference state and set. */
public final class TransportPreferencesRecordingApi25ProxyTest {
    private static final String PROJECT = "Offline Recording Preferences API-25 Proxy";
    private static final String ROOT_ID = "offline-recording-preferences-root";
    private static final String BUILD = "a".repeat(64);
    private static final String REQUEST_ID = "offline-recording-preferences-api25-proxy";
    private static final String SET_REQUEST_ID = "offline-recording-preferences-set-api25-proxy";
    private static final String PROFILE = "recording";
    private static final int CAPTURES = 5; // Initial sample plus actual/context samples on two later ticks.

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
            TransportPreferencesRecordingApi25ProxyTest.class.getClassLoader(),
            new Class<?>[] {api}, handler);
    }

    private static final class Fixture implements AutoCloseable {
        final Extension extension;
        final Graph graph;
        final Map<String,Object> values = new LinkedHashMap<>();
        final Map<String,Object> handles = new LinkedHashMap<>();
        final Map<String,List<Object>> observers = new LinkedHashMap<>();
        final List<Call> apiCalls = new ArrayList<>();
        final List<Call> setterCalls = new ArrayList<>();
        boolean allowSyntheticSetterCallbacks;
        final Application application;
        final Transport transport;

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

            for (String path : TransportPreferences.GUARDS) {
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

            registerPreferenceValues();
            application = proxy(Application.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName()))
                    return objectMethod(receiver, method, args, "synthetic Application");
                if (method.getName().equals("projectName")) {
                    apiCalls.add(new Call("application", method.getName()));
                    return handles.get("application.projectName");
                }
                throw new AssertionError("Unexpected Application call: " + method.getName());
            });
            transport = proxy(Transport.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName()))
                    return objectMethod(receiver, method, args, "synthetic Transport");
                if (method.getName().equals("exists")) {
                    apiCalls.add(new Call("transport", method.getName()));
                    return handles.get("transport.exists");
                }
                String field = fieldForTransportMethod(method.getName());
                if (field == null)
                    throw new AssertionError("Unexpected Transport call: " + method.getName());
                apiCalls.add(new Call("transport", method.getName()));
                return handles.get("transport." + TransportPreferences.FIELDS.get(field));
            });

            graph.register("application", application, 0);
            graph.register("transport", transport, 0);
            extension.application = application;
            extension.transport = transport;
            TransportPreferences.install(graph);
            check(graph.transportPreferences != null,
                "The synthetic TransportPreferences API binding must initialize: "
                    + graph.initializationWarnings);

            // Deliver synthetic initial observer frames after the operation has registered.
            for (String path : List.copyOf(handles.keySet())) publish(path);
            for (String path : TransportPreferences.GUARDS) {
                check(graph.revisions.getOrDefault(path, 0L) > 0,
                    "The guarded project/transport value must have an initial callback revision: " + path);
            }
            for (String field : TransportPreferences.ORDER) {
                String path = "transport." + TransportPreferences.FIELDS.get(field);
                check(graph.revisions.getOrDefault(path, 0L) > 0,
                    "A preference value must have an initial callback revision: " + path);
            }
            check(graph.revisions.getOrDefault("transport.metronomeVolume.displayedValue", 0L) > 0,
                "The shared volume display guard must have an initial callback revision");

            // Binding-time accessors are outside the Extension.execute call being audited.
            apiCalls.clear();
            extension.network.client = new Socket();
        }

        private void registerPreferenceValues() {
            for (String field : TransportPreferences.ORDER) {
                String path = "transport." + TransportPreferences.FIELDS.get(field);
                if (field.equals("volumeNormalized")) {
                    registerValue(path, SettableRangedValue.class, 0.35d);
                } else if (field.equals("preRoll")) {
                    registerValue(path, SettableEnumValue.class, "two_bars");
                } else {
                    Object initial = switch (field) {
                        case "tickPlayback", "metronomeEnabled", "punchIn", "arrangerOverdub" -> true;
                        default -> false;
                    };
                    registerValue(path, SettableBooleanValue.class, initial);
                }
            }
        }

        private static String fieldForTransportMethod(String method) {
            return switch (method) {
                case "isMetronomeEnabled" -> "metronomeEnabled";
                case "isMetronomeTickPlaybackEnabled" -> "tickPlayback";
                case "isMetronomeAudibleDuringPreRoll" -> "audibleDuringPreRoll";
                case "metronomeVolume" -> "volumeNormalized";
                case "isArrangerOverdubEnabled" -> "arrangerOverdub";
                case "isClipLauncherOverdubEnabled" -> "launcherOverdub";
                case "isPunchInEnabled" -> "punchIn";
                case "isPunchOutEnabled" -> "punchOut";
                case "preRoll" -> "preRoll";
                default -> null;
            };
        }

        private <T> T registerValue(String path, Class<T> api, Object initial) {
            values.put(path, initial);
            String displayPath = path + ".displayedValue";
            StringValue displayHandle = null;
            if (api == SettableRangedValue.class) {
                values.put(displayPath, "synthetic normalized preference volume");
                displayHandle = proxy(StringValue.class, (receiver, method, args) -> {
                    if (isObjectMethod(method.getName()))
                        return objectMethod(receiver, method, args, "synthetic display " + displayPath);
                    if (method.getName().equals("markInterested")) return null;
                    if (method.getName().equals("addValueObserver")) {
                        observers.computeIfAbsent(displayPath, ignored -> new ArrayList<>()).add(args[0]);
                        return null;
                    }
                    apiCalls.add(new Call(displayPath, method.getName()));
                    if (method.getName().equals("get")) return values.get(displayPath);
                    throw new AssertionError("Unexpected display getter: " + method.getName());
                });
                handles.put(displayPath, displayHandle);
            }
            StringValue capturedDisplayHandle = displayHandle;
            T handle = proxy(api, (receiver, method, args) -> {
                if (isObjectMethod(method.getName()))
                    return objectMethod(receiver, method, args, "synthetic " + api.getSimpleName() + " " + path);
                if (method.getName().equals("markInterested")) return null;
                if (method.getName().equals("addValueObserver")) {
                    observers.computeIfAbsent(path, ignored -> new ArrayList<>()).add(args[0]);
                    return null;
                }
                if (method.getName().equals("displayedValue") && api == SettableRangedValue.class) {
                    apiCalls.add(new Call(path, method.getName()));
                    return capturedDisplayHandle;
                }
                if (method.getName().equals("get") || method.getName().equals("getRaw")) {
                    apiCalls.add(new Call(path, method.getName()));
                    return values.get(path);
                }
                if (method.getName().equals("set") || method.getName().equals("setImmediately")) {
                    setterCalls.add(new Call(path, method.getName()));
                    if (!allowSyntheticSetterCallbacks)
                        throw new AssertionError("Read-only recording state must not call setter "
                            + method.getName() + " at " + path);
                    if (args == null || args.length != 1)
                        throw new AssertionError("Expected one synthetic setter value at " + path);
                    Object next = args[0];
                    if (api == SettableBooleanValue.class && !(next instanceof Boolean)
                            || api == SettableEnumValue.class && !(next instanceof String))
                        throw new AssertionError("Unexpected synthetic setter value for " + path + ": " + next);
                    values.put(path, next);
                    // This callback is emitted synchronously by the test proxy. It models an
                    // observed public value only; it is not a delayed Bitwig callback.
                    publish(path);
                    return null;
                }
                throw new AssertionError("Unexpected " + api.getSimpleName() + " call at " + path
                    + ": " + method.getName());
            });
            handles.put(path, handle);
            graph.register(path, handle, 0);
            return handle;
        }

        private void publish(String path) {
            Object value = values.get(path);
            for (Object observer : observers.getOrDefault(path, List.of())) {
                if (observer instanceof BooleanValueChangedCallback callback)
                    callback.valueChanged((Boolean)value);
                else if (observer instanceof DoubleValueChangedCallback callback)
                    callback.valueChanged(((Number)value).doubleValue());
                else if (observer instanceof EnumValueChangedCallback callback)
                    callback.valueChanged((String)value);
                else if (observer instanceof StringValueChangedCallback callback)
                    callback.valueChanged((String)value);
                else throw new AssertionError("Unexpected synthetic observer for " + path
                    + ": " + observer.getClass());
            }
        }

        JsonObject stateRequest() {
            JsonObject request = new JsonObject();
            request.addProperty("id", REQUEST_ID);
            request.addProperty("deadline", System.currentTimeMillis() + 30_000L);
            request.addProperty("op", "transportPreferences");
            request.addProperty("profile", PROFILE);
            request.addProperty("action", "state");
            return request;
        }

        JsonObject setRecordingRequest(JsonObject priorState) {
            JsonObject actual = priorState.getAsJsonObject("actual");
            JsonObject request = new JsonObject();
            request.addProperty("id", SET_REQUEST_ID);
            request.addProperty("deadline", System.currentTimeMillis() + 30_000L);
            request.addProperty("op", "transportPreferences");
            request.addProperty("profile", PROFILE);
            request.addProperty("action", "set");
            request.addProperty("context", actual.get("context").getAsString());
            request.add("expectedScope", actual.getAsJsonObject("expectedScope").deepCopy());
            request.add("expectedCurrent", actual.getAsJsonObject("values").deepCopy());
            JsonObject changes = new JsonObject();
            changes.addProperty("preRoll", "four_bars");
            changes.addProperty("punchOut", true);
            request.add("changes", changes);
            request.addProperty("confirm", true);
            request.addProperty("acknowledgeTransportPreferencesChange", true);
            return request;
        }

        Map<Call,Integer> expectedCalls() {
            Map<Call,Integer> expected = new LinkedHashMap<>();
            expected.put(new Call("application", "projectName"), 1);
            for (String guard : TransportPreferences.GUARDS) {
                int getterCalls = guard.equals("application.projectName") ? CAPTURES + 1 : CAPTURES;
                expected.merge(new Call(guard, "get"), getterCalls, Integer::sum);
            }
            for (String field : TransportPreferences.ORDER) {
                String method = TransportPreferences.FIELDS.get(field);
                String path = "transport." + method;
                expected.merge(new Call("transport", method), CAPTURES, Integer::sum);
                expected.merge(new Call(path, "get"), CAPTURES, Integer::sum);
            }
            expected.put(new Call("transport.metronomeVolume", "displayedValue"), CAPTURES);
            expected.put(new Call("transport.metronomeVolume.displayedValue", "get"), CAPTURES);
            return expected;
        }

        Map<Call,Integer> actualCalls() {
            Map<Call,Integer> actual = new LinkedHashMap<>();
            for (Call call : apiCalls) actual.merge(call, 1, Integer::sum);
            return actual;
        }

        @Override public void close() {
            try { extension.network.client.close(); }
            catch (Exception error) {
                throw new AssertionError("Could not close the disconnected local response-queue marker", error);
            }
            extension.network.client = null;
        }
    }

    private static void executeReadRecordingProfileThroughExtension() throws Exception {
        try (Fixture fixture = new Fixture()) {
            fixture.extension.execute(fixture.stateRequest());
            Extension.Pending pending = fixture.extension.pending;
            check(pending != null,
                "Extension.execute must enter the deferred read path for profile=recording");
            check(fixture.extension.network.output.isEmpty(),
                "No recording state response may be emitted before two later getter ticks");

            check(fixture.setterCalls.isEmpty(),
                "The recording state request must not enter any Settable API setter");

            long dispatchTick = fixture.extension.pumpTick;
            fixture.extension.pumpTick = dispatchTick + 1;
            check(!pending.check().getAsBoolean(),
                "One later recording getter sample must not complete the read");
            check(fixture.extension.network.output.isEmpty(),
                "The first later sample must not emit the Extension response");
            fixture.extension.pumpTick = dispatchTick + 2;
            check(pending.check().getAsBoolean(),
                "Two distinct later stable recording samples should complete the read");
            Map<Call,Integer> actualCalls = fixture.actualCalls();
            check(actualCalls.equals(fixture.expectedCalls()),
                "Extension.execute must make exactly the expected scoped Transport and Value getter calls; actual="
                    + actualCalls + ", expected=" + fixture.expectedCalls());

            Object raw = pending.response().get();
            fixture.extension.pending = null;
            fixture.extension.respond(pending.id(), raw, pending.evidence());
            String line = fixture.extension.network.output.poll();
            check(line != null && fixture.extension.network.output.isEmpty(),
                "Exactly one local Extension response should follow the second getter tick");
            JsonObject envelope = JsonParser.parseString(line).getAsJsonObject();
            check(REQUEST_ID.equals(envelope.get("id").getAsString()),
                "The Extension response must preserve the request ID");
            JsonObject receipt = envelope.getAsJsonObject("result");

            check(receipt.get("success").getAsBoolean() && receipt.get("verified").getAsBoolean()
                    && Boolean.FALSE.equals(receipt.get("executed").getAsBoolean())
                    && Boolean.FALSE.equals(receipt.get("executionUnknown").getAsBoolean()),
                "A recording state getter receipt must report verified observed state without execution");
            check(PROFILE.equals(receipt.get("profile").getAsString())
                    && receipt.get("getterPasses").getAsInt() == 2
                    && receipt.get("verifiedStages").getAsInt() == 0,
                "The response must retain the recording profile and its two later read samples");

            JsonObject before = receipt.getAsJsonObject("before");
            JsonObject actualState = receipt.getAsJsonObject("actual");
            check(before.getAsJsonObject("values").equals(actualState.getAsJsonObject("values"))
                    && before.getAsJsonObject("observedRevisions").equals(
                        actualState.getAsJsonObject("observedRevisions"))
                    && before.get("context").equals(actualState.get("context")),
                "The before/after samples must preserve the observed values, revisions, and bound context");

            JsonObject recording = actualState.getAsJsonObject("values");
            check("two_bars".equals(recording.get("preRoll").getAsString())
                    && Boolean.TRUE.equals(recording.get("punchIn").getAsBoolean())
                    && Boolean.FALSE.equals(recording.get("punchOut").getAsBoolean())
                    && Boolean.TRUE.equals(recording.get("arrangerOverdub").getAsBoolean())
                    && Boolean.FALSE.equals(recording.get("launcherOverdub").getAsBoolean()),
                "All five synthetic recording preferences must be returned with their observed values");

            JsonObject scope = actualState.getAsJsonObject("expectedScope");
            check(PROJECT.equals(scope.get("project").getAsString())
                    && ROOT_ID.equals(scope.get("projectRootId").getAsString())
                    && BUILD.equals(scope.get("buildId").getAsString())
                    && fixture.extension.extensionInstanceId.equals(
                        scope.get("extensionInstanceId").getAsString()),
                "The state receipt must stay bound to the synthetic project, root, build, and extension instance");
            check(fixture.setterCalls.isEmpty(),
                "No setter may run while producing or responding to the read-only recording state");
            System.out.println("TransportPreferencesRecordingApi25ProxyTest PASS: Extension.execute reads all five recording preferences through two later synthetic getter samples; no setters or native Bitwig proof");
        }
    }

    private static void executeSetRecordingProfileThroughExtension() throws Exception {
        try (Fixture fixture = new Fixture()) {
            fixture.extension.execute(fixture.stateRequest());
            Extension.Pending statePending = fixture.extension.pending;
            check(statePending != null, "A bound read is required to obtain the fresh set preconditions");
            long stateTick = fixture.extension.pumpTick;
            fixture.extension.pumpTick = stateTick + 1;
            check(!statePending.check().getAsBoolean(), "The first state getter sample must remain pending");
            fixture.extension.pumpTick = stateTick + 2;
            check(statePending.check().getAsBoolean(), "Two later state samples should provide a fresh scope");
            Object stateRaw = statePending.response().get();
            fixture.extension.pending = null;
            fixture.extension.respond(statePending.id(), stateRaw, statePending.evidence());
            String stateLine = fixture.extension.network.output.poll();
            check(stateLine != null && fixture.extension.network.output.isEmpty(),
                "The precondition read must emit exactly one local Extension response");
            JsonObject stateEnvelope = JsonParser.parseString(stateLine).getAsJsonObject();
            JsonObject stateReceipt = stateEnvelope.getAsJsonObject("result");
            check(stateReceipt.get("success").getAsBoolean() && stateReceipt.get("verified").getAsBoolean(),
                "The set test must start from the verified synthetic recording state read");

            fixture.apiCalls.clear();
            fixture.setterCalls.clear();
            fixture.allowSyntheticSetterCallbacks = true;
            fixture.extension.execute(fixture.setRecordingRequest(stateReceipt));
            Extension.Pending setPending = fixture.extension.pending;
            check(setPending != null && fixture.extension.network.output.isEmpty(),
                "The recording set operation must wait for later observed getter samples");
            check(fixture.setterCalls.equals(List.of(new Call("transport.preRoll", "set"))),
                "The first staged setter must be the requested pre-roll update");

            long dispatchTick = fixture.extension.pumpTick;
            for (int sample = 1; sample <= 4; sample++) {
                fixture.extension.pumpTick = dispatchTick + sample;
                boolean complete = setPending.check().getAsBoolean();
                if (sample < 4)
                    check(!complete, "Two later samples are required for each staged setter");
                else
                    check(complete, "Both setter stages should finish after four distinct later samples");
                if (sample == 2)
                    check(fixture.setterCalls.equals(List.of(
                            new Call("transport.preRoll", "set"),
                            new Call("transport.isPunchOutEnabled", "set"))),
                        "The second setter should begin only after the pre-roll stage readback");
            }

            Object setRaw = setPending.response().get();
            fixture.extension.pending = null;
            fixture.extension.respond(setPending.id(), setRaw, setPending.evidence());
            String setLine = fixture.extension.network.output.poll();
            check(setLine != null && fixture.extension.network.output.isEmpty(),
                "The completed set operation must emit exactly one local Extension response");
            JsonObject setEnvelope = JsonParser.parseString(setLine).getAsJsonObject();
            check(SET_REQUEST_ID.equals(setEnvelope.get("id").getAsString()),
                "The set receipt must preserve the request ID");
            JsonObject receipt = setEnvelope.getAsJsonObject("result");
            check(receipt.get("success").getAsBoolean() && receipt.get("verified").getAsBoolean()
                    && receipt.get("executed").getAsBoolean()
                    && Boolean.FALSE.equals(receipt.get("executionUnknown").getAsBoolean()),
                "The synthetic fixture must report returned setter calls and later public-value readback");
            check(PROFILE.equals(receipt.get("profile").getAsString())
                    && receipt.get("verifiedStages").getAsInt() == 2
                    && receipt.get("getterPasses").getAsInt() == 2
                    && receipt.get("totalGetterPasses").getAsInt() == 4
                    && receipt.get("partialExecution").getAsBoolean() == false,
                "The receipt must account for both staged writes and their two-sample readbacks");
            check(fixture.setterCalls.equals(List.of(
                    new Call("transport.preRoll", "set"),
                    new Call("transport.isPunchOutEnabled", "set"))),
                "Only the two requested recording preference setters may be dispatched");

            JsonObject before = receipt.getAsJsonObject("before");
            JsonObject actual = receipt.getAsJsonObject("actual");
            JsonObject beforeValues = before.getAsJsonObject("values");
            JsonObject actualValues = actual.getAsJsonObject("values");
            check("two_bars".equals(beforeValues.get("preRoll").getAsString())
                    && Boolean.FALSE.equals(beforeValues.get("punchOut").getAsBoolean())
                    && "four_bars".equals(actualValues.get("preRoll").getAsString())
                    && Boolean.TRUE.equals(actualValues.get("punchOut").getAsBoolean())
                    && Boolean.TRUE.equals(actualValues.get("punchIn").getAsBoolean()),
                "Later synthetic getters must show both requested values and preserve the neighboring recording setting");
            check(before.get("expectedScope").equals(actual.get("expectedScope"))
                    && !before.get("context").getAsString().equals(actual.get("context").getAsString()),
                "The readback must remain bound to the original project scope and reflect changed preference values");
            check(!receipt.get("recordingStartedVerified").getAsBoolean()
                    && !receipt.get("audioVerified").getAsBoolean()
                    && !receipt.get("persistenceVerified").getAsBoolean(),
                "The proxy receipt must not claim recording start, audio, or persistence");
            System.out.println("TransportPreferencesRecordingApi25ProxyTest PASS: Extension.execute dispatches two recording preference setters and verifies later synthetic getters; no native Bitwig proof");
        }
    }

    public static void main(String[] args) throws Exception {
        executeReadRecordingProfileThroughExtension();
        executeSetRecordingProfileThroughExtension();
    }
}
