package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.lang.reflect.*;
import java.net.Socket;
import java.util.*;

/** Offline API-25 proxy regression for the three Application track-create invoke routes. */
public final class CreateTrackApi25ProxyTest {
    private static final String PROJECT = "Offline Create Track Proxy Project";

    private record CreateCall(String method, int position, Method signature) {}

    private static void check(boolean condition, String message) {
        if (!condition) throw new AssertionError(message);
    }

    @SuppressWarnings("unchecked")
    private static <T> T proxy(Class<T> api, InvocationHandler handler) {
        return (T) Proxy.newProxyInstance(CreateTrackApi25ProxyTest.class.getClassLoader(),
            new Class<?>[] {api}, handler);
    }

    private static Object objectMethod(Object target, Method method, Object[] args, String label) {
        return switch (method.getName()) {
            case "toString" -> label;
            case "hashCode" -> System.identityHashCode(target);
            case "equals" -> target == (args == null ? null : args[0]);
            default -> throw new AssertionError("Unexpected object method: " + method.getName());
        };
    }

    private static <T> T value(Class<T> api, Object current, String label) {
        return proxy(api, (p, m, a) -> {
            if (Set.of("toString", "hashCode", "equals").contains(m.getName()))
                return objectMethod(p, m, a, label);
            if (m.getName().equals("get")) return current;
            throw new AssertionError("Unexpected " + api.getSimpleName() + " call: " + m.getName());
        });
    }

    private static final class Fixture implements AutoCloseable {
        final Extension extension;
        final List<CreateCall> calls = new ArrayList<>();

        Fixture() throws Exception {
            ControllerHost host = proxy(ControllerHost.class, (p, m, a) -> {
                if (Set.of("toString", "hashCode", "equals").contains(m.getName()))
                    return objectMethod(p, m, a, "synthetic ControllerHost");
                throw new AssertionError("Unexpected host call in offline create-track test: " + m.getName());
            });
            extension = new Extension(new Definition(), host);
            StringValue projectName = value(StringValue.class, PROJECT, "synthetic project name");
            Application application = proxy(Application.class, (p, m, a) -> {
                if (Set.of("toString", "hashCode", "equals").contains(m.getName()))
                    return objectMethod(p, m, a, "synthetic Application");
                if (m.getName().equals("projectName")) return projectName;
                if (Set.of("createAudioTrack", "createInstrumentTrack", "createEffectTrack").contains(m.getName())) {
                    check(Arrays.equals(m.getParameterTypes(), new Class<?>[] {int.class}),
                        m.getName() + " must receive exactly one API-25 integer index");
                    check(m.getReturnType() == void.class, m.getName() + " must remain a void API call");
                    check(a != null && a.length == 1 && a[0] instanceof Integer,
                        m.getName() + " received malformed invocation arguments");
                    calls.add(new CreateCall(m.getName(), (Integer) a[0], m));
                    // Deliberately do not create or return a Track object.
                    return null;
                }
                throw new AssertionError("Unexpected Application API call: " + m.getName());
            });
            extension.application = application;
            extension.graph.nodes.put("application", application);
            extension.graph.nodes.put("application.projectName", projectName);
            extension.graph.revisions.put("application.projectName", 1L);
            // Network.emitResponse only needs a non-null marker. This socket is unconnected;
            // responses are read from Network.output and no network service is started.
            extension.network.client = new Socket();
        }

        JsonObject request(String method, int position, String id) {
            JsonObject request = new JsonObject();
            request.addProperty("id", id);
            request.addProperty("deadline", System.currentTimeMillis() + 30_000L);
            request.addProperty("op", "invoke");
            request.addProperty("path", "application");
            request.addProperty("method", method);
            request.addProperty("confirm", true);
            request.addProperty("context", extension.graph.context("application"));
            request.add("preconditions", new JsonArray());
            JsonArray args = new JsonArray();
            args.add(position);
            request.add("args", args);
            return request;
        }

