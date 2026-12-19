package de.jextcy.bitwigmcp;

import com.bitwig.extension.callback.*;
import com.bitwig.extension.controller.api.*;
import com.google.gson.JsonObject;
import java.lang.reflect.InvocationHandler;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.util.*;

/** Offline API-25 positive delete regression with an in-memory two-marker bank. */
public final class CueStructurePositiveSafetyTest {
    private static final String PROJECT = "Offline Cue Delete Test";
    private static final String ROOT_ID = "offline-cue-root";
    private static final String BUILD = "a".repeat(64);
    private static final String INSTANCE = "11111111-1111-4111-8111-111111111111";
    private static final int CAPACITY = 2;
    private static final String TARGET_NAME = "Delete Target";
    private static final double TARGET_BEATS = 16.0;
    private static final String REMAINING_NAME = "Keep Marker";
    private static final double REMAINING_BEATS = 48.0;
    private static final double TRANSPORT_BEATS = 64.0;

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
        return (T)Proxy.newProxyInstance(CueStructurePositiveSafetyTest.class.getClassLoader(), new Class<?>[]{api}, handler);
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
        final Map<String,List<Object>> callbacks = new LinkedHashMap<>();
        int deleteCalls;
        CueMarkerBank bank;
        CueMarker[] markers;
        BooleanValue bankExists;
        IntegerValue itemCount;
        IntegerValue scrollPosition;

        Fixture() {
            value("application.projectName", StringValue.class, PROJECT);
            value(ProjectIdentity.ROOT + ".channelId", StringValue.class, ROOT_ID);
            value(ProjectIdentity.ROOT + ".exists", BooleanValue.class, true);

            value("transport.exists", BooleanValue.class, true);
            value("transport.isPlaying", SettableBooleanValue.class, false);
            value("transport.isArrangerRecordEnabled", SettableBooleanValue.class, false);
            value("transport.isArrangerAutomationWriteEnabled", SettableBooleanValue.class, false);
            value("transport.isClipLauncherAutomationWriteEnabled", SettableBooleanValue.class, false);
            value("transport.getPosition", SettableBeatTimeValue.class, TRANSPORT_BEATS);
            value("transport.playPosition", BeatTimeValue.class, TRANSPORT_BEATS);
            SettableRangedValue tempoValue = value("transport.tempo.value", SettableRangedValue.class, 120.0);
            Parameter tempo = proxy(Parameter.class, (p, m, a) -> {
                Object object = objectMethod(p, m, a, "synthetic transport tempo Parameter");
                if (object != null || Set.of("toString", "hashCode", "equals").contains(m.getName())) return object;
                if (m.getName().equals("value")) return tempoValue;
                throw new AssertionError("Unexpected Parameter API call: " + m.getName());
            });
            graph.nodes.put("transport.tempo", tempo);
            graph.revisions.put("transport.tempo", 1L);

            value("markers.exists", BooleanValue.class, true);
            itemCount = value("markers.itemCount", IntegerValue.class, CAPACITY);
            scrollPosition = value("markers.scrollPosition", SettableIntegerValue.class, 0);
            for (int slot = 0; slot < CAPACITY; slot++) {
                String prefix = "markers." + slot;
                value(prefix + ".exists", BooleanValue.class, true);
                value(prefix + ".name", SettableStringValue.class, slot == 0 ? TARGET_NAME : REMAINING_NAME);
                value(prefix + ".position", SettableBeatTimeValue.class, slot == 0 ? TARGET_BEATS : REMAINING_BEATS);
            }

            bankExists = (BooleanValue)handles.get("markers.exists");
            markers = new CueMarker[CAPACITY];
            for (int slot = 0; slot < CAPACITY; slot++) {
                final int markerSlot = slot;
                markers[slot] = proxy(CueMarker.class, (p, m, a) -> {
                    Object object = objectMethod(p, m, a, "synthetic cue marker " + markerSlot);
                    if (object != null || Set.of("toString", "hashCode", "equals").contains(m.getName())) return object;
                    return switch (m.getName()) {
                        case "exists" -> handles.get("markers." + markerSlot + ".exists");
                        case "name" -> handles.get("markers." + markerSlot + ".name");
                        case "position" -> handles.get("markers." + markerSlot + ".position");
                        case "deleteObject" -> {
                            if (markerSlot != 0) throw new AssertionError("Only the explicitly requested slot 0 may be deleted");
                            deleteCalls++;
                            deleteAndCompact();
                            yield null;
                        }
                        default -> throw new AssertionError("Unexpected CueMarker API call: " + m.getName());
                    };
                });
                graph.nodes.put("markers." + slot, markers[slot]);
            }

            itemCount = (IntegerValue)handles.get("markers.itemCount");
            scrollPosition = (IntegerValue)handles.get("markers.scrollPosition");
            bank = proxy(CueMarkerBank.class, (p, m, a) -> {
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
                Object object = objectMethod(p, m, a, "synthetic transport");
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
                    case "addCueMarkerAtPlaybackPosition" -> throw new AssertionError("Cue creation is not allowed in this delete fixture");
                    default -> throw new AssertionError("Unexpected Transport API call: " + m.getName());
                };
            });
            graph.nodes.put("transport", transport);

