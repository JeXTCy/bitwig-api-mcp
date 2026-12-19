package de.jextcy.bitwigmcp;

import com.bitwig.extension.callback.*;
import com.bitwig.extension.controller.api.*;
import com.google.gson.JsonObject;
import java.lang.reflect.InvocationHandler;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.util.*;

/** Offline API-25 proxy regression for one guarded time-signature write. */
public final class TimeSignatureStatePositiveSafetyTest {
    private static final String PROJECT = "Offline Time Signature Test";
    private static final String ROOT_ID = "offline-time-signature-root";
    private static final String BUILD = "a".repeat(64);
    private static final String INSTANCE = "00000000-0000-4000-8000-000000000052";
    private static final String SIGNATURE = TimeSignatureState.PATH;
    private static final String NUMERATOR = SIGNATURE + ".numerator";
    private static final String DENOMINATOR = SIGNATURE + ".denominator";
    private static final String TICKS = SIGNATURE + ".ticks";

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
        return (T)Proxy.newProxyInstance(TimeSignatureStatePositiveSafetyTest.class.getClassLoader(), new Class<?>[] {api}, handler);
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
        final TimeSignatureValue timeSignature;
        String pendingSet;
        String lastSet;
        int setCalls;
        int transportTimeSignatureReads;
        boolean failTimeSignatureGetter;

        Fixture() {
            for (String path : TimeSignatureState.GUARDS) {
                if (path.equals("application.projectName")) {
                    value(path, StringValue.class, PROJECT);
                } else if (path.equals(ProjectIdentity.ROOT + ".channelId")) {
                    value(path, StringValue.class, ROOT_ID);
                } else {
                    boolean exists = path.equals(ProjectIdentity.ROOT + ".exists") || path.equals("transport.exists");
                    value(path, BooleanValue.class, exists);
                }
            }
            timeSignature = value(SIGNATURE, TimeSignatureValue.class, "4/4");
            value(NUMERATOR, SettableIntegerValue.class, 4);
            value(DENOMINATOR, SettableIntegerValue.class, 4);
            value(TICKS, SettableIntegerValue.class, 960);

            Transport transport = proxy(Transport.class, (p,m,a) -> switch (m.getName()) {
                case "timeSignature" -> { transportTimeSignatureReads++; yield timeSignature; }
                case "exists" -> handles.get("transport.exists");
                case "toString", "hashCode", "equals" -> objectMethod(p,m,a,"synthetic Transport");
                default -> throw new AssertionError("Unexpected Transport API call: " + m.getName());
            });
            graph.register("transport", transport, 0);
            for (Map.Entry<String,Object> entry : handles.entrySet()) graph.register(entry.getKey(), entry.getValue(), 0);
            TimeSignatureState.install(graph);
            check(graph.timeSignatureBinding != null,
                "API-25 time-signature binding should initialize: " + graph.initializationWarnings);

            // Deliver the initial observer frames the host normally supplies.
            for (String path : handles.keySet()) notifyCallbacks(path);
            for (String path : TimeSignatureState.GUARDS) {
                check(graph.revisions.getOrDefault(path, 0L) > 0,
                    "Guard value must have a fresh callback revision: " + path);
            }
            checkEquals(Boolean.TRUE, values.get(ProjectIdentity.ROOT + ".exists"),
                "The observed project root must exist in the guarded fixture");
            checkEquals(Boolean.TRUE, values.get("transport.exists"),
                "The observed transport must exist in the guarded fixture");
            for (String flag : TransportNavigation.FLAGS) {
                checkEquals(Boolean.FALSE, values.get("transport." + flag),
                    "Playback, recording and automation guards must be inactive: " + flag);
            }
            check(graph.revisions.getOrDefault(SIGNATURE, 0L) > 0,
                "TimeSignatureValue must have a fresh callback revision");
            for (String path : List.of(NUMERATOR, DENOMINATOR, TICKS)) {
                check(graph.revisions.getOrDefault(path, 0L) > 0,
                    "Time-signature component must have a fresh callback revision: " + path);
            }
        }

