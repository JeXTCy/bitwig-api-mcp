package de.jextcy.bitwigmcp;

import com.bitwig.extension.callback.*;
import com.bitwig.extension.controller.api.*;
import com.google.gson.JsonObject;
import java.lang.reflect.InvocationHandler;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.util.*;

/** Offline API-25 proxy regression for a guarded parent-device navigation. */
public final class DeviceParentNavigationPositiveSafetyTest {
    private static final String ROOT_ID = "synthetic-root";
    private static final String TRACK_ID = "synthetic-track";
    private static final String SOURCE_NAME = "Nested Instrument";
    private static final String TARGET_NAME = "Parent Instrument";
    private static final String TARGET = "probeChildLayers.0.devices.0";
    private static final String LAYER_ZERO_ID = "11111111-1111-4111-8111-111111111111";
    private static final String LAYER_ONE_ID = "22222222-2222-4222-8222-222222222222";
    private static final String SELECTOR_BUILD = "0000000000000000000000000000000000000000000000000000000000000000";
    private static final String SELECTOR_INSTANCE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

    private static void check(boolean condition, String message) {
        if (!condition) throw new AssertionError(message);
    }

    private static void checkEquals(Object expected, Object actual, String message) {
        if (!Objects.equals(expected, actual)) {
            throw new AssertionError(message + ": expected=" + expected + ", actual=" + actual);
        }
    }

    @SuppressWarnings("unchecked")
    private static <T> T proxy(Class<T> api, InvocationHandler handler) {
        return (T)Proxy.newProxyInstance(
            DeviceParentNavigationPositiveSafetyTest.class.getClassLoader(),
            new Class<?>[] {api}, handler);
    }

    private static Object objectMethod(Object proxy, Method method, Object[] args, String label) {
        return switch (method.getName()) {
            case "toString" -> label;
            case "hashCode" -> System.identityHashCode(proxy);
            case "equals" -> proxy == (args == null ? null : args[0]);
            default -> null;
        };
    }

    private static final class Fixture {
        final Graph graph = new Graph();
        final Map<String,Object> values = new LinkedHashMap<>();
        final Map<String,Object> handles = new LinkedHashMap<>();
        final Map<String,List<Object>> observers = new LinkedHashMap<>();
        final PinnableCursorDevice cursor;
        final PinnableCursorDevice probe;
        ChainSelector chainSelector;
        int parentCalls;
        int chainSelectorSetCalls;
        Integer chainSelectorSetValue;

