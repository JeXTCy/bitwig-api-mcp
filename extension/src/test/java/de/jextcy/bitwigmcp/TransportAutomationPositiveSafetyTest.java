package de.jextcy.bitwigmcp;

import com.bitwig.extension.callback.BooleanValueChangedCallback;
import com.bitwig.extension.callback.EnumValueChangedCallback;
import com.bitwig.extension.callback.StringValueChangedCallback;
import com.bitwig.extension.controller.api.*;
import com.google.gson.JsonObject;
import java.lang.reflect.InvocationHandler;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.util.*;

/** Offline API-25 proxy regression for one transport automation flag write. */
public final class TransportAutomationPositiveSafetyTest {
    private static final String PROJECT = "Offline Transport Automation Test";
    private static final String ROOT_ID = "offline-automation-root";
    private static final String BUILD = "b".repeat(64);
    private static final String INSTANCE = "22222222-2222-4222-8222-222222222222";
    private static final String TARGET_PATH = "transport.isArrangerAutomationWriteEnabled";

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
        return (T)Proxy.newProxyInstance(TransportAutomationPositiveSafetyTest.class.getClassLoader(), new Class<?>[] {api}, handler);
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
        final Graph graph;
        final Map<String,Object> values = new LinkedHashMap<>();
        final Map<String,List<Object>> observers = new LinkedHashMap<>();
        final Map<String,Object> handles = new LinkedHashMap<>();
        int arrangerWriteSetterCalls;
        int writeModeSetterCalls;
        int resetAutomationOverridesCalls;
        boolean throwArrangerWriteSetter;
        boolean throwEnumPreflight;

        Fixture() {
            graph = new Graph();
            registerValue("application.projectName", StringValue.class, PROJECT);
            registerValue(ProjectIdentity.ROOT + ".channelId", StringValue.class, ROOT_ID);
            registerValue(ProjectIdentity.ROOT + ".exists", BooleanValue.class, true);
            registerValue("transport.exists", BooleanValue.class, true);
            registerValue(TARGET_PATH, SettableBooleanValue.class, false);
            registerValue("transport.isClipLauncherAutomationWriteEnabled", SettableBooleanValue.class, false);
            registerValue("transport.automationWriteMode", SettableEnumValue.class, "latch");
            registerValue("transport.isAutomationOverrideActive", BooleanValue.class, false);
            registerValue("transport.isPlaying", SettableBooleanValue.class, false);
            registerValue("transport.isArrangerRecordEnabled", SettableBooleanValue.class, false);

            graph.nodes.put("transport", proxy(Transport.class, this::transportCall));
            for (String path : handles.keySet()) notifyObservers(path);
        }

        private <T> T registerValue(String path, Class<T> api, Object initial) {
            values.put(path, initial);
            observers.put(path, new ArrayList<>());
            T handle = proxy(api, (p,m,a) -> {
                Object object = objectMethod(p,m,a,"synthetic " + api.getSimpleName() + " " + path);
                if (object != null || Set.of("toString", "hashCode", "equals").contains(m.getName())) return object;
                return switch (m.getName()) {
                    case "markInterested" -> null;
                    case "addValueObserver" -> { observers.get(path).add(a[0]); yield null; }
                    case "get" -> values.get(path);
                    case "enumDefinition" -> {
                        if (throwEnumPreflight && path.equals("transport.automationWriteMode")) {
                            throw new IllegalStateException("OFFLINE_ENUM_PREFLIGHT_THROW");
                        }
                        yield null;
                    }
                    case "set" -> {
                        if (TARGET_PATH.equals(path)) {
                            if (!Boolean.TRUE.equals(a[0])) throw new AssertionError("Unexpected arranger-write value: " + a[0]);
                            arrangerWriteSetterCalls++;
                            if (throwArrangerWriteSetter) throw new IllegalStateException("OFFLINE_SETTER_THROW");
                        } else if (path.equals("transport.automationWriteMode")) {
                            if (!"write".equals(a[0])) throw new AssertionError("Unexpected automation write mode: " + a[0]);
                            writeModeSetterCalls++;
                        } else {
                            throw new AssertionError("Unexpected setter target: " + path);
                        }
                        values.put(path, a[0]);
                        notifyObservers(path);
                        yield null;
                    }
                    default -> throw new AssertionError("Unexpected " + api.getSimpleName() + " call for " + path + ": " + m.getName());
                };
            });
            handles.put(path, handle);
            graph.register(path, handle, 0);
            return handle;
        }

