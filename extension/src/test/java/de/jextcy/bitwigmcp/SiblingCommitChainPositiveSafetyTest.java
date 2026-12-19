package de.jextcy.bitwigmcp;

import com.bitwig.extension.callback.*;
import com.bitwig.extension.controller.api.*;
import com.google.gson.JsonObject;
import java.lang.reflect.Proxy;
import java.util.*;

/** Offline API-25 proxy readback for the complete, init-bound sibling chain. */
public final class SiblingCommitChainPositiveSafetyTest {
    private static final String ROOT = ProjectIdentity.ROOT;
    private static final int CAPACITY = SiblingCommitChain.CAPACITY;
    private static int assertions;

    private static void check(boolean condition, String message) {
        assertions++;
        if (!condition) throw new AssertionError(message);
    }

    @SuppressWarnings("unchecked")
    private static <T> T proxy(Class<T> api, java.lang.reflect.InvocationHandler handler) {
        return (T) Proxy.newProxyInstance(
            SiblingCommitChainPositiveSafetyTest.class.getClassLoader(),
            new Class<?>[] {api}, handler);
    }

    private static Object observedValue(Class<?> api, Object current) {
        return Proxy.newProxyInstance(
            SiblingCommitChainPositiveSafetyTest.class.getClassLoader(),
            new Class<?>[] {api}, (p, m, a) -> {
                switch (m.getName()) {
                    case "markInterested" -> { return null; }
                    case "addValueObserver" -> {
                        Object callback = a[0];
                        if (callback instanceof BooleanValueChangedCallback c) c.valueChanged((boolean) current);
                        else if (callback instanceof IntegerValueChangedCallback c) c.valueChanged((int) current);
                        else if (callback instanceof StringValueChangedCallback c) c.valueChanged((String) current);
                        else if (callback instanceof EnumValueChangedCallback c) c.valueChanged((String) current);
                        else throw new AssertionError("Unexpected observer callback: " + callback.getClass());
                        return null;
                    }
                    case "get" -> { return current; }
                    case "toString" -> { return "observed synthetic " + api.getSimpleName(); }
                    case "hashCode" -> { return System.identityHashCode(p); }
                    case "equals" -> { return p == a[0]; }
                    default -> { return null; }
                }
            });
    }

    private static <T> T register(Graph graph, String path, Class<T> api, Object current) {
        T value = syntheticValue(api, current);
        graph.register(path, value, 0);
        check(graph.revisions.getOrDefault(path, 0L) > 0, "Synthetic observer did not establish revision for " + path);
        return value;
    }

    private static <T> T syntheticValue(Class<T> api, Object current) {
        return api.cast(observedValue(api, current));
    }

    private static Object value(Graph graph, String path) {
        Object value = graph.nodes.get(path);
        if (value == null) throw new AssertionError("Missing synthetic value " + path);
        return value;
    }

    private static Object objectProxy(Class<?> api, java.lang.reflect.InvocationHandler handler) {
        return proxy(api, (p, m, a) -> switch (m.getName()) {
            case "toString" -> "synthetic " + api.getSimpleName();
            case "hashCode" -> System.identityHashCode(p);
            case "equals" -> p == a[0];
            default -> handler.invoke(p, m, a);
        });
    }

