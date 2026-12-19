package de.jextcy.bitwigmcp;

import com.bitwig.extension.callback.StringValueChangedCallback;
import com.bitwig.extension.controller.api.Application;
import com.bitwig.extension.controller.api.ControllerHost;
import com.bitwig.extension.controller.api.StringValue;
import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import java.lang.reflect.InvocationHandler;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.net.Socket;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

/** Offline API-25 proxy regression for the trusted generic panel-layout invocation. */
public final class ApplicationPanelLayoutInvokePositiveSafetyTest {
    private static final String PROJECT = "Synthetic Panel Layout Project";
    private static final String ROOT_ID = "synthetic-panel-layout-project-root";
    private static final String INITIAL_LAYOUT = "Arrange";
    private static final String REQUESTED_LAYOUT = "Mix";
    private static final String TARGET = "application.panelLayout";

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
        return (T) Proxy.newProxyInstance(
            ApplicationPanelLayoutInvokePositiveSafetyTest.class.getClassLoader(),
            new Class<?>[] {api}, handler);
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

    private static final class ObservedString {
        final AtomicReference<String> current;
        final AtomicInteger getterCalls = new AtomicInteger();
        final List<StringValueChangedCallback> observers = new ArrayList<>();
        final StringValue handle;

        ObservedString(String initial, String label, boolean countGetters) {
            current = new AtomicReference<>(initial);
            handle = proxy(StringValue.class, (p, m, a) -> {
                if (isObjectMethod(m.getName())) return objectMethod(p, m, a, label);
                return switch (m.getName()) {
                    case "get" -> {
                        if (countGetters) getterCalls.incrementAndGet();
                        yield current.get();
                    }
                    case "markInterested" -> null;
                    case "addValueObserver" -> {
                        observers.add((StringValueChangedCallback) a[0]);
                        yield null;
                    }
                    default -> throw new AssertionError("Unexpected StringValue call for " + label + ": " + m.getName());
                };
            });
        }

        void publishCurrentValue() {
            String value = current.get();
            for (StringValueChangedCallback observer : List.copyOf(observers)) {
                observer.valueChanged(value);
            }
        }
    }

    private static final class Fixture {
        final Extension extension;
        final Graph graph;
        final ObservedString projectName = new ObservedString(PROJECT, "synthetic project name", false);
        final ObservedString rootChannelId = new ObservedString(ROOT_ID, "synthetic project root ID", false);
        final ObservedString panelLayout = new ObservedString(INITIAL_LAYOUT, "synthetic panel layout", true);
        final AtomicInteger setterCalls = new AtomicInteger();
        final AtomicReference<String> setterArgument = new AtomicReference<>();

        Fixture() {
            ControllerHost host = proxy(ControllerHost.class, (p, m, a) -> {
                if (isObjectMethod(m.getName())) return objectMethod(p, m, a, "synthetic ControllerHost");
                Class<?> type = m.getReturnType();
                if (type == void.class) return null;
                if (!type.isPrimitive()) return null;
                if (type == boolean.class) return false;
                if (type == char.class) return '\0';
                if (type == byte.class) return (byte) 0;
                if (type == short.class) return (short) 0;
                if (type == int.class) return 0;
                if (type == long.class) return 0L;
                if (type == float.class) return 0f;
                if (type == double.class) return 0d;
                throw new AssertionError("Unexpected ControllerHost return type: " + type.getName());
            });
            extension = new Extension(new Definition(), host);
            graph = extension.graph;

            Application application = proxy(Application.class, (p, m, a) -> {
                if (isObjectMethod(m.getName())) return objectMethod(p, m, a, "synthetic Application");
                return switch (m.getName()) {
                    case "projectName" -> projectName.handle;
                    case "panelLayout" -> panelLayout.handle;
                    case "setPanelLayout" -> {
                        setterCalls.incrementAndGet();
                        setterArgument.set((String) a[0]);
                        panelLayout.current.set((String) a[0]);
                        panelLayout.publishCurrentValue();
                        yield null;
                    }
                    default -> throw new AssertionError("Unexpected Application call: " + m.getName());
                };
            });

            extension.application = application;
            graph.register("application", application, 0);
            graph.register("application.projectName", projectName.handle, 0);
            graph.register(LaterReadback.ROOT, rootChannelId.handle, 0);
            graph.register(TARGET, panelLayout.handle, 0);
            projectName.publishCurrentValue();
            rootChannelId.publishCurrentValue();
            panelLayout.publishCurrentValue();

            // The disconnected socket is only the Network response-queue enable marker.
            extension.network.client = new Socket();
        }
    }

    private static JsonObject invokeRequest(String signature) {
        JsonObject request = new JsonObject();
        request.addProperty("id", "application-panel-layout-invoke-positive");
        request.addProperty("deadline", System.currentTimeMillis() + 30_000L);
        request.addProperty("op", "invoke");
        request.addProperty("path", "application");
        request.addProperty("method", "setPanelLayout");
        request.addProperty("signature", signature);
        JsonArray args = new JsonArray();
        args.add(REQUESTED_LAYOUT);
        request.add("args", args);
        request.addProperty("confirm", true);
        request.addProperty("verifyPath", TARGET);
        request.addProperty("expected", REQUESTED_LAYOUT);
        return request;
    }

