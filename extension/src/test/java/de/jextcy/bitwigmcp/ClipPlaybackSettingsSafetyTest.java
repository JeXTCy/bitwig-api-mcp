package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.bitwig.extension.callback.*;
import com.google.gson.JsonObject;
import java.lang.reflect.InvocationHandler;
import java.lang.reflect.Proxy;
import java.util.*;

/** Offline API-25 proxy test: active playback blocks clip-setting setters with a pre-mutation receipt. */
public final class ClipPlaybackSettingsSafetyTest {
    private record Fixture(Graph graph, List<String> setters) {}

    @SuppressWarnings("unchecked")
    private static <T> T proxy(Class<T> api, InvocationHandler handler) {
        return (T)Proxy.newProxyInstance(ClipPlaybackSettingsSafetyTest.class.getClassLoader(), new Class<?>[]{api}, handler);
    }

    private static Object value(Class<?> api, Object current, List<String> setters, Object display) {
        return Proxy.newProxyInstance(ClipPlaybackSettingsSafetyTest.class.getClassLoader(), new Class<?>[]{api}, (p, m, a) -> {
            switch (m.getName()) {
                case "markInterested" -> { return null; }
                case "addValueObserver" -> {
                    Object observer = a[0];
                    if (observer instanceof BooleanValueChangedCallback callback) callback.valueChanged((Boolean)current);
                    else if (observer instanceof IntegerValueChangedCallback callback) callback.valueChanged(((Number)current).intValue());
                    else if (observer instanceof DoubleValueChangedCallback callback) callback.valueChanged(((Number)current).doubleValue());
                    else if (observer instanceof ObjectValueChangedCallback callback) callback.valueChanged(current);
                    else throw new AssertionError("Unexpected API-25 observer: " + observer.getClass().getName());
                    return null;
                }
                case "get" -> { return current; }
                case "displayedValue" -> { return display; }
                case "set", "setImmediately", "setRaw", "inc", "toggle" -> {
                    setters.add(api.getSimpleName() + "." + m.getName());
                    return null;
                }
                case "toString" -> { return "synthetic " + api.getSimpleName(); }
                case "hashCode" -> { return System.identityHashCode(p); }
                case "equals" -> { return p == a[0]; }
                default -> throw new AssertionError("Unexpected " + api.getSimpleName() + " call: " + m.getName());
            }
        });
    }

    private static <T> T observed(Graph graph, String path, Class<T> api, Object current, List<String> setters) {
        T value = api.cast(value(api, current, setters, null));
        graph.register(path, value, 0);
        return value;
    }

    private static <T> T object(Class<T> api, Map<String, Object> methods) {
        return proxy(api, (p, m, a) -> switch (m.getName()) {
            case "toString" -> "synthetic " + api.getSimpleName();
            case "hashCode" -> System.identityHashCode(p);
            case "equals" -> p == a[0];
            default -> {
                if (!methods.containsKey(m.getName())) throw new AssertionError("Unexpected " + api.getSimpleName() + " call: " + m.getName());
                yield methods.get(m.getName());
            }
        });
    }

    private static Fixture fixtureWithActivePlayback() {
        Graph graph = new Graph();
        List<String> setters = new ArrayList<>();

        BooleanValue projectExists = apiValue(BooleanValue.class, true, setters, null);
        BooleanValue rootExists = observed(graph, ProjectIdentity.ROOT + ".exists", BooleanValue.class, true, setters);
        StringValue rootId = observed(graph, ProjectIdentity.ROOT + ".channelId", StringValue.class, "synthetic-root", setters);
        StringValue projectName = observed(graph, "application.projectName", StringValue.class, "Synthetic Project", setters);
        BooleanValue transportExists = observed(graph, "transport.exists", BooleanValue.class, true, setters);
        SettableBooleanValue playing = observed(graph, "transport.isPlaying", SettableBooleanValue.class, true, setters);
        SettableBooleanValue arrangerRecord = observed(graph, "transport.isArrangerRecordEnabled", SettableBooleanValue.class, false, setters);
        SettableBooleanValue arrangerAutomation = observed(graph, "transport.isArrangerAutomationWriteEnabled", SettableBooleanValue.class, false, setters);
        SettableBooleanValue launcherAutomation = observed(graph, "transport.isClipLauncherAutomationWriteEnabled", SettableBooleanValue.class, false, setters);

        SettableStringValue rootName = apiValue(SettableStringValue.class, "Root", setters, null);
        Track root = object(Track.class, Map.of("exists", rootExists, "channelId", rootId, "name", rootName));
        Project project = object(Project.class, Map.of("exists", projectExists));
        Application application = object(Application.class, Map.of("exists", projectExists, "projectName", projectName));
        Transport transport = object(Transport.class, Map.of(
            "exists", transportExists,
            "isPlaying", playing,
            "isArrangerRecordEnabled", arrangerRecord,
            "isArrangerAutomationWriteEnabled", arrangerAutomation,
            "isClipLauncherAutomationWriteEnabled", launcherAutomation));
        graph.register("project", project, 0);
        graph.register(ProjectIdentity.ROOT, root, 0);
        graph.register("application", application, 0);
        graph.register("transport", transport, 0);

        BooleanValue clipExists = apiValue(BooleanValue.class, true, setters, null);
        BooleanValue trackExists = apiValue(BooleanValue.class, true, setters, null);
        StringValue trackId = apiValue(StringValue.class, "synthetic-track", setters, null);
        SettableStringValue trackName = apiValue(SettableStringValue.class, "Track 1", setters, null);
        Track track = object(Track.class, Map.of("exists", trackExists, "channelId", trackId, "name", trackName));

        BooleanValue slotExists = apiValue(BooleanValue.class, true, setters, null);
        IntegerValue slotScene = apiValue(IntegerValue.class, 0, setters, null);
        StringValue slotName = apiValue(StringValue.class, "Slot 0", setters, null);
        BooleanValue slotHasContent = apiValue(BooleanValue.class, true, setters, null);
        BooleanValue slotPlaying = apiValue(BooleanValue.class, false, setters, null);
        BooleanValue slotPlaybackQueued = apiValue(BooleanValue.class, false, setters, null);
        BooleanValue slotRecording = apiValue(BooleanValue.class, false, setters, null);
        BooleanValue slotRecordingQueued = apiValue(BooleanValue.class, false, setters, null);
        BooleanValue slotStopQueued = apiValue(BooleanValue.class, false, setters, null);
        ClipLauncherSlot slot = object(ClipLauncherSlot.class, Map.of(
            "exists", slotExists,
            "sceneIndex", slotScene,
            "name", slotName,
            "hasContent", slotHasContent,
            "isPlaying", slotPlaying,
            "isPlaybackQueued", slotPlaybackQueued,
            "isRecording", slotRecording,
            "isRecordingQueued", slotRecordingQueued,
            "isStopQueued", slotStopQueued));

        SettableEnumValue quantization = apiValue(SettableEnumValue.class, "default", setters, null);
        SettableEnumValue launchMode = apiValue(SettableEnumValue.class, "default", setters, null);
        SettableBooleanValue loopStart = apiValue(SettableBooleanValue.class, false, setters, null);
        SettableBooleanValue shuffle = apiValue(SettableBooleanValue.class, false, setters, null);
        StringValue accentDisplay = apiValue(StringValue.class, "50%", setters, null);
        SettableRangedValue accent = apiValue(SettableRangedValue.class, 0.5, setters, accentDisplay);
        Clip clip = object(Clip.class, Map.of(
            "exists", clipExists,
            "getTrack", track,
            "clipLauncherSlot", slot,
            "launchQuantization", quantization,
            "launchMode", launchMode,
            "useLoopStartAsQuantizationReference", loopStart,
            "getShuffle", shuffle,
            "getAccent", accent));

        ClipPlaybackSettings.install(graph, "selection", clip);
        if (!graph.clipPlaybackSettings.containsKey("selection")) throw new AssertionError("Synthetic API-25 clip binding did not install");
        return new Fixture(graph, setters);
    }

