package de.jextcy.bitwigmcp;

import com.bitwig.extension.callback.*;
import com.bitwig.extension.controller.api.*;
import com.google.gson.JsonObject;
import java.lang.reflect.InvocationHandler;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.util.*;

/** Offline API-25 positive cue-launch regression with observed synthetic transport and marker state. */
public final class CueLaunchPositiveSafetyTest {
    private static final String PROJECT = "Offline Cue Launch Test";
    private static final String ROOT_ID = "offline-cue-launch-root";
    private static final String BUILD = "b".repeat(64);
    private static final String INSTANCE = "22222222-2222-4222-8222-222222222222";
    private static final String MARKER_NAME = "Launch Target";
    private static final double TARGET_BEATS = 32.0;
    private static final double ARRIVAL_BEATS = TARGET_BEATS + 0.03125;
    private static final int CAPACITY = 2;

    private static void check(boolean condition, String message) {
        if (!condition) throw new AssertionError(message);
    }

    private static void checkEquals(Object expected, Object actual, String message) {
        if (!Objects.equals(expected, actual)) {
            throw new AssertionError(message + ": expected=" + expected + ", actual=" + actual);
        }
    }

    @SuppressWarnings("unchecked")
    private static <T> T proxy(Class<T> api, InvocationHandler handler) {
        return (T)Proxy.newProxyInstance(CueLaunchPositiveSafetyTest.class.getClassLoader(), new Class<?>[]{api}, handler);
    }

    private static Object objectMethod(Object proxy, Method method, Object[] args, String label) {
        return switch (method.getName()) {
            case "toString" -> label;
            case "hashCode" -> System.identityHashCode(proxy);
            case "equals" -> proxy == (args == null ? null : args[0]);
            default -> null;
        };
    }

    private static final class Fixture {
        final Graph graph = new Graph();
        final Map<String,Object> values = new LinkedHashMap<>();
        final Map<String,Object> handles = new LinkedHashMap<>();
        final Map<String,List<Object>> observers = new LinkedHashMap<>();
        int launchCalls;

