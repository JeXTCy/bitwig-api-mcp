package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.google.gson.JsonObject;
import java.lang.reflect.InvocationHandler;
import java.lang.reflect.Proxy;
import java.util.*;
import java.util.concurrent.atomic.AtomicInteger;

/** Offline API-25 regression: a disabled send level cannot reach its setter. */
public final class SendValueStateSafetyTest {
    private static final String INSTANCE = "11111111-1111-4111-8111-111111111111";
    private static final String OWNER = "tracks.0";
    private static final String SEND_PATH = OWNER + ".sends.0";
    private static final String DISABLED_ERROR = "SEND_DISABLED_REQUIRES_EXPLICIT_ENABLE";

    private static void check(boolean condition, String message) {
        if (!condition) throw new AssertionError(message);
    }

    @SuppressWarnings("unchecked")
    private static <T> T proxy(Class<T> api, InvocationHandler handler) {
        return (T) Proxy.newProxyInstance(SendValueStateSafetyTest.class.getClassLoader(), new Class<?>[]{api}, handler);
    }

    private static Object objectMethod(Object proxy, String method, Object[] args, String label) {
        return switch (method) {
            case "toString" -> label;
            case "hashCode" -> System.identityHashCode(proxy);
            case "equals" -> proxy == (args == null ? null : args[0]);
            default -> null;
        };
    }

    private static <T> T value(Class<T> api, Object current) {
        return proxy(api, (p, m, a) -> {
            Object objectMethod = objectMethod(p, m.getName(), a, "synthetic " + api.getSimpleName());
            if (objectMethod != null || Set.of("toString", "hashCode", "equals").contains(m.getName())) return objectMethod;
            return switch (m.getName()) {
                case "markInterested", "addValueObserver" -> null;
                case "get" -> current;
                default -> throw new AssertionError("Unexpected " + api.getSimpleName() + " call: " + m.getName());
            };
        });
    }

    private static <T> T apiObject(Class<T> api, Map<String, Object> methods) {
        return proxy(api, (p, m, a) -> {
            Object objectMethod = objectMethod(p, m.getName(), a, "synthetic " + api.getSimpleName());
            if (objectMethod != null || Set.of("toString", "hashCode", "equals").contains(m.getName())) return objectMethod;
            if (m.getName().equals("exists")) return methods.get("exists");
            if (!methods.containsKey(m.getName())) throw new AssertionError("Unexpected " + api.getSimpleName() + " call: " + m.getName());
            return methods.get(m.getName());
        });
    }

    private static void bindObservedValue(Graph graph, String path, Value value) {
        graph.nodes.put(path, value);
        graph.interestedValues.add(value);
        graph.revisions.put(path, 1L);
    }

    public static void main(String[] args) {
        Graph graph = new Graph();
        AtomicInteger setImmediatelyCalls = new AtomicInteger();

        BooleanValue exists = value(BooleanValue.class, true);
        IntegerValue scrollPosition = value(IntegerValue.class, 0);
        IntegerValue itemCount = value(IntegerValue.class, 1);
        SettableBooleanValue disabled = value(SettableBooleanValue.class, false);
        StringValue channelId = value(StringValue.class, "synthetic-channel");
        SettableStringValue channelName = value(SettableStringValue.class, "Synthetic Channel");

        SettableRangedValue sendLevel = proxy(SettableRangedValue.class, (p, m, a) -> {
            Object objectMethod = objectMethod(p, m.getName(), a, "synthetic SettableRangedValue");
            if (objectMethod != null || Set.of("toString", "hashCode", "equals").contains(m.getName())) return objectMethod;
            if (m.getName().equals("setImmediately")) {
                setImmediatelyCalls.incrementAndGet();
                return null;
            }
            if (m.getName().equals("markInterested") || m.getName().equals("addValueObserver")) return null;
            throw new AssertionError("Unexpected SettableRangedValue call: " + m.getName());
        });

        Send send = apiObject(Send.class, Map.of(
            "exists", exists,
            "value", sendLevel,
            "isEnabled", disabled));
        SendBank bank = apiObject(SendBank.class, Map.of(
            "exists", exists,
            "getSizeOfBank", 1,
            "getItemAt", send));
        Channel channel = apiObject(Channel.class, Map.of(
            "exists", exists,
            "channelId", channelId,
            "name", channelName,
            "sendBank", bank));

        graph.nodes.put(OWNER, channel);
        graph.nodes.put(OWNER + ".sendBank", bank);
        graph.nodes.put(OWNER + ".sendBank.scrollPosition", scrollPosition);
        graph.nodes.put(OWNER + ".sendBank.itemCount", itemCount);
        graph.nodes.put(SEND_PATH, send);
        bindObservedValue(graph, OWNER + ".sendBank.scrollPosition", scrollPosition);
        bindObservedValue(graph, OWNER + ".sendBank.itemCount", itemCount);
        bindObservedValue(graph, SEND_PATH + ".isEnabled", disabled);
        graph.channelsWithSends.add(channel);

        JsonObject request = new JsonObject();
        request.addProperty("op", "sendValue");
        request.addProperty("path", OWNER);
        request.addProperty("expectedChannelId", "synthetic-channel");
        request.addProperty("expectedProjectRootId", "synthetic-root");
        request.addProperty("expectedExtensionInstanceId", INSTANCE);
        request.addProperty("context", "synthetic-send-context");
        request.addProperty("expectedSendName", "Return A");
        request.addProperty("sendIndex", 0);
        request.addProperty("expectedCurrent", 0.5);
        request.addProperty("value", 0.25);
        request.addProperty("confirm", true);

        CommandEvidence.Frame mutationReceipt = new CommandEvidence.Frame(request);
        graph.evidence = mutationReceipt;

        IllegalArgumentException failure = null;
        try {
            new SendValueState.Operation(graph, request, 0L, INSTANCE);
        } catch (IllegalArgumentException error) {
            failure = error;
        }

        check(failure != null, "Disabled send level unexpectedly proceeded");
        check(DISABLED_ERROR.equals(failure.getMessage()), "Unexpected rejection: " + failure.getMessage());
        check(setImmediatelyCalls.get() == 0, "SettableRangedValue.setImmediately was called for a disabled send");
        check(mutationReceipt.entered == 0, "Mutation receipt recorded an API entry");
        check(mutationReceipt.returned == 0, "Mutation receipt recorded an API return");
        check(mutationReceipt.effects.isEmpty(), "Mutation receipt contains API effects");

        @SuppressWarnings("unchecked")
        Map<String, Object> receipt = (Map<String, Object>) ((Map<?, ?>)
            CommandEvidence.withReceipt(mutationReceipt, Map.of("success", false)))
            .get("nativeCallEvidence");
        check(Boolean.TRUE.equals(receipt.get("available")), "Mutation receipt is unexpectedly unavailable");
        check(((Number) receipt.get("entered")).intValue() == 0, "Receipt reports an entered API call");
        check(((Number) receipt.get("returned")).intValue() == 0, "Receipt reports a returned API call");
        check(((List<?>) receipt.get("effects")).isEmpty(), "Receipt reports mutation API effects");
    }
}