            Arranger arranger = proxy(Arranger.class, (p, m, a) -> {
                Object object = objectMethod(p, m, a, "synthetic arranger");
                if (object != null || Set.of("toString", "hashCode", "equals").contains(m.getName())) return object;
                throw new AssertionError("Unexpected Arranger API call: " + m.getName());
            });
            graph.nodes.put("arranger", arranger);

            CueStructure.install(graph);
            check(graph.cueStructureBinding != null, "cue-structure binding fixture failed: " + graph.initializationWarnings);
        }

        private <T> T value(String path, Class<T> api, Object initial) {
            values.put(path, initial);
            callbacks.put(path, new ArrayList<>());
            T handle = proxy(api, (p, m, a) -> {
                Object object = objectMethod(p, m, a, "synthetic " + api.getSimpleName() + " " + path);
                if (object != null || Set.of("toString", "hashCode", "equals").contains(m.getName())) return object;
                return switch (m.getName()) {
                    case "get", "getRaw" -> values.get(path);
                    case "markInterested" -> null;
                    case "addValueObserver" -> { callbacks.get(path).add(a[0]); yield null; }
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

        private void notifyValue(String path) {
            Object current = values.get(path);
            for (Object callback : List.copyOf(callbacks.get(path))) {
                if (callback instanceof BooleanValueChangedCallback c) c.valueChanged((Boolean)current);
                else if (callback instanceof IntegerValueChangedCallback c) c.valueChanged((Integer)current);
                else if (callback instanceof DoubleValueChangedCallback c) c.valueChanged(((Number)current).doubleValue());
                else if (callback instanceof StringValueChangedCallback c) c.valueChanged((String)current);
                else throw new AssertionError("Unsupported synthetic Value observer: " + callback.getClass());
            }
        }

        private void deleteAndCompact() {
            values.put("markers.itemCount", 1);
            values.put("markers.0.name", REMAINING_NAME);
            values.put("markers.0.position", REMAINING_BEATS);
            values.put("markers.1.exists", false);
            notifyValue("markers.itemCount");
            notifyValue("markers.0.name");
            notifyValue("markers.0.position");
            notifyValue("markers.1.exists");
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

    public static void main(String[] args) {
        Fixture fixture = new Fixture();
        Map<String,Object> markerBefore = CueMarkers.snapshot(fixture.graph);
        Map<String,Object> transportBefore = TransportNavigation.snapshot(fixture.graph, new CommandEvidence.Frame(new JsonObject()));

        JsonObject request = new JsonObject();
        request.addProperty("op", "cueStructure");
        request.addProperty("action", "delete");
        request.add("expectedScope", fixture.scope());
        request.addProperty("markerContext", (String)markerBefore.get("context"));
        request.addProperty("transportContext", (String)transportBefore.get("context"));
        request.addProperty("expectedPositionBeats", TRANSPORT_BEATS);
        request.addProperty("confirm", true);
        request.addProperty("acknowledgeNoAutomaticRollback", true);
        request.addProperty("acknowledgeUnverifiedMarkerIdentity", true);
        request.addProperty("dryRun", false);
        request.addProperty("index", 0);
        request.addProperty("expectedName", TARGET_NAME);
        request.addProperty("expectedMarkerPositionBeats", TARGET_BEATS);

        long countRevisionBefore = fixture.graph.revisions.get("markers.itemCount");
        long slotRevisionBefore = fixture.graph.revisions.get("markers.1.exists");
        long survivorNameRevisionBefore = fixture.graph.revisions.get("markers.0.name");
        long survivorPositionRevisionBefore = fixture.graph.revisions.get("markers.0.position");
        CommandEvidence.Frame mutation = new CommandEvidence.Frame(request);
        fixture.graph.evidence = mutation;

        CueStructure.Operation operation = new CueStructure.Operation(fixture.graph, request, 100, BUILD, INSTANCE);
        if (fixture.deleteCalls != 1) {
            throw new AssertionError("the explicitly targeted CueMarker.deleteObject must run exactly once; preflight receipt=" + operation.result());
        }
        check(!operation.advance(100), "the dispatch tick must not count as a later controller sample");
        check(!operation.advance(101), "the first later stable marker sample must not complete verification");
        check(operation.advance(102), "the second later stable marker sample must complete verification");

        Map<String,Object> receipt = operation.result();
        check(Boolean.TRUE.equals(receipt.get("success")), "delete receipt should report success: " + receipt);
        check(Boolean.TRUE.equals(receipt.get("verified")), "delete receipt should be verified: " + receipt);
        checkEquals(Boolean.TRUE, receipt.get("executed"), "completed DeleteableObject.deleteObject must be known executed");
        checkEquals(Boolean.FALSE, receipt.get("executionUnknown"), "completed delete must not be UNKNOWN");
        checkEquals(Boolean.FALSE, receipt.get("guardExecutionUnknown"), "synthetic guard getters must all return");
        checkEquals("TARGET_STATE_VERIFIED", receipt.get("state"), "two later stable reads should verify the requested row removal");
        checkEquals(Boolean.TRUE, receipt.get("noAutomaticRetry"), "the write must retain an explicit no-retry policy");
        checkEquals(Boolean.FALSE, receipt.get("writesUncertainUntilReload"), "known verified delete must not latch uncertainty");
        checkEquals(Boolean.TRUE, receipt.get("commandContextConsumed"), "the one-shot delete context must be consumed");
        checkEquals(2, receipt.get("getterPasses"), "exactly two later marker-window passes are required");
        checkEquals(Boolean.FALSE, receipt.get("persistentMarkerIdentityVerified"), "the indexed window does not establish persistent marker identity");
        checkEquals(Boolean.FALSE, receipt.get("persistenceVerified"), "controller callbacks do not establish saved-project persistence");
        checkEquals(Boolean.FALSE, receipt.get("automaticRollback"), "the delete has no automatic rollback claim");
        checkEquals(Boolean.FALSE, receipt.get("atomic"), "the delete has no atomicity claim");
        checkEquals(1, fixture.deleteCalls, "readback ticks must never repeat the delete");

        List<?> beforeRows = (List<?>)markerBefore.get("items");
        checkEquals(TARGET_NAME, ((Map<?,?>)beforeRows.get(0)).get("name"), "the requested target must be present before deletion");
        checkEquals(REMAINING_NAME, ((Map<?,?>)beforeRows.get(1)).get("name"), "the surviving marker must be present before deletion");
        Map<?,?> actual = (Map<?,?>)receipt.get("actual");
        checkEquals(1, actual.get("totalCount"), "the later complete window should contain one remaining marker");
        List<?> afterRows = (List<?>)actual.get("items");
        checkEquals(Boolean.TRUE, ((Map<?,?>)afterRows.get(0)).get("exists"), "the compacted first slot should remain occupied");
        checkEquals(REMAINING_NAME, ((Map<?,?>)afterRows.get(0)).get("name"), "the unrelated marker name must be preserved");
        checkEquals(REMAINING_BEATS, ((Map<?,?>)afterRows.get(0)).get("position"), "the unrelated marker position must be preserved");
        checkEquals(Boolean.FALSE, ((Map<?,?>)afterRows.get(1)).get("exists"), "the former last slot should become empty");

        check(fixture.graph.revisions.get("markers.itemCount") > countRevisionBefore, "marker-count observer revision must advance");
        check(fixture.graph.revisions.get("markers.1.exists") > slotRevisionBefore, "compacted last-slot observer revision must advance");
        check(fixture.graph.revisions.get("markers.0.name") > survivorNameRevisionBefore, "survivor-name observer revision must advance");
        check(fixture.graph.revisions.get("markers.0.position") > survivorPositionRevisionBefore, "survivor-position observer revision must advance");
        checkEquals(1, mutation.entered, "mutation evidence must contain one public delete entry");
        checkEquals(1, mutation.returned, "mutation evidence must contain one returned public delete call");
        checkEquals(1, mutation.effects.size(), "mutation evidence must contain exactly one effect");
        Map<?,?> effect = mutation.effects.getFirst();
        checkEquals("markers.0", effect.get("target"), "delete evidence must name the selected marker slot");
        checkEquals("DeleteableObject.deleteObject()", effect.get("apiCall"), "delete evidence must name the public API method");
        checkEquals(Boolean.TRUE, effect.get("returned"), "delete evidence must record the API return");

        System.out.println("CueStructurePositiveSafetyTest PASS: one typed delete, compacted two-slot readback, two later stable ticks; offline synthetic fixture only");
    }
}
