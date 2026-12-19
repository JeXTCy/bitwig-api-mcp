package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.lang.reflect.*;
import java.util.*;

/** Offline API-25 proxy regression for Extension.execute -> writeNotes. */
public final class WriteNotesApi25ProxyTest {
    private static final String PROJECT = "Offline writeNotes proxy project";
    private static final int CHANNEL = 0;
    private static final int STEP = 3;
    private static final int PITCH = 64;
    private static final int VELOCITY = 96;
    private static final double DURATION = 0.5;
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
        return (T) Proxy.newProxyInstance(WriteNotesApi25ProxyTest.class.getClassLoader(),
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
        final List<String> preSetterTargetStates = new ArrayList<>();
        final StringValue projectName = value(StringValue.class, PROJECT, "synthetic project name");
        final StringValue trackId = value(StringValue.class, "synthetic-track", "synthetic track id");
        final BooleanValue clipExists = value(BooleanValue.class, true, "synthetic clip exists");
        final BooleanValue slotExists = value(BooleanValue.class, true, "synthetic slot exists");
        final IntegerValue sceneIndex = value(IntegerValue.class, 2, "synthetic scene index");
        final StringValue slotName = value(StringValue.class, "Synthetic Pattern", "synthetic slot name");
        final Track track = proxy(Track.class, (p, m, a) -> {
            if (Set.of("toString", "hashCode", "equals").contains(m.getName()))
                return objectMethod(p, m, a, "synthetic Track");
            if (m.getName().equals("channelId")) return trackId;
            throw new AssertionError("Unexpected Track call: " + m.getName());
        });
        final ClipLauncherSlot slot = proxy(ClipLauncherSlot.class, (p, m, a) -> {
            if (Set.of("toString", "hashCode", "equals").contains(m.getName()))
                return objectMethod(p, m, a, "synthetic ClipLauncherSlot");
            return switch (m.getName()) {
                case "exists" -> slotExists;
                case "sceneIndex" -> sceneIndex;
                case "name" -> slotName;
                default -> throw new AssertionError("Unexpected ClipLauncherSlot call: " + m.getName());
            };
        });
        final Clip clip;
        int setStepCalls;

        Fixture() {
            notes.put(new Cell(CHANNEL, SURVIVOR_STEP, PITCH),
                new Note(CHANNEL, SURVIVOR_STEP, PITCH, SURVIVOR_VELOCITY, SURVIVOR_DURATION));
            ControllerHost host = proxy(ControllerHost.class, (p, m, a) -> {
                if (Set.of("toString", "hashCode", "equals").contains(m.getName()))
                    return objectMethod(p, m, a, "synthetic ControllerHost");
                throw new AssertionError("Unexpected host call in offline writeNotes test: " + m.getName());
            });
            extension = new Extension(new Definition(), host);
            extension.application = proxy(Application.class, (p, m, a) -> {
                if (Set.of("toString", "hashCode", "equals").contains(m.getName()))
                    return objectMethod(p, m, a, "synthetic Application");
                if (m.getName().equals("projectName")) return projectName;
                throw new AssertionError("Unexpected Application call: " + m.getName());
            });

            clip = proxy(Clip.class, (p, m, a) -> {
                if (Set.of("toString", "hashCode", "equals").contains(m.getName()))
                    return objectMethod(p, m, a, "synthetic Clip");
                return switch (m.getName()) {
                    case "exists" -> clipExists;
                    case "getTrack" -> track;
                    case "clipLauncherSlot" -> slot;
                    case "getStep" -> getStep(a);
                    case "setStep" -> setStep(m, a);
                    default -> throw new AssertionError("Unexpected Clip call: " + m.getName());
                };
            });
            extension.launcherSelection = clip;
            extension.graph.nodes.put("application.projectName", projectName);
            extension.graph.revisions.put("application.projectName", 1L);
            extension.graph.nodes.put("launcherSelection", clip);
            extension.graph.revisions.put("launcherSelection", 1L);
        }

        private NoteStep getStep(Object[] args) {
            check(args != null && args.length == 3, "Clip.getStep must receive exactly channel, step, pitch");
            Cell cell = new Cell((Integer) args[0], (Integer) args[1], (Integer) args[2]);
            getterCalls.merge(cell, 1, Integer::sum);
            Note note = notes.get(cell);
            if (cell.equals(new Cell(CHANNEL, STEP, PITCH)) && setStepCalls == 0)
                preSetterTargetStates.add(note == null ? "Empty" : "NoteOn");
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

        private Object setStep(Method method, Object[] args) {
            check(Arrays.equals(method.getParameterTypes(),
                new Class<?>[] {int.class, int.class, int.class, int.class, double.class}),
                "Clip.setStep must use the API-25 (int,int,int,int,double) signature");
            check(method.getReturnType() == void.class, "Clip.setStep must remain the documented void API call");
            check(Arrays.equals(args, new Object[] {CHANNEL, STEP, PITCH, VELOCITY, DURATION}),
                "Clip.setStep received unexpected channel/step/pitch/velocity/duration: " + Arrays.toString(args));
            check(setStepCalls++ == 0, "The positive proxy path must dispatch Clip.setStep exactly once");
            Cell target = new Cell(CHANNEL, STEP, PITCH);
            check(!notes.containsKey(target), "The target cell must be empty immediately before Clip.setStep");
            notes.put(target, new Note(CHANNEL, STEP, PITCH, VELOCITY / 127.0, DURATION));
            // Simulates the already registered note-step observer revision; it is not native Bitwig evidence.
            extension.graph.bump("launcherSelection.notes");
            return null;
        }

        JsonObject request() {
            JsonObject request = new JsonObject();
            request.addProperty("id", "offline-write-notes-api25");
            request.addProperty("op", "writeNotes");
            request.addProperty("deadline", System.currentTimeMillis() + 30_000);
            request.addProperty("cursor", "selection");
            request.addProperty("context", extension.graph.context("launcherSelection"));
            request.addProperty("confirm", true);
            request.addProperty("dryRun", false);
            JsonObject note = new JsonObject();
            note.addProperty("channel", CHANNEL);
            note.addProperty("step", STEP);
            note.addProperty("pitch", PITCH);
            note.addProperty("velocity", VELOCITY);
            note.addProperty("duration", DURATION);
            JsonArray requested = new JsonArray();
            requested.add(note);
            request.add("notes", requested);
            return request;
        }
    }

    private static void assertReadback(Map<?,?> note, int step, double velocity, double duration) {
        check("NoteOn".equals(note.get("state")), "Later NoteStep getter did not report NoteOn: " + note);
        check(((Number) note.get("channel")).intValue() == CHANNEL, "Later getter changed note channel");
        check(((Number) note.get("step")).intValue() == step, "Later getter returned the wrong step");
        check(((Number) note.get("pitch")).intValue() == PITCH, "Later getter returned the wrong pitch");
        check(Math.abs(((Number) note.get("velocity")).doubleValue() - velocity) < 1e-9,
            "Later getter returned the wrong normalized velocity");
        check(Math.abs(((Number) note.get("duration")).doubleValue() - duration) < 1e-9,
            "Later getter returned the wrong duration");
    }

    public static void main(String[] args) throws Exception {
        Fixture fixture = new Fixture();
        JsonObject request = fixture.request();
        fixture.extension.execute(request);
        Extension.Pending pending = fixture.extension.pending;
        check(pending != null, "Extension.execute did not enter its deferred writeNotes readback path");
        check(fixture.preSetterTargetStates.equals(List.of("Empty")),
            "writeNotes must read an empty target before its first setter: " + fixture.preSetterTargetStates);
        check(fixture.setStepCalls == 1, "Expected exactly one API-25 Clip.setStep call");

        Thread.sleep(110);
        fixture.extension.pumpTick++;
        check(!pending.check().getAsBoolean(), "One later controller-tick getter sample must not finish verification");
        fixture.extension.pumpTick++;
        check(pending.check().getAsBoolean(), "Two later controller-tick getter samples must complete verification");
        Object raw = CommandEvidence.pending(pending.check(), pending.response(), pending.deadline(),
            System.currentTimeMillis(), pending.evidence());
        check(raw instanceof Map<?,?>, "writeNotes did not produce its pending receipt");
        Map<?,?> receipt = CommandEvidence.withReceipt(pending.evidence(), raw) instanceof Map<?,?> map ? map : Map.of();

        check(Boolean.TRUE.equals(receipt.get("success")) && Boolean.TRUE.equals(receipt.get("verified")),
            "Synthetic public getters matching on two later ticks should satisfy only this proxy receipt");
        check(Boolean.TRUE.equals(receipt.get("executed")), "Returned Clip.setStep must be reported executed");
        check("TARGET_STATE_VERIFIED".equals(receipt.get("state")), "Unexpected two-sample receipt state");
        check(((Number) receipt.get("matchingReadTicks")).intValue() == 2,
            "Receipt must report exactly two later matching getter ticks");
        check("public_getters_two_later_controller_ticks".equals(receipt.get("verificationSource")),
            "Receipt must identify its limited public-getter readback source");
        check(Boolean.TRUE.equals(receipt.get("contextUnchanged")),
            "The synthetic proxy scope must remain stable throughout its later getter samples");
        check(!receipt.containsKey("nativeBitwigVerified") && !receipt.containsKey("persistenceVerified")
                && !receipt.containsKey("audioVerified"),
            "Proxy readback must not claim native Bitwig, persistence, or audio verification");
        Map<?,?> nativeCallEvidence = (Map<?,?>) receipt.get("nativeCallEvidence");
        check(nativeCallEvidence != null && Boolean.TRUE.equals(nativeCallEvidence.get("available")),
            "The execute receipt must retain scoped API call-entry/return evidence");
        check(((Number) nativeCallEvidence.get("entered")).intValue() == 1
                && ((Number) nativeCallEvidence.get("returned")).intValue() == 1,
            "Receipt must identify exactly one returned Clip.setStep API call");
        List<?> effects = (List<?>) nativeCallEvidence.get("effects");
        check(effects != null && effects.size() == 1, "Expected exactly one scoped API effect");
        Map<?,?> effect = (Map<?,?>) effects.getFirst();
        check(("launcherSelection.notes[" + CHANNEL + ":" + STEP + ":" + PITCH + "]").equals(effect.get("target"))
                && "Clip.setStep(int,int,int,int,double)".equals(effect.get("apiCall"))
                && Boolean.TRUE.equals(effect.get("returned")),
            "Scoped API call evidence must identify the exact Clip.setStep target and returned method");

        Map<?,?> target = Notes.read(fixture.clip.getStep(CHANNEL, STEP, PITCH));
        Map<?,?> survivor = Notes.read(fixture.clip.getStep(CHANNEL, SURVIVOR_STEP, PITCH));
        assertReadback(target, STEP, VELOCITY / 127.0, DURATION);
        assertReadback(survivor, SURVIVOR_STEP, SURVIVOR_VELOCITY, SURVIVOR_DURATION);
        check(fixture.notes.size() == 2, "The synthetic store must contain the one requested note and original survivor");
        check(fixture.getterCalls.getOrDefault(new Cell(CHANNEL, STEP, PITCH), 0) >= 4,
            "The target must be independently sampled after dispatch and again in the receipt/test readback");
        System.out.println("WriteNotesApi25ProxyTest PASS: Extension.execute/writeNotes, exact Clip.setStep args, two later NoteStep getter ticks, survivor retained; synthetic proxy only, no native/persistence/audio proof");
    }
}