        Fixture() {
            for (String path : CursorDeviceControls.PATHS) {
                if (isStringPath(path)) {
                    registerValue(path, StringValue.class, stringValue(path));
                } else if (path.endsWith(".position")) {
                    registerValue(path, IntegerValue.class, path.equals("cursorDevice.position") ? 2 : 1);
                } else if (isSettableBooleanPath(path)) {
                    registerValue(path, SettableBooleanValue.class, booleanValue(path));
                } else {
                    registerValue(path, BooleanValue.class, booleanValue(path));
                }
            }

            registerValue("deviceProbe.isNested", BooleanValue.class, true);
            registerValue("deviceProbe.hasLayers", BooleanValue.class, false);
            registerValue("deviceProbe.hasDrumPads", BooleanValue.class, false);
            registerValue("deviceProbe.hasSlots", BooleanValue.class, false);
            registerValue("deviceProbe.slotNames", StringArrayValue.class, new String[] {"Main"});

            registerValue(TARGET + ".exists", BooleanValue.class, true);
            registerValue(TARGET + ".name", StringValue.class, TARGET_NAME);
            registerValue(TARGET + ".position", IntegerValue.class, 1);
            registerValue("cursorDevice.equals." + TARGET, BooleanValue.class, false);

            Channel cursorChannel = channel("cursorDevice.channel");
            Channel probeChannel = channel("deviceProbe.channel");
            CursorTrack cursorTrack = proxy(CursorTrack.class, (p, m, a) -> {
                Object object = objectMethod(p, m, a, "synthetic cursor track");
                if (object != null || Set.of("toString", "hashCode", "equals").contains(m.getName())) return object;
                return switch (m.getName()) {
                    case "channelId" -> handles.get("cursorTrack.channelId");
                    case "exists" -> handles.get("cursorTrack.exists");
                    case "isPinned" -> handles.get("cursorTrack.isPinned");
                    default -> throw new AssertionError("Unexpected CursorTrack API call: " + m.getName());
                };
            });

            probe = proxy(PinnableCursorDevice.class, (p, m, a) -> {
                Object object = objectMethod(p, m, a, "synthetic pinned device probe");
                if (object != null || Set.of("toString", "hashCode", "equals").contains(m.getName())) return object;
                return switch (m.getName()) {
                    case "channel" -> probeChannel;
                    case "exists", "name", "position", "isPinned" -> handles.get("deviceProbe." + m.getName());
                    case "isNested" -> handles.get("deviceProbe.isNested");
                    case "hasLayers" -> handles.get("deviceProbe.hasLayers");
                    case "hasDrumPads" -> handles.get("deviceProbe.hasDrumPads");
                    case "hasSlots" -> handles.get("deviceProbe.hasSlots");
                    case "slotNames" -> handles.get("deviceProbe.slotNames");
                    case "createChainSelector" -> chainSelector;
                    default -> throw new AssertionError("Unexpected probe API call: " + m.getName());
                };
            });

            cursor = proxy(PinnableCursorDevice.class, (p, m, a) -> {
                Object object = objectMethod(p, m, a, "synthetic cursor device");
                if (object != null || Set.of("toString", "hashCode", "equals").contains(m.getName())) return object;
                return switch (m.getName()) {
                    case "channel" -> cursorChannel;
                    case "exists", "name", "position", "isPinned", "isEnabled", "isWindowOpen",
                         "isExpanded", "hasNext", "hasPrevious" -> handles.get("cursorDevice." + m.getName());
                    case "selectParent" -> {
                        parentCalls++;
                        values.put("cursorDevice.name", TARGET_NAME);
                        values.put("cursorDevice.position", 1);
                        values.put(CursorDeviceControls.EQUAL, false);
                        values.put("cursorDevice.equals." + TARGET, true);
                        for (String path : List.of("cursorDevice.name", "cursorDevice.position",
                            CursorDeviceControls.EQUAL, "cursorDevice.equals." + TARGET)) notifyObservers(path);
                        yield null;
                    }
                    default -> throw new AssertionError("Unexpected cursor-device API call: " + m.getName());
                };
            });

            PopupBrowser popup = proxy(PopupBrowser.class, (p, m, a) -> {
                Object object = objectMethod(p, m, a, "synthetic popup browser");
                if (object != null || Set.of("toString", "hashCode", "equals").contains(m.getName())) return object;
                if (m.getName().equals("exists")) return handles.get("popupBrowser.exists");
                throw new AssertionError("Unexpected PopupBrowser API call: " + m.getName());
            });

            graph.nodes.put("cursorTrack", cursorTrack);
            graph.nodes.put("cursorDevice", cursor);
            graph.nodes.put("cursorDevice.channel", cursorChannel);
            graph.nodes.put("deviceProbe", probe);
            graph.nodes.put("deviceProbe.channel", probeChannel);
            graph.nodes.put("popupBrowser", popup);
            graph.nodes.put(TARGET, proxy(Device.class, (p, m, a) -> {
                Object object = objectMethod(p, m, a, "synthetic parent target device");
                if (object != null || Set.of("toString", "hashCode", "equals").contains(m.getName())) return object;
                return switch (m.getName()) {
                    case "exists", "name", "position" -> handles.get(TARGET + "." + m.getName());
                    default -> throw new AssertionError("Unexpected target Device API call: " + m.getName());
                };
            }));

            Map<String,Object> refs = new LinkedHashMap<>();
            for (String key : DeviceContainerNavigation.FEATURES) refs.put("deviceProbe." + key, handles.get("deviceProbe." + key));
            refs.put(TARGET, graph.nodes.get(TARGET));
            refs.put(TARGET + ".exists", handles.get(TARGET + ".exists"));
            refs.put(TARGET + ".name", handles.get(TARGET + ".name"));
            refs.put(TARGET + ".position", handles.get(TARGET + ".position"));
            refs.put("cursorDevice.equals." + TARGET, handles.get("cursorDevice.equals." + TARGET));
            graph.deviceContainerBindings = new DeviceContainerNavigation.Bindings(cursor, probe, Map.copyOf(refs));
        }

        private String stringValue(String path) {
            return switch (path) {
                case "application.projectName" -> "Synthetic Parent Navigation Project";
                case ProjectIdentity.ROOT + ".channelId" -> ROOT_ID;
                case "cursorTrack.channelId", "cursorDevice.channel.channelId", "deviceProbe.channel.channelId" -> TRACK_ID;
                case "cursorDevice.name" -> SOURCE_NAME;
                case "deviceProbe.name" -> "Pinned Probe";
                default -> throw new AssertionError("No synthetic StringValue configured for " + path);
            };
        }

        private boolean booleanValue(String path) {
            return switch (path) {
                case ProjectIdentity.ROOT + ".exists", "transport.exists", "cursorTrack.exists", "cursorTrack.isPinned",
                     "cursorDevice.exists", "cursorDevice.channel.exists", "cursorDevice.isPinned", "cursorDevice.isEnabled", "cursorDevice.isExpanded",
                     "cursorDevice.hasNext", "cursorDevice.hasPrevious", "deviceProbe.exists", "deviceProbe.channel.exists", "deviceProbe.isPinned",
                     CursorDeviceControls.EQUAL -> true;
                case "popupBrowser.exists", "cursorDevice.isWindowOpen", "transport.isPlaying",
                     "transport.isArrangerRecordEnabled", "transport.isArrangerAutomationWriteEnabled",
                     "transport.isClipLauncherAutomationWriteEnabled" -> false;
                default -> throw new AssertionError("No synthetic BooleanValue configured for " + path);
            };
        }

        private boolean isStringPath(String path) {
            return path.equals("application.projectName") || path.endsWith(".channelId")
                || path.equals("cursorDevice.name") || path.equals("deviceProbe.name");
        }

        private boolean isSettableBooleanPath(String path) {
            return Set.of("transport.isPlaying", "transport.isArrangerRecordEnabled",
                "transport.isArrangerAutomationWriteEnabled", "transport.isClipLauncherAutomationWriteEnabled",
                "cursorTrack.isPinned", "cursorDevice.isPinned", "cursorDevice.isEnabled",
                "cursorDevice.isWindowOpen", "cursorDevice.isExpanded", "deviceProbe.isPinned").contains(path);
        }