        private Object transportCall(Object p, Method m, Object[] a) {
            Object value = switch (m.getName()) {
                case "exists" -> handles.get("transport.exists");
                case "isArrangerAutomationWriteEnabled" -> handles.get(TARGET_PATH);
                case "isClipLauncherAutomationWriteEnabled" -> handles.get("transport.isClipLauncherAutomationWriteEnabled");
                case "automationWriteMode" -> handles.get("transport.automationWriteMode");
                case "isAutomationOverrideActive" -> handles.get("transport.isAutomationOverrideActive");
                case "isPlaying" -> handles.get("transport.isPlaying");
                case "isArrangerRecordEnabled" -> handles.get("transport.isArrangerRecordEnabled");
                case "resetAutomationOverrides" -> {
                    resetAutomationOverridesCalls++;
                    values.put("transport.isAutomationOverrideActive", false);
                    notifyObservers("transport.isAutomationOverrideActive");
                    yield null;
                }
                default -> null;
            };
            if (value != null || Set.of("exists", "isArrangerAutomationWriteEnabled", "isClipLauncherAutomationWriteEnabled",
                    "automationWriteMode", "isAutomationOverrideActive", "isPlaying", "isArrangerRecordEnabled",
                    "resetAutomationOverrides").contains(m.getName())) return value;
            Object object = objectMethod(p,m,a,"offline transport automation proxy");
            if (object != null || Set.of("toString", "hashCode", "equals").contains(m.getName())) return object;
            throw new AssertionError("Unexpected Transport API call: " + m.getName());
        }

        private void notifyObservers(String path) {
            Object value = values.get(path);
            for (Object observer : List.copyOf(observers.get(path))) {
                if (observer instanceof BooleanValueChangedCallback callback) callback.valueChanged((Boolean)value);
                else if (observer instanceof EnumValueChangedCallback callback) callback.valueChanged((String)value);
                else if (observer instanceof StringValueChangedCallback callback) callback.valueChanged((String)value);
                else throw new AssertionError("Unexpected observer type for " + path + ": " + observer.getClass());
            }
        }

