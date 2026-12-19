package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.lang.reflect.*;
import java.net.Socket;
import java.util.*;

/**
 * Offline API-25 proxy coverage for Extension.execute(op=sendBankState).
 * The two captures read only synthetic public getters; they prove no native
 * Bitwig routing, destination identity, audio result, or project persistence.
 */
public final class SendBankStateApi25ProxyTest {
    private static final String PROJECT = "Synthetic send-bank state project";
    private static final String ROOT_ID = "synthetic-send-bank-root";
    private static final String OWNER = "fixtureChannel";
    private static final String OWNER_ID = "synthetic-send-bank-owner";
    private static final String REQUEST_ID = "offline-send-bank-state-api25-proxy";
    private static final int OFFSET = 1;
    private static final int COUNT = 3;
    private static final int CAPACITY = 3;
    private static final int WINDOW_SIZE = 2;

    private static void check(boolean condition, String message) {
        if (!condition) throw new AssertionError(message);
    }

    private static boolean isObjectMethod(String name) {
        return Set.of("toString", "hashCode", "equals").contains(name);
    }

    private static Object objectMethod(Object receiver, Method method, Object[] args, String label) {
        return switch (method.getName()) {
            case "toString" -> label;
            case "hashCode" -> System.identityHashCode(receiver);
            case "equals" -> receiver == (args == null ? null : args[0]);
            default -> throw new AssertionError("Unexpected object method: " + method.getName());
        };
    }

    @SuppressWarnings("unchecked")
    private static <T> T proxy(Class<T> api, InvocationHandler handler) {
        return (T) Proxy.newProxyInstance(
            SendBankStateApi25ProxyTest.class.getClassLoader(), new Class<?>[] {api}, handler);
    }

    private static void called(Map<String,Integer> calls, String key) {
        calls.merge(key, 1, Integer::sum);
    }

    private static <T> T value(Class<T> api, Object current, String path, Map<String,Integer> calls) {
        return proxy(api, (receiver, method, args) -> {
            if (isObjectMethod(method.getName())) return objectMethod(receiver, method, args, "synthetic " + path);
            called(calls, path + "." + method.getName());
            if (method.getName().equals("get")) return current;
            throw new AssertionError("Unexpected " + api.getSimpleName() + " call at " + path
                + ": " + method.getName());
        });
    }

    private static <T> T apiObject(Class<T> api, Map<String,Object> methods, String path,
            Map<String,Integer> calls) {
        return proxy(api, (receiver, method, args) -> {
            if (isObjectMethod(method.getName())) return objectMethod(receiver, method, args, "synthetic " + path);
            called(calls, path + "." + method.getName());
            if (method.getName().equals("exists")) return methods.get("exists");
            if (!methods.containsKey(method.getName()))
                throw new AssertionError("Unexpected " + api.getSimpleName() + " call at " + path
                    + ": " + method.getName());
            return methods.get(method.getName());
        });
    }

    private static final class Fixture implements AutoCloseable {
        final Extension extension;
        final Graph graph;
        final Map<String,Integer> calls = new LinkedHashMap<>();
        final StringValue projectName;
        final StringValue rootId;
        final StringValue ownerId;
        final SendBank bank;
        final Channel owner;
        final Send[] sends = new Send[WINDOW_SIZE];
        final SettableRangedValue[] sendValues = new SettableRangedValue[WINDOW_SIZE];
        final BooleanValue[] sendExists = new BooleanValue[WINDOW_SIZE];
        final StringValue[] sendNames = new StringValue[WINDOW_SIZE];
        final StringValue[] sendDisplays = new StringValue[WINDOW_SIZE];
        final BooleanValue[] sendPreFader = new BooleanValue[WINDOW_SIZE];
        final SettableEnumValue[] sendModes = new SettableEnumValue[WINDOW_SIZE];
        final SettableBooleanValue[] sendEnabled = new SettableBooleanValue[WINDOW_SIZE];
        final BooleanValue[] sendAutomation = new BooleanValue[WINDOW_SIZE];
        final ColorValue[] sendColors = new ColorValue[WINDOW_SIZE];