        private Channel channel(String path) {
            return proxy(Channel.class, (p, m, a) -> {
                Object object = objectMethod(p, m, a, "synthetic " + path);
                if (object != null || Set.of("toString", "hashCode", "equals").contains(m.getName())) return object;
                return switch (m.getName()) {
                    case "channelId" -> handles.get(path + ".channelId");
                    case "exists" -> handles.get(path + ".exists");
                    default -> throw new AssertionError("Unexpected Channel API call for " + path + ": " + m.getName());
                };
            });
        }

        private <T> T registerValue(String path, Class<T> api, Object initial) {
            values.put(path, initial);
            observers.put(path, new ArrayList<>());
            T handle = proxy(api, (p, m, a) -> {
                Object object = objectMethod(p, m, a, "synthetic " + api.getSimpleName() + " " + path);
                if (object != null || Set.of("toString", "hashCode", "equals").contains(m.getName())) return object;
                return switch (m.getName()) {
                    case "get", "getRaw" -> values.get(path);
                    case "markInterested" -> null;
                    case "addValueObserver" -> { observers.get(path).add(a[0]); yield null; }
                    case "set" -> {
                        if (api != SettableIntegerValue.class || !path.equals(ChainSelectorControl.INDEX)
                            || a == null || a.length != 1 || !(a[0] instanceof Integer)) {
                            throw new AssertionError("Unexpected typed setter for " + path);
                        }
                        chainSelectorSetCalls++;
                        chainSelectorSetValue = (Integer)a[0];
                        yield null;
                    }
                    default -> throw new AssertionError("Unexpected " + api.getSimpleName() + " call for " + path + ": " + m.getName());
                };
            });
            handles.put(path, handle);
            graph.nodes.put(path, handle);
            graph.interestedValues.add((Value)handle);
            graph.revisions.put(path, 1L);
            if (handle instanceof BooleanValue value) value.addValueObserver((BooleanValueChangedCallback)x -> graph.bump(path));
            else if (handle instanceof IntegerValue value) value.addValueObserver((IntegerValueChangedCallback)x -> graph.bump(path));
            else if (handle instanceof StringValue value) value.addValueObserver((StringValueChangedCallback)x -> graph.bump(path));
            else if (handle instanceof StringArrayValue value) value.addValueObserver((StringArrayValueChangedCallback)x -> graph.bump(path));
            return handle;
        }

        private void notifyObservers(String path) {
            Object current = values.get(path);
            for (Object observer : List.copyOf(observers.get(path))) {
                if (observer instanceof BooleanValueChangedCallback callback) callback.valueChanged((Boolean)current);
                else if (observer instanceof IntegerValueChangedCallback callback) callback.valueChanged((Integer)current);
                else if (observer instanceof StringValueChangedCallback callback) callback.valueChanged((String)current);
                else throw new AssertionError("Unexpected synthetic observer type: " + observer.getClass());
            }
        }
    }

    private static void positiveContainerStateReads() {
        Fixture featureFixture = new Fixture();
        JsonObject featureRequest = new JsonObject();
        featureRequest.addProperty("op", "deviceContainerNavigation");
        featureRequest.addProperty("action", "state");
        featureRequest.addProperty("kind", "features");
        DeviceContainerNavigation.Operation featureOperation = new DeviceContainerNavigation.Operation(
            featureFixture.graph, featureRequest, 10);
        Map<String,Object> featureReceipt = featureOperation.result();
        check(Boolean.TRUE.equals(featureReceipt.get("success")),
            "Synthetic device-container feature state should complete successfully: " + featureReceipt);
        check(Boolean.TRUE.equals(featureReceipt.get("verified")),
            "Feature state should be independently stable across the operation's two snapshots");
        check(Boolean.FALSE.equals(featureReceipt.get("executed")),
            "Feature state read must not dispatch a cursor mutation");
        checkEquals("OBSERVED_STATE_READ", featureReceipt.get("state"),
            "Feature state should identify a read-only result");
        checkEquals(2, featureReceipt.get("getterPasses"),
            "Feature state should require two same-context getter frames");
        @SuppressWarnings("unchecked") Map<String,Object> featureData = (Map<String,Object>)featureReceipt.get("actual");
        check(Boolean.TRUE.equals(featureData.get("deviceProbe.isNested")),
            "Feature read must retain the observed nested-device flag");
        checkEquals(List.of("Main"), featureData.get("deviceProbe.slotNames"),
            "Feature read must retain the observed slot-name array");

        Fixture windowFixture = new Fixture();
        windowFixture.values.put("deviceProbe.hasLayers", true);
        windowFixture.notifyObservers("deviceProbe.hasLayers");
        windowFixture.registerValue("probeChildLayers.exists", BooleanValue.class, true);
        windowFixture.registerValue("probeChildLayers.itemCount", IntegerValue.class, 2);
        windowFixture.registerValue("probeChildLayers.scrollPosition", SettableIntegerValue.class, 0);
        DeviceLayerBank layerBank = proxy(DeviceLayerBank.class, (p, m, a) -> {
            Object object = objectMethod(p, m, a, "synthetic probe-owned layer bank");
            if (object != null || Set.of("toString", "hashCode", "equals").contains(m.getName())) return object;
            return switch (m.getName()) {
                case "exists" -> windowFixture.handles.get("probeChildLayers.exists");
                case "itemCount" -> windowFixture.handles.get("probeChildLayers.itemCount");
                case "scrollPosition" -> windowFixture.handles.get("probeChildLayers.scrollPosition");
                case "getCapacityOfBank" -> 8;
                default -> throw new AssertionError("Unexpected layer-bank API call: " + m.getName());
            };
        });
        windowFixture.graph.nodes.put("probeChildLayers", layerBank);

        JsonObject windowRequest = new JsonObject();
        windowRequest.addProperty("op", "deviceContainerWindow");
        windowRequest.addProperty("action", "state");
        windowRequest.addProperty("kind", "layer");
        windowRequest.addProperty("scope", "containers");
        windowRequest.addProperty("includeItems", false);
        DeviceContainerWindow.Operation windowOperation = new DeviceContainerWindow.Operation(
            windowFixture.graph, windowRequest, 20);
        Map<String,Object> windowReceipt = windowOperation.result();
        check(Boolean.TRUE.equals(windowReceipt.get("success")),
            "Synthetic layer-container window metadata should complete successfully: " + windowReceipt);
        check(Boolean.TRUE.equals(windowReceipt.get("verified")),
            "Window metadata should be stable across the operation's two snapshots");
        check(Boolean.FALSE.equals(windowReceipt.get("executed")),
            "Window state read must not dispatch a scroll setter");
        checkEquals("OBSERVED_STATE_READ", windowReceipt.get("state"),
            "Window state should identify a read-only result");
        checkEquals(2, windowReceipt.get("getterPasses"),
            "Window state should require two matching getter frames");
        @SuppressWarnings("unchecked") Map<String,Object> windowData = (Map<String,Object>)windowReceipt.get("actual");
        checkEquals("probeChildLayers", windowData.get("bankPath"),
            "Window read must bind the probe-owned layer bank");
        checkEquals(8, windowData.get("capacity"), "Window metadata should report the observed bank capacity");
        checkEquals(2, windowData.get("totalCount"), "Window metadata should preserve observed count");
        checkEquals(0, windowData.get("offset"), "Window metadata should preserve observed scroll offset");
        check(windowData.get("items") == null,
            "includeItems=false must not infer or fetch recycled child metadata");
        System.out.println("DeviceParentNavigationPositiveSafetyTest PASS: parent dispatch plus stable feature/window state reads");
    }

