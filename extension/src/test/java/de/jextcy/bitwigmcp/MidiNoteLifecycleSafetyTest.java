package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.google.gson.JsonObject;
import java.lang.reflect.InvocationHandler;
import java.lang.reflect.Proxy;
import java.util.*;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;

/** Offline API-25 regression: unsafe All Inputs routing blocks timed-note writes. */
public final class MidiNoteLifecycleSafetyTest {
    private static final String INSTANCE = "11111111-1111-4111-8111-111111111111";
    private static final String INPUT_PATH = "midi.inputs.0";

    private static void check(boolean condition, String message) {
        if (!condition) throw new AssertionError(message);
    }

    @SuppressWarnings("unchecked")
    private static <T> T proxy(Class<T> api, InvocationHandler handler) {
        return (T) Proxy.newProxyInstance(MidiNoteLifecycleSafetyTest.class.getClassLoader(), new Class<?>[]{api}, handler);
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

    private static void bindObservedValue(Graph graph, String path, Value value) {
        graph.nodes.put(path, value);
        graph.revisions.put(path, 1L);
    }

    public static void main(String[] args) {
        Graph graph = new Graph();
        bindObservedValue(graph, "application.projectName", value(StringValue.class, "Synthetic Project"));
        bindObservedValue(graph, ProjectIdentity.ROOT + ".channelId", value(StringValue.class, "synthetic-root"));
        bindObservedValue(graph, ProjectIdentity.ROOT + ".exists", value(BooleanValue.class, true));

        for (String path : NoteInputConfiguration.FLAGS) {
            bindObservedValue(graph, path, value(BooleanValue.class, false));
        }

        SettableBooleanValue includeInAllInputs = value(SettableBooleanValue.class, true);
        AtomicInteger scheduleCalls = new AtomicInteger();
        AtomicInteger sendRawMidiCalls = new AtomicInteger();
        check(Boolean.TRUE.equals(includeInAllInputs.get()), "Fixture must model enabled All Inputs routing");

        NoteInput noteInput = proxy(NoteInput.class, (p, m, a) -> {
            Object objectMethod = objectMethod(p, m.getName(), a, "synthetic NoteInput");
            if (objectMethod != null || Set.of("toString", "hashCode", "equals").contains(m.getName())) return objectMethod;
            if (m.getName().equals("includeInAllInputs")) return includeInAllInputs;
            if (m.getName().equals("sendRawMidiEvent")) {
                sendRawMidiCalls.incrementAndGet();
                throw new AssertionError("NoteInput.sendRawMidiEvent must not run for unsafe routing");
            }
            throw new AssertionError("Unexpected NoteInput call: " + m.getName());
        });

        MidiIn midiIn = proxy(MidiIn.class, (p, m, a) -> {
            Object objectMethod = objectMethod(p, m.getName(), a, "synthetic MidiIn");
            if (objectMethod != null || Set.of("toString", "hashCode", "equals").contains(m.getName())) return objectMethod;
            throw new AssertionError("Unexpected MidiIn call: " + m.getName());
        });

        ControllerHost host = proxy(ControllerHost.class, (p, m, a) -> {
            Object objectMethod = objectMethod(p, m.getName(), a, "synthetic ControllerHost");
            if (objectMethod != null || Set.of("toString", "hashCode", "equals").contains(m.getName())) return objectMethod;
            if (m.getName().equals("scheduleTask")) {
                scheduleCalls.incrementAndGet();
                throw new AssertionError("ControllerHost.scheduleTask must not run for unsafe routing");
            }
            throw new AssertionError("Unexpected ControllerHost call: " + m.getName());
        });

        MidiBindings bindings = new MidiBindings();
        MidiBindings.Input input = new MidiBindings.Input(INPUT_PATH, midiIn, noteInput);
        bindings.inputs.put(0, input);
        graph.nodes.put(INPUT_PATH, midiIn);
        graph.nodes.put(INPUT_PATH + ".noteInput", noteInput);
        bindObservedValue(graph, INPUT_PATH + ".noteInput.includeInAllInputs", includeInAllInputs);

        MidiBindings.Scope projectScope = MidiBindings.scope(graph);
        String context = input.lifecycle.context(graph, INSTANCE, projectScope);
        JsonObject request = new JsonObject();
        request.addProperty("op", "midi");
        request.addProperty("action", "playTimed");
        request.addProperty("port", 0);
        request.addProperty("context", context);
        request.addProperty("confirm", true);
        request.addProperty("allowUnverifiedDestination", true);
        request.addProperty("pitch", 60);
        request.addProperty("velocity", 100);
        request.addProperty("durationMs", 250);
        request.addProperty("acknowledgeDeferredRelease", true);

        Map<String, Object> result = MidiNoteLifecycle.handle(bindings, graph, request, INSTANCE, host);
        Map<?, ?> error = (Map<?, ?>) result.get("error");
        check(error != null && "MIDI_INPUT_ROUTING_UNSAFE".equals(error.get("code")),
            "Unsafe All Inputs routing was not rejected: " + result);
        check(Boolean.FALSE.equals(result.get("executed")), "Rejection incorrectly reports an executed MIDI write");
        check(Boolean.FALSE.equals(result.get("executionUnknown")), "Preflight rejection incorrectly reports unknown execution");
        check(((Number) result.get("enteredApiCalls")).intValue() == 0, "Mutation receipt recorded an API entry");
        check(((Number) result.get("returnedApiCalls")).intValue() == 0, "Mutation receipt recorded an API return");
        check(((List<?>) result.get("apiEffects")).isEmpty(), "Mutation receipt contains API effects");
        check(scheduleCalls.get() == 0, "ControllerHost.scheduleTask was called before the routing guard");
        check(sendRawMidiCalls.get() == 0, "NoteInput.sendRawMidiEvent was called before the routing guard");
        check(input.lifecycle.leases.isEmpty(), "Rejected timed note left a deferred-release lease");
        successfulTimedNoteCallsAndDeferredRelease();
        panicCancelsDeferredReleaseAndKeepsMessageOrder();
        panicStopsAfterAChangedTransportGuard();
        System.out.println("MidiNoteLifecycleSafetyTest PASS: unsafe routing, timed note lifecycle, panic order, and per-message guard stop");
    }

    private static final class Fixture {
        final Graph graph;
        final MidiBindings bindings;
        final MidiBindings.Input input;
        final List<Runnable> scheduledTasks;
        final List<Long> scheduledDelays;
        final List<int[]> sentMessages;
        final AtomicBoolean transportPlaying;

        Fixture(Graph graph, MidiBindings bindings, MidiBindings.Input input,
                List<Runnable> scheduledTasks, List<Long> scheduledDelays,
                List<int[]> sentMessages, AtomicBoolean transportPlaying) {
            this.graph = graph;
            this.bindings = bindings;
            this.input = input;
            this.scheduledTasks = scheduledTasks;
            this.scheduledDelays = scheduledDelays;
            this.sentMessages = sentMessages;
            this.transportPlaying = transportPlaying;
        }
    }

    private static Fixture fixture(boolean startTransportAfterFirstMessage) {
        Graph graph = new Graph();
        bindObservedValue(graph, "application.projectName", value(StringValue.class, "Synthetic Project"));
        bindObservedValue(graph, ProjectIdentity.ROOT + ".channelId", value(StringValue.class, "synthetic-root"));
        bindObservedValue(graph, ProjectIdentity.ROOT + ".exists", value(BooleanValue.class, true));

        AtomicBoolean transportPlaying = new AtomicBoolean(false);
        for (String path : NoteInputConfiguration.FLAGS) {
            BooleanValue flag = path.equals("transport.isPlaying")
                ? proxy(BooleanValue.class, (p, m, a) -> {
                    Object objectMethod = objectMethod(p, m.getName(), a, "synthetic " + path);
                    if (objectMethod != null || Set.of("toString", "hashCode", "equals").contains(m.getName())) return objectMethod;
                    return switch (m.getName()) {
                        case "markInterested", "addValueObserver" -> null;
                        case "get" -> transportPlaying.get();
                        default -> throw new AssertionError("Unexpected " + path + " call: " + m.getName());
                    };
                })
                : value(BooleanValue.class, false);
            bindObservedValue(graph, path, flag);
        }

        SettableBooleanValue includeInAllInputs = value(SettableBooleanValue.class, false);
        List<Runnable> scheduledTasks = new ArrayList<>();
        List<Long> scheduledDelays = new ArrayList<>();
        List<int[]> sentMessages = new ArrayList<>();
        NoteInput noteInput = proxy(NoteInput.class, (p, m, a) -> {
            Object objectMethod = objectMethod(p, m.getName(), a, "synthetic NoteInput");
            if (objectMethod != null || Set.of("toString", "hashCode", "equals").contains(m.getName())) return objectMethod;
            if (m.getName().equals("includeInAllInputs")) return includeInAllInputs;
            if (m.getName().equals("sendRawMidiEvent")) {
                sentMessages.add(new int[]{(Integer) a[0], (Integer) a[1], (Integer) a[2]});
                if (startTransportAfterFirstMessage && sentMessages.size() == 1) transportPlaying.set(true);
                return null;
            }
            throw new AssertionError("Unexpected NoteInput call: " + m.getName());
        });
        MidiIn midiIn = proxy(MidiIn.class, (p, m, a) -> {
            Object objectMethod = objectMethod(p, m.getName(), a, "synthetic MidiIn");
            if (objectMethod != null || Set.of("toString", "hashCode", "equals").contains(m.getName())) return objectMethod;
            throw new AssertionError("Unexpected MidiIn call: " + m.getName());
        });
        MidiBindings bindings = new MidiBindings();
        MidiBindings.Input input = new MidiBindings.Input(INPUT_PATH, midiIn, noteInput);
        bindings.inputs.put(0, input);
        graph.nodes.put(INPUT_PATH, midiIn);
        graph.nodes.put(INPUT_PATH + ".noteInput", noteInput);
        bindObservedValue(graph, INPUT_PATH + ".noteInput.includeInAllInputs", includeInAllInputs);
        return new Fixture(graph, bindings, input, scheduledTasks, scheduledDelays, sentMessages, transportPlaying);
    }

    private static JsonObject lifecycleRequest(Fixture fixture, String action) {
        JsonObject request = new JsonObject();
        request.addProperty("op", "midi");
        request.addProperty("action", action);
        request.addProperty("port", 0);
        request.addProperty("context", fixture.input.lifecycle.context(
            fixture.graph, INSTANCE, MidiBindings.scope(fixture.graph)));
        request.addProperty("confirm", true);
        request.addProperty("allowUnverifiedDestination", true);
        if (action.equals("playTimed")) {
            request.addProperty("pitch", 60);
            request.addProperty("velocity", 100);
            request.addProperty("durationMs", 250);
            request.addProperty("acknowledgeDeferredRelease", true);
        } else {
            request.addProperty("acknowledgeAllSoundOff", true);
        }
        return request;
    }

    private static void message(List<int[]> messages, int index, int status, int data1, int data2, String label) {
        check(index < messages.size(), label + " is missing");
        int[] actual = messages.get(index);
        check(actual[0] == status && actual[1] == data1 && actual[2] == data2,
            label + " differs: " + Arrays.toString(actual));
    }

    private static void successfulTimedNoteCallsAndDeferredRelease() {
        Fixture fixture = fixture(false);
        JsonObject request = lifecycleRequest(fixture, "playTimed");
        Map<String, Object> result = fixture.bindings.handle(fixture.graph, request, INSTANCE, syntheticHost(fixture));
        check(Boolean.FALSE.equals(result.get("success")) && Boolean.FALSE.equals(result.get("verified")),
            "Public API returns must not be described as musical delivery or release verification");
        check(Boolean.TRUE.equals(result.get("executed")) && "COMMAND_EXECUTED".equals(result.get("state")),
            "The synthetic public API calls should be reported as returned calls");
        check(Boolean.TRUE.equals(result.get("deferredReleasePending")), "Timed note should retain an active deferred-release lease");
        check(fixture.scheduledTasks.size() == 1 && fixture.scheduledDelays.equals(List.of(250L)),
            "Exactly one synthetic NoteOff callback should be registered with the requested delay");
        check(fixture.sentMessages.size() == 1, "NoteOff must not run before the scheduled callback is invoked by the fixture");
        message(fixture.sentMessages, 0, 144, 60, 100, "NoteOn API call");
        MidiNoteLifecycle.Lease lease = fixture.input.lifecycle.leases.values().iterator().next();
        check("ACTIVE".equals(lease.phase), "Deferred-release lease should become active after NoteOn returns");

        fixture.scheduledTasks.get(0).run();

        check(fixture.sentMessages.size() == 2, "The synthetic callback should make exactly one later NoteOff API call");
        message(fixture.sentMessages, 1, 128, 60, 0, "deferred NoteOff API call");
        check("NOTE_OFF_API_RETURNED".equals(lease.phase) && lease.callbackObserved,
            "The lease should record that its callback and NoteOff API call returned");
        check(lease.releaseReceipt != null && Boolean.FALSE.equals(lease.releaseReceipt.get("musicalReleaseVerified")),
            "The release receipt must keep musical release explicitly unverified");
        check(((Number) fixture.input.injected.snapshot().get("heldNoteEvents")).longValue() == 0L,
            "The in-memory activity model should see its own NoteOn and NoteOff pair");
    }

    private static void panicCancelsDeferredReleaseAndKeepsMessageOrder() {
        Fixture fixture = fixture(false);
        Map<String, Object> started = fixture.bindings.handle(fixture.graph,
            lifecycleRequest(fixture, "playTimed"), INSTANCE, syntheticHost(fixture));
        check(Boolean.TRUE.equals(started.get("deferredReleasePending")), "Panic scenario requires one pending synthetic note lease");
        JsonObject panic = lifecycleRequest(fixture, "panic");
        Map<String, Object> result = fixture.bindings.handle(fixture.graph, panic, INSTANCE, syntheticHost(fixture));
        check(Boolean.FALSE.equals(result.get("success")) && Boolean.FALSE.equals(result.get("verified")),
            "Panic API return does not prove acoustic silence");
        check(Boolean.TRUE.equals(result.get("executed")) && Boolean.FALSE.equals(result.get("executionUnknown")),
            "Synthetic panic API calls should be known to have returned");
        check(((Number) result.get("sentMessages")).intValue() == 6, "Panic should plan three pedal resets, one owned NoteOff and two channel resets");
        message(fixture.sentMessages, 0, 144, 60, 100, "initial NoteOn API call");
        message(fixture.sentMessages, 1, 176, 64, 0, "sustain pedal reset");
        message(fixture.sentMessages, 2, 176, 66, 0, "sostenuto pedal reset");
        message(fixture.sentMessages, 3, 176, 69, 0, "hold pedal reset");
        message(fixture.sentMessages, 4, 128, 60, 0, "owned NoteOff in panic plan");
        message(fixture.sentMessages, 5, 176, 123, 0, "All Notes Off channel reset");
        message(fixture.sentMessages, 6, 176, 120, 0, "All Sound Off channel reset");
        MidiNoteLifecycle.Lease lease = fixture.input.lifecycle.leases.values().iterator().next();
        check("CANCELLED_AFTER_PANIC_SEND_RETURN".equals(lease.phase), "Successful API panic returns should cancel the deferred lease");

        fixture.scheduledTasks.get(0).run();

        check(fixture.sentMessages.size() == 7, "A stale scheduled callback must not send a duplicate NoteOff after panic");
        check("CANCELLED_AFTER_PANIC_SEND_RETURN".equals(lease.phase), "The stale callback must not change the panic-cancelled lease");
    }

    private static void panicStopsAfterAChangedTransportGuard() {
        Fixture fixture = fixture(true);
        Map<String, Object> result = fixture.bindings.handle(fixture.graph,
            lifecycleRequest(fixture, "panic"), INSTANCE, syntheticHost(fixture));
        Map<?, ?> error = (Map<?, ?>) result.get("error");
        check(error != null && "TRANSPORT_WRITE_ACTIVE".equals(error.get("code")),
            "A transport guard change after the first panic message must terminate the sequence: " + result);
        check(Boolean.TRUE.equals(result.get("executed")) && Boolean.FALSE.equals(result.get("executionUnknown")),
            "One returned synthetic MIDI message is known partial execution, not an unknown dispatch");
        check(((Number) result.get("enteredApiCalls")).intValue() == 1 && ((Number) result.get("returnedApiCalls")).intValue() == 1,
            "The receipt should retain only the single returned public MIDI call");
        check(Boolean.TRUE.equals(result.get("noAutomaticRetry")), "A partial panic plan must not be retried automatically");
        check(fixture.sentMessages.size() == 1, "A changed transport guard must stop before a second MIDI message");
        message(fixture.sentMessages, 0, 176, 64, 0, "first panic message before guard change");
    }

    private static ControllerHost syntheticHost(Fixture fixture) {
        return proxy(ControllerHost.class, (p, m, a) -> {
            Object objectMethod = objectMethod(p, m.getName(), a, "synthetic ControllerHost");
            if (objectMethod != null || Set.of("toString", "hashCode", "equals").contains(m.getName())) return objectMethod;
            if (m.getName().equals("scheduleTask")) {
                fixture.scheduledTasks.add((Runnable) a[0]);
                fixture.scheduledDelays.add(((Number) a[1]).longValue());
                return null;
            }
            throw new AssertionError("Unexpected ControllerHost call: " + m.getName());
        });
    }
}
