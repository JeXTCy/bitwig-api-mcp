package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.lang.reflect.*;
import java.net.Socket;
import java.util.*;

/**
 * Offline API-25 proxy coverage for Extension.execute(op=setDirect), the Java
 * route used by the direct device-parameter setter. Device observations and
 * the two later ticks are synthetic; this does not verify native Bitwig,
 * plugin, audio, persistence, or the Node tool resolver.
 */
public final class SetDirectParameterApi25ProxyTest {
    private static final String PROJECT = "Synthetic direct-parameter project";
    private static final String ROOT_ID = "synthetic-direct-parameter-root";
    private static final String DEVICE_PATH = "devices.0";
    private static final String DEVICE_NAME = "Synthetic Device";
    private static final String TARGET_ID = "synthetic-cutoff";
    private static final String TARGET_NAME = "Synthetic Cutoff";
    private static final String SURVIVOR_ID = "synthetic-resonance";
    private static final double INITIAL_TARGET = 0.25;
    private static final double REQUESTED_TARGET = 0.625;
    private static final double INITIAL_SURVIVOR = 0.75;

    private record SetterCall(Method method, Class<?>[] parameterTypes, Object[] arguments) {}

    private static void check(boolean condition, String message) {
        if (!condition) throw new AssertionError(message);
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

    @SuppressWarnings("unchecked")
    private static <T> T proxy(Class<T> api, InvocationHandler handler) {
        return (T) Proxy.newProxyInstance(
            SetDirectParameterApi25ProxyTest.class.getClassLoader(), new Class<?>[] {api}, handler);
    }

    private static <T> T value(Class<T> api, Object current, String label) {
        return proxy(api, (receiver, method, args) -> {
            if (isObjectMethod(method.getName())) return objectMethod(receiver, method, args, label);
            if (method.getName().equals("get")) return current;
            throw new AssertionError("Unexpected " + api.getSimpleName() + " call: " + method.getName());
        });
    }

    private static final class Fixture implements AutoCloseable {
        final Extension extension;
        final Graph graph;
        final List<SetterCall> setters = new ArrayList<>();
        final Device device;
        final Map<String,Map<String,Object>> parameters = new LinkedHashMap<>();
        final Map<String,Object> targetParameter = new LinkedHashMap<>();
        final Map<String,Object> survivorParameter = new LinkedHashMap<>();

        Fixture() {
            ControllerHost host = proxy(ControllerHost.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName())) return objectMethod(receiver, method, args, "synthetic ControllerHost");
                throw new AssertionError("Unexpected ControllerHost call: " + method.getName());
            });
            extension = new Extension(new Definition(), host);
            graph = extension.graph;