        Fixture() {
            registerValue("application.projectName", StringValue.class, PROJECT);
            registerValue(ProjectIdentity.ROOT + ".channelId", StringValue.class, ROOT_ID);
            registerValue(ProjectIdentity.ROOT + ".exists", BooleanValue.class, true);
            registerValue("transport.exists", BooleanValue.class, true);
            registerValue("transport.isPlaying", SettableBooleanValue.class, false);
            registerValue("transport.isArrangerRecordEnabled", SettableBooleanValue.class, false);
            registerValue("transport.isArrangerAutomationWriteEnabled", SettableBooleanValue.class, false);
            registerValue("transport.isClipLauncherAutomationWriteEnabled", SettableBooleanValue.class, false);
            registerValue("transport.getPosition", SettableBeatTimeValue.class, 0.0);
            registerValue("transport.playPosition", BeatTimeValue.class, 0.0);

            SettableRangedValue tempoValue = registerValue("transport.tempo.value", SettableRangedValue.class, 120.0);
            Parameter tempo = proxy(Parameter.class, (p, m, a) -> {
                Object object = objectMethod(p, m, a, "synthetic cue-launch tempo Parameter");
                if (object != null || Set.of("toString", "hashCode", "equals").contains(m.getName())) return object;
                if (m.getName().equals("value")) return tempoValue;
                throw new AssertionError("Unexpected Parameter API call: " + m.getName());
            });
            graph.nodes.put("transport.tempo", tempo);
            graph.revisions.put("transport.tempo", 1L);

            registerValue("markers.exists", BooleanValue.class, true);
            registerValue("markers.itemCount", IntegerValue.class, 1);
            registerValue("markers.scrollPosition", SettableIntegerValue.class, 0);
            registerValue("markers.0.exists", BooleanValue.class, true);
            registerValue("markers.0.name", SettableStringValue.class, MARKER_NAME);
            registerValue("markers.0.position", SettableBeatTimeValue.class, TARGET_BEATS);
            registerValue("markers.1.exists", BooleanValue.class, false);
            registerValue("markers.1.name", SettableStringValue.class, "");
            registerValue("markers.1.position", SettableBeatTimeValue.class, 0.0);

            CueMarker[] markers = new CueMarker[CAPACITY];
            for (int slot = 0; slot < CAPACITY; slot++) {
                final int markerSlot = slot;
                markers[slot] = proxy(CueMarker.class, (p, m, a) -> {
                    Object object = objectMethod(p, m, a, "synthetic cue marker " + markerSlot);
                    if (object != null || Set.of("toString", "hashCode", "equals").contains(m.getName())) return object;
                    return switch (m.getName()) {
                        case "exists" -> handles.get("markers." + markerSlot + ".exists");
                        case "name" -> handles.get("markers." + markerSlot + ".name");
                        case "position" -> handles.get("markers." + markerSlot + ".position");
                        case "launch" -> {
                            if (markerSlot != 0) throw new AssertionError("Only the observed target marker may launch");
                            if (!Boolean.FALSE.equals(values.get("transport.isPlaying"))) {
                                throw new AssertionError("Fixture only permits launching from the observed stopped state");
                            }
                            launchCalls++;
                            values.put("transport.isPlaying", true);
                            values.put("transport.getPosition", ARRIVAL_BEATS);
                            values.put("transport.playPosition", ARRIVAL_BEATS);
                            notifyObservers("transport.isPlaying");
                            notifyObservers("transport.getPosition");
                            notifyObservers("transport.playPosition");
                            yield null;
                        }
                        default -> throw new AssertionError("Unexpected CueMarker API call: " + m.getName());
                    };
                });
                graph.nodes.put("markers." + slot, markers[slot]);
            }

            BooleanValue bankExists = (BooleanValue)handles.get("markers.exists");
            IntegerValue itemCount = (IntegerValue)handles.get("markers.itemCount");
            SettableIntegerValue scrollPosition = (SettableIntegerValue)handles.get("markers.scrollPosition");
            CueMarkerBank bank = proxy(CueMarkerBank.class, (p, m, a) -> {
                Object object = objectMethod(p, m, a, "synthetic cue-marker bank");
                if (object != null || Set.of("toString", "hashCode", "equals").contains(m.getName())) return object;
                return switch (m.getName()) {
                    case "exists" -> bankExists;
                    case "itemCount" -> itemCount;
                    case "scrollPosition" -> scrollPosition;
                    case "getCapacityOfBank", "getSizeOfBank" -> CAPACITY;
                    case "getItemAt" -> {
                        int slot = (Integer)a[0];
                        if (slot < 0 || slot >= CAPACITY) throw new AssertionError("Unexpected marker slot: " + slot);
                        yield markers[slot];
                    }
                    default -> throw new AssertionError("Unexpected CueMarkerBank API call: " + m.getName());
                };
            });
            graph.nodes.put("markers", bank);

            Transport transport = proxy(Transport.class, (p, m, a) -> {
                Object object = objectMethod(p, m, a, "synthetic cue-launch transport");
                if (object != null || Set.of("toString", "hashCode", "equals").contains(m.getName())) return object;
                return switch (m.getName()) {
                    case "exists" -> handles.get("transport.exists");
                    case "getPosition" -> handles.get("transport.getPosition");
                    case "playPosition" -> handles.get("transport.playPosition");
                    case "tempo" -> graph.nodes.get("transport.tempo");
                    case "isPlaying" -> handles.get("transport.isPlaying");
                    case "isArrangerRecordEnabled" -> handles.get("transport.isArrangerRecordEnabled");
                    case "isArrangerAutomationWriteEnabled" -> handles.get("transport.isArrangerAutomationWriteEnabled");
                    case "isClipLauncherAutomationWriteEnabled" -> handles.get("transport.isClipLauncherAutomationWriteEnabled");
                    default -> throw new AssertionError("Unexpected Transport API call: " + m.getName());
                };
            });
            graph.nodes.put("transport", transport);
            graph.nodes.put("arranger", proxy(Arranger.class, (p, m, a) -> {
                Object object = objectMethod(p, m, a, "synthetic arranger");
                if (object != null || Set.of("toString", "hashCode", "equals").contains(m.getName())) return object;
                throw new AssertionError("Unexpected Arranger API call: " + m.getName());
            }));

            CueStructure.install(graph);
            check(graph.cueStructureBinding != null, "cue-structure binding fixture failed: " + graph.initializationWarnings);
            CueLaunch.install(graph);
            check(graph.cueLaunchTempoValue != null, "cue-launch tempo binding fixture failed: " + graph.initializationWarnings);
        }

