package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.bitwig.extension.callback.*;
import com.google.gson.JsonObject;
import java.lang.reflect.InvocationHandler;
import java.lang.reflect.Proxy;
import java.util.*;

/** Offline API-25 proxy regression: active transport blocks groove setters before mutation. */
public final class GrooveProfileSafetyTest {
    private record Fixture(Graph graph, List<String> setters, Map<String, Double> current) {}
    private static int assertions;

    private static void check(boolean condition, String message) {
        assertions++;
        if (!condition) throw new AssertionError(message);
    }

    @SuppressWarnings("unchecked")
    private static <T> T proxy(Class<T> api, InvocationHandler handler) {
        return (T) Proxy.newProxyInstance(
            GrooveProfileSafetyTest.class.getClassLoader(), new Class<?>[] {api}, handler);
    }

    private static Object observedValue(Class<?> api, Object current, Object display, List<String> setters, String path) {
        return Proxy.newProxyInstance(GrooveProfileSafetyTest.class.getClassLoader(), new Class<?>[] {api}, (p, m, a) -> {
            switch (m.getName()) {
                case "markInterested", "addValueObserver" -> { return null; }
                case "get" -> { return current; }
                case "displayedValue" -> { return display; }
                case "set", "setImmediately", "setRaw", "inc", "toggle" -> {
                    setters.add(path + "." + m.getName());
                    return null;
                }
                case "toString" -> { return "synthetic " + api.getSimpleName() + " " + path; }
                case "hashCode" -> { return System.identityHashCode(p); }
                case "equals" -> { return p == a[0]; }
                default -> throw new AssertionError("Unexpected " + api.getSimpleName() + " call: " + m.getName());
            }
        });
    }

    private static void observe(Graph graph, String path, Object value) {
        graph.nodes.put(path, value);
        graph.revisions.put(path, 1L);
    }

    /** Mutable, observer-backed API-25 proxies for the positive Operation path. */
    private static final class MutableFixture {
        final Graph graph = new Graph();
        final List<String> setters = new ArrayList<>();
        final Map<String, Double> current = new LinkedHashMap<>();
        final Map<String, String> display = new LinkedHashMap<>();
        final Map<String, Double> pending = new LinkedHashMap<>();
        final Map<String, List<Object>> callbacks = new LinkedHashMap<>();
        final Map<String, Parameter> parameters = new LinkedHashMap<>();
    }

    private static String displayText(String key, double value) {
        if (key.equals("enabled")) return value == 1.0 ? "On" : "Off";
        return String.format(Locale.ROOT, "%.3f", value);
    }