    private static Graph positiveGraph() {
        Graph graph = new Graph();

        String rootId = "synthetic-root-channel";
        String trackId = "synthetic-track-channel";
        register(graph, "application.projectName", StringValue.class, "Synthetic sibling read project");
        register(graph, ROOT + ".channelId", StringValue.class, rootId);
        register(graph, ROOT + ".exists", BooleanValue.class, true);
        register(graph, "transport.exists", BooleanValue.class, true);
        for (String flag : DrumPadMix.FLAGS) register(graph, flag, BooleanValue.class, false);

        StringValue cursorChannelId = register(graph, "cursorDevice.channel.channelId", StringValue.class, trackId);
        SettableStringValue cursorChannelName = register(graph, "cursorDevice.channel.name", SettableStringValue.class, "Synthetic Track");
        BooleanValue cursorChannelExists = register(graph, "cursorDevice.channel.exists", BooleanValue.class, true);
        Channel cursorChannel = (Channel) objectProxy(Channel.class, (p, m, a) -> switch (m.getName()) {
            case "channelId" -> cursorChannelId;
            case "exists" -> cursorChannelExists;
            case "name" -> cursorChannelName;
            default -> throw new AssertionError("Unexpected cursor Channel call: " + m.getName());
        });
        graph.register("cursorDevice.channel", cursorChannel, 0);

        StringValue probeChannelId = register(graph, "deviceProbe.channel.channelId", StringValue.class, trackId);
        SettableStringValue probeChannelName = register(graph, "deviceProbe.channel.name", SettableStringValue.class, "Synthetic Track");
        BooleanValue probeChannelExists = register(graph, "deviceProbe.channel.exists", BooleanValue.class, true);
        Channel probeChannel = (Channel) objectProxy(Channel.class, (p, m, a) -> switch (m.getName()) {
            case "channelId" -> probeChannelId;
            case "exists" -> probeChannelExists;
            case "name" -> probeChannelName;
            default -> throw new AssertionError("Unexpected probe Channel call: " + m.getName());
        });
        graph.register("deviceProbe.channel", probeChannel, 0);

        StringValue trackChannelId = register(graph, "cursorTrack.channelId", StringValue.class, trackId);
        SettableStringValue trackName = register(graph, "cursorTrack.name", SettableStringValue.class, "Synthetic Track");
        BooleanValue trackExists = register(graph, "cursorTrack.exists", BooleanValue.class, true);
        SettableBooleanValue trackPinned = register(graph, "cursorTrack.isPinned", SettableBooleanValue.class, true);
        CursorTrack cursorTrack = (CursorTrack) objectProxy(CursorTrack.class, (p, m, a) -> switch (m.getName()) {
            case "channelId" -> trackChannelId;
            case "name" -> trackName;
            case "exists" -> trackExists;
            case "isPinned" -> trackPinned;
            default -> throw new AssertionError("Unexpected CursorTrack call: " + m.getName());
        });
        graph.register("cursorTrack", cursorTrack, 0);

        BooleanValue cursorExists = register(graph, "cursorDevice.exists", BooleanValue.class, true);
        SettableStringValue cursorName = register(graph, "cursorDevice.name", SettableStringValue.class, "EQ+");
        IntegerValue cursorPosition = register(graph, "cursorDevice.position", IntegerValue.class, 1);
        SettableBooleanValue cursorPinned = register(graph, "cursorDevice.isPinned", SettableBooleanValue.class, true);
        SettableBooleanValue cursorEnabled = register(graph, "cursorDevice.isEnabled", SettableBooleanValue.class, true);
        SettableBooleanValue cursorWindowOpen = register(graph, "cursorDevice.isWindowOpen", SettableBooleanValue.class, false);
        SettableBooleanValue cursorExpanded = register(graph, "cursorDevice.isExpanded", SettableBooleanValue.class, true);
        BooleanValue cursorHasNext = register(graph, "cursorDevice.hasNext", BooleanValue.class, true);
        BooleanValue cursorHasPrevious = register(graph, "cursorDevice.hasPrevious", BooleanValue.class, true);

        BooleanValue probeExists = register(graph, "deviceProbe.exists", BooleanValue.class, true);
        SettableStringValue probeName = register(graph, "deviceProbe.name", SettableStringValue.class, "EQ+");
        IntegerValue probePosition = register(graph, "deviceProbe.position", IntegerValue.class, 1);
        SettableBooleanValue probePinned = register(graph, "deviceProbe.isPinned", SettableBooleanValue.class, true);
        BooleanValue nested = register(graph, "deviceProbe.isNested", BooleanValue.class, false);
        BooleanValue probeEqualsProbe = register(graph, CursorDeviceControls.EQUAL, BooleanValue.class, true);

        PopupBrowser browser = (PopupBrowser) objectProxy(PopupBrowser.class,
            (p, m, a) -> switch (m.getName()) {
                case "exists" -> value(graph, "popupBrowser.exists");
                default -> throw new AssertionError("Unexpected PopupBrowser call: " + m.getName());
            });
        register(graph, "popupBrowser.exists", BooleanValue.class, false);
        graph.register("popupBrowser", browser, 0);

        Map<Device, BooleanValue> equalities = new IdentityHashMap<>();
        Device[] devices = new Device[CAPACITY];
        for (int i = 0; i < CAPACITY; i++) {
            final int index = i;
            String path = SiblingCommitChain.PATH + "." + i;
            boolean present = i < 3;
            BooleanValue exists = syntheticValue(BooleanValue.class, present);
            String name = i == 0 ? "Compressor" : i == 1 ? "EQ+" : i == 2 ? "Reverb" : "Empty " + i;
            SettableStringValue deviceName = syntheticValue(SettableStringValue.class, name);
            IntegerValue position = syntheticValue(IntegerValue.class, i);
            EnumValue type = syntheticValue(EnumValue.class, "audio-effect");
            SettableBooleanValue enabled = syntheticValue(SettableBooleanValue.class, present);
            Device device = (Device) objectProxy(Device.class, (p, m, a) -> switch (m.getName()) {
                case "exists" -> exists;
                case "name" -> deviceName;
                case "position" -> position;
                case "deviceType" -> type;
                case "isEnabled" -> enabled;
                default -> throw new AssertionError("Unexpected Device call at " + index + ": " + m.getName());
            });
            devices[i] = device;
            BooleanValue equal = syntheticValue(BooleanValue.class, i == 1);
            equalities.put(device, equal);
        }

        IntegerValue itemCount = syntheticValue(IntegerValue.class, 3);
        SettableIntegerValue scrollPosition = syntheticValue(SettableIntegerValue.class, 0);
        BooleanValue bankExists = syntheticValue(BooleanValue.class, true);
        DeviceBank siblings = (DeviceBank) objectProxy(DeviceBank.class, (p, m, a) -> switch (m.getName()) {
            case "exists" -> bankExists;
            case "itemCount" -> itemCount;
            case "scrollPosition" -> scrollPosition;
            case "getCapacityOfBank" -> CAPACITY;
            case "getItemAt" -> devices[(int) a[0]];
            default -> throw new AssertionError("Unexpected siblings bank call: " + m.getName());
        });

        SettableStringValue chainName = syntheticValue(SettableStringValue.class, "Track Device Chain");
        BooleanValue chainExists = syntheticValue(BooleanValue.class, true);
        DeviceChain chain = (DeviceChain) objectProxy(DeviceChain.class, (p, m, a) -> switch (m.getName()) {
            case "exists" -> chainExists;
            case "name" -> chainName;
            default -> throw new AssertionError("Unexpected DeviceChain call: " + m.getName());
        });
        PinnableCursorDevice probe = (PinnableCursorDevice) objectProxy(PinnableCursorDevice.class, (p, m, a) -> switch (m.getName()) {
            case "channel" -> probeChannel;
            case "exists" -> probeExists;
            case "name" -> probeName;
            case "position" -> probePosition;
            case "isPinned" -> probePinned;
            case "isNested" -> nested;
            case "deviceChain" -> chain;
            case "createSiblingsDeviceBank" -> {
                check((int) a[0] == CAPACITY, "Sibling bank was not requested at its documented capacity");
                yield siblings;
            }
            case "createEqualsValue" -> {
                Object target = a[0];
                if (target == p) yield probeEqualsProbe;
                BooleanValue equality = equalities.get(target);
                if (equality == null) throw new AssertionError("Equality witness was requested for an unknown device handle");
                yield equality;
            }
            default -> throw new AssertionError("Unexpected probe call: " + m.getName());
        });

        PinnableCursorDevice cursor = (PinnableCursorDevice) objectProxy(PinnableCursorDevice.class, (p, m, a) -> switch (m.getName()) {
            case "channel" -> cursorChannel;
            case "exists" -> cursorExists;
            case "name" -> cursorName;
            case "position" -> cursorPosition;
            case "isPinned" -> cursorPinned;
            case "isEnabled" -> cursorEnabled;
            case "isWindowOpen" -> cursorWindowOpen;
            case "isExpanded" -> cursorExpanded;
            case "hasNext" -> cursorHasNext;
            case "hasPrevious" -> cursorHasPrevious;
            default -> throw new AssertionError("Unexpected primary cursor call: " + m.getName());
        });

        graph.register("cursorDevice", cursor, 0);
        graph.register("deviceProbe", probe, 0);
        SiblingCommitChain.install(graph, probe);
        check(graph.siblingCommitChain != null, "Complete synthetic sibling binding was not installed: " + graph.initializationWarnings);
        check(graph.nodes.get("probeSiblingDevices.1") == devices[1], "Source witness handle was not bound to the observed sibling item");
        return graph;
    }