    private static <T> void ensureValue(Fixture fixture, String path, Class<T> api, Object initial) {
        if (!fixture.handles.containsKey(path)) fixture.registerValue(path, api, initial);
    }

    private static void installChainSelectorFixture(Fixture fixture) {
        ensureValue(fixture, "application.projectName", StringValue.class, "Synthetic Parent Navigation Project");
        ensureValue(fixture, ProjectIdentity.ROOT + ".channelId", StringValue.class, ROOT_ID);
        ensureValue(fixture, ProjectIdentity.ROOT + ".exists", BooleanValue.class, true);
        ensureValue(fixture, "transport.exists", BooleanValue.class, true);
        ensureValue(fixture, "transport.isPlaying", SettableBooleanValue.class, false);
        ensureValue(fixture, "transport.isArrangerRecordEnabled", SettableBooleanValue.class, false);
        ensureValue(fixture, "transport.isArrangerOverdubEnabled", SettableBooleanValue.class, false);
        ensureValue(fixture, "transport.isClipLauncherOverdubEnabled", SettableBooleanValue.class, false);
        ensureValue(fixture, "transport.isArrangerAutomationWriteEnabled", SettableBooleanValue.class, false);
        ensureValue(fixture, "transport.isClipLauncherAutomationWriteEnabled", SettableBooleanValue.class, false);
        ensureValue(fixture, ChainSelectorControl.PREFIX + ".exists", BooleanValue.class, true);
        ensureValue(fixture, ChainSelectorControl.INDEX, SettableIntegerValue.class, 0);
        ensureValue(fixture, ChainSelectorControl.COUNT, IntegerValue.class, 2);
        ensureValue(fixture, ChainSelectorControl.ACTIVE + ".exists", BooleanValue.class, true);
        ensureValue(fixture, ChainSelectorControl.ACTIVE + ".name", SettableStringValue.class, "Selector Layer Zero");
        ensureValue(fixture, ChainSelectorControl.ACTIVE + ".channelId", StringValue.class, LAYER_ZERO_ID);

        fixture.values.put("deviceProbe.hasLayers", true);
        fixture.notifyObservers("deviceProbe.hasLayers");
        fixture.registerValue("probeChildLayers.exists", BooleanValue.class, true);
        fixture.registerValue("probeChildLayers.itemCount", IntegerValue.class, 2);
        fixture.registerValue("probeChildLayers.scrollPosition", SettableIntegerValue.class, 0);
        DeviceLayer[] layers = new DeviceLayer[2];
        String[] names = {"Selector Layer Zero", "Selector Layer One"};
        String[] ids = {LAYER_ZERO_ID, LAYER_ONE_ID};
        for (int i = 0; i < layers.length; i++) {
            String path = "probeChildLayers." + i;
            fixture.registerValue(path + ".exists", BooleanValue.class, true);
            fixture.registerValue(path + ".name", SettableStringValue.class, names[i]);
            fixture.registerValue(path + ".channelId", StringValue.class, ids[i]);
            final String itemPath = path;
            layers[i] = proxy(DeviceLayer.class, (p, m, a) -> {
                Object object = objectMethod(p, m, a, "synthetic " + itemPath + " layer channel");
                if (object != null || Set.of("toString", "hashCode", "equals").contains(m.getName())) return object;
                return switch (m.getName()) {
                    case "exists" -> fixture.handles.get(itemPath + ".exists");
                    case "name" -> fixture.handles.get(itemPath + ".name");
                    case "channelId" -> fixture.handles.get(itemPath + ".channelId");
                    default -> throw new AssertionError("Unexpected layer Channel call for " + itemPath + ": " + m.getName());
                };
            });
            fixture.graph.nodes.put(path, layers[i]);
        }

        DeviceLayerBank layerBank = proxy(DeviceLayerBank.class, (p, m, a) -> {
            Object object = objectMethod(p, m, a, "synthetic complete two-layer probe bank");
            if (object != null || Set.of("toString", "hashCode", "equals").contains(m.getName())) return object;
            return switch (m.getName()) {
                case "exists" -> fixture.handles.get("probeChildLayers.exists");
                case "itemCount" -> fixture.handles.get("probeChildLayers.itemCount");
                case "scrollPosition" -> fixture.handles.get("probeChildLayers.scrollPosition");
                case "getCapacityOfBank" -> 8;
                case "getItemAt" -> {
                    int index = (Integer)a[0];
                    yield index >= 0 && index < layers.length ? layers[index] : null;
                }
                default -> throw new AssertionError("Unexpected DeviceLayerBank call: " + m.getName());
            };
        });
        fixture.graph.nodes.put("probeChildLayers", layerBank);

        Application application = proxy(Application.class, (p, m, a) -> {
            Object object = objectMethod(p, m, a, "synthetic selector Application");
            if (object != null || Set.of("toString", "hashCode", "equals").contains(m.getName())) return object;
            if (m.getName().equals("projectName")) return fixture.handles.get("application.projectName");
            throw new AssertionError("Unexpected Application API call: " + m.getName());
        });
        Channel root = proxy(Channel.class, (p, m, a) -> {
            Object object = objectMethod(p, m, a, "synthetic selector root Channel");
            if (object != null || Set.of("toString", "hashCode", "equals").contains(m.getName())) return object;
            return switch (m.getName()) {
                case "channelId" -> fixture.handles.get(ProjectIdentity.ROOT + ".channelId");
                case "exists" -> fixture.handles.get(ProjectIdentity.ROOT + ".exists");
                default -> throw new AssertionError("Unexpected root Channel API call: " + m.getName());
            };
        });
        Transport transport = proxy(Transport.class, (p, m, a) -> {
            Object object = objectMethod(p, m, a, "synthetic selector Transport");
            if (object != null || Set.of("toString", "hashCode", "equals").contains(m.getName())) return object;
            String path = "transport." + m.getName();
            if (fixture.handles.containsKey(path)) return fixture.handles.get(path);
            throw new AssertionError("Unexpected Transport API call: " + m.getName());
        });
        fixture.graph.nodes.put("application", application);
        fixture.graph.nodes.put(ProjectIdentity.ROOT, root);
        fixture.graph.nodes.put("transport", transport);

        DeviceLayer activeLayer = proxy(DeviceLayer.class, (p, m, a) -> {
            Object object = objectMethod(p, m, a, "synthetic active selector layer");
            if (object != null || Set.of("toString", "hashCode", "equals").contains(m.getName())) return object;
            return switch (m.getName()) {
                case "exists" -> fixture.handles.get(ChainSelectorControl.ACTIVE + ".exists");
                case "name" -> fixture.handles.get(ChainSelectorControl.ACTIVE + ".name");
                case "channelId" -> fixture.handles.get(ChainSelectorControl.ACTIVE + ".channelId");
                default -> throw new AssertionError("Unexpected active DeviceLayer API call: " + m.getName());
            };
        });
        fixture.chainSelector = proxy(ChainSelector.class, (p, m, a) -> {
            Object object = objectMethod(p, m, a, "synthetic ChainSelector");
            if (object != null || Set.of("toString", "hashCode", "equals").contains(m.getName())) return object;
            return switch (m.getName()) {
                case "exists" -> fixture.handles.get(ChainSelectorControl.PREFIX + ".exists");
                case "activeChainIndex" -> fixture.handles.get(ChainSelectorControl.INDEX);
                case "chainCount" -> fixture.handles.get(ChainSelectorControl.COUNT);
                case "activeChain" -> activeLayer;
                default -> throw new AssertionError("Unexpected ChainSelector API call: " + m.getName());
            };
        });
        ChainSelectorControl.install(fixture.graph);
        check(fixture.graph.chainSelectorBinding != null,
            "The real ChainSelectorControl.install path should bind the offline API-25 proxies: " + fixture.graph.initializationWarnings);
    }

