package de.jextcy.bitwigmcp;

import com.bitwig.extension.callback.*;
import com.bitwig.extension.controller.api.*;
import com.google.gson.JsonObject;
import java.lang.reflect.InvocationHandler;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.util.*;

/** Offline API-25 proxy test for one guarded metronome preference write and later readback. */
public final class TransportPreferencesPositiveSafetyTest {
    private static final String PROJECT = "Offline Transport Preferences Test";
    private static final String ROOT_ID = "offline-preferences-root";
    private static final String BUILD = "a".repeat(64);
    private static final String INSTANCE = "00000000-0000-4000-8000-000000000027";

    private static void check(boolean condition, String message) {
        if (!condition) throw new AssertionError(message);
    }

    @SuppressWarnings("unchecked")
    private static <T> T proxy(Class<T> api, InvocationHandler handler) {
        return (T)Proxy.newProxyInstance(TransportPreferencesPositiveSafetyTest.class.getClassLoader(), new Class<?>[] {api}, handler);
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
        final Map<String,List<Object>> observers = new LinkedHashMap<>();
        final Map<String,Object> handles = new LinkedHashMap<>();
        int metronomeEnabledSetCalls;

        Fixture() {
            registerGuardValues();
            registerPreferenceValues();
            graph.nodes.put("transport", proxy(Transport.class, this::transportCall));
            TransportPreferences.install(graph);
            check(graph.transportPreferences != null, "Transport preference binding fixture failed");
            for (String path : new ArrayList<>(handles.keySet())) notifyObservers(path);
        }

        private void registerGuardValues() {
            for (String path : TransportPreferences.GUARDS) {
                if (path.equals("application.projectName")) {
                    registerValue(path, StringValue.class, PROJECT);
                } else if (path.equals(ProjectIdentity.ROOT + ".channelId")) {
                    registerValue(path, StringValue.class, ROOT_ID);
                } else {
                    boolean value = path.equals(ProjectIdentity.ROOT + ".exists") || path.equals("transport.exists");
                    registerValue(path, BooleanValue.class, value);
                }
            }
        }

        private void registerPreferenceValues() {
            for (String field : TransportPreferences.ORDER) {
                String path = "transport." + TransportPreferences.FIELDS.get(field);
                if (field.equals("volumeNormalized")) {
                    registerValue(path, SettableRangedValue.class, 0.5d);
                } else if (field.equals("preRoll")) {
                    registerValue(path, SettableEnumValue.class, "none");
                } else {
                    Object value = switch (field) {
                        case "tickPlayback" -> true;
                        default -> false;
                    };
                    registerValue(path, SettableBooleanValue.class, value);
                }
            }
        }

        private <T> T registerValue(String path, Class<T> api, Object initial) {
            values.put(path, initial);
            String displayPath = path + ".displayedValue";
            StringValue display = null;
            if (api == SettableRangedValue.class) {
                values.put(displayPath, "synthetic normalized volume display");
                display = proxy(StringValue.class, (p,m,a) -> switch (m.getName()) {
                    case "markInterested" -> null;
                    case "addValueObserver" -> { observers.computeIfAbsent(displayPath, key -> new ArrayList<>()).add(a[0]); yield null; }
                    case "get" -> values.get(displayPath);
                    default -> objectMethod(p,m,a,"offline preference display " + displayPath);
                });
                handles.put(displayPath, display);
            }
            StringValue displayHandle = display;
            T handle = proxy(api, (p,m,a) -> switch (m.getName()) {
                case "markInterested" -> null;
                case "addValueObserver" -> { observers.computeIfAbsent(path, key -> new ArrayList<>()).add(a[0]); yield null; }
                case "get", "getRaw" -> values.get(path);
                case "displayedValue" -> displayHandle;
                case "set", "setImmediately" -> {
                    if (path.equals("transport.isMetronomeEnabled")) metronomeEnabledSetCalls++;
                    values.put(path, a[0]);
                    notifyObservers(path);
                    yield null;
                }
                default -> objectMethod(p,m,a,"offline preference value " + path);
            });
            handles.put(path, handle);
            graph.register(path, handle, 0);
            return handle;
        }

        private Object transportCall(Object p, Method m, Object[] a) {
            String field = switch (m.getName()) {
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
            if (field != null) return handles.get("transport." + TransportPreferences.FIELDS.get(field));
            return objectMethod(p,m,a,"offline Transport preferences proxy");
        }

        private void notifyObservers(String path) {
            Object value = values.get(path);
            for (Object observer : observers.getOrDefault(path, List.of())) {
                if (observer instanceof BooleanValueChangedCallback callback) callback.valueChanged((Boolean)value);
                else if (observer instanceof DoubleValueChangedCallback callback) callback.valueChanged(((Number)value).doubleValue());
                else if (observer instanceof EnumValueChangedCallback callback) callback.valueChanged((String)value);
                else if (observer instanceof StringValueChangedCallback callback) callback.valueChanged((String)value);
                else throw new AssertionError("Unexpected observer type for " + path + ": " + observer.getClass());
            }
        }

        JsonObject expectedScope() {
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
        request.addProperty("op", "transportPreferences");
        request.addProperty("profile", "metronome");
        request.addProperty("action", "state");
        return request;
    }

    public static void main(String[] args) {
        Fixture fixture = new Fixture();
        Graph graph = fixture.graph;
        graph.evidence = null;
        TransportPreferences.Operation state = new TransportPreferences.Operation(graph, stateRequest(), 10, BUILD, INSTANCE);
        check(!state.advance(10), "State sampling must wait for later controller ticks.");
        check(!state.advance(11), "One later state sample is insufficient.");
        check(state.advance(12), "Two later stable state samples should complete the context read.");
        Map<String,Object> stateReceipt = state.result();
        check(Boolean.TRUE.equals(stateReceipt.get("success")) && Boolean.TRUE.equals(stateReceipt.get("verified")),
            "Synthetic metronome state read failed: " + stateReceipt);
        @SuppressWarnings("unchecked") Map<String,Object> before = (Map<String,Object>)stateReceipt.get("before");
        @SuppressWarnings("unchecked") Map<String,Object> expectedValues = (Map<String,Object>)before.get("values");

        JsonObject request = new JsonObject();
        request.addProperty("op", "transportPreferences");
        request.addProperty("profile", "metronome");
        request.addProperty("action", "set");
        request.addProperty("context", (String)before.get("context"));
        request.add("expectedScope", graph.json.toJsonTree(fixture.expectedScope()).getAsJsonObject());
        JsonObject expectedCurrent = new JsonObject();
        for (String field : TransportPreferences.PROFILES.get("metronome")) {
            expectedCurrent.add(field, graph.json.toJsonTree(expectedValues.get(field)));
        }
        request.add("expectedCurrent", expectedCurrent);
        request.add("changes", new JsonObject());
        request.getAsJsonObject("changes").addProperty("metronomeEnabled", true);
        request.addProperty("confirm", true);
        request.addProperty("acknowledgeTransportPreferencesChange", true);
        request.addProperty("dryRun", false);

        CommandEvidence.Frame mutation = new CommandEvidence.Frame(request);
        graph.evidence = mutation;
        TransportPreferences.Operation operation = new TransportPreferences.Operation(graph, request, 20, BUILD, INSTANCE);
        check(!operation.advance(20), "The write must wait for later controller ticks.");
        check(!operation.advance(21), "One later sample is insufficient to verify the write.");
        check(operation.advance(22), "Two later matching samples should complete the verification.");

        Map<String,Object> receipt = operation.result();
        check(Boolean.TRUE.equals(receipt.get("success")) && Boolean.TRUE.equals(receipt.get("verified")),
            "Two later samples should return a verified target-state receipt: " + receipt);
        check(Boolean.TRUE.equals(receipt.get("executed")) && Boolean.FALSE.equals(receipt.get("executionUnknown")),
            "The known returned setter must remain a known executed result: " + receipt);
        check(Objects.equals(receipt.get("verifiedStages"), 1), "Exactly one preference stage should be verified: " + receipt);
        check(Objects.equals(receipt.get("getterPasses"), 2), "Exactly two later stable getter passes are required: " + receipt);
        check(fixture.metronomeEnabledSetCalls == 1, "The metronome-enabled setter must execute exactly once.");
        check(Boolean.FALSE.equals(graph.transportPreferenceWritesUncertain), "A fully verified stage must not leave the write latch set.");
        check(mutation.entered == 1 && mutation.returned == 1 && mutation.effects.size() == 1,
            "Mutation evidence must show one returned public setter: " + mutation.effects);
        Map<String,Object> effect = mutation.effects.getFirst();
        check("transport.isMetronomeEnabled".equals(effect.get("target"))
            && "SettableBooleanValue.set(boolean)".equals(effect.get("apiCall"))
            && Boolean.TRUE.equals(effect.get("returned")), "Mutation receipt must identify the one returned setter: " + effect);
        System.out.println("TransportPreferencesPositiveSafetyTest PASS: one metronome setter plus two later observed readbacks");
    }
}
