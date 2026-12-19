package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.google.gson.JsonObject;
import java.lang.reflect.InvocationHandler;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.util.*;

/** Offline API-25 proxy regression for exact note-input setter calls and failure receipts. */
public final class NoteInputConfigurationPositiveSafetyTest {
    private static final String PROJECT = "Offline Note Input Configuration Test";
    private static final String ROOT_ID = "offline-note-input-root";
    private static final String INSTANCE = "00000000-0000-4000-8000-000000000307";
    private static final String INPUT_PATH = "midi.inputs.0";
    private static final String TARGET = INPUT_PATH + ".noteInput";

    private record SetterCall(String method, Object[] args) {}

    private static void check(boolean condition, String message) {
        if (!condition) throw new AssertionError(message);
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

    @SuppressWarnings("unchecked")
    private static <T> T proxy(Class<T> api, InvocationHandler handler) {
        return (T) Proxy.newProxyInstance(
            NoteInputConfigurationPositiveSafetyTest.class.getClassLoader(), new Class<?>[] {api}, handler);
    }

    private static <T> T value(Class<T> api, Object current, String label) {
        return proxy(api, (p, m, a) -> {
            if (isObjectMethod(m.getName())) return objectMethod(p, m, a, label);
            if (m.getName().equals("get")) return current;
            throw new AssertionError("Unexpected " + api.getSimpleName() + " call: " + m.getName());
        });
    }

    private static final class Fixture {
        final Graph graph = new Graph();
        final MidiBindings bindings = new MidiBindings();
        final List<SetterCall> setterCalls = new ArrayList<>();
        final MidiBindings.Input input;
        final String context;

        Fixture(String failingSetter) {
            SettableBooleanValue includeInAllInputs =
                value(SettableBooleanValue.class, false, "synthetic includeInAllInputs");
            NoteInput notes = proxy(NoteInput.class, (p, m, a) -> {
                if (isObjectMethod(m.getName())) return objectMethod(p, m, a, "synthetic NoteInput");
                if (m.getName().equals("includeInAllInputs")) return includeInAllInputs;
                if (Set.of("setUseExpressiveMidi", "assignPolyphonicAftertouchToExpression").contains(m.getName())) {
                    setterCalls.add(new SetterCall(m.getName(), a.clone()));
                    if (m.getName().equals(failingSetter)) {
                        throw new IllegalStateException("synthetic public setter failure");
                    }
                    return null;
                }
                throw new AssertionError("Unexpected NoteInput call: " + m.getName());
            });
            MidiIn port = proxy(MidiIn.class, (p, m, a) -> {
                if (isObjectMethod(m.getName())) return objectMethod(p, m, a, "synthetic MidiIn");
                throw new AssertionError("Unexpected MidiIn call: " + m.getName());
            });

            input = new MidiBindings.Input(INPUT_PATH, port, notes);
            bindings.inputs.put(0, input);
            bind("application.projectName", value(StringValue.class, PROJECT, "synthetic project name"), 1);
            bind(ProjectIdentity.ROOT + ".channelId", value(StringValue.class, ROOT_ID, "synthetic project root"), 1);
            bind(ProjectIdentity.ROOT + ".exists", value(BooleanValue.class, true, "synthetic root exists"), 1);
            bind(INPUT_PATH, port, 1);
            bind(TARGET, notes, 1);
            bind(TARGET + ".includeInAllInputs", includeInAllInputs, 1);
            for (String guard : NoteInputConfiguration.FLAGS) {
                bind(guard, value(BooleanValue.class, false, "synthetic " + guard), 1);
            }

            MidiBindings.Scope scope = MidiBindings.scope(graph);
            context = NoteInputConfiguration.context(graph, INSTANCE, input, scope);
        }

        private void bind(String path, Object object, long revision) {
            graph.nodes.put(path, object);
            graph.revisions.put(path, revision);
        }

        JsonObject request(String action) {
            JsonObject request = new JsonObject();
            request.addProperty("op", "midi");
            request.addProperty("action", action);
            request.addProperty("port", 0);
            request.addProperty("configurationContext", context);
            request.addProperty("confirm", true);
            request.addProperty("allowUnverifiedProcessing", true);
            request.addProperty("dryRun", false);
            return request;
        }
    }

    private static Map<String,Object> execute(Fixture fixture, JsonObject request) {
        return NoteInputConfiguration.handle(fixture.bindings, fixture.graph, request, INSTANCE);
    }

    private static Map<?,?> onlyEffect(Map<String,Object> receipt) {
        Object raw = receipt.get("apiEffects");
        check(raw instanceof List<?> effects && effects.size() == 1, "Expected exactly one setter effect: " + receipt);
        return (Map<?,?>)((List<?>)raw).getFirst();
    }

    private static SetterCall onlySetter(Fixture fixture, String method) {
        check(fixture.setterCalls.size() == 1, "Expected exactly one NoteInput setter: " + fixture.setterCalls.size());
        SetterCall call = fixture.setterCalls.getFirst();
        check(call.method().equals(method), "Wrong NoteInput setter: " + call.method());
        return call;
    }

    private static void assertReturnedReceipt(Map<String,Object> receipt, String apiCall) {
        check(Boolean.FALSE.equals(receipt.get("success")), "Setter return must not claim configuration success");
        check(Boolean.FALSE.equals(receipt.get("verified")), "Setter return must not claim verified configuration");
        check(Boolean.TRUE.equals(receipt.get("executed")), "Returned setter must be reported executed");
        check(Boolean.FALSE.equals(receipt.get("executionUnknown")), "Returned setter must not be UNKNOWN");
        check("COMMAND_EXECUTED".equals(receipt.get("state")), "Unexpected setter receipt state: " + receipt);
        check(Boolean.TRUE.equals(receipt.get("noAutomaticRetry")), "Setter receipt must prohibit automatic retry");
        check(Boolean.FALSE.equals(receipt.get("configurationValuesReadbackAvailable")),
            "No public configuration-values getter is available");
        check(Boolean.FALSE.equals(receipt.get("processingEffectVerified")),
            "Setter return cannot verify MIDI processing effect");
        check("configuration_api_entry_and_return_only".equals(receipt.get("verificationScope")),
            "Receipt overstated the API verification scope");
        Map<?,?> effect = onlyEffect(receipt);
        check(TARGET.equals(effect.get("target")), "Setter effect targeted the wrong NoteInput");
        check(apiCall.equals(effect.get("apiCall")), "Setter effect reported the wrong API method: " + effect);
        check(Boolean.TRUE.equals(effect.get("returned")), "Setter effect did not record its return");
        check(Objects.equals(receipt.get("enteredApiCalls"), 1)
                && Objects.equals(receipt.get("returnedApiCalls"), 1),
            "Receipt must show one entered and returned setter: " + receipt);
    }

    private static void mpeSetterArguments() {
        Fixture fixture = new Fixture(null);
        JsonObject request = fixture.request("expressiveMidi");
        request.addProperty("enabled", true);
        request.addProperty("baseChannel", 15);
        request.addProperty("pitchBendRange", 48);

        Map<String,Object> receipt = execute(fixture, request);
        assertReturnedReceipt(receipt, "NoteInput.setUseExpressiveMidi(boolean,int,int)");
        SetterCall call = onlySetter(fixture, "setUseExpressiveMidi");
        check(call.args().length == 3
                && Boolean.TRUE.equals(call.args()[0])
                && Objects.equals(call.args()[1], 15)
                && Objects.equals(call.args()[2], 48),
            "MPE setter arguments did not match enabled=true, baseChannel=15, pitchBendRange=48");
        check(Map.of("enabled", true, "baseChannel", 15, "pitchBendRange", 48)
                .equals(receipt.get("requested")),
            "MPE receipt did not preserve the exact requested values");
    }

    private static void aftertouchSetterArguments() {
        Fixture fixture = new Fixture(null);
        JsonObject request = fixture.request("aftertouchExpression");
        request.addProperty("channel", 15);
        request.addProperty("expression", "TIMBRE_UP");
        request.addProperty("pitchRange", 12);

        Map<String,Object> receipt = execute(fixture, request);
        assertReturnedReceipt(receipt, "NoteInput.assignPolyphonicAftertouchToExpression(int,NoteExpression,int)");
        SetterCall call = onlySetter(fixture, "assignPolyphonicAftertouchToExpression");
        check(call.args().length == 3
                && Objects.equals(call.args()[0], 15)
                && call.args()[1] instanceof Enum<?> expression && expression.name().equals("TIMBRE_UP")
                && Objects.equals(call.args()[2], 12),
            "Aftertouch setter arguments did not match channel=15, expression=TIMBRE_UP, pitchRange=12");
        check(Map.of("channel", 15, "expression", "TIMBRE_UP", "pitchRange", 12)
                .equals(receipt.get("requested")),
            "Aftertouch receipt did not preserve the exact requested values");
    }

    private static void setterExceptionReceipt() {
        Fixture fixture = new Fixture("setUseExpressiveMidi");
        JsonObject request = fixture.request("expressiveMidi");
        request.addProperty("enabled", true);
        request.addProperty("baseChannel", 0);
        request.addProperty("pitchBendRange", 24);

        Map<String,Object> receipt = execute(fixture, request);
        check(Boolean.FALSE.equals(receipt.get("success")), "Setter exception must not report success");
        check(Boolean.FALSE.equals(receipt.get("verified")), "Setter exception must not report verification");
        check(receipt.get("executed") == null && Boolean.TRUE.equals(receipt.get("executionUnknown")),
            "Entered setter with no return must remain execution-unknown: " + receipt);
        check("EXECUTION_UNKNOWN".equals(receipt.get("state")), "Setter exception must produce UNKNOWN state");
        check(Boolean.TRUE.equals(receipt.get("noAutomaticRetry")), "Unknown setter outcome must prohibit retry");
        check(Boolean.FALSE.equals(receipt.get("configurationValuesReadbackAvailable")),
            "Setter exception cannot claim configuration readback");
        check(Boolean.FALSE.equals(receipt.get("processingEffectVerified")),
            "Setter exception cannot claim processing effect");
        check(Objects.equals(receipt.get("enteredApiCalls"), 1)
                && Objects.equals(receipt.get("returnedApiCalls"), 0),
            "Exception receipt must preserve one entry and no return");
        Map<?,?> error = (Map<?,?>)receipt.get("error");
        check("EXECUTION_UNKNOWN".equals(error.get("code"))
                && "READBACK_FAILED".equals(error.get("causeCode"))
                && "IllegalStateException".equals(error.get("causeType")),
            "Setter exception receipt lost its unknown outcome or cause: " + error);
        Map<?,?> effect = onlyEffect(receipt);
        check(TARGET.equals(effect.get("target"))
                && "NoteInput.setUseExpressiveMidi(boolean,int,int)".equals(effect.get("apiCall"))
                && Boolean.FALSE.equals(effect.get("returned")),
            "Exception effect must identify the entered but non-returned MPE setter: " + effect);
        onlySetter(fixture, "setUseExpressiveMidi");
        check(fixture.input.configurationUncertain,
            "Setter exception must latch configuration uncertainty for later commands");
    }

    public static void main(String[] args) {
        mpeSetterArguments();
        aftertouchSetterArguments();
        setterExceptionReceipt();
        System.out.println("NoteInputConfigurationPositiveSafetyTest PASS: exact MPE and aftertouch setter calls plus honest setter-exception receipt; offline proxies only");
    }
}