    private static Map<?,?> requireMap(Object value, String message) {
        check(value instanceof Map<?,?>, message + " should be a map: " + value);
        return (Map<?,?>)value;
    }

    private static void checkSelectorGuards(Map<String,Object> receipt, String phase) {
        Map<?,?> evidence = requireMap(receipt.get("guardCallEvidence"), phase + " guard-call evidence");
        check(Boolean.TRUE.equals(evidence.get("available")), phase + " should retain public API guard-frame evidence");
        checkEquals(evidence.get("entered"), evidence.get("returned"), phase + " guard calls should all return");
        check(evidence.get("entered") instanceof Number && ((Number)evidence.get("entered")).intValue() >= 17,
            phase + " should execute the complete selector, project, root, and transport getter set");
        check(Boolean.TRUE.equals(evidence.get("effectsTruncated")),
            phase + " should report the existing 16-effect evidence cap rather than imply complete per-call logging");
        Object rawEffects = evidence.get("effects");
        check(rawEffects instanceof List<?>, phase + " guard evidence should include individual API calls");
        List<?> effects = (List<?>)rawEffects;
        List<List<String>> required = List.of(
            List.of("application.projectName", "Application.projectName()"),
            List.of(ProjectIdentity.ROOT + ".channelId", "Channel.channelId()"),
            List.of(ProjectIdentity.ROOT + ".exists", "ObjectProxy.exists()"),
            List.of("transport.exists", "ObjectProxy.exists()"),
            List.of("transport.isPlaying", "Transport.isPlaying()"),
            List.of("transport.isArrangerRecordEnabled", "Transport.isArrangerRecordEnabled()"),
            List.of("transport.isArrangerOverdubEnabled", "Transport.isArrangerOverdubEnabled()"),
            List.of("transport.isClipLauncherOverdubEnabled", "Transport.isClipLauncherOverdubEnabled()"),
            List.of("transport.isArrangerAutomationWriteEnabled", "Transport.isArrangerAutomationWriteEnabled()"));
        for (List<String> expected : required) {
            boolean found = effects.stream().anyMatch(effect -> effect instanceof Map<?,?> call
                && Objects.equals(expected.get(0), call.get("target"))
                && Objects.equals(expected.get(1), call.get("apiCall"))
                && Boolean.TRUE.equals(call.get("returned")));
            check(found, phase + " must invoke and return guard getter " + expected);
        }
    }

