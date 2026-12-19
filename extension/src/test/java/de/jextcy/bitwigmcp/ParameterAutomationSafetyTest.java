package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.google.gson.JsonObject;
import java.lang.reflect.InvocationHandler;
import java.lang.reflect.Proxy;

/** Offline guard regression: active playback or automation write must block clear before the API setter. */
public final class ParameterAutomationSafetyTest {
    private static final String PARAMETER_PATH = "device.parameters.0";

    private record Fixture(Graph graph, int[] deleteCalls) {}

    @SuppressWarnings("unchecked")
    private static <T> T proxy(Class<T> api, InvocationHandler handler) {
        return (T)Proxy.newProxyInstance(ParameterAutomationSafetyTest.class.getClassLoader(), new Class<?>[]{api}, handler);
    }

    private static <T> T value(Class<T> api, Object current) {
        return proxy(api, (p,m,a) -> switch (m.getName()) {
            case "markInterested", "addValueObserver" -> null;
            case "get", "getAsBoolean" -> current;
            case "toString" -> "synthetic " + api.getSimpleName();
            case "hashCode" -> System.identityHashCode(p);
            case "equals" -> p == a[0];
            default -> null;
        });
    }

    private static void observed(Graph graph, String path, Object observation) {
        graph.nodes.put(path, observation);
        graph.revisions.put(path, 1L);
    }

    private static Fixture fixture(String activeGuard) {
        Graph graph = new Graph();
        int[] deleteCalls = {0};

        StringValue rootId = value(StringValue.class, "synthetic-root-id");
        observed(graph, LaterReadback.ROOT, rootId);

        BooleanValue deviceExists = value(BooleanValue.class, true);
        StringValue deviceName = value(StringValue.class, "Synthetic Instrument");
        IntegerValue devicePosition = value(IntegerValue.class, 0);
        Device device = proxy(Device.class, (p,m,a) -> switch (m.getName()) {
            case "exists" -> deviceExists;
            case "name" -> deviceName;
            case "position" -> devicePosition;
            case "toString" -> "synthetic device";
            case "hashCode" -> System.identityHashCode(p);
            case "equals" -> p == a[0];
            default -> null;
        });
        graph.nodes.put("device", device);
        observed(graph, "device.exists", deviceExists);
        observed(graph, "device.name", deviceName);
        observed(graph, "device.position", devicePosition);

        BooleanValue bankExists = value(BooleanValue.class, true);
        ParameterBank bank = proxy(ParameterBank.class, (p,m,a) -> switch (m.getName()) {
            case "exists" -> bankExists;
            case "getParameterCount" -> 1;
            case "toString" -> "synthetic parameter bank";
            case "hashCode" -> System.identityHashCode(p);
            case "equals" -> p == a[0];
            default -> null;
        });
        graph.nodes.put("device.parameters", bank);
        observed(graph, "device.parameters.exists", bankExists);
        graph.revisions.put("device.parameters", 1L);

        BooleanValue parameterExists = value(BooleanValue.class, true);
        StringValue parameterName = value(StringValue.class, "Cutoff");
        BooleanValue hasAutomation = value(BooleanValue.class, true);
        Parameter parameter = proxy(Parameter.class, (p,m,a) -> switch (m.getName()) {
            case "exists" -> parameterExists;
            case "name" -> parameterName;
            case "hasAutomation" -> hasAutomation;
            case "deleteAllAutomation" -> { deleteCalls[0]++; yield null; }
            case "toString" -> "synthetic parameter";
            case "hashCode" -> System.identityHashCode(p);
            case "equals" -> p == a[0];
            default -> null;
        });
        graph.nodes.put(PARAMETER_PATH, parameter);
        observed(graph, PARAMETER_PATH + ".exists", parameterExists);
        observed(graph, PARAMETER_PATH + ".name", parameterName);
        observed(graph, PARAMETER_PATH + ".hasAutomation", hasAutomation);

        for (String guard : ParameterAutomation.GUARDS) {
            observed(graph, guard, value(BooleanValue.class, guard.equals(activeGuard)));
        }
        return new Fixture(graph, deleteCalls);
    }

    private static void activeGuardPreventsAutomationDelete(String guard) {
        Fixture fixture = fixture(guard);
        Graph graph = fixture.graph();
        ParameterAutomation.Snapshot before = ParameterAutomation.snapshot(graph, PARAMETER_PATH);
        if (!Boolean.TRUE.equals(before.data.get("activeTransportOrAutomationWrite"))) {
            throw new AssertionError("Active guard was not represented in the observed synthetic snapshot: " + guard);
        }
        if (!Boolean.TRUE.equals(before.data.get("clearSupportedInBinding"))) {
            throw new AssertionError("Fixture failed to establish an otherwise supported owner binding: " + guard);
        }

        JsonObject request = new JsonObject();
        request.addProperty("op", "parameterAutomation");
        request.addProperty("action", "clear");
        request.addProperty("path", PARAMETER_PATH);
        request.addProperty("confirm", true);
        request.addProperty("context", before.context);
        request.addProperty("expectedName", "Cutoff");
        request.addProperty("expectedCurrent", true);
        CommandEvidence.Frame evidence = new CommandEvidence.Frame(request);
        graph.evidence = evidence;

        try {
            new ParameterAutomation.Operation(graph, request, 10);
            throw new AssertionError("Automation clear was accepted with active guard: " + guard);
        } catch (IllegalArgumentException expected) {
            if (!"ACTIVE_TRANSPORT_CONFIRM_REQUIRED".equals(expected.getMessage())) throw expected;
        }

        if (fixture.deleteCalls()[0] != 0) {
            throw new AssertionError("Parameter.deleteAllAutomation() ran despite active guard: " + guard);
        }
        if (evidence.entered != 0 || evidence.returned != 0 || !Boolean.FALSE.equals(evidence.executed())) {
            throw new AssertionError("Active guard must reject before any setter API entry: " + guard);
        }
    }

    public static void main(String[] args) {
        activeGuardPreventsAutomationDelete("transport.isPlaying");
        activeGuardPreventsAutomationDelete("transport.isArrangerAutomationWriteEnabled");
        System.out.println("ParameterAutomationSafetyTest PASS: playback and automation-write guards block deleteAllAutomation before API entry");
    }
}