    @SuppressWarnings("unchecked")
    public static void main(String[] args) {
        Graph graph = positiveGraph();
        SiblingCommitChain.Operation operation = new SiblingCommitChain.Operation(graph);
        Map<String, Object> result = operation.result();
        check(Boolean.TRUE.equals(result.get("success")) && Boolean.TRUE.equals(result.get("verified")),
            "Complete sibling read did not verify: " + result);
        check(Boolean.FALSE.equals(result.get("executed")) && Boolean.FALSE.equals(result.get("executionUnknown")),
            "Read-only sibling path must not claim a mutation: " + result);
        check(Boolean.FALSE.equals(result.get("guardExecutionUnknown")),
            "Two complete getter frames must leave guard execution known: " + result);
        check(Objects.equals(result.get("getterPasses"), 2), "Sibling read did not require two complete frames: " + result);
        check("OBSERVED_STATE_READ".equals(result.get("state")), "Unexpected read state: " + result.get("state"));
        check(Boolean.FALSE.equals(result.get("persistentDeviceIdentitiesVerified"))
            && Boolean.FALSE.equals(result.get("fullPluginStateVerified"))
            && Boolean.FALSE.equals(result.get("parentPersistentIdKnown")),
            "The read must preserve its documented identity and plugin-state limits");

        Map<String, Object> actual = (Map<String, Object>) result.get("actual");
        Map<String, Object> chain = (Map<String, Object>) actual.get("chain");
        check(Objects.equals(chain.get("count"), 3), "Unexpected sibling count: " + chain.get("count"));
        check(Objects.equals(chain.get("items"), List.of(
            Map.of("position", 0, "name", "Compressor", "type", "audio-effect", "enabled", true),
            Map.of("position", 1, "name", "EQ+", "type", "audio-effect", "enabled", true),
            Map.of("position", 2, "name", "Reverb", "type", "audio-effect", "enabled", true))),
            "Complete observed sibling values changed: " + chain.get("items"));
        check(Objects.equals(actual.get("sourcePosition"), 1), "Source position was not preserved: " + actual);
        check(Boolean.FALSE.equals(actual.get("sourceIsNested")), "Synthetic source nesting flag changed: " + actual);
        check(graph.evidence == null, "The fixture unexpectedly installed mutation evidence");
        System.out.println("SiblingCommitChainPositiveSafetyTest PASS (" + assertions
            + " assertions): two complete read-only frames and unique source equality across all 128 siblings");
    }
}
