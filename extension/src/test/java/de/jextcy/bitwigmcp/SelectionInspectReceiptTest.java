package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.lang.reflect.Proxy;
import java.util.*;

/**
 * Regression for the 2026-12-20 native READBACK_FAILED after bitwig_create_note_clip:
 * inspect("launcherSelection") must not fail with OBSERVATION_NOT_READY for
 * launcherSelection.clipLauncherSlot.exists once the init-time aliases are installed.
 */
final class SelectionInspectReceiptTest {
    static final class Fixture {
        final Graph g = new Graph();
        final Clip selection;

        Fixture() {
            put("application.projectName", StringValue.class, "MCP TEST Offline");
            put(ProjectIdentity.ROOT + ".channelId", StringValue.class, "root-id");
            put(ProjectIdentity.ROOT + ".exists", BooleanValue.class, true);
            put("tracks.scrollPosition", IntegerValue.class, 0);
            put("cursorTrack.exists", BooleanValue.class, true);
            put("cursorTrack.channelId", StringValue.class, "own-track");
            put("devices.scrollPosition", IntegerValue.class, 0);
            put("launcherSelection.exists", BooleanValue.class, true);
            put("launcherSelection.track.channelId", StringValue.class, "own-track");
            put("launcherSelection.slot.exists", BooleanValue.class, true);
            put("launcherSelection.slot.sceneIndex", IntegerValue.class, 0);
            put("launcherSelection.slot.name", StringValue.class, "");
            Object slotExists = GraphTest.observedValue(BooleanValue.class, true);
            Object slotScene = GraphTest.observedValue(IntegerValue.class, 0);
            Object slotName = GraphTest.observedValue(StringValue.class, "");
            Track owner = (Track)Proxy.newProxyInstance(getClass().getClassLoader(), new Class[]{Track.class}, (p, m, a) -> switch (m.getName()) {
                case "exists" -> g.nodes.get("launcherSelection.exists");
                case "channelId" -> g.nodes.get("launcherSelection.track.channelId");
                case "hashCode" -> System.identityHashCode(p);
                case "equals" -> p == a[0];
                default -> null;
            });
            ClipLauncherSlot slot = (ClipLauncherSlot)Proxy.newProxyInstance(getClass().getClassLoader(), new Class[]{ClipLauncherSlot.class}, (p, m, a) -> switch (m.getName()) {
                case "exists" -> slotExists;
                case "sceneIndex" -> slotScene;
                case "name" -> slotName;
                case "hashCode" -> System.identityHashCode(p);
                case "equals" -> p == a[0];
                default -> null;
            });
            selection = (Clip)Proxy.newProxyInstance(getClass().getClassLoader(), new Class[]{Clip.class}, (p, m, a) -> switch (m.getName()) {
                case "exists" -> g.nodes.get("launcherSelection.exists");
                case "getTrack" -> owner;
                case "clipLauncherSlot" -> slot;
                case "hashCode" -> System.identityHashCode(p);
                case "equals" -> p == a[0];
                default -> null;
            });
            g.nodes.put("launcherSelection", selection);
            g.nodes.put("launcherSelection.track", owner);
        }

        void put(String path, Class<?> type, Object value) {
            g.nodes.put(path, GraphTest.observedValue(type, value));
            g.interestedValues.add((Value)g.nodes.get(path));
            g.bump(path);
        }

        Map<String, Object> inspect() {
            JsonObject request = new JsonObject();
            request.addProperty("op", "inspect");
            request.addProperty("path", "launcherSelection");
            g.evidence = new CommandEvidence.Frame(request);
            try { return g.inspectReceipt("launcherSelection"); } finally { g.evidence = null; }
        }
    }

    static String code(Map<String, Object> result) {
        Object error = result.get("error");
        return error instanceof Map<?, ?> map ? String.valueOf(map.get("code")) : null;
    }

    static void run() {
        Fixture before = new Fixture();
        Map<String, Object> broken = before.inspect();
        // Same failure target as the native receipt builds/full192-music-test-20261220/03-create-clip.json.
        if (Boolean.TRUE.equals(broken.get("verified")) || !"READBACK_FAILED".equals(code(broken)) || !"launcherSelection.clipLauncherSlot.exists".equals(broken.get("target")))
            throw new AssertionError("Unaliased selection inspect did not reproduce the native failure: " + broken);

        Fixture after = new Fixture();
        SelectionNoteBinding.installInspectAliases(after.g, after.selection);
        for (String suffix : List.of("exists", "sceneIndex", "name"))
            if (after.g.revisions.getOrDefault("launcherSelection.clipLauncherSlot." + suffix, 0L) <= 0)
                throw new AssertionError("Alias observer did not publish an initial value: " + suffix);
        Map<String, Object> fixed = after.inspect();
        if (!Boolean.TRUE.equals(fixed.get("verified")))
            throw new AssertionError("Aliased selection inspect not verified: " + fixed);
        if (after.g.nodes.get("launcherSelection.slot.exists") == after.g.nodes.get("launcherSelection.clipLauncherSlot.exists"))
            throw new AssertionError("Fixture must keep the historical .slot receivers separate");
        System.out.println("SelectionInspectReceiptTest PASS: unaliased launcherSelection inspect fails closed; init aliases make the inspect receipt verifiable");
    }
}