    private static MutableFixture stoppedFixture() {
        MutableFixture fixture = new MutableFixture();
        for (String key : GrooveProfile.KEYS) {
            fixture.current.put(key, switch (key) {
                case "enabled" -> 1.0;
                case "shuffleAmount" -> 0.5;
                case "shuffleRate" -> 0.25;
                case "accentAmount" -> 0.3;
                case "accentRate" -> 0.2;
                case "accentPhase" -> 0.1;
                default -> throw new AssertionError("Unexpected groove key: " + key);
            });
            fixture.display.put(key, displayText(key, fixture.current.get(key)));
        }

        for (String path : GrooveProfile.GUARDS) {
            Object value;
            if (path.equals("application.projectName")) {
                value = observedValue(StringValue.class, "Synthetic Project", null, fixture.setters, path);
            } else if (path.equals(ProjectIdentity.ROOT + ".channelId")) {
                value = observedValue(StringValue.class, "synthetic-root", null, fixture.setters, path);
            } else {
                boolean ready = path.equals(ProjectIdentity.ROOT + ".exists") || path.equals("transport.exists");
                value = observedValue(BooleanValue.class, ready, null, fixture.setters, path);
            }
            observe(fixture.graph, path, value);
        }

        for (String key : GrooveProfile.KEYS) {
            String path = GrooveProfile.path(key);
            List<Object> parameterCallbacks = new ArrayList<>();
            List<Object> valueCallbacks = new ArrayList<>();
            List<Object> displayCallbacks = new ArrayList<>();
            fixture.callbacks.put(path, parameterCallbacks);
            fixture.callbacks.put(path + ".value", valueCallbacks);
            fixture.callbacks.put(path + ".displayedValue", displayCallbacks);

            StringValue shown = proxy(StringValue.class, (p, m, a) -> switch (m.getName()) {
                case "markInterested" -> null;
                case "addValueObserver" -> { displayCallbacks.add(a[0]); yield null; }
                case "get" -> fixture.display.get(key);
                case "toString" -> "synthetic displayed value " + key;
                case "hashCode" -> System.identityHashCode(p);
                case "equals" -> p == a[0];
                default -> throw new AssertionError("Unexpected StringValue call: " + m.getName());
            });
            SettableRangedValue ranged = proxy(SettableRangedValue.class, (p, m, a) -> switch (m.getName()) {
                case "markInterested" -> null;
                case "addValueObserver" -> { valueCallbacks.add(a[0]); yield null; }
                case "get" -> fixture.current.get(key);
                case "displayedValue" -> shown;
                case "setImmediately" -> {
                    fixture.setters.add(key);
                    fixture.pending.put(key, ((Number) a[0]).doubleValue());
                    yield null;
                }
                case "toString" -> "synthetic SettableRangedValue " + key;
                case "hashCode" -> System.identityHashCode(p);
                case "equals" -> p == a[0];
                default -> throw new AssertionError("Unexpected SettableRangedValue call: " + m.getName());
            });
            BooleanValue exists = (BooleanValue) observedValue(
                BooleanValue.class, true, null, fixture.setters, path + ".exists");
            Parameter parameter = proxy(Parameter.class, (p, m, a) -> switch (m.getName()) {
                case "exists" -> exists;
                case "value" -> ranged;
                case "addValueObserver" -> { parameterCallbacks.add(a[0]); yield null; }
                case "toString" -> "synthetic Parameter " + key;
                case "hashCode" -> System.identityHashCode(p);
                case "equals" -> p == a[0];
                default -> throw new AssertionError("Unexpected Parameter call: " + m.getName());
            });
            observe(fixture.graph, path, parameter);
            observe(fixture.graph, path + ".value", ranged);
            observe(fixture.graph, path + ".exists", exists);
            observe(fixture.graph, path + ".displayedValue", shown);
            fixture.parameters.put(key, parameter);

            ((RangedValue) parameter).addValueObserver((DoubleValueChangedCallback) value -> fixture.graph.bump(path));
            ranged.addValueObserver((DoubleValueChangedCallback) value -> fixture.graph.bump(path + ".value"));
            shown.addValueObserver((StringValueChangedCallback) value -> fixture.graph.bump(path + ".displayedValue"));
        }

        Groove groove = proxy(Groove.class, (p, m, a) -> switch (m.getName()) {
            case "getEnabled" -> fixture.parameters.get("enabled");
            case "getShuffleAmount" -> fixture.parameters.get("shuffleAmount");
            case "getShuffleRate" -> fixture.parameters.get("shuffleRate");
            case "getAccentAmount" -> fixture.parameters.get("accentAmount");
            case "getAccentRate" -> fixture.parameters.get("accentRate");
            case "getAccentPhase" -> fixture.parameters.get("accentPhase");
            case "toString" -> "synthetic Groove";
            case "hashCode" -> System.identityHashCode(p);
            case "equals" -> p == a[0];
            default -> throw new AssertionError("Unexpected Groove call: " + m.getName());
        });
        observe(fixture.graph, "groove", groove);
        return fixture;
    }

    private static void notifyCallbacks(List<Object> callbacks, Object value) {
        for (Object callback : List.copyOf(callbacks)) {
            if (callback instanceof DoubleValueChangedCallback observer) {
                observer.valueChanged(((Number) value).doubleValue());
            } else if (callback instanceof StringValueChangedCallback observer) {
                observer.valueChanged((String) value);
            } else {
                throw new AssertionError("Unexpected synthetic observer: " + callback.getClass());
            }
        }
    }

