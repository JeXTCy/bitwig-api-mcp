package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.lang.reflect.*;
import java.net.Socket;
import java.util.*;

/** Offline API-25 proxy coverage for key and velocity translation through Extension.execute. */
public final class NoteInputTranslationApi25ProxyTest {
    private static final String PROJECT = "Offline Note Input Translation API-25 Test";
    private static final String ROOT_ID = "offline-note-input-translation-root";
    private static final String INPUT_PATH = "midi.inputs.0";
    private static final String TARGET = INPUT_PATH + ".noteInput";

    private record SetterCall(String method, Class<?>[] parameterTypes, Object[] args) {}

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
        return (T)Proxy.newProxyInstance(
            NoteInputTranslationApi25ProxyTest.class.getClassLoader(), new Class<?>[] {api}, handler);
    }

    private static <T> T value(Class<T> api, Object current, String label) {
        return proxy(api, (receiver, method, args) -> {
            if (isObjectMethod(method.getName())) return objectMethod(receiver, method, args, label);
            if (method.getName().equals("get")) return current;
            throw new AssertionError("Unexpected " + api.getSimpleName() + " call: " + method.getName());
        });
    }

    private static final class Fixture {
        final Extension extension;
        final Graph graph;
        final List<SetterCall> setterCalls = new ArrayList<>();
        final MidiBindings.Input input;
        final String action;
        final Object[] table;
        final String requestId;

        Fixture(String action) {
            this.action = action;
            requestId = "offline-note-input-translation-" + action;
            table = new Object[128];
            for (int i = 0; i < table.length; i++) table[i] = action.equals("keyTranslation") ? 127 - i : (i + 17) % 128;

            ControllerHost host = proxy(ControllerHost.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName())) return objectMethod(receiver, method, args, "synthetic ControllerHost");
                throw new AssertionError("Unexpected ControllerHost call: " + method.getName());
            });
            extension = new Extension(new Definition(), host);
            graph = extension.graph;

            Application application = proxy(Application.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName())) return objectMethod(receiver, method, args, "synthetic Application");
                if (method.getName().equals("projectName"))
                    return graph.nodes.get("application.projectName");
                throw new AssertionError("Unexpected Application call: " + method.getName());
            });
            extension.application = application;

            StringValue projectName = value(StringValue.class, PROJECT, "synthetic project name");
            StringValue rootChannelId = value(StringValue.class, ROOT_ID, "synthetic project root ID");
            BooleanValue rootExists = value(BooleanValue.class, true, "synthetic project root exists");
            SettableBooleanValue includeInAllInputs = value(
                SettableBooleanValue.class, false, "synthetic includeInAllInputs");

            NoteInput notes = proxy(NoteInput.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName())) return objectMethod(receiver, method, args, "synthetic NoteInput");
                if (method.getName().equals("includeInAllInputs")) return includeInAllInputs;
                if (method.getName().equals(expectedSetter())) {
                    setterCalls.add(new SetterCall(method.getName(), method.getParameterTypes(), args.clone()));
                    return null;
                }
                throw new AssertionError("Unexpected NoteInput call: " + method.getName());
            });
            MidiIn port = proxy(MidiIn.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName())) return objectMethod(receiver, method, args, "synthetic MidiIn");
                throw new AssertionError("Unexpected MidiIn call: " + method.getName());
            });

            input = new MidiBindings.Input(INPUT_PATH, port, notes);
            extension.midi.inputs.put(0, input);
            bind("application.projectName", projectName, 1);
            bind(ProjectIdentity.ROOT + ".channelId", rootChannelId, 1);
            bind(ProjectIdentity.ROOT + ".exists", rootExists, 1);
            bind(INPUT_PATH, port, 1);
            bind(TARGET, notes, 1);
            bind(TARGET + ".includeInAllInputs", includeInAllInputs, 1);
            for (String guard : NoteInputConfiguration.FLAGS)
                bind(guard, value(BooleanValue.class, false, "synthetic " + guard), 1);

            // A non-connected marker permits Extension.respond to enqueue its local JSON result.
            // No listener, socket I/O, MCP server, Bitwig process, or external target is contacted.
            extension.network.client = new Socket();
        }

        private String expectedSetter() {
            return action.equals("keyTranslation") ? "setKeyTranslationTable" : "setVelocityTranslationTable";
        }

        private void bind(String path, Object object, long revision) {
            graph.nodes.put(path, object);
            graph.revisions.put(path, revision);
        }

        JsonObject request() {
            MidiBindings.Scope scope = MidiBindings.scope(graph);
            JsonObject request = new JsonObject();
            request.addProperty("id", requestId);
            request.addProperty("deadline", System.currentTimeMillis() + 30_000L);
            request.addProperty("op", "midi");
            request.addProperty("action", action);
            request.addProperty("port", 0);
            request.addProperty("configurationContext", NoteInputConfiguration.context(
                graph, extension.extensionInstanceId, input, scope));
            request.addProperty("confirm", true);
            request.addProperty("allowUnverifiedProcessing", true);
            JsonArray values = new JsonArray();
            for (Object item : table) values.add((Integer)item);
            request.add("table", values);
            return request;
        }

        void close() {
            try { extension.network.client.close(); }
            catch (Exception error) { throw new AssertionError("Could not close offline socket marker", error); }
        }
    }

    private static JsonObject executeThroughExtension(Fixture fixture) {
        fixture.extension.execute(fixture.request());
        String line = fixture.extension.network.output.poll();
        check(line != null, "Extension.execute must enqueue a response for the MIDI translation request");
        JsonObject envelope = JsonParser.parseString(line).getAsJsonObject();
        check(fixture.requestId.equals(envelope.get("id").getAsString()), "Response ID must match the request");
        return envelope.getAsJsonObject("result");
    }

    private static void assertTranslation(String action) {
        Fixture fixture = new Fixture(action);
        try {
            JsonObject receipt = executeThroughExtension(fixture);
            String setter = action.equals("keyTranslation") ? "setKeyTranslationTable" : "setVelocityTranslationTable";
            String api = action.equals("keyTranslation")
                ? "NoteInput.setKeyTranslationTable(Object[])"
                : "NoteInput.setVelocityTranslationTable(Object[])";

            check(fixture.setterCalls.size() == 1, "Expected exactly one NoteInput translation setter call");
            SetterCall call = fixture.setterCalls.getFirst();
            check(setter.equals(call.method()), "Wrong translation setter: " + call.method());
            check(call.parameterTypes().length == 1 && call.parameterTypes()[0] == Object[].class,
                "API-25 translation setter must receive exactly one Object[] table");
            check(call.args().length == 1 && call.args()[0] instanceof Object[],
                "Translation setter did not receive an Object[] table");
            check(Arrays.equals(fixture.table, (Object[])call.args()[0]),
                "Translation setter arguments must exactly preserve the requested 128-entry table");

            check(Boolean.FALSE.equals(receipt.get("success").getAsBoolean()),
                "Setter return must not claim the native configuration is verified");
            check(Boolean.FALSE.equals(receipt.get("verified").getAsBoolean()),
                "Setter return must not claim verified configuration");
            check(Boolean.TRUE.equals(receipt.get("executed").getAsBoolean()),
                "Receipt must distinguish a returned public setter from a dry run");
            check("COMMAND_EXECUTED".equals(receipt.get("state").getAsString()),
                "Unexpected setter receipt state");
            check(Boolean.FALSE.equals(receipt.get("configurationValuesReadbackAvailable").getAsBoolean()),
                "The public API exposes no configuration-values readback");
            check(Boolean.FALSE.equals(receipt.get("processingEffectVerified").getAsBoolean()),
                "A returned setter cannot prove the MIDI processing effect");
            check(Boolean.FALSE.equals(receipt.get("inputIdleVerified").getAsBoolean()),
                "The fixture does not establish native input-idle state");
            check(Boolean.TRUE.equals(receipt.get("noAutomaticRetry").getAsBoolean()),
                "The receipt must prohibit automatic retry after setter dispatch");
            check("configuration_api_entry_and_return_only".equals(receipt.get("verificationScope").getAsString()),
                "The receipt must bound verification to API entry and return");

            JsonArray requested = receipt.getAsJsonArray("requested");
            check(requested.size() == 128, "Receipt must preserve the 128 requested values");
            for (int i = 0; i < requested.size(); i++)
                check(requested.get(i).getAsInt() == (Integer)fixture.table[i], "Wrong receipt table value at " + i);

            JsonArray effects = receipt.getAsJsonArray("apiEffects");
            check(effects.size() == 1, "Expected exactly one reported translation setter effect");
            JsonObject effect = effects.get(0).getAsJsonObject();
            check((TARGET).equals(effect.get("target").getAsString()), "Setter effect targeted the wrong NoteInput");
            check(api.equals(effect.get("apiCall").getAsString()), "Setter effect reported the wrong API method");
            check(effect.get("returned").getAsBoolean(), "Setter effect must record its API return");
            check(receipt.get("enteredApiCalls").getAsInt() == 1
                    && receipt.get("returnedApiCalls").getAsInt() == 1,
                "Receipt must show one entered and returned translation setter");
        } finally {
            fixture.close();
        }
    }

    public static void main(String[] args) {
        assertTranslation("keyTranslation");
        assertTranslation("velocityTranslation");
        System.out.println("NoteInputTranslationApi25ProxyTest: offline Extension.execute -> MidiBindings -> NoteInputConfiguration proxy coverage; native configuration readback and MIDI processing effect remain unavailable");
    }
}