            StringValue projectName = value(StringValue.class, PROJECT, "synthetic project name");
            StringValue projectRootId = value(StringValue.class, ROOT_ID, "synthetic project root ID");
            extension.application = proxy(Application.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName())) return objectMethod(receiver, method, args, "synthetic Application");
                if (method.getName().equals("projectName")) return projectName;
                throw new AssertionError("Unexpected Application call: " + method.getName());
            });
            bind("application.projectName", projectName, 1);
            bind(LaterReadback.ROOT, projectRootId, 1);

            StringValue deviceName = value(StringValue.class, DEVICE_NAME, "synthetic device name");
            IntegerValue devicePosition = value(IntegerValue.class, 0, "synthetic device position");
            BooleanValue deviceExists = value(BooleanValue.class, true, "synthetic device exists");
            device = proxy(Device.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName())) return objectMethod(receiver, method, args, "synthetic Device " + DEVICE_PATH);
                return switch (method.getName()) {
                    case "exists" -> deviceExists;
                    case "position" -> devicePosition;
                    case "name" -> deviceName;
                    case "setDirectParameterValueNormalized" -> {
                        setters.add(new SetterCall(method, method.getParameterTypes().clone(), args.clone()));
                        yield null;
                    }
                    default -> throw new AssertionError("Unexpected Device call: " + method.getName());
                };
            });
            bind(DEVICE_PATH, device, 1);
            graph.revisions.put(DEVICE_PATH + ".parameters", 3L);

            targetParameter.put("id", TARGET_ID);
            targetParameter.put("name", TARGET_NAME);
            targetParameter.put("normalized", INITIAL_TARGET);
            targetParameter.put("revision", 1L);
            targetParameter.put("displayRevision", 1L);
            survivorParameter.put("id", SURVIVOR_ID);
            survivorParameter.put("name", "Synthetic Resonance");
            survivorParameter.put("normalized", INITIAL_SURVIVOR);
            survivorParameter.put("revision", 7L);
            survivorParameter.put("displayRevision", 4L);
            parameters.put(TARGET_ID, targetParameter);
            parameters.put(SURVIVOR_ID, survivorParameter);
            extension.boundDirect.put(DEVICE_PATH, parameters);

            // A disconnected socket is only the in-memory response-queue marker.
            // No listener, network request, native API or DAW is started here.
            extension.network.client = new Socket();
        }

        private void bind(String path, Object object, long revision) {
            graph.nodes.put(path, object);
            if (object instanceof Value observed) graph.interestedValues.add(observed);
            if (revision > 0) graph.revisions.put(path, revision);
        }

        JsonObject request(String id) {
            JsonObject request = new JsonObject();
            request.addProperty("id", id);
            request.addProperty("deadline", System.currentTimeMillis() + 30_000L);
            request.addProperty("op", "setDirect");
            request.addProperty("path", DEVICE_PATH);
            request.addProperty("slot", 0);
            request.addProperty("parameterId", TARGET_ID);
            request.addProperty("expectedParameterName", TARGET_NAME);
            request.addProperty("expectedParameterRevision", 1);
            request.addProperty("expectedCurrent", INITIAL_TARGET);
            request.addProperty("value", REQUESTED_TARGET);
            request.addProperty("expectedExtensionInstanceId", extension.extensionInstanceId);
            request.addProperty("context", graph.context(DEVICE_PATH));
            request.add("preconditions", new JsonArray());
            return request;
        }

        @Override public void close() {
            try { extension.network.client.close(); }
            catch (Exception error) { throw new AssertionError("Could not close disconnected response-queue marker", error); }
        }
    }

    private static JsonObject takeResponse(Fixture fixture, String id) {
        String line = fixture.extension.network.output.poll();
        check(line != null, "Expected Extension.execute to enqueue the direct-parameter receipt");
        JsonObject envelope = JsonParser.parseString(line).getAsJsonObject();
        check(id.equals(envelope.get("id").getAsString()), "Response ID must match the Extension.execute request");
        return envelope.getAsJsonObject("result");
    }

    private static void assertPublicSetterCall(Fixture fixture) {
        check(fixture.setters.size() == 1, "Expected exactly one public Device setter call");
        SetterCall call = fixture.setters.getFirst();
        check(call.method().getName().equals("setDirectParameterValueNormalized")
                && Modifier.isPublic(call.method().getModifiers())
                && call.method().getReturnType() == void.class,
            "The call must use the public void Device setter method");
        check(Arrays.equals(call.parameterTypes(), new Class<?>[] {String.class, Number.class, Number.class}),
            "Device setter must receive the API-25 (String, Number, Number) signature");
        check(call.arguments().length == 3
                && TARGET_ID.equals(call.arguments()[0])
                && call.arguments()[1] instanceof Double
                && Double.doubleToLongBits(((Double) call.arguments()[1]).doubleValue())
                    == Double.doubleToLongBits(REQUESTED_TARGET * 1_048_575.0)
                && call.arguments()[2] instanceof Integer
                && ((Integer) call.arguments()[2]).intValue() == 1_048_576,
            "Device setter arguments must be the exact ID, scaled value and resolution");
    }

    private static void assertReceipt(Fixture fixture, JsonObject receipt, String expectedContext) {
        check(receipt.get("success").getAsBoolean() && receipt.get("verified").getAsBoolean()
                && receipt.get("executed").getAsBoolean(),
            "Two matching later synthetic parameter observations should produce a verified proxy receipt");
        check("TARGET_STATE_VERIFIED".equals(receipt.get("state").getAsString()),
            "Unexpected direct-parameter receipt state");
        check(DEVICE_PATH.concat("/").concat(TARGET_ID).equals(receipt.get("target").getAsString()),
            "Receipt must retain the requested device parameter target");
        check(receipt.get("getterPasses").getAsInt() == 2
                && "direct_parameter_observation_and_bound_project_scope".equals(
                    receipt.get("verificationScope").getAsString()),
            "Receipt must be limited to two later parameter observations in the bound project scope");
        check(Math.abs(receipt.get("previous").getAsDouble() - INITIAL_TARGET) < 1e-12
                && Math.abs(receipt.get("requested").getAsDouble() - REQUESTED_TARGET) < 1e-12
                && Math.abs(receipt.get("actual").getAsDouble() - REQUESTED_TARGET) < 1e-12,
            "Receipt previous, requested and actual values must match the synthetic target map");
        check(expectedContext.equals(receipt.get("context").getAsString())
                && expectedContext.equals(fixture.graph.context(DEVICE_PATH))
                && fixture.graph.nodes.get(DEVICE_PATH) == fixture.device
                && fixture.extension.boundDirect.get(DEVICE_PATH) == fixture.parameters
                && fixture.parameters.get(TARGET_ID) == fixture.targetParameter,
            "Device path, public Device binding, parameter map and context must remain stable");
        check(Math.abs(((Number) fixture.targetParameter.get("normalized")).doubleValue() - REQUESTED_TARGET) < 1e-12
                && ((Number) fixture.targetParameter.get("revision")).longValue() == 2L,
            "Only the target parameter should contain the later synthetic observation");
        check(Math.abs(((Number) fixture.survivorParameter.get("normalized")).doubleValue() - INITIAL_SURVIVOR) < 1e-12
                && ((Number) fixture.survivorParameter.get("revision")).longValue() == 7L
                && ((Number) fixture.survivorParameter.get("displayRevision")).longValue() == 4L,
            "The survivor parameter must remain unchanged");

        JsonObject evidence = receipt.getAsJsonObject("nativeCallEvidence");
        check(evidence != null && evidence.get("available").getAsBoolean()
                && "instrumented_public_api_calls_only".equals(evidence.get("coverage").getAsString())
                && evidence.get("entered").getAsInt() == 1 && evidence.get("returned").getAsInt() == 1,
            "Receipt must report exactly one instrumented public API entry and return");
        JsonArray effects = evidence.getAsJsonArray("effects");
        check(effects.size() == 1, "Expected one scoped public setter effect");
        JsonObject effect = effects.get(0).getAsJsonObject();
        check((DEVICE_PATH + "/" + TARGET_ID).equals(effect.get("target").getAsString())
                && "Device.setDirectParameterValueNormalized".equals(effect.get("apiCall").getAsString())
                && effect.get("returned").getAsBoolean(),
            "The instrumented call record must name the exact public API call and parameter target");
        check(!receipt.has("nativeBitwigVerified") && !receipt.has("pluginVerified")
                && !receipt.has("audioVerified") && !receipt.has("persistenceVerified"),
            "The synthetic proxy receipt must not claim native/plugin/audio/persistence verification");
    }

    public static void main(String[] args) {
        try (Fixture fixture = new Fixture()) {
            String id = "offline-set-direct-parameter-api25-proxy";
            String stableContext = fixture.graph.context(DEVICE_PATH);
            fixture.extension.execute(fixture.request(id));
            Extension.Pending pending = fixture.extension.pending;
            check(pending != null, "Extension.execute(op=setDirect) must enter its deferred two-tick readback path");
            assertPublicSetterCall(fixture);
            check(stableContext.equals(fixture.graph.context(DEVICE_PATH)),
                "Device context must remain stable immediately after the public setter returns");

            // Simulate one later observer update in the fixture. It is not a native callback.
            fixture.targetParameter.put("normalized", REQUESTED_TARGET);
            fixture.targetParameter.put("revision", 2L);
            check(fixture.survivorParameter.get("normalized").equals(INITIAL_SURVIVOR)
                    && fixture.survivorParameter.get("revision").equals(7L),
                "Synthetic target observation must not modify the survivor parameter");

            long dispatchTick = fixture.extension.pumpTick;
            fixture.extension.pumpTick = dispatchTick + 1;
            check(!pending.check().getAsBoolean(),
                "One later synthetic tick must not complete the two-tick parameter readback");
            check(stableContext.equals(fixture.graph.context(DEVICE_PATH)),
                "Device context must remain stable after the first synthetic observation tick");

            fixture.extension.pumpTick = dispatchTick + 2;
            Object raw = CommandEvidence.pending(pending.check(), pending.response(), pending.deadline(),
                System.currentTimeMillis(), pending.evidence());
            check(raw != null, "Two later synthetic observation ticks should produce a bounded receipt");
            fixture.extension.pending = null;
            fixture.extension.respond(id, raw, pending.evidence());
            JsonObject receipt = takeResponse(fixture, id);
            assertReceipt(fixture, receipt, stableContext);
            assertPublicSetterCall(fixture);
        }
    }
}