    private static void checkTransportGuardsFalse(Map<?,?> values, String phase) {
        for (String path : List.of("transport.isPlaying", "transport.isArrangerRecordEnabled",
            "transport.isArrangerOverdubEnabled", "transport.isClipLauncherOverdubEnabled",
            "transport.isArrangerAutomationWriteEnabled", "transport.isClipLauncherAutomationWriteEnabled")) {
            checkEquals(Boolean.FALSE, values.get(path), phase + " must observe a false transport guard at " + path);
        }
    }

    private static void positiveChainSelectorSelection() {
        Fixture fixture = new Fixture();
        installChainSelectorFixture(fixture);

        JsonObject stateRequest = new JsonObject();
        stateRequest.addProperty("op", "chainSelector");
        stateRequest.addProperty("action", "state");
        ChainSelectorControl.Operation initialState = new ChainSelectorControl.Operation(
            fixture.graph, stateRequest, 20, SELECTOR_BUILD, SELECTOR_INSTANCE);
        Map<String,Object> initialReceipt = initialState.result();
        check(Boolean.TRUE.equals(initialReceipt.get("success")) && Boolean.TRUE.equals(initialReceipt.get("verified")),
            "A fresh selector state read should establish the command context: " + initialReceipt);
        checkEquals("OBSERVED_STATE_READ", initialReceipt.get("state"), "Initial selector read should be identified as read-only");
        checkSelectorGuards(initialReceipt, "Initial state frame");
        String context = (String)initialReceipt.get("context");
        check(context != null && !context.isBlank(), "Initial selector state must return a fresh context token");

        JsonObject request = new JsonObject();
        request.addProperty("op", "chainSelector");
        request.addProperty("action", "select");
        request.addProperty("context", context);
        JsonObject scope = new JsonObject();
        scope.addProperty("project", "Synthetic Parent Navigation Project");
        scope.addProperty("projectRootId", ROOT_ID);
        scope.addProperty("buildId", SELECTOR_BUILD);
        scope.addProperty("extensionInstanceId", SELECTOR_INSTANCE);
        request.add("expectedScope", scope);
        request.addProperty("expectedCurrentIndex", 0);
        request.addProperty("index", 1);
        request.addProperty("expectedLayerId", LAYER_ONE_ID);
        request.addProperty("expectedLayerName", "Selector Layer One");
        request.addProperty("confirm", true);
        request.addProperty("allowUnverifiedAudibleImpact", true);
        request.addProperty("acknowledgeActiveChainChange", true);
        request.addProperty("acknowledgeNoAutomaticRollback", true);

        CommandEvidence.Frame mutation = new CommandEvidence.Frame(request);
        fixture.graph.evidence = mutation;
        ChainSelectorControl.Operation selection = new ChainSelectorControl.Operation(
            fixture.graph, request, 30, SELECTOR_BUILD, SELECTOR_INSTANCE);
        check(!selection.done && selection.failure == null,
            "The positive selector operation should remain pending after its one typed dispatch: " + selection.failure);
        checkEquals(1, fixture.chainSelectorSetCalls, "Preflight should dispatch exactly one typed active-index setter");
        checkEquals(Integer.valueOf(1), fixture.chainSelectorSetValue, "The only typed setter must request index 1");
        checkEquals(1, mutation.entered, "The mutation frame should contain one entered typed setter");
        checkEquals(1, mutation.returned, "The mutation frame should contain one returned typed setter");
        checkEquals(1, mutation.effects.size(), "No other mutation API call should enter the mutation frame");
        checkEquals("chainSelector.activeChainIndex", mutation.effects.get(0).get("target"),
            "The sole typed mutation should target the active chain index");
        checkEquals("SettableIntegerValue.set(int)", mutation.effects.get(0).get("apiCall"),
            "The sole typed mutation should use the typed integer setter");

        check(!selection.advance(31), "No callback means the selection must remain unverified");
        checkEquals(0, fixture.values.get(ChainSelectorControl.INDEX), "The delayed fixture must not apply the index inline");
        fixture.values.put(ChainSelectorControl.INDEX, 1);
        fixture.notifyObservers(ChainSelectorControl.INDEX);
        check(!selection.advance(32), "The index callback alone must not verify the active layer identity");
        fixture.values.put(ChainSelectorControl.ACTIVE + ".channelId", LAYER_ONE_ID);
        fixture.notifyObservers(ChainSelectorControl.ACTIVE + ".channelId");
        check(!selection.advance(33), "The channel-ID callback alone must not verify the active layer name");
        fixture.values.put(ChainSelectorControl.ACTIVE + ".name", "Selector Layer One");
        fixture.notifyObservers(ChainSelectorControl.ACTIVE + ".name");
        check(!selection.advance(34), "The first matching later frame must not complete two-frame verification");
        check(!selection.done && !selection.verified, "Exactly one matching later frame should remain pending");
        check(selection.advance(35), "The second later stable matching frame should verify selection");

        Map<String,Object> selectionReceipt = selection.result();
        check(Boolean.TRUE.equals(selectionReceipt.get("success")) && Boolean.TRUE.equals(selectionReceipt.get("verified")),
            "The delayed observer sequence should verify the requested active layer: " + selectionReceipt);
        checkEquals("TARGET_STATE_VERIFIED", selectionReceipt.get("state"), "The receipt should identify later target-state verification");
        checkEquals(2, selectionReceipt.get("getterPasses"), "Verification should require two later stable matching frames");
        checkEquals(1, fixture.chainSelectorSetCalls, "Later frames must not retry the typed active-index setter");
        checkEquals(1, mutation.entered, "Later readback must not add mutation calls");
        check(Boolean.TRUE.equals(selectionReceipt.get("noAutomaticRetry")), "The operation should declare no automatic retry");
        check(Boolean.FALSE.equals(selectionReceipt.get("automaticRollback")), "The operation should declare no rollback");
        check(Boolean.FALSE.equals(selectionReceipt.get("audioVerified")), "Proxy selector verification must not claim audio verification");
        check(Boolean.FALSE.equals(selectionReceipt.get("persistenceVerified")), "Proxy selector verification must not claim persistence");
        check(Boolean.FALSE.equals(selectionReceipt.get("undoVerified")), "Proxy selector verification must not claim undo state");
        check(Boolean.FALSE.equals(selectionReceipt.get("devicePersistentIdKnown")), "Proxy selector verification must not claim persistent device identity");
        for (String nativeClaim : List.of("nativeVerified", "nativeStateVerified", "bitwigStateVerified")) {
            check(!selectionReceipt.containsKey(nativeClaim), "Proxy selector verification must not expose a native-state claim: " + nativeClaim);
        }
        checkSelectorGuards(selectionReceipt, "Selector guard and later-readback frames");
        Map<?,?> selectedActual = requireMap(selectionReceipt.get("actual"), "Selection later readback");
        Map<?,?> selectedValues = requireMap(selectedActual.get("values"), "Selection later values");
        checkTransportGuardsFalse(selectedValues, "Selection later readback");
        checkEquals(1, selectedValues.get(ChainSelectorControl.INDEX), "Later readback should observe active index 1");
        checkEquals(LAYER_ONE_ID, selectedValues.get(ChainSelectorControl.ACTIVE + ".channelId"),
            "Later readback should observe the requested channel ID");
        checkEquals("Selector Layer One", selectedValues.get(ChainSelectorControl.ACTIVE + ".name"),
            "Later readback should observe the requested layer name");

        fixture.graph.evidence = null;
        ChainSelectorControl.Operation separateReadback = new ChainSelectorControl.Operation(
            fixture.graph, stateRequest, 40, SELECTOR_BUILD, SELECTOR_INSTANCE);
        Map<String,Object> readbackReceipt = separateReadback.result();
        check(Boolean.TRUE.equals(readbackReceipt.get("success")) && Boolean.TRUE.equals(readbackReceipt.get("verified")),
            "A separate action=state read should independently confirm the selected layer: " + readbackReceipt);
        checkEquals("OBSERVED_STATE_READ", readbackReceipt.get("state"), "Separate readback should remain a read-only state result");
        check(!Objects.equals(context, readbackReceipt.get("context")), "Separate state read should issue a fresh context token");
        checkSelectorGuards(readbackReceipt, "Separate state-readback frame");
        Map<?,?> readbackActual = requireMap(readbackReceipt.get("actual"), "Separate selector state readback");
        Map<?,?> readbackValues = requireMap(readbackActual.get("values"), "Separate selector state values");
        checkTransportGuardsFalse(readbackValues, "Separate state readback");
        checkEquals(1, readbackValues.get(ChainSelectorControl.INDEX), "Separate state readback should show index 1");
        checkEquals(LAYER_ONE_ID, readbackValues.get(ChainSelectorControl.ACTIVE + ".channelId"),
            "Separate state readback should show the selected layer ID");
        checkEquals("Selector Layer One", readbackValues.get(ChainSelectorControl.ACTIVE + ".name"),
            "Separate state readback should show the selected layer name");
        Map<?,?> readbackWindow = requireMap(readbackActual.get("layerWindow"), "Separate two-layer probe window");
        Object rawItems = readbackWindow.get("items");
        check(rawItems instanceof List<?>, "The separate readback should include every visible probe layer");
        List<?> items = (List<?>)rawItems;
        checkEquals(2, items.size(), "The complete two-layer probe bank should remain visible");
        Map<?,?> firstLayer = requireMap(items.get(0), "Neighboring layer zero row");
        Map<?,?> secondLayer = requireMap(items.get(1), "Selected layer one row");
        checkEquals(0, firstLayer.get("index"), "The neighboring layer should keep its original index");
        checkEquals(LAYER_ZERO_ID, firstLayer.get("channelId"), "The neighboring layer ID must remain unchanged");
        checkEquals("Selector Layer Zero", firstLayer.get("name"), "The neighboring layer name must remain unchanged");
        checkEquals(1, secondLayer.get("index"), "The target layer should retain its original bank index");
        checkEquals(LAYER_ONE_ID, secondLayer.get("channelId"), "The target row should retain the selected layer ID");
        checkEquals("Selector Layer One", secondLayer.get("name"), "The target row should retain the selected layer name");
        checkEquals(1, fixture.chainSelectorSetCalls, "Separate readback must not retry or roll back the selector");
        check(Boolean.FALSE.equals(readbackReceipt.get("executed")), "Separate state readback should make no mutation claim");
        System.out.println("DeviceParentNavigationPositiveSafetyTest PASS: ChainSelectorControl delayed observer selection plus separate two-layer state readback");
    }

