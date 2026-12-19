package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import java.lang.reflect.Proxy;
import java.util.Set;
import java.util.concurrent.atomic.AtomicInteger;

/** Offline API-25 regression: an occupied launcher slot is rejected before file insertion. */
public final class LauncherFileImportSafetyTest {
    private static final String OVERWRITE_ERROR = "CLIP_OVERWRITE_FORBIDDEN";
    private static final String EXTENSION_INSTANCE = "11111111-1111-4111-8111-111111111111";

    private static void check(boolean condition, String message) {
        if (!condition) throw new AssertionError(message);
    }

    @SuppressWarnings("unchecked")
    private static <T> T proxy(Class<T> api, java.lang.reflect.InvocationHandler handler) {
        return (T) Proxy.newProxyInstance(
            LauncherFileImportSafetyTest.class.getClassLoader(), new Class<?>[]{api}, handler);
    }

    private static Object objectMethod(Object proxy, String method, Object[] args, String label) {
        return switch (method) {
            case "toString" -> label;
            case "hashCode" -> System.identityHashCode(proxy);
            case "equals" -> proxy == (args == null ? null : args[0]);
            default -> null;
        };
    }

    private static <T> T observedValue(Class<T> api, Object current) {
        return proxy(api, (p, m, a) -> {
            Object object = objectMethod(p, m.getName(), a, "synthetic " + api.getSimpleName());
            if (object != null || Set.of("toString", "hashCode", "equals").contains(m.getName())) return object;
            return switch (m.getName()) {
                case "get" -> current;
                case "red" -> 0.1f;
                case "green" -> 0.2f;
                case "blue" -> 0.3f;
                case "alpha" -> 1.0f;
                default -> throw new AssertionError("Unexpected " + api.getSimpleName() + " call: " + m.getName());
            };
        });
    }

    private static <T> void bind(Graph graph, String path, Class<T> api, Object current) {
        graph.nodes.put(path, observedValue(api, current));
        graph.revisions.put(path, 1L);
    }

    public static void main(String[] args) {
        Graph graph = new Graph();
        bind(graph, "application.projectName", StringValue.class, "Offline Project");
        bind(graph, "project.getRootTrackGroup.exists", BooleanValue.class, true);
        bind(graph, "project.getRootTrackGroup.channelId", StringValue.class, "synthetic-root");
        bind(graph, "launcherTarget.track.exists", BooleanValue.class, true);
        bind(graph, "launcherTarget.track.channelId", StringValue.class, "synthetic-track");
        bind(graph, "launcherTarget.track.name", StringValue.class, "Pinned Track");
        bind(graph, "launcherTarget.track.isPinned", BooleanValue.class, true);
        bind(graph, "launcherTarget.track.arm", BooleanValue.class, false);
        bind(graph, "launcherTarget.bank.itemCount", IntegerValue.class, 1);
        bind(graph, "launcherTarget.bank.scrollPosition", IntegerValue.class, 0);
        bind(graph, "launcherTarget.slot.exists", BooleanValue.class, true);
        bind(graph, "launcherTarget.slot.sceneIndex", IntegerValue.class, 0);
        bind(graph, "launcherTarget.slot.name", StringValue.class, "Occupied Clip");
        bind(graph, "launcherTarget.slot.hasContent", BooleanValue.class, true);
        bind(graph, "launcherTarget.slot.color", ColorValue.class, null);
        bind(graph, "launcherTarget.slot.isPlaying", BooleanValue.class, false);
        bind(graph, "launcherTarget.slot.isRecording", BooleanValue.class, false);
        bind(graph, "launcherTarget.slot.isPlaybackQueued", BooleanValue.class, false);
        bind(graph, "launcherTarget.slot.isRecordingQueued", BooleanValue.class, false);
        bind(graph, "launcherTarget.slot.isStopQueued", BooleanValue.class, false);
        bind(graph, "transport.isPlaying", BooleanValue.class, false);
        bind(graph, "transport.isArrangerRecordEnabled", BooleanValue.class, false);
        bind(graph, "transport.isArrangerAutomationWriteEnabled", BooleanValue.class, false);
        bind(graph, "transport.isClipLauncherAutomationWriteEnabled", BooleanValue.class, false);

        AtomicInteger replaceInsertionPointCalls = new AtomicInteger();
        AtomicInteger insertFileCalls = new AtomicInteger();
        InsertionPoint insertionPoint = proxy(InsertionPoint.class, (p, m, a) -> {
            Object object = objectMethod(p, m.getName(), a, "synthetic InsertionPoint");
            if (object != null || Set.of("toString", "hashCode", "equals").contains(m.getName())) return object;
            if (m.getName().equals("insertFile")) {
                insertFileCalls.incrementAndGet();
                return null;
            }
            throw new AssertionError("Unexpected InsertionPoint call: " + m.getName());
        });
        ClipLauncherSlot slot = proxy(ClipLauncherSlot.class, (p, m, a) -> {
            Object object = objectMethod(p, m.getName(), a, "synthetic ClipLauncherSlot");
            if (object != null || Set.of("toString", "hashCode", "equals").contains(m.getName())) return object;
            return switch (m.getName()) {
                case "exists" -> graph.nodes.get("launcherTarget.slot.exists");
                case "replaceInsertionPoint" -> {
                    replaceInsertionPointCalls.incrementAndGet();
                    yield insertionPoint;
                }
                default -> throw new AssertionError("Unexpected ClipLauncherSlot call: " + m.getName());
            };
        });
        graph.nodes.put("launcherTarget.slot", slot);

        JsonObject request = new JsonObject();
        request.addProperty("confirm", true);
        request.addProperty("project", "Offline Project");
        request.addProperty("projectRootId", "synthetic-root");
        request.addProperty("expectedClipName", "Imported Clip");
        request.addProperty("expectedExtensionInstanceId", EXTENSION_INSTANCE);
        request.add("beforeTarget", graph.json.toJsonTree(LauncherScopes.snapshot(graph, "launcherTarget")));
        JsonArray preconditions = new JsonArray();
        for (String path : LauncherFileImport.PATHS) {
            JsonObject condition = new JsonObject();
            condition.addProperty("path", path);
            condition.add("value", graph.json.toJsonTree(graph.read(path, "normalized")));
            condition.addProperty("observedRevision", 1);
            preconditions.add(condition);
        }
        request.add("preconditions", preconditions);

        CommandEvidence.Frame mutationReceipt = new CommandEvidence.Frame(request);
        graph.evidence = mutationReceipt;
        IllegalArgumentException failure = null;
        try {
            new LauncherFileImport.Operation(graph, request, 0L);
        } catch (IllegalArgumentException error) {
            failure = error;
        }

        check(failure != null, "Occupied launcher slot unexpectedly passed import preflight");
        check(OVERWRITE_ERROR.equals(failure.getMessage()), "Unexpected rejection: " + failure.getMessage());
        check(replaceInsertionPointCalls.get() == 0, "Insertion point was acquired before occupied-slot rejection");
        check(insertFileCalls.get() == 0, "InsertionPoint.insertFile was called for an occupied slot");
        check(mutationReceipt.entered == 0, "Mutation receipt recorded an API entry");
        check(mutationReceipt.returned == 0, "Mutation receipt recorded an API return");
        check(mutationReceipt.effects.isEmpty(), "Mutation receipt contains API effects");
    }
}
