package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import java.lang.reflect.InvocationHandler;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.net.Socket;
import java.util.Set;
import java.util.concurrent.atomic.AtomicInteger;

/** Offline API-25 regression: one confirmed Note-On reaches the bound MidiOut and returns an honest receipt. */
public final class MidiBindingsPositiveSafetyTest {
    private static final String PROJECT = "Synthetic MIDI Send Project";
    private static final String ROOT_ID = "synthetic-midi-root";
    private static final String OUTPUT_PATH = "midi.outputs.0";
    private static final int NOTE_ON_STATUS = 0x90;
    private static final int NOTE = 60;
    private static final int VELOCITY = 100;

    private static void check(boolean condition, String message) {
        if (!condition) throw new AssertionError(message);
    }

    @SuppressWarnings("unchecked")
    private static <T> T proxy(Class<T> api, InvocationHandler handler) {
        return (T) Proxy.newProxyInstance(
            MidiBindingsPositiveSafetyTest.class.getClassLoader(), new Class<?>[] {api}, handler);
    }

    private static boolean isObjectMethod(String method) {
        return Set.of("toString", "hashCode", "equals").contains(method);
    }

    private static Object objectMethod(Object target, Method method, Object[] args, String label) {
        return switch (method.getName()) {
            case "toString" -> label;
            case "hashCode" -> System.identityHashCode(target);
            case "equals" -> target == (args == null ? null : args[0]);
            default -> throw new AssertionError("Unexpected object method: " + method.getName());
        };
    }

    private static <T> T value(Class<T> api, Object current, String path) {
        return proxy(api, (p, m, a) -> {
            if (isObjectMethod(m.getName())) return objectMethod(p, m, a, "synthetic " + api.getSimpleName());
            if (m.getName().equals("get")) return current;
            throw new AssertionError("Unexpected " + api.getSimpleName() + " call for " + path + ": " + m.getName());
        });
    }

    private static void bind(Graph graph, String path, Object value) {
        graph.nodes.put(path, value);
        graph.revisions.put(path, 1L);
    }

    private static final class Fixture implements AutoCloseable {
        final Extension extension;
        final MidiOut output;
        final AtomicInteger sendCalls = new AtomicInteger();
        final String context;

        Fixture() {
            ControllerHost host = proxy(ControllerHost.class, (p, m, a) -> {
                if (isObjectMethod(m.getName())) return objectMethod(p, m, a, "synthetic ControllerHost");
                throw new AssertionError("Unexpected host call in offline MIDI send test: " + m.getName());
            });
            extension = new Extension(new Definition(), host);
            // Network.emitResponse only requires a non-null queue marker. This socket is never connected.
            extension.network.client = new Socket();

            Graph graph = extension.graph;
            StringValue projectName = value(StringValue.class, PROJECT, "application.projectName");
            StringValue rootChannelId = value(StringValue.class, ROOT_ID, ProjectIdentity.ROOT + ".channelId");
            BooleanValue rootExists = value(BooleanValue.class, true, ProjectIdentity.ROOT + ".exists");
            bind(graph, "application.projectName", projectName);
            bind(graph, ProjectIdentity.ROOT + ".channelId", rootChannelId);
            bind(graph, ProjectIdentity.ROOT + ".exists", rootExists);

            extension.application = proxy(Application.class, (p, m, a) -> {
                if (isObjectMethod(m.getName())) return objectMethod(p, m, a, "synthetic Application");
                if (m.getName().equals("projectName")) return projectName;
                throw new AssertionError("Unexpected Application call in offline MIDI send test: " + m.getName());
            });

            output = proxy(MidiOut.class, (p, m, a) -> {
                if (isObjectMethod(m.getName())) return objectMethod(p, m, a, "synthetic MidiOut");
                if (m.getName().equals("sendMidi")) {
                    check(m.getParameterCount() == 3, "Expected MidiOut.sendMidi(int,int,int)");
                    check(((Integer) a[0]) == NOTE_ON_STATUS, "Unexpected MIDI status: " + a[0]);
                    check(((Integer) a[1]) == NOTE, "Unexpected MIDI note: " + a[1]);
                    check(((Integer) a[2]) == VELOCITY, "Unexpected MIDI velocity: " + a[2]);
                    sendCalls.incrementAndGet();
                    return null;
                }
                throw new AssertionError("Unexpected MidiOut call in offline test: " + m.getName());
            });
            extension.midi.outputs.put(0, output);
            graph.nodes.put(OUTPUT_PATH, output);
            graph.revisions.put(OUTPUT_PATH, 0L);

            MidiBindings.Scope scope = MidiBindings.scope(graph);
            context = MidiBindings.context(graph, extension.extensionInstanceId, OUTPUT_PATH, scope);
        }

        JsonObject request(String id, String requestContext) {
            JsonObject request = new JsonObject();
            request.addProperty("id", id);
            request.addProperty("op", "midi");
            request.addProperty("deadline", System.currentTimeMillis() + 30_000);
            request.addProperty("action", "send");
            request.addProperty("destination", "output");
            request.addProperty("port", 0);
            JsonObject message = new JsonObject();
            message.addProperty("type", "noteOn");
            message.addProperty("channel", 0);
            message.addProperty("note", NOTE);
            message.addProperty("velocity", VELOCITY);
            request.add("message", message);
            request.addProperty("context", requestContext);
            request.addProperty("confirm", true);
            request.addProperty("allowUnverifiedDestination", true);
            request.addProperty("dryRun", false);
            return request;
        }