        private <T> T registerValue(String path, Class<T> api, Object initial) {
            values.put(path, initial);
            observers.put(path, new ArrayList<>());
            T handle = proxy(api, (p, m, a) -> {
                Object object = objectMethod(p, m, a, "synthetic " + api.getSimpleName() + " " + path);
                if (object != null || Set.of("toString", "hashCode", "equals").contains(m.getName())) return object;
                return switch (m.getName()) {
                    case "get", "getRaw" -> values.get(path);
                    case "markInterested" -> null;
                    case "addValueObserver" -> { observers.get(path).add(a[0]); yield null; }
                    default -> throw new AssertionError("Unexpected " + api.getSimpleName() + " call for " + path + ": " + m.getName());
                };
            });
            handles.put(path, handle);
            graph.nodes.put(path, handle);
            graph.interestedValues.add((Value)handle);
            graph.revisions.put(path, 1L);
            attachRevisionObserver(path, handle);
            return handle;
        }

        private void attachRevisionObserver(String path, Object handle) {
            if (handle instanceof BooleanValue v) v.addValueObserver((BooleanValueChangedCallback)x -> graph.bump(path));
            else if (handle instanceof IntegerValue v) v.addValueObserver((IntegerValueChangedCallback)x -> graph.bump(path));
            else if (handle instanceof RangedValue v) v.addValueObserver((DoubleValueChangedCallback)x -> graph.bump(path));
            else if (handle instanceof DoubleValue v) v.addValueObserver((DoubleValueChangedCallback)x -> graph.bump(path));
            else if (handle instanceof StringValue v) v.addValueObserver((StringValueChangedCallback)x -> graph.bump(path));
            else throw new AssertionError("Unsupported observed fixture Value: " + path + " / " + handle.getClass());
        }

        private void notifyObservers(String path) {
            Object current = values.get(path);
            for (Object observer : List.copyOf(observers.get(path))) {
                if (observer instanceof BooleanValueChangedCallback c) c.valueChanged((Boolean)current);
                else if (observer instanceof IntegerValueChangedCallback c) c.valueChanged((Integer)current);
                else if (observer instanceof DoubleValueChangedCallback c) c.valueChanged(((Number)current).doubleValue());
                else if (observer instanceof StringValueChangedCallback c) c.valueChanged((String)current);
                else throw new AssertionError("Unsupported synthetic observer: " + observer.getClass());
            }
        }

        JsonObject scope() {
            JsonObject scope = new JsonObject();
            scope.addProperty("project", PROJECT);
            scope.addProperty("projectRootId", ROOT_ID);
            scope.addProperty("buildId", BUILD);
            scope.addProperty("extensionInstanceId", INSTANCE);
            return scope;
        }
    }

    private static JsonObject stateRequest() {
        JsonObject request = new JsonObject();
        request.addProperty("op", "cueLaunch");
        request.addProperty("action", "state");
        return request;
    }

    private static JsonObject launchRequest(Map<String,Object> state, Fixture fixture) {
        JsonObject request = new JsonObject();
        request.addProperty("op", "cueLaunch");
        request.addProperty("action", "launch");
        request.add("expectedScope", fixture.scope());
        request.addProperty("context", (String)state.get("context"));
        request.addProperty("index", 0);
        request.addProperty("expectedName", MARKER_NAME);
        request.addProperty("expectedMarkerPositionBeats", TARGET_BEATS);
        request.addProperty("expectedPlaying", false);
        request.addProperty("quantized", false);
        request.addProperty("targetWindowBeats", 1.0);
        request.addProperty("confirm", true);
        request.addProperty("acknowledgePlaybackStartOrJump", true);
        request.addProperty("acknowledgeUnverifiedMarkerIdentity", true);
        request.addProperty("acknowledgeNoAutomaticRollback", true);
        request.addProperty("dryRun", false);
        return request;
    }