    private static void deliverPending(MutableFixture fixture, String key) {
        if (!fixture.pending.containsKey(key)) throw new AssertionError("No pending setter value for " + key);
        double value = fixture.pending.remove(key);
        fixture.current.put(key, value);
        String text = displayText(key, value);
        fixture.display.put(key, text);
        String path = GrooveProfile.path(key);
        notifyCallbacks(fixture.callbacks.get(path), value);
        notifyCallbacks(fixture.callbacks.get(path + ".value"), value);
        notifyCallbacks(fixture.callbacks.get(path + ".displayedValue"), text);
    }

    private static JsonObject applyRequest(MutableFixture fixture, GrooveProfile.Sample before, Map<String, Double> changes) {
        JsonObject request = new JsonObject();
        request.addProperty("op", "grooveProfile");
        request.addProperty("action", "apply");
        request.addProperty("context", before.context);
        request.addProperty("confirm", true);
        request.addProperty("acknowledgeProjectWideChange", true);
        JsonObject expectedCurrent = new JsonObject();
        for (String key : GrooveProfile.KEYS) expectedCurrent.addProperty(key, fixture.current.get(key));
        request.add("expectedCurrent", expectedCurrent);
        JsonObject requestedChanges = new JsonObject();
        for (Map.Entry<String, Double> entry : changes.entrySet()) {
            requestedChanges.addProperty(entry.getKey(), entry.getValue());
        }
        request.add("changes", requestedChanges);
        request.addProperty("dryRun", false);
        return request;
    }

    private static Map<String, Object> runPositiveApply(
        MutableFixture fixture, Map<String, Double> changes, List<String> expectedOrder, long startTick
    ) {
        GrooveProfile.Sample before = GrooveProfile.snapshot(fixture.graph, new CommandEvidence.Frame(new JsonObject()));
        for (String flag : ProjectMix.FLAGS) {
            check(Boolean.FALSE.equals(before.guards.get(flag)), "Positive fixture must keep guard inactive: " + flag);
        }
        check(Boolean.TRUE.equals(before.guards.get(ProjectIdentity.ROOT + ".exists")), "Project root must be observed");
        check(Boolean.TRUE.equals(before.guards.get("transport.exists")), "Transport must be observed");

        JsonObject request = applyRequest(fixture, before, changes);
        CommandEvidence.Frame mutation = new CommandEvidence.Frame(request);
        fixture.graph.evidence = mutation;
        int setterStart = fixture.setters.size();
        GrooveProfile.Operation operation = new GrooveProfile.Operation(fixture.graph, request, startTick);
        check(operation.failure == null, "The confirmed inactive-guard operation should pass preflight: " + operation.result());
        check(operation.queue.equals(expectedOrder), "The planned order must honor enabled safety: " + operation.queue);
        check(fixture.setters.subList(setterStart, fixture.setters.size()).equals(List.of(expectedOrder.getFirst())),
            "Only the first planned setter should dispatch at construction: " + fixture.setters);
        check(mutation.entered == 1 && mutation.returned == 1, "The first setter call should return exactly once");
        check(!operation.advance(startTick), "The dispatch tick cannot count as a later readback");

        long tick = startTick;
        for (int index = 0; index < expectedOrder.size(); index++) {
            String key = expectedOrder.get(index);
            String path = GrooveProfile.path(key);
            long parentRevision = fixture.graph.revisions.get(path);
            long valueRevision = fixture.graph.revisions.get(path + ".value");
            long displayRevision = fixture.graph.revisions.get(path + ".displayedValue");
            String previousDisplay = fixture.display.get(key);
            double target = changes.get(key);
            check(Objects.equals(fixture.pending.get(key), target), "The dispatched setter must match the current planned field: " + key);
            deliverPending(fixture, key);
            check(fixture.graph.revisions.get(path) > parentRevision, "Parameter observer revision must advance: " + path);
            check(fixture.graph.revisions.get(path + ".value") > valueRevision, "Value observer revision must advance: " + path);
            check(fixture.graph.revisions.get(path + ".displayedValue") > displayRevision,
                "Displayed-value observer revision must advance: " + path);
            check(!Objects.equals(previousDisplay, fixture.display.get(key)), "Synthetic display readback must change: " + key);
            check(!operation.advance(tick + 1), "One later matching readback is insufficient: " + key);
            check(operation.passes == 1, "The first later stable readback must count once: " + key);
            check(!operation.advance(tick + 1), "A duplicate controller tick must not count twice: " + key);
            check(operation.passes == 1, "A duplicate controller tick must preserve the single pass: " + key);
            boolean finalField = index + 1 == expectedOrder.size();
            check(operation.advance(tick + 2) == finalField, "The second distinct stable readback should complete only the final field: " + key);
            if (finalField) {
                check(operation.passes == 2, "The final field must have two later stable passes");
            } else {
                check(operation.completed.equals(expectedOrder.subList(0, index + 1)), "Completed fields must match verified order");
                check(fixture.setters.get(fixture.setters.size() - 1).equals(expectedOrder.get(index + 1)),
                    "The next setter must wait for the prior field readback");
                check(mutation.entered == index + 2 && mutation.returned == index + 2,
                    "Exactly one additional setter should return after the verified field");
            }
            tick += 2;
        }

        Map<String, Object> receipt = operation.result();
        check(Boolean.TRUE.equals(receipt.get("success")), "Positive operation should report success: " + receipt);
        check(Boolean.TRUE.equals(receipt.get("verified")), "Positive operation should report verified readback: " + receipt);
        check(Boolean.TRUE.equals(receipt.get("executed")), "Every planned setter should return: " + receipt);
        check(Boolean.FALSE.equals(receipt.get("executionUnknown")), "Setter execution should not be UNKNOWN: " + receipt);
        check(Boolean.FALSE.equals(receipt.get("guardExecutionUnknown")), "Guard getters should all return: " + receipt);
        check("TARGET_STATE_VERIFIED".equals(receipt.get("state")), "Receipt should identify bounded target verification");
        check(Objects.equals(receipt.get("plannedOrder"), expectedOrder), "Receipt should preserve planned setter order");
        check(Objects.equals(receipt.get("completedFields"), expectedOrder), "Receipt should list each observed field once");
        check(fixture.setters.subList(setterStart, fixture.setters.size()).equals(expectedOrder),
            "Actual setter order should match the safe plan: " + fixture.setters);
        check(mutation.entered == expectedOrder.size() && mutation.returned == expectedOrder.size(),
            "Each and only each planned setter should return");
        check(Boolean.FALSE.equals(receipt.get("audioVerified")), "Synthetic proxy readbacks do not prove audible output");
        return receipt;
    }