    public static void main(String[] args) {
        Fixture fixture = new Fixture();
        JsonObject selector = new JsonObject();
        selector.addProperty("kind", "parent");
        selector.addProperty("targetPath", TARGET);
        DeviceContainerNavigation.Sample before = DeviceContainerNavigation.snapshot(
            fixture.graph, new CommandEvidence.Frame(new JsonObject()), selector, false);
        check(Boolean.TRUE.equals(before.data.get("deviceProbe.isNested")), "Fixture must establish a nested source device");
        checkEquals(TARGET_NAME, before.name, "Preflight must bind the observed parent target name");
        checkEquals(1, before.position, "Preflight must bind the observed parent target position");

        JsonObject request = new JsonObject();
        request.addProperty("op", "deviceContainerNavigation");
        request.addProperty("action", "parent");
        request.addProperty("kind", "parent");
        request.addProperty("targetPath", TARGET);
        request.addProperty("context", before.context);
        request.addProperty("expectedName", TARGET_NAME);
        request.addProperty("expectedPosition", 1);
        request.addProperty("confirm", true);
        request.addProperty("acknowledgeCursorRetarget", true);

        CommandEvidence.Frame mutation = new CommandEvidence.Frame(request);
        fixture.graph.evidence = mutation;
        DeviceContainerNavigation.Operation operation = new DeviceContainerNavigation.Operation(fixture.graph, request, 10);
        Map<String,Object> dispatched = operation.result();
        check(Boolean.FALSE.equals(dispatched.get("success")), "A dispatched navigation must remain unverified before later readback");
        check(Boolean.TRUE.equals(dispatched.get("executed")), "The synthetic public API call should be known to have returned");
        checkEquals(1, fixture.parentCalls, "Exactly one public selectParent call should be dispatched");
        checkEquals(1, mutation.entered, "Mutation evidence should contain one entered API call");
        checkEquals(1, mutation.returned, "Mutation evidence should contain one returned API call");
        checkEquals("CursorDevice.selectParent()", mutation.effects.get(0).get("apiCall"), "The expected public API method should be called");

        check(!operation.advance(11), "The first matching later snapshot should not finish the two-frame verification");
        check(!Boolean.TRUE.equals(operation.result().get("verified")), "One later matching snapshot is not sufficient");
        check(operation.advance(12), "The second matching later snapshot should finish verification: " + operation.result());
        Map<String,Object> receipt = operation.result();

        check(Boolean.TRUE.equals(receipt.get("success")), "Synthetic parent navigation should verify successfully: " + receipt);
        check(Boolean.TRUE.equals(receipt.get("verified")), "Receipt must mark the later target state verified");
        checkEquals("TARGET_STATE_VERIFIED", receipt.get("state"), "Receipt state should distinguish readback from dispatch");
        checkEquals(2, receipt.get("getterPasses"), "Exactly two later stable frames are required");
        checkEquals("later_readback", receipt.get("actualSnapshotPhase"), "Verification must use later readback");
        check(Boolean.TRUE.equals(receipt.get("targetDeviceEqualityVerified")), "The expected parent target must be independently equal to the cursor");
        checkEquals(TARGET_NAME, fixture.values.get("cursorDevice.name"), "Cursor name should match the parent device after the proxy call");
        checkEquals(1, fixture.values.get("cursorDevice.position"), "Cursor position should match the parent device after the proxy call");
        check(Boolean.FALSE.equals(fixture.values.get(CursorDeviceControls.EQUAL)), "Pinned probe equality must move away from the original child");
        check(Boolean.TRUE.equals(fixture.values.get("cursorDevice.equals." + TARGET)), "Exact target equality must be observed after navigation");
        checkEquals(1, fixture.parentCalls, "Readback must not retry the navigation call");
        check(Boolean.FALSE.equals(receipt.get("automaticRollback")), "No rollback should be inferred or performed");
        check(Boolean.FALSE.equals(receipt.get("audioVerified")), "Proxy cursor readback is not audio verification");
        check(Boolean.FALSE.equals(receipt.get("undoVerified")), "Proxy cursor readback is not undo verification");
        checkEquals(1, fixture.parentCalls, "Parent navigation remains a single dispatch after all read paths");
        positiveContainerStateReads();
        positiveChainSelectorSelection();
    }
}