    private static <T> T apiValue(Class<T> api, Object current, List<String> setters, Object display) {
        return api.cast(value(api, current, setters, display));
    }

    public static void main(String[] args) {
        Fixture fixture = fixtureWithActivePlayback();
        Graph graph = fixture.graph();
        ClipPlaybackSettings.Bindings binding = ClipPlaybackSettings.require(graph, "selection");
        ClipPlaybackSettings.Sample state = ClipPlaybackSettings.snapshot(graph, binding, new CommandEvidence.Frame(new JsonObject()));

        JsonObject request = new JsonObject();
        request.addProperty("op", "clipPlaybackSettings");
        request.addProperty("action", "set");
        request.addProperty("cursor", "selection");
        request.addProperty("context", state.context());
        request.addProperty("property", "shuffle");
        request.addProperty("value", true);
        request.addProperty("expectedCurrent", false);
        request.addProperty("confirm", true);
        request.addProperty("allowUnverifiedAudibleImpact", true);
        request.addProperty("dryRun", false);
        graph.evidence = new CommandEvidence.Frame(request);

        ClipPlaybackSettings.Operation operation = new ClipPlaybackSettings.Operation(graph, request, 10);
        Map<String, Object> receipt = operation.result();
        Object errorObject = receipt.get("error");
        if (!(errorObject instanceof Map<?, ?> error) || !"TRANSPORT_WRITE_ACTIVE".equals(error.get("code"))) {
            throw new AssertionError("Expected a fail-closed active-transport receipt: " + receipt);
        }
        if (!Boolean.FALSE.equals(receipt.get("success")) || !Boolean.FALSE.equals(receipt.get("verified"))
            || !Boolean.FALSE.equals(receipt.get("executed")) || !Boolean.FALSE.equals(receipt.get("executionUnknown"))
            || !Boolean.FALSE.equals(receipt.get("guardExecutionUnknown"))
            || !Boolean.FALSE.equals(receipt.get("clipSettingsWritesUncertain"))
            || !"TRANSPORT_WRITE_ACTIVE".equals(receipt.get("state"))
            || !Boolean.TRUE.equals(receipt.get("noAutomaticRetry"))
            || !Boolean.FALSE.equals(receipt.get("rollbackPerformed"))) {
            throw new AssertionError("Guard rejection must report a known pre-mutation failure: " + receipt);
        }
        if (!(receipt.get("guardCallEvidence") instanceof Map<?, ?> guardEvidence)
            || !Boolean.TRUE.equals(guardEvidence.get("available"))
            || !(guardEvidence.get("entered") instanceof Number entered) || entered.intValue() <= 0
            || !Objects.equals(guardEvidence.get("entered"), guardEvidence.get("returned"))) {
            throw new AssertionError("Completed preflight getter evidence must remain separate from mutation evidence: " + receipt);
        }
        if (!fixture.setters().isEmpty()) throw new AssertionError("A Settable API setter ran despite active transport: " + fixture.setters());
        System.out.println("ClipPlaybackSettingsSafetyTest PASS: active playback blocks all Settable API entry with a known pre-mutation receipt");
    }
}