    public static void main(String[] args) {
        Fixture fixture = new Fixture();
        CueLaunch.Operation stateOperation = new CueLaunch.Operation(fixture.graph, stateRequest(), 10, BUILD, INSTANCE);
        Map<String,Object> state = stateOperation.result();
        checkEquals(Boolean.TRUE, state.get("success"), "the complete synthetic marker/transport state should be readable");
        checkEquals("OBSERVED_STATE_READ", state.get("state"), "the initial request is a state read, not a launch");
        check(state.get("context") instanceof String && !((String)state.get("context")).isEmpty(), "the observed state should issue a nonempty one-use context");
        checkEquals(1L, state.get("issuedReadGeneration"), "the read generation should increase once");
        checkEquals(0, fixture.launchCalls, "the state operation must not launch a marker");

        JsonObject request = launchRequest(state, fixture);
        CommandEvidence.Frame mutation = new CommandEvidence.Frame(request);
        fixture.graph.evidence = mutation;
        CueLaunch.Operation operation = new CueLaunch.Operation(fixture.graph, request, 100, BUILD, INSTANCE);
        if (fixture.launchCalls != 1) {
            throw new AssertionError("the observed target marker should dispatch exactly once; receipt=" + operation.result());
        }
        check(!operation.advance(100), "the dispatch tick must not count as a later controller sample");
        check(!operation.advance(101), "one later matching playback sample is insufficient");
        check(operation.advance(102), "the second later matching playback sample should verify the target neighborhood");

        Map<String,Object> receipt = operation.result();
        checkEquals(Boolean.TRUE, receipt.get("success"), "the target-neighborhood receipt should succeed: " + receipt);
        checkEquals(Boolean.TRUE, receipt.get("verified"), "two later matching samples should verify the result");
        checkEquals(Boolean.TRUE, receipt.get("executed"), "the public launch call should be known executed");
        checkEquals(Boolean.FALSE, receipt.get("executionUnknown"), "the returned synthetic launch should not be UNKNOWN");
        checkEquals(Boolean.FALSE, receipt.get("guardExecutionUnknown"), "all synthetic preflight getters should return");
        checkEquals("TARGET_STATE_VERIFIED", receipt.get("state"), "the result should be the bounded target-neighborhood state");
        checkEquals(2, receipt.get("getterPasses"), "exactly two later matching samples should be counted");
        checkEquals(Boolean.TRUE, receipt.get("commandContextConsumed"), "the launch context must be consumed");
        checkEquals(Boolean.FALSE, receipt.get("writesUncertainUntilReload"), "a verified synthetic launch should not latch uncertainty");
        checkEquals(Boolean.TRUE, receipt.get("noAutomaticRetry"), "the operation should declare no automatic retry");
        checkEquals(Boolean.FALSE, receipt.get("automaticRollback"), "the operation should not claim a rollback");
        checkEquals(Boolean.FALSE, receipt.get("atomic"), "the operation should not claim atomicity");
        checkEquals(Boolean.FALSE, receipt.get("persistentMarkerIdentityVerified"), "an indexed marker window does not prove persistent marker identity");
        checkEquals(Boolean.FALSE, receipt.get("exactLaunchPositionVerified"), "a target neighborhood does not prove the exact launch position");
        checkEquals(Boolean.FALSE, receipt.get("launchCausationVerified"), "later playback does not independently prove launch causation");
        checkEquals(Boolean.FALSE, receipt.get("quantizationTimingVerified"), "controller samples do not prove quantization timing");
        checkEquals(Boolean.FALSE, receipt.get("audioVerified"), "the synthetic transport does not verify audio");
        checkEquals(Boolean.FALSE, receipt.get("persistenceVerified"), "the synthetic transport does not verify saved-project persistence");
        checkEquals(Boolean.FALSE, receipt.get("undoVerified"), "the synthetic transport does not verify undo behavior");
        checkEquals(1, fixture.launchCalls, "later samples must not replay the launch");
        checkEquals(1, mutation.entered, "the mutation frame should contain one public launch entry");
        checkEquals(1, mutation.returned, "the public launch call should return exactly once");
        checkEquals(1, mutation.effects.size(), "the mutation frame should contain one effect");
        Map<String,Object> effect = mutation.effects.getFirst();
        checkEquals("markers.0", effect.get("target"), "the effect should name the selected marker slot");
        checkEquals("CueMarker.launch(boolean)", effect.get("apiCall"), "the effect should name the typed public method");
        checkEquals(Boolean.TRUE, effect.get("returned"), "the mutation frame should record the returned call");

        @SuppressWarnings("unchecked") Map<String,Object> actualState = (Map<String,Object>)receipt.get("actual");
        @SuppressWarnings("unchecked") Map<String,Object> actualTransport = (Map<String,Object>)actualState.get("transport");
        checkEquals(Boolean.TRUE, actualTransport.get("transport.isPlaying"), "the later readback should observe playback started");
        checkEquals(ARRIVAL_BEATS, actualTransport.get("transport.getPosition"), "the later readback should retain the synthetic arrival neighborhood");
        checkEquals(ARRIVAL_BEATS, actualTransport.get("transport.playPosition"), "the second position getter should agree in the synthetic sample");
        System.out.println("CueLaunchPositiveSafetyTest PASS: one typed marker launch, two later matching synthetic samples; offline proxy only");
    }
}
