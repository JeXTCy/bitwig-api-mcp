package de.jextcy.bitwigmcp;

import com.bitwig.extension.callback.*;
import com.bitwig.extension.controller.api.*;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import java.lang.reflect.Proxy;
import java.util.*;

/** Offline operation-level test for the bound Channel.isMutedBySolo() track detail. */
public final class TrackBankMutedBySoloTest {
    private static final String BUILD = "a".repeat(64);
    private static final String INSTANCE = "00000000-0000-4000-8000-000000000001";

    public static void main(String[] args) {
        run();
        System.out.println("TrackBankMutedBySoloTest PASS: exact Channel getter, separate mute/solo values, callback binding and two later identical getter frames");
    }

    static void run() {
        Graph graph = new Graph();
        Track track = track();
        String root = ProjectIdentity.ROOT;

        Object projectName = methodValue(Application.class, "projectName", "Offline MutedBySolo Test");
        Map<String, Object> applicationValues = Map.of("projectName", projectName);
        Application application = proxy(Application.class, (p, m, a) -> applicationValues.get(m.getName()));
        Object projectExists = methodValue(Project.class, "exists", true);
        Project project = proxy(Project.class, (p, m, a) -> m.getName().equals("exists") ? projectExists : null);
        CursorTrack cursor = (CursorTrack) proxy(CursorTrack.class, trackHandler(track));
        Map<String, Object> transportValues = Map.of(
            "exists", methodValue(Transport.class, "exists", true),
            "isPlaying", methodValue(Transport.class, "isPlaying", false),
            "isArrangerRecordEnabled", methodValue(Transport.class, "isArrangerRecordEnabled", false),
            "isArrangerAutomationWriteEnabled", methodValue(Transport.class, "isArrangerAutomationWriteEnabled", false),
            "isClipLauncherAutomationWriteEnabled", methodValue(Transport.class, "isClipLauncherAutomationWriteEnabled", false)
        );
        Transport transport = proxy(Transport.class, (p, m, a) -> transportValues.get(m.getName()));

        graph.register("application", application, 0);
        graph.register("application.projectName", projectName, 0);
        graph.register("project", project, 0);
        graph.register("project.exists", projectExists, 0);
        graph.register("transport", transport, 0);
        for (var entry : transportValues.entrySet()) graph.register("transport." + entry.getKey(), entry.getValue(), 0);
        TrackScopes.track(graph, root, track);
        TrackScopes.track(graph, "cursorTrack", cursor);

        for (String scope : TrackBankWindow.BANKS) {
            Map<String, Object> bankValues = Map.of(
                "exists", methodValue(TrackBank.class, "exists", true),
                "itemCount", methodValue(TrackBank.class, "itemCount", 1),
                "scrollPosition", methodValue(TrackBank.class, "scrollPosition", 0)
            );
            TrackBank bank = proxy(TrackBank.class, (p, m, a) -> switch (m.getName()) {
                case "getSizeOfBank", "getCapacityOfBank" -> 1;
                case "getItemAt" -> track;
                default -> bankValues.get(m.getName());
            });
            graph.nodes.put(scope, bank);
            for (var entry : bankValues.entrySet()) graph.register(scope + "." + entry.getKey(), entry.getValue(), 0);
            TrackScopes.track(graph, scope + ".0", track);
        }

        for (String field : TrackBankWindow.DETAIL_FIELDS) {
            Object ref = TrackBankWindow.detailValue(track, field);
            Object valueRef = Graph.valueObject(ref);
            String path = TrackBankWindow.detailPath("tracks.0", field);
            if (graph.nodes.get(path) != ref || !TrackBankWindow.Observed.supported(valueRef) || !graph.interestedValues.contains(valueRef)) {
                throw new AssertionError("Unbound detail " + field + " path=" + path + " nodeMatches=" + (graph.nodes.get(path) == ref)
                    + " supported=" + TrackBankWindow.Observed.supported(valueRef) + " interested=" + graph.interestedValues.contains(valueRef));
            }
        }

        TrackBankWindow.install(graph);
        if (graph.trackBankWindows == null) throw new AssertionError("Trackbank bindings unavailable: " + graph.initializationWarnings);
        if (!"Channel.isMutedBySolo()".equals(TrackBankWindow.detailApi("mutedBySolo"))) throw new AssertionError("Wrong exact API getter edge");
        if (TrackScopes.FIELDS.contains("mutedBySolo")) throw new AssertionError("The generic track-window profile was widened");

        JsonObject request = JsonParser.parseString("""
            {"action":"state","scope":"tracks","profile":"track","includeItems":true,"rowFreshness":"stableGetters"}
            """).getAsJsonObject();
        TrackBankWindow.Operation operation = new TrackBankWindow.Operation(graph, request, 10, BUILD, INSTANCE);
        if (operation.failure != null) throw new AssertionError("Initial bound sample failed: " + operation.failure + " warnings=" + graph.initializationWarnings);
        if (operation.advance(11)) throw new AssertionError("One later getter frame was incorrectly sufficient");
        if (!operation.advance(12)) throw new AssertionError("Two later stable getter frames did not verify the sample");

        Map<String, Object> result = operation.result();
        if (!Boolean.TRUE.equals(result.get("success")) || !Boolean.TRUE.equals(result.get("verified")) || !Objects.equals(result.get("getterPasses"), 2)) {
            throw new AssertionError("Operation did not report exactly two verified getter frames: " + result);
        }
        Map<?, ?> before = (Map<?, ?>) result.get("before");
        List<?> samples = (List<?>) result.get("samples");
        if (!Objects.equals(before.get("sampleTick"), 10L) || samples.size() != 2
            || !Objects.equals(((Map<?, ?>) samples.get(0)).get("sampleTick"), 11L)
            || !Objects.equals(((Map<?, ?>) samples.get(1)).get("sampleTick"), 12L)) {
            throw new AssertionError("Frames were not later than the captured initial frame");
        }
        Map<?, ?> actual = (Map<?, ?>) result.get("actual");
        Map<?, ?> item = (Map<?, ?>) ((List<?>) actual.get("items")).get(0);
        if (!Boolean.FALSE.equals(item.get("mute")) || !Boolean.FALSE.equals(item.get("solo")) || !Boolean.TRUE.equals(item.get("mutedBySolo"))) {
            throw new AssertionError("mute, solo and mutedBySolo were merged or inferred");
        }
        String observedPath = "tracks.0.isMutedBySolo";
        if (graph.nodes.get(observedPath) != apiValueMarker(track, "isMutedBySolo")) {
            throw new AssertionError("Bound graph path does not point to the actual API getter");
        }
        Map<?, ?> observed = (Map<?, ?>) actual.get("observed");
        if (!observed.containsKey(observedPath)) throw new AssertionError("Readback omits the API getter path");
        TrackBankWindow.Stamp observedStamp = (TrackBankWindow.Stamp) observed.get(observedPath);
        Map<?, ?> freshness = (Map<?, ?>) actual.get("rowFreshnessEvidence");
        Map<?, ?> fields = (Map<?, ?>) freshness.get("fields");
        Map<?, ?> field = (Map<?, ?>) fields.get(observedPath);
        if (field == null || !Objects.equals(field.get("source"), "PUBLIC_GETTER_MATCHES_EXISTING_CALLBACK")
            || !Objects.equals(field.get("callbackEpoch"), observedStamp.epoch())
            || !Objects.equals(field.get("callbackRevision"), observedStamp.revision())
            || !Boolean.TRUE.equals(field.get("callbackAfterFence"))) {
            throw new AssertionError("Getter sample is not tied to the existing callback evidence");
        }
        for (Object sample : samples) {
            if (!Objects.equals(((Map<?, ?>) sample).get("frameContext"), actual.get("frameContext"))) throw new AssertionError("Later frames were not identical");
        }

        JsonObject identityRequest = JsonParser.parseString("""
            {"action":"state","scope":"tracks","profile":"identity","includeItems":true,"rowFreshness":"stableGetters"}
            """).getAsJsonObject();
        TrackBankWindow.Operation identityOperation = new TrackBankWindow.Operation(graph, identityRequest, 20, BUILD, INSTANCE);
        if (identityOperation.advance(21) || !identityOperation.advance(22)) throw new AssertionError("Identity profile sample was not verified on two later frames");
        Map<?, ?> identityActual = (Map<?, ?>) identityOperation.result().get("actual");
        Map<?, ?> identityItem = (Map<?, ?>) ((List<?>) identityActual.get("items")).get(0);
        if (identityItem.containsKey("mutedBySolo") || !((List<?>) identityActual.get("detailFields")).isEmpty()) {
            throw new AssertionError("mutedBySolo leaked into the identity profile");
        }
    }