    private static Fixture activeTransportFixture() {
        Graph graph = new Graph();
        List<String> setters = new ArrayList<>();
        Map<String, Double> current = new LinkedHashMap<>();
        current.put("enabled", 0.0);
        current.put("shuffleAmount", 0.5);
        current.put("shuffleRate", 0.25);
        current.put("accentAmount", 0.3);
        current.put("accentRate", 0.2);
        current.put("accentPhase", 0.1);

        for (String path : GrooveProfile.GUARDS) {
            Object value;
            if (path.equals("application.projectName")) {
                value = observedValue(StringValue.class, "Synthetic Project", null, setters, path);
            } else if (path.equals(ProjectIdentity.ROOT + ".channelId")) {
                value = observedValue(StringValue.class, "synthetic-root", null, setters, path);
            } else {
                boolean observedProjectRoot = path.equals(ProjectIdentity.ROOT + ".exists");
                boolean observedTransport = path.equals("transport.exists");
                boolean activePlayback = path.equals("transport.isPlaying");
                value = observedValue(BooleanValue.class,
                    observedProjectRoot || observedTransport || activePlayback, null, setters, path);
            }
            observe(graph, path, value);
        }

        Map<String, Parameter> parameters = new LinkedHashMap<>();
        for (String key : GrooveProfile.KEYS) {
            String path = GrooveProfile.path(key);
            double normalized = current.get(key);
            StringValue display = (StringValue) observedValue(
                StringValue.class, "synthetic display", null, setters, path + ".displayedValue");
            SettableRangedValue ranged = (SettableRangedValue) observedValue(
                SettableRangedValue.class, normalized, display, setters, path + ".value");
            BooleanValue exists = (BooleanValue) observedValue(
                BooleanValue.class, true, null, setters, path + ".exists");
            Parameter parameter = proxy(Parameter.class, (p, m, a) -> switch (m.getName()) {
                case "exists" -> exists;
                case "value" -> ranged;
                case "toString" -> "synthetic Parameter " + key;
                case "hashCode" -> System.identityHashCode(p);
                case "equals" -> p == a[0];
                default -> throw new AssertionError("Unexpected Parameter call: " + m.getName());
            });
            observe(graph, path, parameter);
            observe(graph, path + ".value", ranged);
            observe(graph, path + ".exists", exists);
            observe(graph, path + ".displayedValue", display);
            parameters.put(key, parameter);
        }

        Groove groove = proxy(Groove.class, (p, m, a) -> switch (m.getName()) {
            case "getEnabled" -> parameters.get("enabled");
            case "getShuffleAmount" -> parameters.get("shuffleAmount");
            case "getShuffleRate" -> parameters.get("shuffleRate");
            case "getAccentAmount" -> parameters.get("accentAmount");
            case "getAccentRate" -> parameters.get("accentRate");
            case "getAccentPhase" -> parameters.get("accentPhase");
            case "toString" -> "synthetic Groove";
            case "hashCode" -> System.identityHashCode(p);
            case "equals" -> p == a[0];
            default -> throw new AssertionError("Unexpected Groove call: " + m.getName());
        });
        observe(graph, "groove", groove);
        return new Fixture(graph, setters, current);
    }

