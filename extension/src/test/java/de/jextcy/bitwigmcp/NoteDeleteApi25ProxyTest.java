package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.lang.reflect.*;
import java.util.*;

/** Offline API-25 proxy regression for Extension.execute -> deleteNotes. */
public final class NoteDeleteApi25ProxyTest {
    private static final String PROJECT = "Offline Note Delete Proxy Project";
    private static final int CHANNEL = 0;
    private static final int STEP = 3;
    private static final int PITCH = 64;
    private static final double TARGET_VELOCITY = 0.75;
    private static final double TARGET_DURATION = 0.5;
    private static final int SURVIVOR_STEP = 7;
    private static final double SURVIVOR_VELOCITY = 72.0 / 127.0;
    private static final double SURVIVOR_DURATION = 0.25;

    private record Cell(int channel, int step, int pitch) {}
    private record Note(int channel, int step, int pitch, double velocity, double duration) {}

    private static void check(boolean condition, String message) {
        if (!condition) throw new AssertionError(message);
    }

    @SuppressWarnings("unchecked")
    private static <T> T proxy(Class<T> api, InvocationHandler handler) {
        return (T) Proxy.newProxyInstance(NoteDeleteApi25ProxyTest.class.getClassLoader(),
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

    private static Object stepState(String name) {
        try {
            return Arrays.stream(Class.forName("com.bitwig.extension.controller.api.NoteStep$State")
                    .getEnumConstants())
                .filter(state -> state.toString().equals(name)).findFirst().orElseThrow();
        } catch (ClassNotFoundException error) {
            throw new AssertionError("API-25 NoteStep.State enum is unavailable", error);
        }
    }

    private static final class Fixture {
        final Extension extension;
        final Map<Cell, Note> notes = new HashMap<>();
        final Map<Cell, Integer> getterCalls = new HashMap<>();
        final List<String> preClearTargetStates = new ArrayList<>();
        final Track track;
        final ClipLauncherSlot slot;
        final Clip clip;
        int clearStepCalls;

        Fixture() {
            ControllerHost host = proxy(ControllerHost.class, (p, m, a) -> {
                if (Set.of("toString", "hashCode", "equals").contains(m.getName()))
                    return objectMethod(p, m, a, "synthetic ControllerHost");
                throw new AssertionError("Unexpected host call in offline deleteNotes test: " + m.getName());
            });
            extension = new Extension(new Definition(), host);
            StringValue projectName = value(StringValue.class, PROJECT, "synthetic project name");
            extension.application = proxy(Application.class, (p, m, a) -> {
                if (Set.of("toString", "hashCode", "equals").contains(m.getName()))
                    return objectMethod(p, m, a, "synthetic Application");
                if (m.getName().equals("projectName")) return projectName;
                throw new AssertionError("Unexpected Application call: " + m.getName());
            });
            extension.graph.nodes.put("application.projectName", projectName);
            extension.graph.revisions.put("application.projectName", 1L);

            notes.put(new Cell(CHANNEL, STEP, PITCH),
                new Note(CHANNEL, STEP, PITCH, TARGET_VELOCITY, TARGET_DURATION));
            notes.put(new Cell(CHANNEL, SURVIVOR_STEP, PITCH),
                new Note(CHANNEL, SURVIVOR_STEP, PITCH, SURVIVOR_VELOCITY, SURVIVOR_DURATION));
            StringValue trackId = value(StringValue.class, "synthetic-track", "synthetic track id");
            BooleanValue slotExists = value(BooleanValue.class, true, "synthetic slot exists");
            IntegerValue sceneIndex = value(IntegerValue.class, 2, "synthetic scene index");
            StringValue slotName = value(StringValue.class, "Synthetic Pattern", "synthetic slot name");
            track = proxy(Track.class, (p, m, a) -> {
                if (Set.of("toString", "hashCode", "equals").contains(m.getName()))
                    return objectMethod(p, m, a, "synthetic Track");
                if (m.getName().equals("channelId")) return trackId;
                throw new AssertionError("Unexpected Track call: " + m.getName());
            });
            slot = proxy(ClipLauncherSlot.class, (p, m, a) -> {
                if (Set.of("toString", "hashCode", "equals").contains(m.getName()))
                    return objectMethod(p, m, a, "synthetic ClipLauncherSlot");
                return switch (m.getName()) {
                    case "exists" -> slotExists;
                    case "sceneIndex" -> sceneIndex;
                    case "name" -> slotName;
                    default -> throw new AssertionError("Unexpected ClipLauncherSlot call: " + m.getName());
                };
            });
            clip = proxy(Clip.class, (p, m, a) -> {
                if (Set.of("toString", "hashCode", "equals").contains(m.getName()))
                    return objectMethod(p, m, a, "synthetic Clip");
                return switch (m.getName()) {
                    case "exists" -> value(BooleanValue.class, true, "synthetic clip exists");
                    case "getTrack" -> track;
                    case "clipLauncherSlot" -> slot;
                    case "getStep" -> getStep(a);
                    case "clearStep" -> clearStep(m, a);
                    case "setStep" -> throw new AssertionError("deleteNotes must not create or rewrite a note");
                    default -> throw new AssertionError("Unexpected Clip call: " + m.getName());
                };
            });
            extension.launcherSelection = clip;
            extension.graph.nodes.put("launcherSelection", clip);
            extension.graph.revisions.put("launcherSelection", 1L);
        }

        private NoteStep getStep(Object[] args) {
            check(args != null && args.length == 3, "Clip.getStep must receive channel, step, pitch");
            Cell cell = new Cell((Integer) args[0], (Integer) args[1], (Integer) args[2]);
            getterCalls.merge(cell, 1, Integer::sum);
            Note note = notes.get(cell);
            if (cell.equals(new Cell(CHANNEL, STEP, PITCH)) && clearStepCalls == 0)
                preClearTargetStates.add(note == null ? "Empty" : "NoteOn");
            return proxy(NoteStep.class, (p, m, a) -> {
                if (Set.of("toString", "hashCode", "equals").contains(m.getName()))
                    return objectMethod(p, m, a, "synthetic NoteStep");
                if (m.getName().equals("state")) return stepState(note == null ? "Empty" : "NoteOn");
                if (note == null) return switch (m.getName()) {
                    case "channel" -> cell.channel();
                    case "x" -> cell.step();
                    case "y" -> cell.pitch();
                    default -> throw new AssertionError("Unexpected empty NoteStep getter: " + m.getName());
                };
                return switch (m.getName()) {
                    case "channel" -> note.channel();
                    case "x" -> note.step();
                    case "y" -> note.pitch();
                    case "velocity" -> note.velocity();
                    case "duration" -> note.duration();
                    case "releaseVelocity", "velocitySpread", "pan", "timbre", "pressure", "transpose",
                         "chance", "repeatCurve", "repeatVelocityEnd", "repeatVelocityCurve" -> 0.0;
                    case "gain" -> 2.0;
                    case "isMuted", "isChanceEnabled", "isOccurrenceEnabled", "isRecurrenceEnabled", "isRepeatEnabled" -> false;
                    case "occurrence" -> NoteOccurrence.ALWAYS;
                    case "recurrenceLength", "recurrenceMask", "repeatCount" -> 0;
                    default -> throw new AssertionError("Unexpected NoteStep getter: " + m.getName());
                };
            });
        }

        private Object clearStep(Method method, Object[] args) {
            check(Arrays.equals(method.getParameterTypes(), new Class<?>[] {int.class, int.class, int.class}),
                "Clip.clearStep must use the exact API-25 (int,int,int) signature");
            check(method.getReturnType() == void.class, "Clip.clearStep must remain the documented void API call");
            check(Arrays.equals(args, new Object[] {CHANNEL, STEP, PITCH}),
                "Clip.clearStep received unexpected channel/step/pitch: " + Arrays.toString(args));
            check(clearStepCalls++ == 0, "The delete request must enter Clip.clearStep exactly once");
            Cell target = new Cell(CHANNEL, STEP, PITCH);
            check(notes.containsKey(target), "The clear target must exist before the API call");
            notes.remove(target);
            // Simulates the registered note-step observer revision; it is not native Bitwig evidence.
            extension.graph.bump("launcherSelection.notes");
            return null;
        }

        JsonObject request() {
            JsonObject request = new JsonObject();
            request.addProperty("id", "offline-note-delete-api25");
            request.addProperty("op", "deleteNotes");
            request.addProperty("deadline", System.currentTimeMillis() + 30_000);
            request.addProperty("cursor", "selection");
            request.addProperty("context", extension.graph.context("launcherSelection"));
            request.addProperty("confirm", true);
            request.addProperty("expectedExtensionInstanceId", extension.extensionInstanceId);
            request.add("preconditions", new JsonArray());
            JsonObject expectedCurrent = new JsonObject();
            expectedCurrent.addProperty("velocity", TARGET_VELOCITY);
            JsonObject note = new JsonObject();
            note.addProperty("channel", CHANNEL);
            note.addProperty("step", STEP);
            note.addProperty("pitch", PITCH);
            note.add("expectedCurrent", expectedCurrent);
            JsonArray requested = new JsonArray();
            requested.add(note);
            request.add("notes", requested);
            return request;
        }
    }

    private static void assertNote(Map<?,?> actual, int step, double velocity, double duration) {
        check("NoteOn".equals(actual.get("state")), "Survivor getter did not report NoteOn: " + actual);
        check(((Number) actual.get("channel")).intValue() == CHANNEL, "Survivor getter returned the wrong channel");
        check(((Number) actual.get("step")).intValue() == step, "Survivor getter returned the wrong step");
        check(((Number) actual.get("pitch")).intValue() == PITCH, "Survivor getter returned the wrong pitch");
        check(Math.abs(((Number) actual.get("velocity")).doubleValue() - velocity) < 1e-9,
            "Survivor getter returned the wrong normalized velocity");
        check(Math.abs(((Number) actual.get("duration")).doubleValue() - duration) < 1e-9,
            "Survivor getter returned the wrong duration");
    }

    public static void main(String[] args) throws Exception {
        Fixture fixture = new Fixture();
        fixture.extension.execute(fixture.request());
        Extension.Pending pending = fixture.extension.pending;
        check(pending != null, "Extension.execute did not enter its deleteNotes deferred-readback path");
        check(fixture.preClearTargetStates.equals(List.of("NoteOn")),
            "deleteNotes must compare the existing target before clearing it");
        check(fixture.clearStepCalls == 1, "Expected exactly one Clip.clearStep call");
        check(!fixture.notes.containsKey(new Cell(CHANNEL, STEP, PITCH)), "The synthetic clear path must empty only the requested cell");
        check(fixture.notes.containsKey(new Cell(CHANNEL, SURVIVOR_STEP, PITCH)), "The neighboring note must survive the clear");

        Thread.sleep(110);
        fixture.extension.pumpTick++;
        check(!pending.check().getAsBoolean(), "One later controller-tick sample must not finish verification");
        fixture.extension.pumpTick++;
        check(pending.check().getAsBoolean(), "Two later controller-tick samples must complete verification");
        Object raw = CommandEvidence.pending(pending.check(), pending.response(), pending.deadline(),
            System.currentTimeMillis(), pending.evidence());
        check(raw instanceof Map<?,?>, "deleteNotes did not produce its pending receipt");
        Object withReceipt = CommandEvidence.withReceipt(pending.evidence(), raw);
        check(withReceipt instanceof Map<?,?>, "Command evidence did not preserve the deleteNotes receipt");
        Map<?,?> receipt = (Map<?,?>) withReceipt;

        check(Boolean.TRUE.equals(receipt.get("success")) && Boolean.TRUE.equals(receipt.get("verified")),
            "Matching synthetic empty-cell getters on two later ticks should satisfy only this proxy receipt");
        check(Boolean.TRUE.equals(receipt.get("executed")), "Returned Clip.clearStep must be reported executed");
        check("TARGET_STATE_VERIFIED".equals(receipt.get("state")), "Unexpected deleteNotes readback state");
        check(((Number) receipt.get("matchingReadTicks")).intValue() == 2,
            "Receipt must report exactly two later matching getter ticks");
        check("public_getters_two_later_controller_ticks".equals(receipt.get("verificationSource")),
            "Receipt must identify its limited public-getter verification source");
        check("current_cursor_getters_only".equals(receipt.get("verificationScope"))
                && Boolean.FALSE.equals(receipt.get("persistenceVerified"))
                && Boolean.FALSE.equals(receipt.get("independentCursorVerified")),
            "Receipt must preserve its current-cursor-only and non-persistence boundary");
        check("Clip.clearStep(channel,x,y)".equals(receipt.get("apiCall")),
            "Receipt must identify the bounded Clip.clearStep route");
        check(Boolean.TRUE.equals(receipt.get("noteGridObserverAdvanced")),
            "Receipt must identify the synthetic note-grid observer revision used by its path");
        check(!receipt.containsKey("nativeBitwigVerified") && !receipt.containsKey("audioVerified"),
            "The synthetic proxy must not claim native Bitwig or audio verification");

        Map<?,?> nativeCallEvidence = (Map<?,?>) receipt.get("nativeCallEvidence");
        check(nativeCallEvidence != null && Boolean.TRUE.equals(nativeCallEvidence.get("available")),
            "Execute receipt must retain its scoped mutation-boundary evidence");
        check(((Number) nativeCallEvidence.get("entered")).intValue() == 0
                && ((Number) nativeCallEvidence.get("returned")).intValue() == 0
                && Boolean.TRUE.equals(nativeCallEvidence.get("untrackedMutationPossible")),
            "Receipt must not invent instrumented setter entry/return counts for Clip.clearStep");
        check(((List<?>) nativeCallEvidence.get("effects")).isEmpty(),
            "The untracked clear API call must not be presented as an instrumented effect");

        Map<?,?> actual = Notes.read(fixture.clip.getStep(CHANNEL, STEP, PITCH));
        check("Empty".equals(actual.get("state")), "Later public getter did not observe the cleared target cell");
        assertNote(Notes.read(fixture.clip.getStep(CHANNEL, SURVIVOR_STEP, PITCH)),
            SURVIVOR_STEP, SURVIVOR_VELOCITY, SURVIVOR_DURATION);
        check(fixture.notes.size() == 1 && fixture.clearStepCalls == 1,
            "The synthetic store must contain only the unchanged survivor after one clear call");
        System.out.println("NoteDeleteApi25ProxyTest PASS: Extension.execute/deleteNotes, exact one Clip.clearStep(0,3,64), two later getter ticks and survivor retained; clear entry/return is intentionally uninstrumented; proxy only, no native/persistence/audio proof");
    }
}