        private <T> T value(String path, Class<T> api, Object initial) {
            values.put(path, initial);
            T handle = proxy(api, (p,m,a) -> switch (m.getName()) {
                case "markInterested" -> null;
                case "addValueObserver" -> {
                    callbacks.computeIfAbsent(path, ignored -> new ArrayList<>()).add(a[0]);
                    yield null;
                }
                case "get" -> {
                    if (path.equals(SIGNATURE) && failTimeSignatureGetter) {
                        throw new IllegalStateException("synthetic post-write getter unavailable");
                    }
                    yield values.get(path);
                }
                case "numerator" -> {
                    check(path.equals(SIGNATURE), "Only the bound TimeSignatureValue exposes numerator()");
                    yield handles.get(NUMERATOR);
                }
                case "denominator" -> {
                    check(path.equals(SIGNATURE), "Only the bound TimeSignatureValue exposes denominator()");
                    yield handles.get(DENOMINATOR);
                }
                case "ticks" -> {
                    check(path.equals(SIGNATURE), "Only the bound TimeSignatureValue exposes ticks()");
                    yield handles.get(TICKS);
                }
                case "set" -> {
                    check(path.equals(SIGNATURE), "Only TimeSignatureValue.set(String) is permitted in this fixture");
                    check(a != null && a.length == 1 && a[0] instanceof String,
                        "TimeSignatureValue.set(String) must receive exactly one String argument");
                    setCalls++;
                    pendingSet = (String)a[0];
                    lastSet = pendingSet;
                    yield null;
                }
                case "toString", "hashCode", "equals" -> objectMethod(p,m,a,"synthetic Value " + path);
                default -> throw new AssertionError("Unexpected Value API call for " + path + ": " + m.getName());
            });
            handles.put(path, handle);
            return handle;
        }

        private void notifyCallbacks(String path) {
            Object current = values.get(path);
            for (Object callback : callbacks.getOrDefault(path, List.of())) {
                if (callback instanceof StringValueChangedCallback typed) typed.valueChanged((String)current);
                else if (callback instanceof BooleanValueChangedCallback typed) typed.valueChanged((Boolean)current);
                else if (callback instanceof IntegerValueChangedCallback typed) typed.valueChanged((Integer)current);
                else throw new AssertionError("Unexpected synthetic observer callback at " + path + ": " + callback.getClass());
            }
        }

        void completePendingSet() {
            check(pendingSet != null, "A returned setter must leave one synthetic host update pending");
            String[] parts = pendingSet.split("/", -1);
            check(parts.length == 2, "The requested public setter text must be numerator/denominator");
            values.put(SIGNATURE, pendingSet);
            values.put(NUMERATOR, Integer.parseInt(parts[0]));
            values.put(DENOMINATOR, Integer.parseInt(parts[1]));
            notifyCallbacks(SIGNATURE);
            notifyCallbacks(NUMERATOR);
            notifyCallbacks(DENOMINATOR);
            pendingSet = null;
        }

        JsonObject expectedScope() {
            JsonObject scope = new JsonObject();
            scope.addProperty("project", PROJECT);
            scope.addProperty("projectRootId", ROOT_ID);
            scope.addProperty("buildId", BUILD);
            scope.addProperty("extensionInstanceId", INSTANCE);
            return scope;
        }

        TimeSignatureState.Sample currentSample() {
            JsonObject request = new JsonObject();
            request.addProperty("op", "timeSignatureState");
            request.addProperty("action", "state");
            TimeSignatureState.Operation operation = new TimeSignatureState.Operation(graph, request, 10, BUILD, INSTANCE);
            check(operation.before != null, "Fresh public time-signature context sample is required");
            return operation.before;
        }