    public static void main(String[] args) {
        Fixture fixture = activeTransportFixture();
        Graph graph = fixture.graph();
        GrooveProfile.Sample before = GrooveProfile.snapshot(graph, new CommandEvidence.Frame(new JsonObject()));
        check(Boolean.TRUE.equals(before.guards.get("transport.isPlaying")), "Fixture must establish active transport");
        check(Boolean.TRUE.equals(before.guards.get(ProjectIdentity.ROOT + ".exists"))
            && Boolean.TRUE.equals(before.guards.get("transport.exists"))
            && Objects.equals(before.guards.get(ProjectIdentity.ROOT + ".channelId"), NoteGridScopes.root(graph)),
            "Fixture must provide a consistent, observed project root and transport binding");

        JsonObject request = new JsonObject();
        request.addProperty("op", "grooveProfile");
        request.addProperty("action", "apply");
        request.addProperty("context", before.context);
        request.addProperty("confirm", true);
        request.addProperty("acknowledgeProjectWideChange", true);
        JsonObject expectedCurrent = new JsonObject();
        for (String key : GrooveProfile.KEYS) expectedCurrent.addProperty(key, fixture.current().get(key));
        request.add("expectedCurrent", expectedCurrent);
        JsonObject changes = new JsonObject();
        changes.addProperty("shuffleAmount", 0.75);
        request.add("changes", changes);
        request.addProperty("dryRun", false);

        CommandEvidence.Frame mutation = new CommandEvidence.Frame(request);
        graph.evidence = mutation;
        GrooveProfile.Operation operation = new GrooveProfile.Operation(graph, request, 10);
        Map<String, Object> receipt = operation.result();

        check(receipt.get("error") instanceof Map<?, ?> error
            && "TRANSPORT_WRITE_ACTIVE".equals(error.get("code")),
            "Expected exact active-transport guard error: " + receipt);
        check(Boolean.FALSE.equals(receipt.get("success"))
            && Boolean.FALSE.equals(receipt.get("verified"))
            && Boolean.FALSE.equals(receipt.get("executed"))
            && Boolean.FALSE.equals(receipt.get("executionUnknown"))
            && Boolean.FALSE.equals(receipt.get("guardExecutionUnknown"))
            && "TRANSPORT_WRITE_ACTIVE".equals(receipt.get("state")),
            "Guard must produce a known pre-mutation failure: " + receipt);
        check(fixture.setters().isEmpty(), "No Groove Settable setter may run with active transport: " + fixture.setters());
        check(mutation.entered == 0 && mutation.returned == 0 && mutation.effects.isEmpty()
            && Boolean.FALSE.equals(mutation.executed()), "Mutation evidence must show zero setter calls: " + mutation.effects);
        check(receipt.get("guardCallEvidence") instanceof Map<?, ?> guardEvidence
            && guardEvidence.get("entered") instanceof Number entered && entered.intValue() > 0
            && Objects.equals(guardEvidence.get("entered"), guardEvidence.get("returned")),
            "Completed read-only guard evidence should remain available: " + receipt);

        MutableFixture stateFixture = stoppedFixture();
        JsonObject stateRequest = new JsonObject();
        stateRequest.addProperty("op", "grooveProfile");
        stateRequest.addProperty("action", "state");
        GrooveProfile.Operation stateOperation = new GrooveProfile.Operation(stateFixture.graph, stateRequest, 50);
        Map<String, Object> stateReceipt = stateOperation.result();
        check(Boolean.TRUE.equals(stateReceipt.get("success"))
            && Boolean.TRUE.equals(stateReceipt.get("verified"))
            && Boolean.FALSE.equals(stateReceipt.get("executed"))
            && Boolean.FALSE.equals(stateReceipt.get("executionUnknown"))
            && Boolean.FALSE.equals(stateReceipt.get("guardExecutionUnknown"))
            && "OBSERVED_STATE_READ".equals(stateReceipt.get("state")),
            "Positive state read must verify without a mutation: " + stateReceipt);
        check("two_same_thread_public_groove_samples".equals(stateReceipt.get("verificationScope")),
            "Read receipt must report its actual two-sample scope: " + stateReceipt);
        Map<?, ?> stateBefore = (Map<?, ?>) stateReceipt.get("before");
        Map<?, ?> stateActual = (Map<?, ?>) stateReceipt.get("actual");
        check(Objects.equals(stateBefore.get("profile"), stateActual.get("profile"))
            && Objects.equals(stateBefore.get("display"), stateActual.get("display"))
            && Objects.equals(stateBefore.get("context"), stateActual.get("context")),
            "Two public same-thread groove samples must agree on profile, display, and context");
        check(Objects.equals(stateBefore.get("profile"), stateFixture.current)
            && Objects.equals(stateBefore.get("display"), stateFixture.display),
            "Read sample must expose all six synthetic normalized values and their displays");
        Map<?, ?> stateReadEvidence = (Map<?, ?>) stateReceipt.get("guardCallEvidence");
        check(stateOperation.getters.entered == 100 && stateOperation.getters.returned == 100
            && Objects.equals(stateReadEvidence.get("entered"), 100)
            && Objects.equals(stateReadEvidence.get("returned"), 100)
            && Boolean.TRUE.equals(stateReadEvidence.get("effectsTruncated"))
            && ((List<?>) stateReadEvidence.get("effects")).size() == CommandEvidence.MAX_EFFECTS,
            "Exactly two complete read-only snapshots should be recorded: " + stateReadEvidence);
        check(stateFixture.setters.isEmpty()
            && Boolean.FALSE.equals(stateReceipt.get("observerRevisionCreated"))
            && Boolean.FALSE.equals(stateReceipt.get("audioVerified"))
            && Boolean.FALSE.equals(stateReceipt.get("clipGrooveAssignmentVerified")),
            "State read must not write, synthesize revisions, or claim audible/clip groove state");

        MutableFixture positive = stoppedFixture();
        LinkedHashMap<String, Double> deactivate = new LinkedHashMap<>();
        deactivate.put("enabled", 0.0);
        deactivate.put("shuffleAmount", 0.75);
        runPositiveApply(positive, deactivate, List.of("enabled", "shuffleAmount"), 100);

        LinkedHashMap<String, Double> reactivate = new LinkedHashMap<>();
        reactivate.put("enabled", 1.0);
        reactivate.put("accentAmount", 0.6);
        runPositiveApply(positive, reactivate, List.of("accentAmount", "enabled"), 200);

        check(positive.setters.equals(List.of("enabled", "shuffleAmount", "accentAmount", "enabled")),
            "Across both operations, disable must be first and re-enable must be last: " + positive.setters);
        System.out.println("GrooveProfileSafetyTest PASS (" + assertions
            + " assertions): positive two-sample state read, active guard, safe disable/enable order, observer revisions, later stable readbacks");
    }
}