    private static JsonObject takeResponse(Extension extension, String expectedId) {
        String line = extension.network.output.poll();
        check(line != null, "Expected a response serialized through Network.emitResponse");
        JsonObject envelope = JsonParser.parseString(line).getAsJsonObject();
        checkEquals(expectedId, envelope.get("id").getAsString(), "Serialized response ID did not match");
        return envelope.getAsJsonObject("result");
    }

    public static void main(String[] args) throws Exception {
        Fixture fixture = new Fixture();
        try {
            String signature = Application.class.getMethod("setPanelLayout", String.class).toGenericString();
            check(signature.contains("Application.setPanelLayout(java.lang.String)"),
                "Unexpected API-25 reflection signature: " + signature);

            long initialRevision = fixture.graph.revisions.get(TARGET);
            check(initialRevision > 0, "The initial panel-layout observer value must be ready before invoke");
            fixture.extension.execute(invokeRequest(signature));

            Extension.Pending pending = fixture.extension.pending;
            check(pending != null,
                "The trusted invoke should wait for later controller-tick readback; immediate serialized response="
                    + Objects.toString(fixture.extension.network.output.peek(), "<none>"));
            checkEquals(1, fixture.setterCalls.get(), "Application.setPanelLayout must be dispatched exactly once");
            checkEquals(REQUESTED_LAYOUT, fixture.setterArgument.get(), "The public setter argument must match the request exactly");
            check(fixture.graph.revisions.get(TARGET) > initialRevision,
                "The panelLayout observer callback must advance its bound value revision");
            check(fixture.extension.network.output.isEmpty(), "The invoke must not respond before later getter readback");

            fixture.extension.pumpTick++;
            check(!pending.check().getAsBoolean(), "One later controller tick is insufficient for verification");
            fixture.extension.pumpTick++;
            check(pending.check().getAsBoolean(), "Two distinct later controller ticks should satisfy readback");

            Object rawReceipt = pending.response().get();
            fixture.extension.pending = null;
            fixture.extension.respond(pending.id(), rawReceipt, pending.evidence());
            JsonObject receipt = takeResponse(fixture.extension, "application-panel-layout-invoke-positive");
            check(Boolean.TRUE.equals(receipt.get("success").getAsBoolean()), "The requested layout should verify: " + receipt);
            check(Boolean.TRUE.equals(receipt.get("verified").getAsBoolean()), "The response must report verified=true");
            check(Boolean.TRUE.equals(receipt.get("executed").getAsBoolean()), "The response must report executed=true");
            check("TARGET_STATE_VERIFIED".equals(receipt.get("state").getAsString()),
                "The response must report the independently observed target state: " + receipt);
            checkEquals(TARGET, receipt.get("target").getAsString(), "The receipt target must be the bound panel-layout getter");
            checkEquals(INITIAL_LAYOUT, receipt.get("previous").getAsString(), "The receipt must preserve the prior observed value");
            checkEquals(REQUESTED_LAYOUT, receipt.get("requested").getAsString(), "The receipt must identify the requested value");
            checkEquals(REQUESTED_LAYOUT, receipt.get("actual").getAsString(), "The receipt must contain the later getter value");
            checkEquals(signature, receipt.get("apiCall").getAsString(), "The response must identify the exact public API signature");
            checkEquals(2, receipt.get("getterPasses").getAsInt(), "Exactly two later getter passes are required");
            check(!receipt.has("executionUnknown"), "A verified normal return must not be represented as execution-unknown");

            JsonObject evidence = receipt.getAsJsonObject("nativeCallEvidence");
            check(evidence != null, "The production response serializer must attach native-call evidence");
            checkEquals(1, evidence.get("entered").getAsInt(), "Exactly one public API call should be entered");
            checkEquals(1, evidence.get("returned").getAsInt(), "The public API call should return exactly once");
            check(Boolean.FALSE.equals(evidence.get("untrackedMutationPossible").getAsBoolean()),
                "The call evidence must not leave an untracked mutation unknown");
            JsonObject effect = evidence.getAsJsonArray("effects").get(0).getAsJsonObject();
            checkEquals("application", effect.get("target").getAsString(), "The recorded API target path must be exact");
            checkEquals(signature, effect.get("apiCall").getAsString(), "The recorded API signature must be exact");
            check(Boolean.TRUE.equals(effect.get("returned").getAsBoolean()), "The recorded API call must have returned normally");
            checkEquals(1, fixture.setterCalls.get(), "Readback must not retry the public setter");
            check(fixture.panelLayout.getterCalls.get() >= 5,
                "The response must include the two later getter samples and final response readback");

            checkEquals(REQUESTED_LAYOUT, fixture.graph.read(TARGET, "normalized"),
                "An independent final read of the bound StringValue must match the requested layout");
            checkEquals(6, fixture.panelLayout.getterCalls.get(),
                "One baseline, two tick samples, response verification, response value, and final read should be observed");
            checkEquals(1, fixture.setterCalls.get(), "The independent final getter must not trigger another setter call");
        } finally {
            fixture.extension.network.close();
        }
    }
}