        JsonObject setRequest(TimeSignatureState.Sample before) {
            JsonObject request = new JsonObject();
            request.addProperty("op", "timeSignatureState");
            request.addProperty("action", "set");
            request.addProperty("context", before.context());
            request.add("expectedScope", expectedScope());
            request.addProperty("expectedCurrent", before.text());
            request.addProperty("numerator", 7);
            request.addProperty("denominator", 8);
            request.addProperty("confirm", true);
            request.addProperty("acknowledgeTimeSignatureChange", true);
            request.addProperty("dryRun", false);
            return request;
        }
    }

    private static void positiveSetterAndLaterReadback() {
        Fixture fixture = new Fixture();
        TimeSignatureState.Sample before = fixture.currentSample();
        long beforeSignatureRevision = before.revisions().get(SIGNATURE);
        long beforeNumeratorRevision = before.revisions().get(NUMERATOR);
        long beforeDenominatorRevision = before.revisions().get(DENOMINATOR);
        int beforeTicks = before.ticks();
        JsonObject request = fixture.setRequest(before);
        CommandEvidence.Frame mutation = new CommandEvidence.Frame(request);
        fixture.graph.evidence = mutation;

        TimeSignatureState.Operation operation = new TimeSignatureState.Operation(
            fixture.graph, request, 20, BUILD, INSTANCE);
        if (operation.failure != null) {
            throw new AssertionError("The guarded time-signature write should pass preflight: " + operation.result());
        }
        checkEquals("7/8", fixture.lastSet, "The API setter must receive the requested public text");
        checkEquals(1, fixture.setCalls, "Exactly one API-25 TimeSignatureValue.set(String) call is allowed");
        checkEquals("4/4", fixture.values.get(SIGNATURE), "The synthetic host state must wait for callback readback");
        check(!operation.advance(20), "The dispatch tick cannot count as a later verification sample");

        fixture.completePendingSet();
        check(fixture.graph.revisions.get(SIGNATURE) > beforeSignatureRevision,
            "The TimeSignatureValue callback must advance the public revision");
        check(fixture.graph.revisions.get(NUMERATOR) > beforeNumeratorRevision,
            "The numerator callback must advance the component revision");
        check(fixture.graph.revisions.get(DENOMINATOR) > beforeDenominatorRevision,
            "The denominator callback must advance the component revision");
        check(!operation.advance(21), "One later stable getter frame is insufficient");
        checkEquals(1, operation.passes, "The first later stable getter frame must count once");
        check(!operation.advance(21), "A duplicate controller tick cannot count as a second readback");
        checkEquals(1, operation.passes, "A duplicate tick must preserve the single verification pass");
        check(operation.advance(22), "The second later stable getter frame should complete verification");

        Map<String,Object> receipt = operation.result();
        check(Boolean.TRUE.equals(receipt.get("success")) && Boolean.TRUE.equals(receipt.get("verified")),
            "The later stable public getter frames should verify the requested state: " + receipt);
        checkEquals("TARGET_STATE_VERIFIED", receipt.get("state"), "The receipt must distinguish verified target state");
        check(Boolean.TRUE.equals(receipt.get("executed")) && Boolean.FALSE.equals(receipt.get("executionUnknown")),
            "The returned setter must have known execution evidence: " + receipt);
        check(Boolean.FALSE.equals(receipt.get("guardExecutionUnknown")),
            "All guard and time-signature getters must return in the positive case: " + receipt);
        checkEquals(2, receipt.get("getterPasses"), "Exactly two later matching getter frames are required");
        check(Boolean.FALSE.equals(receipt.get("writesUncertainUntilReload")),
            "A fully verified write must not leave the reload uncertainty latch set");
        checkEquals(960, fixture.values.get(TICKS), "The public TimeSignatureValue setter must preserve tick subdivisions");
        check(fixture.transportTimeSignatureReads > 0,
            "The exact Transport.timeSignature() binding must be checked during readback");
        check(mutation.entered == 1 && mutation.returned == 1 && mutation.effects.size() == 1,
            "Mutation evidence must show exactly one returned public setter: " + mutation.effects);
        Map<String,Object> effect = mutation.effects.getFirst();
        checkEquals(SIGNATURE, effect.get("target"), "The mutation receipt must name the bound time-signature target");
        checkEquals("TimeSignatureValue.set(String)", effect.get("apiCall"), "The mutation receipt must identify the API-25 setter");
        check(Boolean.TRUE.equals(effect.get("returned")), "The exact setter call must have returned");
        checkEquals("7/8", fixture.values.get(SIGNATURE), "The independent public getter backing value must be updated");
        checkEquals(7, fixture.values.get(NUMERATOR), "The numerator component must reflect the callback readback");
        checkEquals(8, fixture.values.get(DENOMINATOR), "The denominator component must reflect the callback readback");
        checkEquals(beforeTicks, fixture.values.get(TICKS), "The existing tick component must remain unchanged");
    }

    private static void knownSetterWithUnavailableLaterGetterIsNotRetried() {
        Fixture fixture = new Fixture();
        TimeSignatureState.Sample before = fixture.currentSample();
        JsonObject request = fixture.setRequest(before);
        CommandEvidence.Frame mutation = new CommandEvidence.Frame(request);
        fixture.graph.evidence = mutation;

        TimeSignatureState.Operation operation = new TimeSignatureState.Operation(
            fixture.graph, request, 30, BUILD, INSTANCE);
        if (operation.failure != null) {
            throw new AssertionError("The guarded setter should return before the later getter failure: " + operation.result());
        }
        checkEquals(1, fixture.setCalls, "The first setter should be dispatched exactly once");
        check(!operation.advance(30), "The dispatch tick cannot count as readback");
        fixture.completePendingSet();
        fixture.failTimeSignatureGetter = true;

        check(operation.advance(31), "An unavailable later getter should terminate with an honest failure receipt");
        Map<String,Object> receipt = operation.result();
        check(Boolean.FALSE.equals(receipt.get("success")) && Boolean.FALSE.equals(receipt.get("verified")),
            "A missing post-write getter cannot report success or verification: " + receipt);
        checkEquals("GUARD_READ_UNKNOWN", receipt.get("state"), "A thrown post-write getter must remain explicitly unknown");
        check(Boolean.TRUE.equals(receipt.get("executed")) && Boolean.FALSE.equals(receipt.get("executionUnknown")),
            "The setter return is known even though the later target state is unknown: " + receipt);
        check(Boolean.TRUE.equals(receipt.get("guardExecutionUnknown")),
            "The incomplete later getter sequence must remain marked unknown");
        check(Boolean.TRUE.equals(receipt.get("writesUncertainUntilReload")),
            "A returned mutation with unavailable readback must hold the reload uncertainty latch");
        check(Boolean.TRUE.equals(receipt.get("noAutomaticRetry")),
            "The setter must not be retried automatically after unknown readback");
        checkEquals(1, fixture.setCalls, "Unknown readback must never dispatch a second setter");
        check(operation.advance(32), "The terminal unknown operation must remain terminal");
        checkEquals(1, fixture.setCalls, "A later tick must not retry a terminal unknown write");
        check(mutation.entered == 1 && mutation.returned == 1,
            "The one setter remains known-returned despite the readback failure");
    }

    private static void stateReadIsVerifiedWithoutMutation() {
        Fixture fixture = new Fixture();
        JsonObject request = new JsonObject();
        request.addProperty("op", "timeSignatureState");
        request.addProperty("action", "state");
        CommandEvidence.Frame mutation = new CommandEvidence.Frame(request);
        fixture.graph.evidence = mutation;

        TimeSignatureState.Operation operation = new TimeSignatureState.Operation(
            fixture.graph, request, 40, BUILD, INSTANCE);
        if (operation.failure != null) {
            throw new AssertionError("The bound public time-signature read should pass preflight: " + operation.result());
        }
        check(!operation.done, "A state read must wait for later getter frames instead of trusting the first sample");
        check(!operation.advance(40), "The request tick cannot count as a later read frame");
        check(!operation.advance(41), "One later stable getter frame is insufficient for a verified read");
        check(!operation.advance(41), "A duplicate controller tick cannot count as a second read frame");
        checkEquals(1, operation.passes, "A duplicate tick must preserve the single read pass");
        check(operation.advance(42), "The second later stable getter frame should complete the read");

        Map<String,Object> receipt = operation.result();
        check(Boolean.TRUE.equals(receipt.get("success")) && Boolean.TRUE.equals(receipt.get("verified")),
            "Two later stable public getter frames should verify the read: " + receipt);
        checkEquals("TARGET_STATE_VERIFIED", receipt.get("state"), "The read receipt must report verified target state");
        check(Boolean.FALSE.equals(receipt.get("executed")) && Boolean.FALSE.equals(receipt.get("executionUnknown")),
            "A read must report no executed mutation and known execution state: " + receipt);
        check(Boolean.FALSE.equals(receipt.get("guardExecutionUnknown")),
            "All guard and time-signature getters must return in the read: " + receipt);
        checkEquals(2, receipt.get("getterPasses"), "Exactly two later matching getter frames are required");
        checkEquals(null, receipt.get("requested"), "A read must not carry a requested meter");
        check(Boolean.FALSE.equals(receipt.get("writesUncertainUntilReload")), "A read must not set the write uncertainty latch");
        checkEquals(0, fixture.setCalls, "A read must never call TimeSignatureValue.set(String)");
        check(mutation.entered == 0 && mutation.returned == 0 && mutation.effects.isEmpty(),
            "A read must not record any mutation evidence: " + mutation.effects);
        check(fixture.transportTimeSignatureReads > 0, "The exact Transport.timeSignature() binding must be checked");
        @SuppressWarnings("unchecked") Map<String,Object> actual = (Map<String,Object>)receipt.get("actual");
        checkEquals(fixture.values.get(SIGNATURE), actual.get("text"), "The read must return the public getter text");
        checkEquals(fixture.values.get(NUMERATOR), actual.get("numerator"), "The read must return the numerator component");
        checkEquals(fixture.values.get(DENOMINATOR), actual.get("denominator"), "The read must return the denominator component");
        checkEquals(fixture.values.get(TICKS), actual.get("ticks"), "The read must return the ticks component");
    }

    public static void main(String[] args) {
        stateReadIsVerifiedWithoutMutation();
        positiveSetterAndLaterReadback();
        knownSetterWithUnavailableLaterGetterIsNotRetried();
        System.out.println("TimeSignatureStatePositiveSafetyTest PASS: verified read without mutation, one guarded API-25 setter, callback revisions, two later getter frames, and unknown-readback no-retry");
    }
}