        void setAutomationOverrideActive(boolean active) {
            values.put("transport.isAutomationOverrideActive", active);
            notifyObservers("transport.isAutomationOverrideActive");
        }
    }

    private static JsonObject request(Fixture fixture, String action, Object expectedCurrent, Object value) {
        Graph graph = fixture.graph;
        Map<String,Object> before = TransportAutomation.snapshot(graph);
        JsonObject request = new JsonObject();
        request.addProperty("op", "transportAutomation");
        request.addProperty("action", action);
        request.addProperty("context", (String)before.get("context"));
        request.add("expectedCurrent", graph.json.toJsonTree(expectedCurrent));
        if (value != null) request.add("value", graph.json.toJsonTree(value));
        request.addProperty("confirm", true);
        request.addProperty("dryRun", false);
        return request;
    }

    @SuppressWarnings("unchecked")
    private static Map<String,Object> completeReceipt(CommandEvidence.Frame frame, Map<String,Object> result) {
        return (Map<String,Object>)CommandEvidence.withReceipt(frame, result);
    }

    private static void positiveArrangerWrite() {
        Fixture fixture = new Fixture();
        Graph graph = fixture.graph;
        Map<String,Object> before = TransportAutomation.snapshot(graph);
        checkEquals(Boolean.FALSE, before.get("isArrangerAutomationWriteEnabled"), "fixture must begin with arranger automation write disabled");
        checkEquals(Boolean.FALSE, before.get("isClipLauncherAutomationWriteEnabled"), "launcher automation write must remain disabled");
        checkEquals("latch", before.get("automationWriteMode"), "automation mode must be a valid observed value");
        checkEquals(Boolean.FALSE, before.get("isAutomationOverrideActive"), "automation overrides must begin inactive");

        JsonObject request = request(fixture, "arrangerWrite", false, true);
        CommandEvidence.Frame frame = CommandEvidence.start(request);
        check(frame != null, "transportAutomation must create API-call evidence");
        graph.evidence = frame;

        TransportAutomation.Operation operation = new TransportAutomation.Operation(graph, request, 40);
        checkEquals(1, fixture.arrangerWriteSetterCalls, "the typed arranger-write setter must execute exactly once");
        check(!operation.advance(40), "the dispatch tick must not count as a later readback");
        check(!operation.advance(41), "one later matching transport sample is insufficient");
        check(operation.advance(42), "the second later matching transport sample should complete verification");

        Map<String,Object> receipt = completeReceipt(frame, operation.result());
        check(Boolean.TRUE.equals(receipt.get("success")) && Boolean.TRUE.equals(receipt.get("verified")),
                "two later samples should verify the requested public transport flag: " + receipt);
        checkEquals(Boolean.TRUE, receipt.get("executed"), "the returned typed setter must remain a known executed action");
        checkEquals(Boolean.FALSE, receipt.get("executionUnknown"), "a returned setter must have an explicit known-execution flag");
        checkEquals("TARGET_STATE_VERIFIED", receipt.get("state"), "the positive receipt must name the verified target state");
        checkEquals(2, receipt.get("getterPasses"), "exactly two later getter passes are required");
        checkEquals(Boolean.FALSE, receipt.get("automationContentVerified"), "a flag readback must not claim automation content verification");
        checkEquals("public_transport_automation_values_only", receipt.get("verificationScope"), "verification must remain limited to public transport values");
        checkEquals(Boolean.TRUE, receipt.get("noAutomaticRetry"), "the write must retain an explicit no-retry policy");
        checkEquals(Boolean.FALSE, receipt.get("previous"), "receipt must preserve the known previous flag");
        checkEquals(Boolean.TRUE, receipt.get("requested"), "receipt must preserve the requested flag");
        @SuppressWarnings("unchecked") Map<String,Object> actual = (Map<String,Object>)receipt.get("actual");
        checkEquals(Boolean.TRUE, actual.get("isArrangerAutomationWriteEnabled"), "later public readback must expose the requested flag");
        checkEquals(Boolean.FALSE, actual.get("isClipLauncherAutomationWriteEnabled"), "unrequested launcher write flag must remain unchanged");
        checkEquals("latch", actual.get("automationWriteMode"), "unrequested automation mode must remain unchanged");
        checkEquals(1, fixture.arrangerWriteSetterCalls, "readback ticks must never repeat the setter");
        check(graph.revisions.get(TARGET_PATH) > 1, "the observer revision must advance for the requested flag");
        @SuppressWarnings("unchecked") Map<String,Object> nativeCallEvidence = (Map<String,Object>)receipt.get("nativeCallEvidence");
        checkEquals(Boolean.TRUE, nativeCallEvidence.get("available"), "typed setter call evidence must be available");
        checkEquals(1, nativeCallEvidence.get("entered"), "exactly one public setter entry must be recorded");
        checkEquals(1, nativeCallEvidence.get("returned"), "the public setter must be recorded as returned");
        @SuppressWarnings("unchecked") List<Map<String,Object>> effects = (List<Map<String,Object>>)nativeCallEvidence.get("effects");
        checkEquals(1, effects.size(), "exactly one API effect must be recorded");
        checkEquals(TARGET_PATH, effects.getFirst().get("target"), "the effect must identify the arranger-write value");
        checkEquals("SettableBooleanValue.set", effects.getFirst().get("apiCall"), "the effect must identify the typed setter");
        checkEquals(Boolean.TRUE, effects.getFirst().get("returned"), "the public setter must be recorded as returned");
        checkEquals("SettableBooleanValue.set", receipt.get("apiCall"), "boolean action receipt must name the exact typed API setter");

        graph.evidence = null;
    }

    private static void unknownArrangerWrite() {
        Fixture fixture = new Fixture();
        fixture.throwArrangerWriteSetter = true;
        JsonObject request = request(fixture, "arrangerWrite", false, true);
        CommandEvidence.Frame frame = CommandEvidence.start(request);
        check(frame != null, "transportAutomation must create a frame for an uncertain setter");
        fixture.graph.evidence = frame;

        TransportAutomation.Operation operation = new TransportAutomation.Operation(fixture.graph, request, 50);
        checkEquals(1, fixture.arrangerWriteSetterCalls, "the throwing setter must be attempted once");
        check(operation.advance(50), "a dispatch exception must terminate without a readback retry");
        Map<String,Object> receipt = completeReceipt(frame, operation.result());
        checkEquals(Boolean.FALSE, receipt.get("success"), "a throwing setter cannot report success");
        checkEquals(Boolean.FALSE, receipt.get("verified"), "a throwing setter cannot report verified state");
        check(receipt.containsKey("executed") && receipt.get("executed") == null, "a throwing setter must keep execution unknown");
        checkEquals(Boolean.TRUE, receipt.get("executionUnknown"), "a throwing setter must have an explicit UNKNOWN flag");
        checkEquals(Boolean.TRUE, receipt.get("noAutomaticRetry"), "an uncertain setter must prohibit automatic retry");
        checkEquals("AUTOMATION_DISPATCH_UNKNOWN", receipt.get("state"), "the receipt must identify the uncertain dispatch");
        checkEquals(1, fixture.arrangerWriteSetterCalls, "the UNKNOWN path must never replay the setter");

        @SuppressWarnings("unchecked") Map<String,Object> nativeCallEvidence = (Map<String,Object>)receipt.get("nativeCallEvidence");
        checkEquals(Boolean.TRUE, nativeCallEvidence.get("available"), "UNKNOWN call evidence must remain available");
        checkEquals(1, nativeCallEvidence.get("entered"), "the failed call must record its entry");
        checkEquals(0, nativeCallEvidence.get("returned"), "a throwing call must not be recorded as returned");
        @SuppressWarnings("unchecked") List<Map<String,Object>> effects = (List<Map<String,Object>>)nativeCallEvidence.get("effects");
        checkEquals(1, effects.size(), "the failed call must remain in the effect inventory");
        checkEquals(TARGET_PATH, effects.getFirst().get("target"), "UNKNOWN evidence must name the target value");
        checkEquals("SettableBooleanValue.set", effects.getFirst().get("apiCall"), "UNKNOWN evidence must name the attempted setter");
        checkEquals(Boolean.FALSE, effects.getFirst().get("returned"), "the throwing setter must be marked unreturned");
        checkEquals("SettableBooleanValue.set", receipt.get("apiCall"), "UNKNOWN boolean receipt must name the exact attempted setter");
        fixture.graph.evidence = null;
    }

    private static void preApiDispatchRejectionIsKnown() {
        Fixture fixture = new Fixture();
        fixture.throwEnumPreflight = true;
        JsonObject request = request(fixture, "writeMode", "latch", "write");
        CommandEvidence.Frame frame = CommandEvidence.start(request);
        check(frame != null, "transportAutomation must create a frame for a known pre-dispatch rejection");
        fixture.graph.evidence = frame;

        TransportAutomation.Operation operation = new TransportAutomation.Operation(fixture.graph, request, 55);
        checkEquals(0, frame.entered, "the pre-Graph.set rejection must occur before any public API entry");
        checkEquals(0, frame.returned, "the pre-Graph.set rejection must have no public API return");
        check(operation.advance(55), "a known pre-dispatch rejection must finish without retrying");
        Map<String,Object> receipt = completeReceipt(frame, operation.result());
        checkEquals(Boolean.FALSE, receipt.get("success"), "pre-dispatch rejection cannot report success");
        checkEquals(Boolean.FALSE, receipt.get("verified"), "pre-dispatch rejection cannot report verified state");
        checkEquals(Boolean.FALSE, receipt.get("executed"), "an available empty frame proves no API call was entered");
        checkEquals(Boolean.FALSE, receipt.get("executionUnknown"), "an available empty frame is a known rejection, not UNKNOWN");
        checkEquals("AUTOMATION_DISPATCH_REJECTED", receipt.get("state"), "the state must distinguish known rejection from unknown dispatch");
        checkEquals(Boolean.TRUE, receipt.get("noAutomaticRetry"), "known rejection must retain the no-retry policy");
        checkEquals("SettableEnumValue.set", receipt.get("apiCall"), "write-mode receipt must name the exact enum setter");
        checkEquals(0, fixture.writeModeSetterCalls, "the enum setter must not run when its preflight getter throws");
        checkEquals(0, fixture.arrangerWriteSetterCalls, "no typed boolean API setter may run in the rejected write-mode fixture");
        @SuppressWarnings("unchecked") Map<String,Object> nativeCallEvidence = (Map<String,Object>)receipt.get("nativeCallEvidence");
        checkEquals(Boolean.TRUE, nativeCallEvidence.get("available"), "the known-rejection frame must remain attached");
        checkEquals(List.of(), nativeCallEvidence.get("effects"), "no public effect may appear before Graph.set dispatch");
        fixture.graph.evidence = null;
    }

    private static void missingFrameRemainsUnknown() {
        Fixture fixture = new Fixture();
        fixture.throwEnumPreflight = true;
        JsonObject request = request(fixture, "writeMode", "latch", "write");
        fixture.graph.evidence = null;

        TransportAutomation.Operation operation = new TransportAutomation.Operation(fixture.graph, request, 57);
        check(operation.advance(57), "a missing-frame failure must finish without automatic retry");
        Map<String,Object> receipt = completeReceipt(null, operation.result());
        checkEquals(Boolean.FALSE, receipt.get("success"), "missing evidence cannot claim success");
        checkEquals(Boolean.FALSE, receipt.get("verified"), "missing evidence cannot claim verified state");
        check(receipt.containsKey("executed") && receipt.get("executed") == null, "missing frame must conservatively leave execution unknown");
        checkEquals(Boolean.TRUE, receipt.get("executionUnknown"), "missing frame must explicitly report UNKNOWN");
        checkEquals("AUTOMATION_DISPATCH_UNKNOWN", receipt.get("state"), "missing evidence must use the UNKNOWN state");
        checkEquals(Boolean.TRUE, receipt.get("noAutomaticRetry"), "missing evidence must prohibit automatic retry");
        @SuppressWarnings("unchecked") Map<String,Object> nativeCallEvidence = (Map<String,Object>)receipt.get("nativeCallEvidence");
        checkEquals(Boolean.FALSE, nativeCallEvidence.get("available"), "missing evidence must stay explicitly unavailable");
    }

    private static void resetOverridesRecordsTypedApiCall() {
        Fixture fixture = new Fixture();
        fixture.setAutomationOverrideActive(true);
        JsonObject request = request(fixture, "resetOverrides", true, null);
        CommandEvidence.Frame frame = CommandEvidence.start(request);
        check(frame != null, "transportAutomation reset must create API-call evidence");
        fixture.graph.evidence = frame;

        TransportAutomation.Operation operation = new TransportAutomation.Operation(fixture.graph, request, 60);
        checkEquals(1, fixture.resetAutomationOverridesCalls, "automation overrides must reset exactly once");
        check(!operation.advance(60), "reset dispatch tick must not count as a later readback");
        check(!operation.advance(61), "one later reset sample must be insufficient");
        check(operation.advance(62), "two later reset samples should verify the public override flag");
        Map<String,Object> receipt = completeReceipt(frame, operation.result());
        checkEquals(Boolean.TRUE, receipt.get("success"), "verified override reset should report success");
        checkEquals(Boolean.TRUE, receipt.get("executed"), "returned reset call must be known executed");
        checkEquals(Boolean.FALSE, receipt.get("executionUnknown"), "returned reset must explicitly report no UNKNOWN");
        checkEquals(2, receipt.get("getterPasses"), "override reset requires two later getter passes");
        @SuppressWarnings("unchecked") Map<String,Object> nativeCallEvidence = (Map<String,Object>)receipt.get("nativeCallEvidence");
        checkEquals(1, nativeCallEvidence.get("entered"), "reset call must record one API entry");
        checkEquals(1, nativeCallEvidence.get("returned"), "reset call must record one API return");
        @SuppressWarnings("unchecked") List<Map<String,Object>> effects = (List<Map<String,Object>>)nativeCallEvidence.get("effects");
        checkEquals("transport", effects.getFirst().get("target"), "reset effect must name the Transport receiver");
        checkEquals("Transport.resetAutomationOverrides()", effects.getFirst().get("apiCall"), "reset effect must name the typed API call");
        checkEquals(Boolean.TRUE, effects.getFirst().get("returned"), "reset API call must be recorded as returned");
        checkEquals(1, fixture.resetAutomationOverridesCalls, "readback must not replay the reset API call");
        fixture.graph.evidence = null;
    }

    public static void main(String[] args) {
        positiveArrangerWrite();
        unknownArrangerWrite();
        preApiDispatchRejectionIsKnown();
        missingFrameRemainsUnknown();
        resetOverridesRecordsTypedApiCall();

        System.out.println("TransportAutomationPositiveSafetyTest PASS: setter/readback, UNKNOWN receipt, and override-reset API evidence; offline synthetic fixtures only");
    }
}