        JsonObject execute(String method, int position, String id) {
            JsonObject request = request(method, position, id);
            extension.execute(request);
            String serialized = extension.network.output.poll();
            check(serialized != null, "Extension.execute did not enqueue a response for " + method);
            check(extension.network.output.isEmpty(), "Expected one response for " + method);
            JsonObject envelope = JsonParser.parseString(serialized).getAsJsonObject();
            check(envelope.get("id").getAsString().equals(id), "Serialized response ID changed for " + method);
            check(envelope.has("result") && envelope.get("result").isJsonObject(),
                "Extension response is missing its result object for " + method);
            return envelope.getAsJsonObject("result");
        }

        @Override public void close() throws Exception {
            extension.network.client.close();
            extension.network.client = null;
        }
    }

    private static void assertLimitedExecutedReceipt(JsonObject receipt, String method) {
        check(Boolean.FALSE.equals(receipt.get("success").getAsBoolean()),
            method + " API return must not claim a newly created track");
        check(Boolean.FALSE.equals(receipt.get("verified").getAsBoolean()),
            method + " API return must not claim track-state verification");
        check(Boolean.TRUE.equals(receipt.get("executed").getAsBoolean()),
            method + " API call return must be reported as executed: " + receipt);
        check("COMMAND_EXECUTED".equals(receipt.get("state").getAsString()),
            method + " must retain the limited command-only receipt state");
        check(receipt.get("reason").getAsString().contains("No trusted API method"),
            method + " receipt must retain the lack of a trusted track-state relationship");
        check(!receipt.has("track") && !receipt.has("trackId") && !receipt.has("createdTrack"),
            method + " receipt must not invent a created Track identity");

        JsonObject evidence = receipt.getAsJsonObject("nativeCallEvidence");
        check(evidence != null && evidence.get("available").getAsBoolean(),
            method + " response must retain the scoped API entry/return evidence");
        check(evidence.get("entered").getAsInt() == 1 && evidence.get("returned").getAsInt() == 1,
            method + " receipt must count one entered and returned public API call");
        JsonArray effects = evidence.getAsJsonArray("effects");
        check(effects != null && effects.size() == 1, method + " must have one bounded API effect entry");
        JsonObject effect = effects.get(0).getAsJsonObject();
        check("application".equals(effect.get("target").getAsString())
                && effect.get("apiCall").getAsString().contains(method + "(int)")
                && effect.get("returned").getAsBoolean(),
            method + " effect entry must match the Application API method and its return");
    }

    public static void main(String[] args) throws Exception {
        try (Fixture fixture = new Fixture()) {
            JsonObject audio = fixture.execute("createAudioTrack", -1, "offline-create-audio-track");
            assertLimitedExecutedReceipt(audio, "createAudioTrack");
            JsonObject instrument = fixture.execute("createInstrumentTrack", 2, "offline-create-instrument-track");
            assertLimitedExecutedReceipt(instrument, "createInstrumentTrack");
            JsonObject effect = fixture.execute("createEffectTrack", 5, "offline-create-effect-track");
            assertLimitedExecutedReceipt(effect, "createEffectTrack");

            check(fixture.calls.size() == 3, "Expected only the three requested synthetic create calls");
            String[] expectedMethods = {"createAudioTrack", "createInstrumentTrack", "createEffectTrack"};
            int[] expectedPositions = {-1, 2, 5};
            for (int i = 0; i < expectedMethods.length; i++) {
                CreateCall call = fixture.calls.get(i);
                check(call.method().equals(expectedMethods[i]) && call.position() == expectedPositions[i],
                    "Extension.execute must forward each method type and index exactly once: " + fixture.calls);
                Method apiMethod = Application.class.getMethod(expectedMethods[i], int.class);
                check(call.signature().equals(apiMethod)
                        && call.signature().getParameterCount() == 1
                        && call.signature().getParameterTypes()[0] == int.class
                        && call.signature().getReturnType() == void.class,
                    "Create call must retain its exact public Application API signature");
            }
        }
        System.out.println("CreateTrackApi25ProxyTest PASS: Extension.execute forwarded audio/instrument/effect method and index; one returned public Application call each; no Track object or state verification claimed; proxy-only");
    }
}
