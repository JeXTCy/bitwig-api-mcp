package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.google.gson.JsonObject;
import java.lang.reflect.*;
import java.util.*;

/** Offline API-25 proxy regression for one guarded DevicePresets category-index write. */
public final class DevicePresetsApi25ProxyTest {
    private static final String PROJECT = "Offline Device Presets Proxy Project";
    private static final String ROOT_ID = "offline-preset-root";
    private static final String TRACK_ID = "offline-preset-track";
    private static final String DEVICE_NAME = "Synthetic Device";
    private static final String PREVIOUS_CATEGORY = "Bass";
    private static final String REQUESTED_CATEGORY = "Lead";
    private static final int REQUESTED_INDEX = 1;
    private static final String CATEGORY_PATH = "cursorDevice.presetCategory";

    private static void check(boolean condition, String message) {
        if (!condition) throw new AssertionError(message);
    }

    @SuppressWarnings("unchecked")
    private static <T> T proxy(Class<T> api, InvocationHandler handler) {
        return (T) Proxy.newProxyInstance(DevicePresetsApi25ProxyTest.class.getClassLoader(),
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

    private static void bind(Graph graph, String path, Object value) {
        graph.nodes.put(path, value);
        graph.revisions.put(path, 1L);
    }

    private static final class Fixture {
        final Extension extension;
        final Graph graph;
        final String[] category = {PREVIOUS_CATEGORY};
        final int[] categoryReadsAfterSetter = {0};
        final int[] setterCalls = {0};
        final StringValue categoryGetter;
        final Device cursorDevice;
        final Device deviceProbe;

        Fixture() {
            ControllerHost host = proxy(ControllerHost.class, (p, m, a) -> {
                if (Set.of("toString", "hashCode", "equals").contains(m.getName()))
                    return objectMethod(p, m, a, "synthetic ControllerHost");
                throw new AssertionError("Unexpected host call in offline DevicePresets test: " + m.getName());
            });
            extension = new Extension(new Definition(), host);
            graph = extension.graph;

            StringValue projectName = value(StringValue.class, PROJECT, "synthetic project name");
            StringValue rootChannelId = value(StringValue.class, ROOT_ID, "synthetic root channel id");
            BooleanValue rootExists = value(BooleanValue.class, true, "synthetic root exists");
            extension.application = proxy(Application.class, (p, m, a) -> {
                if (Set.of("toString", "hashCode", "equals").contains(m.getName()))
                    return objectMethod(p, m, a, "synthetic Application");
                if (m.getName().equals("projectName")) return projectName;
                throw new AssertionError("Unexpected Application call: " + m.getName());
            });
            bind(graph, "application.projectName", projectName);
            bind(graph, ProjectIdentity.ROOT + ".channelId", rootChannelId);
            bind(graph, ProjectIdentity.ROOT + ".exists", rootExists);

            StringValue primaryTrackId = value(StringValue.class, TRACK_ID, "synthetic primary track id");
            StringValue probeTrackId = value(StringValue.class, TRACK_ID, "synthetic probe track id");
            BooleanValue primaryExists = value(BooleanValue.class, true, "synthetic primary device exists");
            BooleanValue probeExists = value(BooleanValue.class, true, "synthetic probe device exists");
            cursorDevice = device(true, primaryExists);
            deviceProbe = device(false, probeExists);
            graph.nodes.put(DevicePresets.OWNER, cursorDevice);
            graph.nodes.put("deviceProbe", deviceProbe);

            bind(graph, DevicePresets.OWNER + ".exists", primaryExists);
            bind(graph, DevicePresets.OWNER + ".channel.channelId", primaryTrackId);
            bind(graph, DevicePresets.OWNER + ".channel.exists", value(BooleanValue.class, true, "synthetic primary channel exists"));
            bind(graph, DevicePresets.OWNER + ".position", value(IntegerValue.class, 0, "synthetic primary position"));
            bind(graph, DevicePresets.OWNER + ".isPinned", value(SettableBooleanValue.class, true, "synthetic primary pin"));
            bind(graph, DevicePresets.OWNER + ".equals.deviceProbe", value(BooleanValue.class, true, "synthetic device equality"));
            bind(graph, DevicePresets.OWNER + ".name", value(StringValue.class, DEVICE_NAME, "synthetic device name"));
            bind(graph, DevicePresets.OWNER + ".presetName", value(StringValue.class, "Init Preset", "synthetic preset name"));
            categoryGetter = proxy(StringValue.class, (p, m, a) -> {
                if (Set.of("toString", "hashCode", "equals").contains(m.getName()))
                    return objectMethod(p, m, a, "synthetic preset category getter");
                if (m.getName().equals("get")) {
                    if (setterCalls[0] > 0) categoryReadsAfterSetter[0]++;
                    return category[0];
                }
                throw new AssertionError("Unexpected preset category getter call: " + m.getName());
            });
            bind(graph, CATEGORY_PATH, categoryGetter);
            bind(graph, DevicePresets.OWNER + ".presetCreator", value(StringValue.class, "Synthetic Creator", "synthetic preset creator"));

            bind(graph, "deviceProbe.exists", probeExists);
            bind(graph, "deviceProbe.channel.channelId", probeTrackId);
            bind(graph, "deviceProbe.channel.exists", value(BooleanValue.class, true, "synthetic probe channel exists"));
            bind(graph, "deviceProbe.position", value(IntegerValue.class, 0, "synthetic probe position"));
            bind(graph, "deviceProbe.isPinned", value(SettableBooleanValue.class, true, "synthetic probe pin"));

            graph.presets.observe(graph, "categories", new String[] {PREVIOUS_CATEGORY, REQUESTED_CATEGORY});
        }

        private Device device(boolean primary, BooleanValue exists) {
            return proxy(Device.class, (p, m, a) -> {
                if (Set.of("toString", "hashCode", "equals").contains(m.getName()))
                    return objectMethod(p, m, a, primary ? "synthetic cursor Device" : "synthetic probe Device");
                if (m.getName().equals("exists")) return exists;
                if (primary && m.getName().equals("setPresetCategory")) {
                    check(Arrays.equals(m.getParameterTypes(), new Class<?>[] {int.class}),
                        "Device.setPresetCategory must use the exact API-25 int signature");
                    check(m.getReturnType() == void.class, "Device.setPresetCategory must remain the documented void API call");
                    check(Arrays.equals(a, new Object[] {REQUESTED_INDEX}),
                        "Device.setPresetCategory received the wrong global category index: " + Arrays.toString(a));
                    check(setterCalls[0]++ == 0, "The category index setter must be entered exactly once");
                    category[0] = REQUESTED_CATEGORY;
                    // Simulates the registered preset-category observer revision, not native Bitwig evidence.
                    graph.bump(CATEGORY_PATH);
                    return null;
                }
                throw new AssertionError("Unexpected Device API call: " + m.getName());
            });
        }

        JsonObject request() {
            JsonObject request = new JsonObject();
            request.addProperty("id", "offline-device-preset-category-index");
            request.addProperty("op", "devicePresets");
            request.addProperty("deadline", System.currentTimeMillis() + 30_000);
            request.addProperty("action", "categoryIndex");
            request.addProperty("context", graph.presets.state(graph).get("context").toString());
            request.addProperty("expectedCurrent", PREVIOUS_CATEGORY);
            request.addProperty("expected", REQUESTED_CATEGORY);
            request.addProperty("index", REQUESTED_INDEX);
            request.addProperty("confirm", true);
            request.addProperty("dryRun", false);
            return request;
        }
    }

    public static void main(String[] args) {
        Fixture fixture = new Fixture();
        fixture.extension.execute(fixture.request());
        Extension.Pending pending = fixture.extension.pending;
        check(pending != null, "Extension.execute did not enter the DevicePresets deferred readback path");
        check(fixture.setterCalls[0] == 1, "Expected exactly one Device.setPresetCategory call");
        check(fixture.category[0].equals(REQUESTED_CATEGORY), "Synthetic setter did not update the requested category metadata");

        fixture.extension.pumpTick++;
        check(!pending.check().getAsBoolean(), "One later metadata getter pass must not finish verification");
        fixture.extension.pumpTick++;
        check(pending.check().getAsBoolean(), "Two later metadata getter passes must complete verification");
        Object raw = pending.response().get();
        check(raw instanceof Map<?,?>, "DevicePresets did not produce its metadata receipt");
        Map<?,?> receipt = (Map<?,?>) raw;
        check(Boolean.TRUE.equals(receipt.get("success")) && Boolean.TRUE.equals(receipt.get("verified")),
            "Matching synthetic metadata on two later passes should satisfy only the proxy receipt");
        check(Boolean.TRUE.equals(receipt.get("executed")), "Returned Device setter must be reported as dispatched");
        check("TARGET_METADATA_VERIFIED".equals(receipt.get("state")), "Unexpected DevicePresets terminal state");
        check(((Number) receipt.get("getterPasses")).intValue() == 2,
            "Receipt must report exactly two later metadata getter passes");
        check("public_device_preset_category".equals(receipt.get("verificationScope")),
            "Receipt must limit verification to the category metadata getter");
        check(Boolean.FALSE.equals(receipt.get("presetContentVerified"))
                && Boolean.FALSE.equals(receipt.get("resourceIdentityVerified")),
            "Metadata readback must not claim preset content or resource identity");
        check(!receipt.containsKey("nativeBitwigVerified") && !receipt.containsKey("persistenceVerified")
                && !receipt.containsKey("audioVerified"),
            "A synthetic API proxy must not claim native Bitwig, persistence, or audio verification");
        check(fixture.categoryReadsAfterSetter[0] >= 2,
            "The later receipt must read public preset-category metadata after setter entry");
        check(graphRevision(fixture.graph, CATEGORY_PATH) == 2,
            "Synthetic observer revision must advance once after the setter");
        System.out.println("DevicePresetsApi25ProxyTest PASS: Extension.execute/devicePresets categoryIndex, exact one setPresetCategory(1), two later public metadata reads; synthetic proxy only, no preset-content/native/persistence/audio proof");
    }

    private static long graphRevision(Graph graph, String path) {
        return graph.revisions.getOrDefault(path, 0L);
    }
}
