package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.lang.reflect.*;
import java.net.Socket;
import java.util.*;

/**
 * Offline API-25 proxy coverage for the Extension.execute set legs used by
 * bitwig_configure_send. The public getters below are synthetic fixture state;
 * they do not establish native Bitwig, routing, audio, or persistence results.
 */
public final class ConfigureSendApi25ProxyTest {
    private static final String PROJECT = "Synthetic configure-send project";
    private static final String ROOT_ID = "synthetic-project-root";
    private static final String OWNER = "cursorTrack";
    private static final String OWNER_ID = "synthetic-owner-channel";
    private static final String SEND_NAME = "Synthetic Return";
    private static final String SEND_PATH = OWNER + ".sends.0";
    private static final String MODE_PATH = SEND_PATH + ".sendMode";
    private static final String ENABLED_PATH = SEND_PATH + ".isEnabled";
    private static final Set<String> SEND_MODES = Set.of("AUTO", "PRE", "POST");

    private record SetterCall(String path, String apiCall, Class<?>[] parameterTypes, Object[] args) {}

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
            ConfigureSendApi25ProxyTest.class.getClassLoader(), new Class<?>[] {api}, handler);
    }

    private static <T> T value(Class<T> api, Object current, String label) {
        return proxy(api, (receiver, method, args) -> {
            if (isObjectMethod(method.getName())) return objectMethod(receiver, method, args, label);
            if (method.getName().equals("get")) return current;
            throw new AssertionError("Unexpected " + api.getSimpleName() + " call: " + method.getName());
        });
    }

    private static <T> T apiObject(Class<T> api, Map<String,Object> methods, String label) {
        return proxy(api, (receiver, method, args) -> {
            if (isObjectMethod(method.getName())) return objectMethod(receiver, method, args, label);
            if (method.getName().equals("exists")) return methods.get("exists");
            if (!methods.containsKey(method.getName()))
                throw new AssertionError("Unexpected " + api.getSimpleName() + " call: " + method.getName());
            return methods.get(method.getName());
        });
    }

    private static EnumDefinition modeDefinition() {
        return proxy(EnumDefinition.class, (receiver, method, args) -> {
            if (isObjectMethod(method.getName())) return objectMethod(receiver, method, args, "synthetic SendMode definition");
            if (!method.getName().equals("valueDefinitionFor"))
                throw new AssertionError("Unexpected EnumDefinition call: " + method.getName());
            String requested = (String) args[0];
            if (!SEND_MODES.contains(requested)) return null;
            return proxy(EnumValueDefinition.class, (choice, choiceMethod, choiceArgs) -> {
                if (isObjectMethod(choiceMethod.getName()))
                    return objectMethod(choice, choiceMethod, choiceArgs, "synthetic SendMode " + requested);
                if (choiceMethod.getName().equals("getId")) return requested;
                throw new AssertionError("Unexpected EnumValueDefinition call: " + choiceMethod.getName());
            });
        });
    }

    private static final class Fixture implements AutoCloseable {
        final Extension extension;
        final Graph graph;
        final List<SetterCall> setters = new ArrayList<>();
        final String[] mode = {"AUTO"};
        final boolean[] enabled = {false};
        final double level = 0.42;
        final SettableEnumValue modeValue;
        final SettableBooleanValue enabledValue;

        Fixture() {
            ControllerHost host = proxy(ControllerHost.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName())) return objectMethod(receiver, method, args, "synthetic ControllerHost");
                throw new AssertionError("Unexpected ControllerHost call: " + method.getName());
            });
            extension = new Extension(new Definition(), host);
            graph = extension.graph;

            StringValue projectName = value(StringValue.class, PROJECT, "synthetic project name");
            StringValue rootId = value(StringValue.class, ROOT_ID, "synthetic project root ID");
            BooleanValue rootExists = value(BooleanValue.class, true, "synthetic project root exists");
            Application application = proxy(Application.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName())) return objectMethod(receiver, method, args, "synthetic Application");
                if (method.getName().equals("projectName")) return projectName;
                throw new AssertionError("Unexpected Application call: " + method.getName());
            });
            extension.application = application;
            bind("application", application, 0);
            bind("application.projectName", projectName, 1);
            bind(ProjectIdentity.ROOT + ".channelId", rootId, 1);
            bind(ProjectIdentity.ROOT + ".exists", rootExists, 1);

            BooleanValue ownerExists = value(BooleanValue.class, true, "synthetic owner exists");
            StringValue ownerId = value(StringValue.class, OWNER_ID, "synthetic owner channel ID");
            SettableStringValue ownerName = value(SettableStringValue.class, "Synthetic Owner", "synthetic owner name");
            BooleanValue bankExists = value(BooleanValue.class, true, "synthetic send bank exists");
            IntegerValue scroll = value(IntegerValue.class, 0, "synthetic send bank scroll position");
            IntegerValue itemCount = value(IntegerValue.class, 1, "synthetic send bank item count");
            BooleanValue sendExists = value(BooleanValue.class, true, "synthetic send exists");
            StringValue sendName = value(StringValue.class, SEND_NAME, "synthetic send name");
            BooleanValue hasAutomation = value(BooleanValue.class, false, "synthetic send automation state");
            BooleanValue isPreFader = value(BooleanValue.class, false, "synthetic pre-fader state");
            StringValue displayedLevel = value(StringValue.class, "-6.0 dB", "synthetic displayed level");
            ColorValue sendColor = proxy(ColorValue.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName())) return objectMethod(receiver, method, args, "synthetic send color");
                return switch (method.getName()) {
                    case "red" -> 0.1f;
                    case "green" -> 0.2f;
                    case "blue" -> 0.3f;
                    case "alpha" -> 1.0f;
                    default -> throw new AssertionError("Unexpected ColorValue call: " + method.getName());
                };
            });
            StringValue sendLevelDisplay = displayedLevel;
            SettableRangedValue sendLevel = proxy(SettableRangedValue.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName())) return objectMethod(receiver, method, args, "synthetic send level");
                return switch (method.getName()) {
                    case "get" -> level;
                    case "getRaw" -> -6.0;
                    case "displayedValue" -> sendLevelDisplay;
                    case "markInterested", "addValueObserver" -> null;
                    default -> throw new AssertionError("Unexpected send level call: " + method.getName());
                };
            });

            modeValue = proxy(SettableEnumValue.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName())) return objectMethod(receiver, method, args, "synthetic send mode");
                return switch (method.getName()) {
                    case "get" -> mode[0];
                    case "enumDefinition" -> modeDefinition();
                    case "set" -> {
                        check(args != null && args.length == 1 && args[0] instanceof String,
                            "SettableEnumValue.set must receive one string mode ID");
                        setters.add(new SetterCall(MODE_PATH, "SettableEnumValue.set",
                            method.getParameterTypes().clone(), args.clone()));
                        mode[0] = (String) args[0];
                        graph.bump(MODE_PATH);
                        yield null;
                    }
                    case "markInterested", "addValueObserver" -> null;
                    default -> throw new AssertionError("Unexpected SettableEnumValue call: " + method.getName());
                };
            });
            enabledValue = proxy(SettableBooleanValue.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName())) return objectMethod(receiver, method, args, "synthetic send enabled state");
                return switch (method.getName()) {
                    case "get" -> enabled[0];
                    case "set" -> {
                        check(args != null && args.length == 1 && args[0] instanceof Boolean,
                            "SettableBooleanValue.set must receive one boolean");
                        setters.add(new SetterCall(ENABLED_PATH, "SettableBooleanValue.set",
                            method.getParameterTypes().clone(), args.clone()));
                        enabled[0] = (Boolean) args[0];
                        graph.bump(ENABLED_PATH);
                        yield null;
                    }
                    case "markInterested", "addValueObserver" -> null;
                    default -> throw new AssertionError("Unexpected SettableBooleanValue call: " + method.getName());
                };
            });

            Send send = apiObject(Send.class, Map.of(
                "exists", sendExists,
                "value", sendLevel), "synthetic Send");
            SendBank bank = proxy(SendBank.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName())) return objectMethod(receiver, method, args, "synthetic SendBank");
                return switch (method.getName()) {
                    case "exists" -> bankExists;
                    case "getCapacityOfBank", "getSizeOfBank" -> 1;
                    case "getItemAt" -> {
                        check(args != null && args.length == 1 && ((Number) args[0]).intValue() == 0,
                            "SendBank.getItemAt must stay on synthetic visible slot 0");
                        yield send;
                    }
                    default -> throw new AssertionError("Unexpected SendBank call: " + method.getName());
                };
            });
            Channel owner = apiObject(Channel.class, Map.of(
                "exists", ownerExists,
                "channelId", ownerId,
                "name", ownerName,
                "sendBank", bank), "synthetic owner Channel");
            graph.channelsWithSends.add(owner);

            bind(OWNER, owner, 0);
            bind(OWNER + ".exists", ownerExists, 1);
            bind(OWNER + ".channelId", ownerId, 1);
            bind(OWNER + ".name", ownerName, 1);
            bind(OWNER + ".sendBank", bank, 0);
            bind(OWNER + ".sendBank.exists", bankExists, 1);
            bind(OWNER + ".sendBank.scrollPosition", scroll, 1);
            bind(OWNER + ".sendBank.itemCount", itemCount, 1);
            bind(SEND_PATH, send, 0);
            bind(SEND_PATH + ".exists", sendExists, 1);
            bind(SEND_PATH + ".name", sendName, 1);
            bind(SEND_PATH + ".value", sendLevel, 0);
            bind(SEND_PATH + ".displayedValue", displayedLevel, 1);
            bind(SEND_PATH + ".hasAutomation", hasAutomation, 1);
            bind(SEND_PATH + ".isPreFader", isPreFader, 1);
            bind(SEND_PATH + ".sendChannelColor", sendColor, 1);
            bind(MODE_PATH, modeValue, 1);
            bind(ENABLED_PATH, enabledValue, 1);
            for (String path : SendControlsState.TRANSPORT)
                bind(path, value(BooleanValue.class, false, "synthetic " + path), 1);

            // An unconnected socket only enables the in-memory response queue.
            // This fixture starts no listener and makes no network/API/DAW call.
            extension.network.client = new Socket();
        }

        private void bind(String path, Object value, long revision) {
            graph.nodes.put(path, value);
            if (value instanceof Value observed) graph.interestedValues.add(observed);
            if (revision > 0) graph.revisions.put(path, revision);
        }

        JsonObject stateRequest(String id) {
            JsonObject request = baseRequest(id);
            request.addProperty("op", "sendControlsState");
            request.addProperty("path", OWNER);
            request.addProperty("expectedChannelId", OWNER_ID);
            request.addProperty("expectedProjectRootId", ROOT_ID);
            request.addProperty("expectedProjectName", PROJECT);
            request.addProperty("expectedSendName", SEND_NAME);
            request.addProperty("sendIndex", 0);
            request.addProperty("expectedExtensionInstanceId", extension.extensionInstanceId);
            return request;
        }

        JsonObject setRequest(String id, String path, JsonElement expected, JsonElement requested) {
            JsonObject request = baseRequest(id);
            request.addProperty("op", "set");
            request.addProperty("path", path);
            request.addProperty("mode", "normalized");
            request.add("expectedCurrent", expected.deepCopy());
            request.add("value", requested.deepCopy());
            request.addProperty("context", graph.context(path));
            request.addProperty("confirm", true);
            request.addProperty("expectedExtensionInstanceId", extension.extensionInstanceId);
            request.add("preconditions", new JsonArray());
            return request;
        }

        private JsonObject baseRequest(String id) {
            JsonObject request = new JsonObject();
            request.addProperty("id", id);
            request.addProperty("deadline", System.currentTimeMillis() + 30_000L);
            return request;
        }

        @Override public void close() {
            try { extension.network.client.close(); }
            catch (Exception error) { throw new AssertionError("Could not close disconnected response-queue marker", error); }
        }
    }

    private static JsonObject takeResponse(Fixture fixture, String id) {
        String line = fixture.extension.network.output.poll();
        check(line != null, "Expected an Extension.execute response on the local queue");
        JsonObject envelope = JsonParser.parseString(line).getAsJsonObject();
        check(id.equals(envelope.get("id").getAsString()), "Response ID must match the Extension.execute request");
        return envelope.getAsJsonObject("result");
    }

    private static JsonObject executeRead(Fixture fixture, String id) {
        fixture.extension.execute(fixture.stateRequest(id));
        return takeResponse(fixture, id);
    }

    private static JsonObject executeSetter(Fixture fixture, String id, String path,
            JsonElement expected, JsonElement requested) {
        fixture.extension.execute(fixture.setRequest(id, path, expected, requested));
        Extension.Pending pending = fixture.extension.pending;
        check(pending != null, "Extension.execute did not enter the deferred two-tick setter readback path");

        long startTick = fixture.extension.pumpTick;
        fixture.extension.pumpTick = startTick + 1;
        check(!pending.check().getAsBoolean(), "One later synthetic tick must not finish the setter readback");
        fixture.extension.pumpTick = startTick + 2;
        Object raw = CommandEvidence.pending(pending.check(), pending.response(), pending.deadline(),
            System.currentTimeMillis(), pending.evidence());
        check(raw != null, "Two later synthetic ticks should produce a bounded setter receipt");

        fixture.extension.pending = null;
        fixture.extension.respond(id, raw, pending.evidence());
        return takeResponse(fixture, id);
    }

    private static void assertSetterReceipt(JsonObject receipt, String path, String apiCall, Object requested) {
        check(receipt.get("success").getAsBoolean() && receipt.get("verified").getAsBoolean(),
            "Two matching synthetic public getter ticks should verify only the proxy target value");
        check(receipt.get("executed").getAsBoolean(), "A returned setter must be distinct from a dry run");
        check("TARGET_STATE_VERIFIED".equals(receipt.get("state").getAsString()),
            "Unexpected two-tick setter receipt state");
        check(receipt.get("getterPasses").getAsInt() == 2,
            "The setter receipt must report exactly two later observed getter ticks");
        check("requested_observed_value_and_bound_project_scope".equals(
                receipt.get("verificationScope").getAsString()),
            "The setter receipt must state its limited target-value verification scope");
        JsonPrimitive expected = requested instanceof Boolean bool
            ? new JsonPrimitive(bool) : new JsonPrimitive(String.valueOf(requested));
        check(expected.equals(receipt.get("actual")),
            "The synthetic public getter did not return the requested value");
        check(!receipt.has("nativeBitwigVerified") && !receipt.has("persistenceVerified")
                && !receipt.has("audioVerified"),
            "The API-25 proxy receipt must not claim native, persistence, or audio verification");

        JsonObject evidence = receipt.getAsJsonObject("nativeCallEvidence");
        check(evidence != null && evidence.get("available").getAsBoolean(),
            "The Extension.execute receipt must retain scoped public API call evidence");
        check("instrumented_public_api_calls_only".equals(evidence.get("coverage").getAsString()),
            "The receipt must identify the limited API-call evidence coverage");
        check(evidence.get("entered").getAsInt() == 1 && evidence.get("returned").getAsInt() == 1,
            "Exactly one public setter entry and return should be reported");
        JsonArray effects = evidence.getAsJsonArray("effects");
        check(effects.size() == 1, "Expected one scoped setter effect");
        JsonObject effect = effects.get(0).getAsJsonObject();
        check(path.equals(effect.get("target").getAsString()), "Setter receipt targeted the wrong send value");
        check(apiCall.equals(effect.get("apiCall").getAsString()), "Setter receipt named the wrong public API setter");
        check(effect.get("returned").getAsBoolean(), "The scoped setter effect must record its return");
    }

    private static void assertControlsRead(JsonObject receipt, String mode, boolean enabled) {
        check(receipt.get("success").getAsBoolean() && receipt.get("verified").getAsBoolean(),
            "The synthetic send controls getter snapshots should agree: " + receipt);
        check(!receipt.get("executed").getAsBoolean(), "The send controls getter must be read-only");
        check(receipt.get("getterPasses").getAsInt() == 2
                && "same_controller_thread".equals(receipt.get("getterPassScope").getAsString()),
            "Send controls receipt must describe two same-thread public getter snapshots");
        check(!receipt.get("destinationIdentityVerified").getAsBoolean(),
            "A Send proxy must not claim destination identity");
        JsonObject data = receipt.getAsJsonObject("data");
        check(SEND_PATH.equals(data.get("sendPath").getAsString()),
            "The send controls readback must retain the bound owner/send path");
        JsonObject values = data.getAsJsonObject("values");
        check(mode.equals(values.get("sendMode").getAsString()), "Synthetic send-mode readback did not match");
        check(enabled == values.get("enabled").getAsBoolean(), "Synthetic enabled readback did not match");
        check(Math.abs(data.get("level").getAsDouble() - 0.42) < 1e-9,
            "Send mode/enable operations must preserve the synthetic send level");
        check(!receipt.has("nativeBitwigVerified") && !receipt.has("persistenceVerified")
                && !receipt.has("audioVerified"),
            "Synthetic send getters must not claim native, persistence, or audio verification");
    }

    public static void main(String[] args) {
        Fixture fixture = new Fixture();
        try {
            JsonObject initial = executeRead(fixture, "configure-send-initial-state");
            assertControlsRead(initial, "AUTO", false);

            JsonObject modeReceipt = executeSetter(fixture, "configure-send-mode",
                MODE_PATH, new JsonPrimitive("AUTO"), new JsonPrimitive("PRE"));
            assertSetterReceipt(modeReceipt, MODE_PATH, "SettableEnumValue.set", "PRE");
            check(fixture.setters.size() == 1, "Expected exactly one send-mode setter call");
            SetterCall modeCall = fixture.setters.getFirst();
            check(MODE_PATH.equals(modeCall.path()) && "SettableEnumValue.set".equals(modeCall.apiCall())
                    && modeCall.parameterTypes().length == 1 && modeCall.parameterTypes()[0] == String.class
                    && modeCall.args().length == 1 && "PRE".equals(modeCall.args()[0]),
                "The send-mode operation must call the public enum setter once with PRE");

            JsonObject enabledReceipt = executeSetter(fixture, "configure-send-enable",
                ENABLED_PATH, new JsonPrimitive(false), new JsonPrimitive(true));
            assertSetterReceipt(enabledReceipt, ENABLED_PATH, "SettableBooleanValue.set", true);
            check(fixture.setters.size() == 2, "Expected one mode setter and one enable setter total");
            SetterCall enabledCall = fixture.setters.get(1);
            check(ENABLED_PATH.equals(enabledCall.path()) && "SettableBooleanValue.set".equals(enabledCall.apiCall())
                    && enabledCall.parameterTypes().length == 1 && enabledCall.parameterTypes()[0] == boolean.class
                    && enabledCall.args().length == 1 && Boolean.TRUE.equals(enabledCall.args()[0]),
                "The enabled operation must call the public boolean setter once with true");

            JsonObject finalState = executeRead(fixture, "configure-send-final-state");
            assertControlsRead(finalState, "PRE", true);
            System.out.println("ConfigureSendApi25ProxyTest: Extension.execute public sendMode/isEnabled setters and two-tick synthetic readbacks only; no native routing, audio, persistence, or destination-identity proof");
        } finally {
            fixture.close();
        }
    }
}
