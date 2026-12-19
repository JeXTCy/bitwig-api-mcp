package de.jextcy.bitwigmcp;

import com.bitwig.extension.callback.*;
import com.bitwig.extension.controller.api.*;
import com.google.gson.JsonObject;
import java.lang.reflect.InvocationHandler;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.util.*;

/** Offline API-25 proxy regression for one guarded workspace visibility write. */
public final class WorkspaceUiPositiveSafetyTest {
    private static final String PROJECT = "Offline Workspace UI Test";
    private static final String ROOT_ID = "offline-workspace-root";
    private static final String BUILD = "b".repeat(64);
    private static final String INSTANCE = "22222222-2222-4222-8222-222222222222";
    private static final String TARGET = "arranger.isTimelineVisible";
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
        return (T)Proxy.newProxyInstance(WorkspaceUiPositiveSafetyTest.class.getClassLoader(), new Class<?>[] {api}, handler);
    }

    private static Object objectMethod(Object receiver, Method method, Object[] args, String label) {
        return switch (method.getName()) {
            case "toString" -> label;
            case "hashCode" -> System.identityHashCode(receiver);
            case "equals" -> receiver == (args == null ? null : args[0]);
            default -> null;
        };
    }

    private static final class Fixture {
        final Graph graph = new Graph();
        final Map<String,Object> values = new LinkedHashMap<>();
        final Map<String,Object> handles = new LinkedHashMap<>();
        final Map<String,List<Object>> callbacks = new LinkedHashMap<>();
        int timelineVisibilitySetCalls;
        Parameter tempoParameter;

        Fixture() {
            value("application.projectName", StringValue.class, PROJECT);
            value("application.panelLayout", StringValue.class, "Arrange");
            value("application.displayProfile", StringValue.class, "Default");
            value("application.hasActiveEngine", BooleanValue.class, true);
            value("application.canUndo", BooleanValue.class, false);
            value("application.canRedo", BooleanValue.class, false);
            value(ProjectIdentity.ROOT + ".channelId", StringValue.class, ROOT_ID);
            value(ProjectIdentity.ROOT + ".exists", BooleanValue.class, true);

            for (String property : WorkspaceUi.ARRANGER) {
                String path = "arranger." + property;
                value(path, SettableBooleanValue.class, !path.equals(TARGET) && !path.equals("arranger.areCueMarkersVisible"));
            }
            for (String property : WorkspaceUi.MIXER) {
                value("mixer." + property, SettableBooleanValue.class, true);
            }

            value("transport.exists", BooleanValue.class, true);
            value("transport.isPlaying", SettableBooleanValue.class, false);
            value("transport.isArrangerRecordEnabled", SettableBooleanValue.class, false);
            value("transport.isArrangerAutomationWriteEnabled", SettableBooleanValue.class, false);
            value("transport.isClipLauncherAutomationWriteEnabled", SettableBooleanValue.class, false);
            value("transport.getPosition", SettableBeatTimeValue.class, TRANSPORT_BEATS);
            value("transport.playPosition", BeatTimeValue.class, TRANSPORT_BEATS);
            SettableRangedValue tempoValue = value("transport.tempo.value", SettableRangedValue.class, 120.0);
            tempoParameter = proxy(Parameter.class, (p, m, a) -> {
                Object object = objectMethod(p, m, a, "synthetic tempo Parameter");
                if (object != null || Set.of("toString", "hashCode", "equals").contains(m.getName())) return object;
                if (m.getName().equals("value")) return tempoValue;
                throw new AssertionError("Unexpected Parameter call: " + m.getName());
            });
            graph.nodes.put("transport.tempo", tempoParameter);
            graph.revisions.put("transport.tempo", 1L);

            Application application = proxy(Application.class, (p, m, a) -> {
                Object object = objectMethod(p, m, a, "synthetic Application");
                if (object != null || Set.of("toString", "hashCode", "equals").contains(m.getName())) return object;
                return switch (m.getName()) {
                    case "projectName", "panelLayout", "displayProfile", "hasActiveEngine", "canUndo", "canRedo" -> handles.get("application." + m.getName());
                    default -> throw new AssertionError("Unexpected Application call: " + m.getName());
                };
            });
            Arranger arranger = proxy(Arranger.class, (p, m, a) -> {
                Object object = objectMethod(p, m, a, "synthetic Arranger");
                if (object != null || Set.of("toString", "hashCode", "equals").contains(m.getName())) return object;
                if (WorkspaceUi.ARRANGER.contains(m.getName())) return handles.get("arranger." + m.getName());
                throw new AssertionError("Unexpected Arranger call: " + m.getName());
            });
            Mixer mixer = proxy(Mixer.class, (p, m, a) -> {
                Object object = objectMethod(p, m, a, "synthetic Mixer");
                if (object != null || Set.of("toString", "hashCode", "equals").contains(m.getName())) return object;
                if (WorkspaceUi.MIXER.contains(m.getName())) return handles.get("mixer." + m.getName());
                throw new AssertionError("Unexpected Mixer call: " + m.getName());
            });
            Transport transport = proxy(Transport.class, (p, m, a) -> {
                Object object = objectMethod(p, m, a, "synthetic Transport");
                if (object != null || Set.of("toString", "hashCode", "equals").contains(m.getName())) return object;
                return switch (m.getName()) {
                    case "exists" -> handles.get("transport.exists");
                    case "getPosition" -> handles.get("transport.getPosition");
                    case "playPosition" -> handles.get("transport.playPosition");
                    case "tempo" -> tempoParameter;
                    case "isPlaying" -> handles.get("transport.isPlaying");
                    case "isArrangerRecordEnabled" -> handles.get("transport.isArrangerRecordEnabled");
                    case "isArrangerAutomationWriteEnabled" -> handles.get("transport.isArrangerAutomationWriteEnabled");
                    case "isClipLauncherAutomationWriteEnabled" -> handles.get("transport.isClipLauncherAutomationWriteEnabled");
                    default -> throw new AssertionError("Unexpected Transport call: " + m.getName());
                };
            });
            graph.nodes.put("application", application);
            graph.nodes.put("arranger", arranger);
            graph.nodes.put("mixer", mixer);
            graph.nodes.put("transport", transport);
            WorkspaceUi.install(graph);
            check(graph.workspaceUiBinding != null, "workspace UI fixture binding failed: " + graph.initializationWarnings);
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
                    case "set" -> {
                        if (!path.equals(TARGET)) throw new AssertionError("Unexpected synthetic setter: " + path);
                        timelineVisibilitySetCalls++;
                        values.put(path, a[0]);
                        notifyValue(path);
                        yield null;
                    }
                    default -> throw new AssertionError("Unexpected " + api.getSimpleName() + " call for " + path + ": " + m.getName());
                };
            });
            handles.put(path, handle);
            graph.nodes.put(path, handle);
            graph.revisions.put(path, 1L);
            if (handle instanceof BooleanValue v) v.addValueObserver((BooleanValueChangedCallback)x -> graph.bump(path));
            else if (handle instanceof IntegerValue v) v.addValueObserver((IntegerValueChangedCallback)x -> graph.bump(path));
            else if (handle instanceof RangedValue v) v.addValueObserver((DoubleValueChangedCallback)x -> graph.bump(path));
            else if (handle instanceof DoubleValue v) v.addValueObserver((DoubleValueChangedCallback)x -> graph.bump(path));
            else if (handle instanceof StringValue v) v.addValueObserver((StringValueChangedCallback)x -> graph.bump(path));
            else throw new AssertionError("Unsupported observed API Value: " + path + " / " + handle.getClass());
            return handle;
        }

        private void notifyValue(String path) {
            Object current = values.get(path);
            for (Object callback : List.copyOf(callbacks.get(path))) {
                if (callback instanceof BooleanValueChangedCallback c) c.valueChanged((Boolean)current);
                else if (callback instanceof IntegerValueChangedCallback c) c.valueChanged((Integer)current);
                else if (callback instanceof DoubleValueChangedCallback c) c.valueChanged(((Number)current).doubleValue());
                else if (callback instanceof StringValueChangedCallback c) c.valueChanged((String)current);
                else throw new AssertionError("Unexpected synthetic observer: " + callback.getClass());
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
        request.addProperty("op", "workspaceUi");
        request.addProperty("action", "state");
        return request;
    }

    public static void main(String[] args) {
        Fixture fixture = new Fixture();
        WorkspaceUi.Operation state = new WorkspaceUi.Operation(fixture.graph, stateRequest(), 10, BUILD, INSTANCE);
        check(!state.advance(10), "the state request must wait until a later controller tick");
        check(!state.advance(11), "one later state sample is insufficient");
        check(state.advance(12), "two later stable state samples should complete the context read");
        Map<String,Object> stateReceipt = state.result();
        checkEquals(Boolean.TRUE, stateReceipt.get("success"), "workspace state read should succeed: " + stateReceipt);
        checkEquals(Boolean.TRUE, stateReceipt.get("verified"), "workspace state read should be stable: " + stateReceipt);
        @SuppressWarnings("unchecked") Map<String,Object> stateActual = (Map<String,Object>)stateReceipt.get("actual");
        String context = (String)stateActual.get("context");

        JsonObject request = new JsonObject();
        request.addProperty("op", "workspaceUi");
        request.addProperty("action", "set");
        request.add("expectedScope", fixture.expectedScope());
        request.addProperty("context", context);
        JsonObject target = new JsonObject();
        target.addProperty("area", "arranger");
        target.addProperty("property", "isTimelineVisible");
        target.addProperty("value", true);
        target.addProperty("expectedCurrent", false);
        request.add("target", target);
        request.addProperty("confirm", true);
        request.addProperty("dryRun", false);

        CommandEvidence.Frame mutation = new CommandEvidence.Frame(request);
        fixture.graph.evidence = mutation;
        WorkspaceUi.Operation operation = new WorkspaceUi.Operation(fixture.graph, request, 20, BUILD, INSTANCE);
        checkEquals(1, fixture.timelineVisibilitySetCalls, "the targeted timeline visibility setter must run once");
        check(!operation.advance(20), "the dispatch tick must not count as a later sample");
        check(!operation.advance(21), "one later workspace sample is insufficient");
        check(operation.advance(22), "two later stable workspace samples should complete verification");

        Map<String,Object> receipt = operation.result();
        checkEquals(Boolean.TRUE, receipt.get("success"), "workspace write should succeed: " + receipt);
        checkEquals(Boolean.TRUE, receipt.get("verified"), "workspace write should be verified: " + receipt);
        checkEquals(Boolean.TRUE, receipt.get("executed"), "the returned setter must be recorded as executed");
        checkEquals(Boolean.FALSE, receipt.get("executionUnknown"), "the returned setter must not be UNKNOWN");
        checkEquals(Boolean.FALSE, receipt.get("guardExecutionUnknown"), "all guarded reads must return");
        checkEquals("TARGET_STATE_VERIFIED", receipt.get("state"), "two later samples should verify the target value");
        checkEquals(TARGET, receipt.get("target"), "the requested arranger property should be the only write target");
        checkEquals(Boolean.FALSE, receipt.get("previous"), "the initial visibility value should be false");
        checkEquals(Boolean.TRUE, receipt.get("requested"), "the requested visibility value should be true");
        checkEquals(Boolean.FALSE, receipt.get("noOp"), "the requested visibility change must be effective");
        checkEquals(2, receipt.get("getterPasses"), "exactly two later stable passes are required");
        checkEquals(Boolean.FALSE, receipt.get("writesUncertainUntilReload"), "verified state must not leave a write uncertainty latch");
        checkEquals(Boolean.TRUE, receipt.get("noAutomaticRetry"), "workspace writes must retain a no-retry policy");
        checkEquals(Boolean.FALSE, receipt.get("automaticRollback"), "the receipt must not claim automatic rollback");
        checkEquals(Boolean.FALSE, receipt.get("atomic"), "the receipt must not claim an atomic workspace change");
        checkEquals(Boolean.FALSE, receipt.get("visualPixelsVerified"), "public values do not prove visual pixels");
        checkEquals(Boolean.FALSE, receipt.get("persistenceVerified"), "controller callbacks do not prove saved-project persistence");
        checkEquals(Boolean.FALSE, receipt.get("audioVerified"), "workspace visibility does not prove audio output");
        checkEquals(1, fixture.timelineVisibilitySetCalls, "readback ticks must not repeat the setter");
        check(mutation.entered == 1 && mutation.returned == 1 && mutation.effects.size() == 1,
            "mutation evidence should contain exactly one returned setter: " + mutation.effects);
        Map<String,Object> effect = mutation.effects.getFirst();
        checkEquals(TARGET, effect.get("target"), "the mutation evidence target must match the requested property");
        checkEquals("SettableBooleanValue.set(boolean)", effect.get("apiCall"), "the mutation evidence should identify the public setter");
        checkEquals(Boolean.TRUE, effect.get("returned"), "the public setter must return before readback");

        @SuppressWarnings("unchecked") Map<String,Object> actual = (Map<String,Object>)receipt.get("actual");
        @SuppressWarnings("unchecked") Map<String,Object> actualValues = (Map<String,Object>)actual.get("values");
        checkEquals(Boolean.TRUE, actualValues.get(TARGET), "the later complete state should show timeline visibility enabled");
        checkEquals(Boolean.FALSE, actualValues.get("arranger.areCueMarkersVisible"), "an unrelated arranger setting must remain unchanged");
        System.out.println("WorkspaceUiPositiveSafetyTest PASS: one timeline visibility setter, unchanged sibling values, two later stable reads; offline synthetic fixture only");
    }
}