    private static Track track() {
        Map<String, Object> values = new HashMap<>();
        values.put("exists", trackValue("exists", true));
        values.put("channelId", trackValue("channelId", "track-1"));
        values.put("name", trackValue("name", "Track"));
        values.put("trackType", trackValue("trackType", "Audio"));
        values.put("position", trackValue("position", 0));
        values.put("isGroup", trackValue("isGroup", false));
        values.put("isGroupExpanded", trackValue("isGroupExpanded", false));
        values.put("volume", parameter(0.5));
        values.put("pan", parameter(0.5));
        values.put("mute", trackValue("mute", false));
        values.put("solo", trackValue("solo", false));
        values.put("isMutedBySolo", trackValue("isMutedBySolo", true));
        values.put("arm", trackValue("arm", false));
        values.put("isActivated", trackValue("isActivated", true));
        values.put("monitorMode", trackValue("monitorMode", "AUTO"));
        values.put("color", trackValue("color", List.of(0.1, 0.2, 0.3, 1.0)));
        values.put("canHoldAudioData", trackValue("canHoldAudioData", true));
        values.put("canHoldNoteData", trackValue("canHoldNoteData", true));
        return proxy(Track.class, (p, m, a) -> values.get(m.getName()));
    }

    private static java.lang.reflect.InvocationHandler trackHandler(Track track) {
        return (p, m, a) -> {
            if (m.getName().equals("getName")) return "offline cursor";
            if (m.getName().equals("getId")) return "offline cursor";
            try { return Track.class.getMethod(m.getName(), m.getParameterTypes()).invoke(track, a); }
            catch (ReflectiveOperationException ignored) { return null; }
        };
    }