        JsonObject execute(JsonObject request) {
            extension.execute(request);
            String serialized = extension.network.output.poll();
            check(serialized != null, "Extension.execute did not enqueue a JSON response");
            check(extension.network.output.isEmpty(), "Expected exactly one serialized response");
            JsonObject envelope = JsonParser.parseString(serialized).getAsJsonObject();
            check(envelope.get("id").getAsString().equals(request.get("id").getAsString()),
                "Serialized response ID did not match the request");
            check(envelope.has("result") && envelope.get("result").isJsonObject(),
                "Serialized response is missing its result object");
            return envelope.getAsJsonObject("result");
        }

        @Override public void close() {
            extension.network.close();
        }
    }

    private static void assertPositiveReceipt(JsonObject receipt) {
        check(!receipt.get("success").getAsBoolean(), "API return without delivery readback must not claim success");
        check(!receipt.get("verified").getAsBoolean(), "API return without delivery readback must not claim verification");
        check(receipt.get("executed").getAsBoolean(), "Returned public API call must report executed=true");
        check(!receipt.get("executionUnknown").getAsBoolean(), "Returned public API call must not be marked unknown");
        check(receipt.get("state").getAsString().equals("COMMAND_EXECUTED"), "Unexpected command state");
        check(receipt.get("noAutomaticRetry").getAsBoolean(), "Send receipt must prohibit automatic retry");
        check(receipt.get("enteredApiCalls").getAsInt() == 1, "Expected exactly one entered API call");
        check(receipt.get("returnedApiCalls").getAsInt() == 1, "Expected exactly one returned API call");
        check(receipt.get("verificationScope").getAsString().equals("requested_public_midi_send_entry_and_return_only"),
            "Receipt overstated its verification scope");
        check(!receipt.get("physicalDestinationVerified").getAsBoolean(), "Physical destination must remain unverified");
        check(!receipt.get("musicalDeliveryVerified").getAsBoolean(), "Musical delivery must remain unverified");

        JsonObject error = receipt.getAsJsonObject("error");
        check(error != null && error.get("code").getAsString().equals("VERIFICATION_UNAVAILABLE"),
            "Expected an explicit delivery-verification limitation");
        JsonArray effects = receipt.getAsJsonArray("apiEffects");
        check(effects != null && effects.size() == 1, "Expected exactly one API effect entry");
        JsonObject effect = effects.get(0).getAsJsonObject();
        check(effect.get("target").getAsString().equals(OUTPUT_PATH), "API effect targeted the wrong MIDI output");
        check(effect.get("apiCall").getAsString().equals("MidiOut.sendMidi(int,int,int)"),
            "API effect did not identify MidiOut.sendMidi");
        check(effect.get("returned").getAsBoolean(), "API effect did not record the method return");

        JsonObject nativeEvidence = receipt.getAsJsonObject("nativeCallEvidence");
        check(nativeEvidence != null && nativeEvidence.get("available").getAsBoolean(),
            "Serialized response is missing native API call evidence");
        check(nativeEvidence.get("entered").getAsInt() == 1 && nativeEvidence.get("returned").getAsInt() == 1,
            "Nested native evidence must use the same API call frame as the MIDI receipt");
        JsonArray nestedEffects = nativeEvidence.getAsJsonArray("effects");
        check(nestedEffects != null && nestedEffects.size() == 1,
            "Nested native evidence must preserve the single MIDI API effect");
        JsonObject nestedEffect = nestedEffects.get(0).getAsJsonObject();
        check(nestedEffect.get("target").getAsString().equals(OUTPUT_PATH)
                && nestedEffect.get("apiCall").getAsString().equals("MidiOut.sendMidi(int,int,int)")
                && nestedEffect.get("returned").getAsBoolean(),
            "Nested native evidence must match the top-level API effect receipt");
    }

    public static void main(String[] args) {
        try (Fixture fixture = new Fixture()) {
            JsonObject receipt = fixture.execute(fixture.request("offline-midi-note-on", fixture.context));
            assertPositiveReceipt(receipt);
            check(fixture.sendCalls.get() == 1, "Expected exactly one synthetic MidiOut.sendMidi call");

            JsonObject stale = fixture.execute(fixture.request("offline-midi-stale-context", fixture.context + ":stale"));
            JsonObject error = stale.getAsJsonObject("error");
            check(error != null && error.get("code").getAsString().equals("STALE_TARGET"),
                "Stale output context was not rejected before MIDI dispatch");
            check(Boolean.FALSE.equals(stale.get("executed").getAsBoolean()),
                "Pre-dispatch stale-context rejection must report executed=false");
            check(stale.get("enteredApiCalls").getAsInt() == 0 && stale.get("returnedApiCalls").getAsInt() == 0,
                "Stale-context rejection must show zero send API entries and returns");
            check(fixture.sendCalls.get() == 1, "Stale context caused an additional synthetic MIDI send");
        }
        System.out.println("MidiBindingsPositiveSafetyTest PASS: Extension.execute serialized one API-25 proxy Note-On receipt; stale context sent nothing; hardware delivery unverified");
    }
}