        Fixture() {
            ControllerHost host = proxy(ControllerHost.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName())) return objectMethod(receiver, method, args, "synthetic ControllerHost");
                throw new AssertionError("Unexpected ControllerHost call: " + method.getName());
            });
            extension = new Extension(new Definition(), host);
            graph = extension.graph;

            projectName = value(StringValue.class, PROJECT, "application.projectName", calls);
            rootId = value(StringValue.class, ROOT_ID, ProjectIdentity.ROOT + ".channelId", calls);
            BooleanValue rootExists = value(BooleanValue.class, true, ProjectIdentity.ROOT + ".exists", calls);
            Application application = proxy(Application.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName())) return objectMethod(receiver, method, args, "synthetic Application");
                if (method.getName().equals("projectName")) {
                    called(calls, "application.projectName");
                    return projectName;
                }
                throw new AssertionError("Unexpected Application call: " + method.getName());
            });
            extension.application = application;
            bind("application", application, 0);
            bind("application.projectName", projectName, 1);
            bind(ProjectIdentity.ROOT + ".channelId", rootId, 1);
            bind(ProjectIdentity.ROOT + ".exists", rootExists, 1);
            Track root = apiObject(Track.class, Map.of(
                "exists", rootExists,
                "channelId", rootId), ProjectIdentity.ROOT, calls);
            bind(ProjectIdentity.ROOT, root, 0);

            BooleanValue ownerExists = value(BooleanValue.class, true, OWNER + ".exists", calls);
            ownerId = value(StringValue.class, OWNER_ID, OWNER + ".channelId", calls);
            SettableStringValue ownerName = value(SettableStringValue.class,
                "Synthetic Send Owner", OWNER + ".name", calls);
            BooleanValue bankExists = value(BooleanValue.class, true, OWNER + ".sendBank.exists", calls);
            IntegerValue bankOffset = value(IntegerValue.class, OFFSET, OWNER + ".sendBank.scrollPosition", calls);
            IntegerValue bankCount = value(IntegerValue.class, COUNT, OWNER + ".sendBank.itemCount", calls);

            for (int slot = 0; slot < WINDOW_SIZE; slot++) {
                String path = OWNER + ".sends." + slot;
                sendExists[slot] = value(BooleanValue.class, true, path + ".exists", calls);
                sendNames[slot] = value(StringValue.class, "Synthetic visible send " + (OFFSET + slot),
                    path + ".name", calls);
                SettableRangedValue level = rangedValue(path + ".value", 0.25 + slot * 0.5,
                    -12.0 + slot * 6.0, calls);
                sendValues[slot] = level;
                sendDisplays[slot] = value(StringValue.class, slot == 0 ? "-12.0 dB" : "-6.0 dB",
                    path + ".displayedValue", calls);
                sendPreFader[slot] = value(BooleanValue.class, slot == 1, path + ".isPreFader", calls);
                sendModes[slot] = value(SettableEnumValue.class, slot == 0 ? "POST" : "PRE", path + ".sendMode", calls);
                sendEnabled[slot] = value(SettableBooleanValue.class, true, path + ".isEnabled", calls);
                sendAutomation[slot] = value(BooleanValue.class, false, path + ".hasAutomation", calls);
                sendColors[slot] = color(path + ".sendChannelColor", slot, calls);
                sends[slot] = send(path, sendExists[slot], sendNames[slot], level,
                    sendEnabled[slot], sendAutomation[slot], sendPreFader[slot], sendModes[slot],
                    sendColors[slot], calls);
            }

            bank = proxy(SendBank.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName())) return objectMethod(receiver, method, args, "synthetic SendBank");
                called(calls, OWNER + ".sendBank." + method.getName());
                return switch (method.getName()) {
                    case "exists" -> bankExists;
                    case "getCapacityOfBank" -> CAPACITY;
                    case "getSizeOfBank" -> WINDOW_SIZE;
                    case "getItemAt" -> {
                        check(args != null && args.length == 1 && args[0] instanceof Number,
                            "SendBank.getItemAt must receive exactly one slot index");
                        int slot = ((Number) args[0]).intValue();
                        called(calls, OWNER + ".sendBank.getItemAt(" + slot + ")");
                        if (slot < 0 || slot >= sends.length)
                            throw new AssertionError("Unexpected synthetic SendBank slot: " + slot);
                        yield sends[slot];
                    }
                    default -> throw new AssertionError("Unexpected SendBank call: " + method.getName());
                };
            });
            owner = apiObject(Channel.class, Map.of(
                "exists", ownerExists,
                "channelId", ownerId,
                "name", ownerName,
                "sendBank", bank), OWNER, calls);
            graph.channelsWithSends.add(owner);

            bind(OWNER, owner, 0);
            bind(OWNER + ".exists", ownerExists, 1);
            bind(OWNER + ".channelId", ownerId, 1);
            bind(OWNER + ".name", ownerName, 1);
            bind(OWNER + ".sendBank", bank, 0);
            bind(OWNER + ".sendBank.exists", bankExists, 1);
            bind(OWNER + ".sendBank.scrollPosition", bankOffset, 1);
            bind(OWNER + ".sendBank.itemCount", bankCount, 1);
            for (int slot = 0; slot < WINDOW_SIZE; slot++) bindSend(slot);

            // A disconnected marker lets Extension.respond enqueue its in-memory receipt.
            // The fixture starts no listener and performs no network or native DAW call.
            extension.network.client = new Socket();
        }

        private SettableRangedValue rangedValue(String path, double normalized, double raw,
                Map<String,Integer> callCounts) {
            return proxy(SettableRangedValue.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName())) return objectMethod(receiver, method, args, "synthetic " + path);
                called(callCounts, path + "." + method.getName());
                return switch (method.getName()) {
                    case "get" -> normalized;
                    case "getRaw" -> raw;
                    default -> throw new AssertionError("Unexpected SettableRangedValue call at " + path
                        + ": " + method.getName());
                };
            });
        }

        private ColorValue color(String path, int slot, Map<String,Integer> callCounts) {
            return proxy(ColorValue.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName())) return objectMethod(receiver, method, args, "synthetic " + path);
                called(callCounts, path + "." + method.getName());
                return switch (method.getName()) {
                    case "red" -> slot == 0 ? 0.1f : 0.4f;
                    case "green" -> 0.2f;
                    case "blue" -> slot == 0 ? 0.3f : 0.6f;
                    case "alpha" -> 1.0f;
                    default -> throw new AssertionError("Unexpected ColorValue call at " + path
                        + ": " + method.getName());
                };
            });
        }

        private Send send(String path, BooleanValue exists, StringValue name,
                SettableRangedValue level, SettableBooleanValue enabled, BooleanValue automation,
                BooleanValue preFader, SettableEnumValue mode, ColorValue color, Map<String,Integer> callCounts) {
            return proxy(Send.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName())) return objectMethod(receiver, method, args, "synthetic Send " + path);
                called(callCounts, path + "." + method.getName());
                return switch (method.getName()) {
                    case "exists" -> exists;
                    case "name" -> name;
                    case "value" -> level;
                    case "isEnabled" -> enabled;
                    case "hasAutomation" -> automation;
                    case "isPreFader" -> preFader;
                    case "sendMode" -> mode;
                    case "sendChannelColor" -> color;
                    default -> throw new AssertionError("Unexpected Send call at " + path
                        + ": " + method.getName());
                };
            });
        }

        private void bindSend(int slot) {
            String path = OWNER + ".sends." + slot;
            Send send = sends[slot];
            bind(path, send, 0);
            bind(path + ".exists", sendExists[slot], 1);
            bind(path + ".name", sendNames[slot], 1);
            bind(path + ".value", sendValues[slot], 0);
            bind(path + ".displayedValue", sendDisplays[slot], 1);
            bind(path + ".isPreFader", sendPreFader[slot], 1);
            bind(path + ".sendMode", sendModes[slot], 1);
            bind(path + ".isEnabled", sendEnabled[slot], 1);
            bind(path + ".hasAutomation", sendAutomation[slot], 1);
            bind(path + ".sendChannelColor", sendColors[slot], 1);
        }

        private void bind(String path, Object object, long revision) {
            graph.nodes.put(path, object);
            if (object instanceof Value observed) graph.interestedValues.add(observed);
            if (revision > 0) graph.revisions.put(path, revision);
        }

        JsonObject request() {
            JsonObject request = new JsonObject();
            request.addProperty("id", REQUEST_ID);
            request.addProperty("deadline", System.currentTimeMillis() + 30_000L);
            request.addProperty("op", "sendBankState");
            request.addProperty("path", OWNER);
            request.addProperty("expectedChannelId", OWNER_ID);
            return request;
        }

        void assertTwoGetterCaptures() {
            check(calls.getOrDefault(OWNER + ".sendBank", 0) == 2,
                "The owner Channel.sendBank() binding must be read once in each capture");
            check(calls.getOrDefault(OWNER + ".sendBank.getCapacityOfBank", 0) == 2
                    && calls.getOrDefault(OWNER + ".sendBank.getSizeOfBank", 0) == 2,
                "SendBank dimensions must be read once in each capture");
            for (int slot = 0; slot < WINDOW_SIZE; slot++) {
                String path = OWNER + ".sends." + slot;
                check(calls.getOrDefault(OWNER + ".sendBank.getItemAt(" + slot + ")", 0) == 2,
                    "SendBank.getItemAt must return the exact visible Send handle on both captures");
                check(calls.getOrDefault(path + ".value", 0) == 4,
                    "Each Send.value() must be rebound and identity-checked in both captures");
                check(calls.getOrDefault(path + ".value.get", 0) == 2
                        && calls.getOrDefault(path + ".value.getRaw", 0) == 2,
                    "Each public normalized/raw getter must run once in each capture");
                check(calls.getOrDefault(path + ".name.get", 0) == 2
                        && calls.getOrDefault(path + ".displayedValue.get", 0) == 2
                        && calls.getOrDefault(path + ".isPreFader.get", 0) == 2
                        && calls.getOrDefault(path + ".sendMode.get", 0) == 2
                        && calls.getOrDefault(path + ".isEnabled.get", 0) == 2
                        && calls.getOrDefault(path + ".hasAutomation.get", 0) == 2,
                    "Each visible send's public metadata getters must run in both captures");
                for (String component : List.of("red", "green", "blue", "alpha"))
                    check(calls.getOrDefault(path + ".sendChannelColor." + component, 0) == 2,
                        "ColorValue." + component + " must run once per capture");
                check(graph.nodes.get(path) == sends[slot]
                        && graph.nodes.get(path + ".value") == sendValues[slot]
                        && graph.nodes.get(path + ".exists") == sendExists[slot]
                        && graph.nodes.get(path + ".name") == sendNames[slot]
                        && graph.nodes.get(path + ".displayedValue") == sendDisplays[slot]
                        && graph.nodes.get(path + ".isPreFader") == sendPreFader[slot]
                        && graph.nodes.get(path + ".sendMode") == sendModes[slot]
                        && graph.nodes.get(path + ".isEnabled") == sendEnabled[slot]
                        && graph.nodes.get(path + ".hasAutomation") == sendAutomation[slot]
                        && graph.nodes.get(path + ".sendChannelColor") == sendColors[slot],
                    "Graph send and value handles must remain the exact bound public API objects");
            }
            check(graph.nodes.get(OWNER) == owner && graph.nodes.get(OWNER + ".sendBank") == bank,
                "The owner Channel and its SendBank must remain the exact bound objects");
        }

        @Override public void close() {
            try { extension.network.client.close(); }
            catch (Exception error) { throw new AssertionError("Could not close in-memory response queue marker", error); }
        }
    }

    private static JsonObject takeResult(Fixture fixture) {
        String line = fixture.extension.network.output.poll();
        check(line != null, "Expected Extension.execute to enqueue the send-bank state response");
        JsonObject envelope = JsonParser.parseString(line).getAsJsonObject();
        check(REQUEST_ID.equals(envelope.get("id").getAsString()),
            "Response ID must match the Extension.execute request");
        return envelope.getAsJsonObject("result");
    }

    private static void assertState(JsonObject result) {
        check(result.get("success").getAsBoolean() && result.get("verified").getAsBoolean()
                && !result.get("executed").getAsBoolean()
                && "OBSERVED_STATE_VERIFIED".equals(result.get("state").getAsString()),
            "The response must report only a verified read-only observed state");
        JsonObject data = result.getAsJsonObject("data");
        check(PROJECT.equals(data.get("project").getAsString())
                && ROOT_ID.equals(data.get("projectRootId").getAsString())
                && OWNER_ID.equals(data.get("channelId").getAsString())
                && OWNER.equals(data.get("path").getAsString()),
            "Project, root, and synthetic owner scope must remain bound to the request");
        check(data.get("offset").getAsInt() == OFFSET && data.get("totalCount").getAsInt() == COUNT
                && data.get("capacity").getAsInt() == CAPACITY
                && data.get("windowSize").getAsInt() == WINDOW_SIZE,
            "The response must preserve the two-slot synthetic window dimensions");
        check(!data.get("completeBankWindowCoverage").getAsBoolean()
                && !data.get("routingMatrixComplete").getAsBoolean()
                && !data.get("atomic").getAsBoolean()
                && !data.get("selectionChanged").getAsBoolean()
                && !data.get("bankPagingChanged").getAsBoolean(),
            "A paged read-only window must not claim full routing coverage, mutation, or atomicity");
        check(data.get("getterPasses").getAsInt() == 2
                && "same_controller_thread".equals(data.get("getterPassScope").getAsString())
                && !data.get("laterControllerTickReadback").getAsBoolean(),
            "The receipt must report two same-thread getter captures, not later-tick verification");
        JsonArray items = data.getAsJsonArray("items");
        check(items.size() == WINDOW_SIZE, "The two visible synthetic slots must be returned");
        for (int slot = 0; slot < WINDOW_SIZE; slot++) {
            JsonObject item = items.get(slot).getAsJsonObject();
            check(item.get("index").getAsInt() == OFFSET + slot && item.get("slot").getAsInt() == slot
                    && (OWNER + ".sends." + slot).equals(item.get("handle").getAsString())
                    && item.get("exists").getAsBoolean(),
                "Each item must preserve its exact visible slot and global bank index");
            check(item.get("destinationId") == null || item.get("destinationId").isJsonNull(),
                "The fixture must not invent a send destination identity");
            check(!item.get("destinationIdentityVerified").getAsBoolean()
                    && !item.get("rawRangeKnown").getAsBoolean()
                    && !item.get("normalizedObserverReady").getAsBoolean()
                    && "SettableRangedValue.get".equals(item.get("normalizedSource").getAsString()),
                "The response must preserve the narrow normalized getter and identity boundary");
            check(Math.abs(item.get("normalized").getAsDouble() - (0.25 + slot * 0.5)) < 1e-9
                    && Math.abs(item.get("raw").getAsDouble() - (-12.0 + slot * 6.0)) < 1e-9,
                "The response must preserve the synthetic public normalized and raw getters");
            check(item.get("isPreFader").getAsBoolean() == (slot == 1)
                    && (slot == 0 ? "POST" : "PRE").equals(item.get("sendMode").getAsString())
                    && item.get("enabled").getAsBoolean()
                    && !item.get("hasAutomation").getAsBoolean(),
                "The response must preserve the bound send control and automation getters");
            JsonArray rgba = item.getAsJsonArray("sendChannelColor");
            check(rgba.size() == 4 && rgba.get(3).getAsDouble() == 1.0,
                "The response must preserve the four public ColorValue getters");
        }
    }

    public static void main(String[] args) {
        Fixture fixture = new Fixture();
        try {
            fixture.extension.execute(fixture.request());
            JsonObject result = takeResult(fixture);
            assertState(result);
            fixture.assertTwoGetterCaptures();
            System.out.println("SendBankStateApi25ProxyTest: Extension.execute public read-only send-bank window, exact synthetic Channel/SendBank/Send bindings, two consistent captures; no routing/destination/native proof");
        } finally {
            fixture.close();
        }
    }
}