    private static Parameter parameter(double raw) {
        Object value = methodValue(Parameter.class, "value", raw);
        return proxy(Parameter.class, (p, m, a) -> switch (m.getName()) {
            case "value" -> value;
            case "exists" -> apiValue(BooleanValue.class, true);
            default -> null;
        });
    }

    private static Object trackValue(String method, Object value) {
        return methodValue(Track.class, method, value);
    }

    private static Object methodValue(Class<?> owner, String method, Object value) {
        try { return apiValue(owner.getMethod(method).getReturnType(), value); }
        catch (ReflectiveOperationException error) { throw new AssertionError(error); }
    }

    private static Object apiValue(Class<?> type, Object value) {
        Map<String, Object> children = new HashMap<>();
        return proxy(type, (p, m, a) -> switch (m.getName()) {
            case "markInterested" -> null;
            case "addValueObserver" -> { notifyObserver(a[0], value); yield null; }
            case "exists" -> apiValue(BooleanValue.class, true);
            case "get", "getRaw" -> value;
            case "displayedValue" -> children.computeIfAbsent("displayedValue", key -> {
                try { return apiValue(type.getMethod("displayedValue").getReturnType(), "0.5"); }
                catch (ReflectiveOperationException error) { throw new AssertionError(error); }
            });
            case "red" -> 0.1f;
            case "green" -> 0.2f;
            case "blue" -> 0.3f;
            case "alpha" -> 1.0f;
            case "toString" -> type.getSimpleName() + " offline value";
            default -> null;
        });
    }

    private static void notifyObserver(Object callback, Object value) {
        if (callback instanceof BooleanValueChangedCallback c) c.valueChanged((boolean) value);
        else if (callback instanceof IntegerValueChangedCallback c) c.valueChanged((int) value);
        else if (callback instanceof StringValueChangedCallback c) c.valueChanged((String) value);
        else if (callback instanceof DoubleValueChangedCallback c) c.valueChanged(((Number) value).doubleValue());
        else if (callback instanceof EnumValueChangedCallback c) c.valueChanged((String) value);
        else if (callback instanceof ColorValueChangedCallback c) c.valueChanged(0.1f, 0.2f, 0.3f);
        else throw new AssertionError("Unexpected observer callback: " + callback.getClass());
    }

    @SuppressWarnings("unchecked")
    private static <T> T proxy(Class<T> type, java.lang.reflect.InvocationHandler handler) {
        return (T) Proxy.newProxyInstance(TrackBankMutedBySoloTest.class.getClassLoader(), new Class[]{type}, handler);
    }

    private static Object apiValueMarker(Track track, String method) {
        try { return Track.class.getMethod(method).invoke(track); }
        catch (ReflectiveOperationException error) { throw new AssertionError(error); }
    }
}
