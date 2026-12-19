package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.lang.reflect.*;
import java.net.Socket;
import java.util.*;

/**
 * Offline API-25 proxy coverage for Extension.execute -> SendValueState.
 * Synthetic public getters establish only the fixture's bounded readback;
 * they do not establish routing, audible effect, or project persistence.
 */
public final class SendValueApi25ProxyTest {
    private static final String PROJECT = "Synthetic send-value project";
    private static final String ROOT_ID = "synthetic-send-value-root";
    private static final String OWNER = "cursorTrack";
    private static final String OWNER_ID = "synthetic-send-owner";
    private static final int TARGET_INDEX = 1;
    private static final String SURVIVOR_PATH = OWNER + ".sends.0";
    private static final String TARGET_PATH = OWNER + ".sends." + TARGET_INDEX;
    private static final String TARGET_NAME = "Target Return";
    private static final String SURVIVOR_NAME = "Survivor Return";
    private static final double INITIAL_TARGET = 0.61;
    private static final double REQUESTED_TARGET = 0.24;
    private static final double INITIAL_SURVIVOR = 0.37;

    private record SetterCall(String path, double requested) {}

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
            SendValueApi25ProxyTest.class.getClassLoader(), new Class<?>[] {api}, handler);
    }

    private static <T> T value(Class<T> api, Object current, String label) {
        return proxy(api, (receiver, method, args) -> {
            if (isObjectMethod(method.getName())) return objectMethod(receiver, method, args, label);
            if (method.getName().equals("get")) return current;
            throw new AssertionError("Unexpected " + api.getSimpleName() + " call: " + method.getName());
        });
    }

    private static <T> T apiObject(Class<T> api, Map<String,Object> methods, String label) {
        return proxy(api, (receiver, method, args) -> {
            if (isObjectMethod(method.getName())) return objectMethod(receiver, method, args, label);
            if (method.getName().equals("exists")) return methods.get("exists");
            if (!methods.containsKey(method.getName()))
                throw new AssertionError("Unexpected " + api.getSimpleName() + " call: " + method.getName());
            return methods.get(method.getName());
        });
    }

    private static final class SyntheticLevel {
        final String path;
        final double raw;
        final StringValue display;
        final SettableRangedValue api;
        final List<SetterCall> setterCalls;
        final List<SetterCall> allSetterCalls;
        double normalized;

        SyntheticLevel(String path, double normalized, double raw, String displayText,
                List<SetterCall> setterCalls, List<SetterCall> allSetterCalls) {
            this.path = path;
            this.normalized = normalized;
            this.raw = raw;
            this.setterCalls = setterCalls;
            this.allSetterCalls = allSetterCalls;
            display = value(StringValue.class, displayText, "synthetic " + path + " display");
            api = proxy(SettableRangedValue.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName()))
                    return objectMethod(receiver, method, args, "synthetic " + path + " SettableRangedValue");
                return switch (method.getName()) {
                    case "get" -> this.normalized;
                    case "getRaw" -> this.raw;
                    case "displayedValue" -> display;
                    case "isSubscribed" -> true;
                    case "setImmediately" -> {
                        check(args != null && args.length == 1 && args[0] instanceof Number,
                            "SettableRangedValue.setImmediately must receive one numeric value");
                        double requested = ((Number) args[0]).doubleValue();
                        SetterCall call = new SetterCall(path, requested);
                        this.setterCalls.add(call);
                        this.allSetterCalls.add(call);
                        this.normalized = requested;
                        yield null;
                    }
                    case "markInterested", "addValueObserver", "addRawValueObserver" -> null;
                    default -> throw new AssertionError("Unexpected SettableRangedValue call: " + method.getName());
                };
            });
        }
    }

    private static final class Fixture implements AutoCloseable {
        final Extension extension;
        final Graph graph;
        final List<SetterCall> setterCalls = new ArrayList<>();
        final StringValue projectName;
        final StringValue rootId;
        final StringValue ownerId;
        final IntegerValue bankOffset;
        final IntegerValue bankCount;
        final SyntheticLevel survivorLevel;
        final SyntheticLevel targetLevel;
        final Send survivorSend;
        final Send targetSend;

        Fixture() {
            ControllerHost host = proxy(ControllerHost.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName()))
                    return objectMethod(receiver, method, args, "synthetic ControllerHost");
                throw new AssertionError("Unexpected ControllerHost call: " + method.getName());
            });
            extension = new Extension(new Definition(), host);
            graph = extension.graph;

            projectName = value(StringValue.class, PROJECT, "synthetic project name");
            rootId = value(StringValue.class, ROOT_ID, "synthetic project root ID");
            BooleanValue rootExists = value(BooleanValue.class, true, "synthetic project root exists");
            Application application = proxy(Application.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName()))
                    return objectMethod(receiver, method, args, "synthetic Application");
                if (method.getName().equals("projectName")) return projectName;
                throw new AssertionError("Unexpected Application call: " + method.getName());
            });
            extension.application = application;
            bind("application", application, 0);
            bind("application.projectName", projectName, 1);
            bind(ProjectIdentity.ROOT + ".channelId", rootId, 1);
            bind(ProjectIdentity.ROOT + ".exists", rootExists, 1);

            BooleanValue ownerExists = value(BooleanValue.class, true, "synthetic send owner exists");
            ownerId = value(StringValue.class, OWNER_ID, "synthetic send owner channel ID");
            SettableStringValue ownerName = value(SettableStringValue.class, "Synthetic Send Owner", "synthetic owner name");
            BooleanValue bankExists = value(BooleanValue.class, true, "synthetic send bank exists");
            bankOffset = value(IntegerValue.class, 0, "synthetic send bank offset");
            bankCount = value(IntegerValue.class, 2, "synthetic send bank count");

            BooleanValue survivorExists = value(BooleanValue.class, true, "synthetic survivor exists");
            BooleanValue targetExists = value(BooleanValue.class, true, "synthetic target exists");
            StringValue survivorName = value(StringValue.class, SURVIVOR_NAME, "synthetic survivor name");
            StringValue targetName = value(StringValue.class, TARGET_NAME, "synthetic target name");
            SettableBooleanValue survivorEnabled = value(SettableBooleanValue.class, true, "synthetic survivor enabled");
            SettableBooleanValue targetEnabled = value(SettableBooleanValue.class, true, "synthetic target enabled");
            BooleanValue survivorAutomation = value(BooleanValue.class, false, "synthetic survivor automation");
            BooleanValue targetAutomation = value(BooleanValue.class, false, "synthetic target automation");
            survivorLevel = new SyntheticLevel(SURVIVOR_PATH, INITIAL_SURVIVOR, 0.41,
                "synthetic survivor display", new ArrayList<>(), setterCalls);
            targetLevel = new SyntheticLevel(TARGET_PATH, INITIAL_TARGET, 0.72,
                "synthetic target display", new ArrayList<>(), setterCalls);

            survivorSend = send(SURVIVOR_PATH, survivorExists, survivorName,
                survivorEnabled, survivorAutomation, survivorLevel);
            targetSend = send(TARGET_PATH, targetExists, targetName,
                targetEnabled, targetAutomation, targetLevel);

            SendBank bank = proxy(SendBank.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName()))
                    return objectMethod(receiver, method, args, "synthetic SendBank");
                return switch (method.getName()) {
                    case "exists" -> bankExists;
                    case "getCapacityOfBank", "getSizeOfBank" -> 2;
                    case "getItemAt" -> {
                        check(args != null && args.length == 1 && args[0] instanceof Number,
                            "SendBank.getItemAt must receive one slot index");
                        int slot = ((Number) args[0]).intValue();
                        if (slot == 0) yield survivorSend;
                        if (slot == 1) yield targetSend;
                        throw new AssertionError("Unexpected synthetic send slot: " + slot);
                    }
                    default -> throw new AssertionError("Unexpected SendBank call: " + method.getName());
                };
            });
            Channel owner = apiObject(Channel.class, Map.of(
                "exists", ownerExists,
                "channelId", ownerId,
                "name", ownerName,
                "sendBank", bank), "synthetic send owner Channel");
            graph.channelsWithSends.add(owner);

            bind(OWNER, owner, 0);
            bind(OWNER + ".exists", ownerExists, 1);
            bind(OWNER + ".channelId", ownerId, 1);
            bind(OWNER + ".name", ownerName, 1);
            bind(OWNER + ".sendBank", bank, 0);
            bind(OWNER + ".sendBank.exists", bankExists, 1);
            bind(OWNER + ".sendBank.scrollPosition", bankOffset, 1);
            bind(OWNER + ".sendBank.itemCount", bankCount, 1);
            bindSend(SURVIVOR_PATH, survivorSend, survivorExists, survivorName,
                survivorEnabled, survivorAutomation, survivorLevel);
            bindSend(TARGET_PATH, targetSend, targetExists, targetName,
                targetEnabled, targetAutomation, targetLevel);
            for (String flag : SendControlsState.TRANSPORT)
                bind(flag, value(BooleanValue.class, false, "synthetic " + flag), 1);

            // A disconnected marker only enables Network's in-memory response queue.
            extension.network.client = new Socket();
        }

        private Send send(String path, BooleanValue exists, StringValue name,
                SettableBooleanValue enabled, BooleanValue hasAutomation, SyntheticLevel level) {
            return proxy(Send.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName()))
                    return objectMethod(receiver, method, args, "synthetic Send " + path);
                return switch (method.getName()) {
                    case "exists" -> exists;
                    case "name" -> name;
                    case "value" -> level.api;
                    case "isEnabled" -> enabled;
                    case "hasAutomation" -> hasAutomation;
                    default -> throw new AssertionError("Unexpected Send call: " + method.getName());
                };
            });
        }

        private void bindSend(String path, Send send, BooleanValue exists, StringValue name,
                SettableBooleanValue enabled, BooleanValue hasAutomation, SyntheticLevel level) {
            bind(path, send, 0);
            bind(path + ".exists", exists, 1);
            bind(path + ".name", name, 1);
            bind(path + ".value", level.api, 0);
            bind(path + ".displayedValue", level.display, 0);
            bind(path + ".isEnabled", enabled, 1);
            bind(path + ".hasAutomation", hasAutomation, 1);
        }

        private void bind(String path, Object object, long revision) {
            graph.nodes.put(path, object);
            if (object instanceof Value observed) graph.interestedValues.add(observed);
            if (revision > 0) graph.revisions.put(path, revision);
        }

        JsonObject request() {
            JsonObject request = new JsonObject();
            request.addProperty("id", "offline-send-value-api25-proxy");
            request.addProperty("deadline", System.currentTimeMillis() + 30_000L);
            request.addProperty("op", "sendValue");
            request.addProperty("path", OWNER);
            request.addProperty("expectedChannelId", OWNER_ID);
            request.addProperty("expectedProjectRootId", ROOT_ID);
            request.addProperty("expectedExtensionInstanceId", extension.extensionInstanceId);
            request.addProperty("context", graph.context(TARGET_PATH));
            request.addProperty("expectedSendName", TARGET_NAME);
            request.addProperty("sendIndex", TARGET_INDEX);
            request.addProperty("expectedCurrent", INITIAL_TARGET);
            request.addProperty("value", REQUESTED_TARGET);
            request.addProperty("confirm", true);
            return request;
        }

        @Override public void close() {
            try { extension.network.client.close(); }
            catch (Exception error) { throw new AssertionError("Could not close disconnected response-queue marker", error); }
        }
    }

    private static JsonObject takeResponse(Fixture fixture) {
        String line = fixture.extension.network.output.poll();
        check(line != null, "Expected Extension.execute to enqueue the send-value receipt");
        JsonObject envelope = JsonParser.parseString(line).getAsJsonObject();
        check("offline-send-value-api25-proxy".equals(envelope.get("id").getAsString()),
            "Response ID must match the Extension.execute request");
        return envelope.getAsJsonObject("result");
    }

    private static JsonObject executeAndFinish(Fixture fixture) {
        fixture.extension.execute(fixture.request());
        Extension.Pending pending = fixture.extension.pending;
        check(pending != null, "Extension.execute did not schedule the send-value readback operation");

        long dispatchTick = fixture.extension.pumpTick;
        fixture.extension.pumpTick = dispatchTick + 1;
        check(!pending.check().getAsBoolean(),
            "One later synthetic public getter tick must not verify the requested send value");
        fixture.extension.pumpTick = dispatchTick + 2;
        Object raw = CommandEvidence.pending(pending.check(), pending.response(), pending.deadline(),
            System.currentTimeMillis(), pending.evidence());
        check(raw != null, "Two later synthetic public getter ticks should produce the bounded receipt");

        fixture.extension.pending = null;
        fixture.extension.respond("offline-send-value-api25-proxy", raw, pending.evidence());
        return takeResponse(fixture);
    }

    private static void assertReceipt(Fixture fixture, JsonObject receipt) {
        check(receipt.get("success").getAsBoolean() && receipt.get("verified").getAsBoolean(),
            "The requested normalized value should match two later synthetic public getter ticks");
        check(receipt.get("executed").getAsBoolean() && !receipt.get("executionUnknown").getAsBoolean(),
            "The returned SettableRangedValue setter must be distinguished from unknown execution");
        check("SEND_VALUE_VERIFIED".equals(receipt.get("state").getAsString()),
            "Unexpected send-value receipt state");
        check(TARGET_PATH.equals(receipt.get("target").getAsString()), "Receipt target must be the bound Send value");
        check(ROOT_ID.equals(receipt.get("projectRootId").getAsString()), "Receipt project root must stay bound");
        check(OWNER_ID.equals(receipt.get("ownerChannelId").getAsString()), "Receipt owner Channel ID must stay bound");
        check(receipt.get("sendIndex").getAsInt() == TARGET_INDEX, "Receipt must preserve the requested global send index");
        check(TARGET_NAME.equals(receipt.get("sendName").getAsString()), "Receipt must preserve the bound send name");
        check(fixture.graph.context(TARGET_PATH).equals(receipt.get("context").getAsString()),
            "Owner/project context must remain unchanged through the synthetic readback");
        check(Math.abs(receipt.get("previous").getAsDouble() - INITIAL_TARGET) < 1e-9,
            "Receipt must preserve the expected initial normalized value");
        check(Math.abs(receipt.get("requested").getAsDouble() - REQUESTED_TARGET) < 1e-9
                && Math.abs(receipt.get("actual").getAsDouble() - REQUESTED_TARGET) < 1e-9,
            "Receipt actual and requested normalized values must match the target proxy state");
        check(receipt.get("requiredEnabledBefore").getAsBoolean()
                && receipt.get("enabledStateVerified").getAsBoolean(),
            "Send-level mutation must retain its explicit enabled-state guard");
        check(!receipt.get("destinationIdentityVerified").getAsBoolean()
                && !receipt.get("atomic").getAsBoolean()
                && !receipt.get("observerRevisionCreated").getAsBoolean(),
            "Receipt must keep destination, atomicity, and observer-revision boundaries explicit");
        check("initialized_send_value_expected_current_and_bound_owner_root_bank_with_two_later_tick_getter_readback"
                .equals(receipt.get("verificationScope").getAsString()),
            "Receipt must identify its narrow send-value verification scope");
        check(Boolean.TRUE.equals(receipt.get("noAutomaticRetry").getAsBoolean()),
            "The send-value operation must retain its no-automatic-retry policy");
        check(!receipt.has("nativeBitwigVerified") && !receipt.has("persistenceVerified")
                && !receipt.has("audioVerified"),
            "Synthetic proxy readback must not claim native Bitwig, persistence, or audio verification");

        JsonObject getter = receipt.getAsJsonObject("getter");
        check(getter.get("success").getAsBoolean() && getter.get("verified").getAsBoolean()
                && getter.get("getterPasses").getAsInt() == 2
                && getter.get("laterControllerTickReadback").getAsBoolean()
                && "distinct_later_controller_ticks".equals(getter.get("getterPassScope").getAsString()),
            "Getter receipt must show two distinct later synthetic controller ticks");
        JsonArray ticks = getter.getAsJsonArray("sampleTicks");
        check(ticks.size() == 2 && ticks.get(0).getAsLong() > getter.get("dispatchTick").getAsLong()
                && ticks.get(1).getAsLong() > ticks.get(0).getAsLong(),
            "Both getter samples must occur on distinct ticks after dispatch");
        JsonObject getterData = getter.getAsJsonObject("data");
        check(Math.abs(getterData.get("normalized").getAsDouble() - REQUESTED_TARGET) < 1e-9,
            "The later public getter snapshot must contain the requested normalized value");
        check(!getterData.get("valueObserverReady").getAsBoolean()
                && !getter.get("observerRevisionCreated").getAsBoolean(),
            "The fixture must not invent a numeric observer callback or revision");

        JsonObject evidence = receipt.getAsJsonObject("nativeCallEvidence");
        check(evidence != null && evidence.get("available").getAsBoolean()
                && "instrumented_public_api_calls_only".equals(evidence.get("coverage").getAsString()),
            "Extension.execute must retain only scoped public API entry/return evidence");
        check(evidence.get("entered").getAsInt() == 1 && evidence.get("returned").getAsInt() == 1,
            "Exactly one public send-level setter entry and return should be reported");
        JsonArray effects = evidence.getAsJsonArray("effects");
        check(effects.size() == 1, "Expected exactly one instrumented public setter effect");
        JsonObject effect = effects.get(0).getAsJsonObject();
        check(TARGET_PATH.equals(effect.get("target").getAsString())
                && "SettableRangedValue.setImmediately(double)".equals(effect.get("apiCall").getAsString())
                && effect.get("returned").getAsBoolean(),
            "The single effect must identify the exact send target and returned API setter");

        check(fixture.setterCalls.size() == 1
                && TARGET_PATH.equals(fixture.setterCalls.getFirst().path())
                && Math.abs(fixture.setterCalls.getFirst().requested() - REQUESTED_TARGET) < 1e-9,
            "The target SettableRangedValue must receive exactly one requested setter value");
        check(fixture.targetLevel.setterCalls.size() == 1
                && fixture.survivorLevel.setterCalls.isEmpty(),
            "Only the explicitly bound target send may receive a setter call");
        check(Math.abs(fixture.targetLevel.normalized - REQUESTED_TARGET) < 1e-9
                && Math.abs(fixture.survivorLevel.normalized - INITIAL_SURVIVOR) < 1e-9,
            "The target proxy should change while the independent survivor stays unchanged");
        check(OWNER_ID.equals(fixture.ownerId.get()) && ROOT_ID.equals(fixture.rootId.get())
                && ((Number) fixture.bankOffset.get()).intValue() == 0
                && ((Number) fixture.bankCount.get()).intValue() == 2,
            "The owner, project root, and send-bank page/count must remain stable");
    }

    public static void main(String[] args) {
        Fixture fixture = new Fixture();
        try {
            JsonObject receipt = executeAndFinish(fixture);
            assertReceipt(fixture, receipt);
            System.out.println("SendValueApi25ProxyTest: Extension.execute/SendValueState, one target SettableRangedValue.setImmediately, two later synthetic getter ticks, stable survivor and owner scope; no native routing/audio/persistence proof");
        } finally {
            fixture.close();
        }
    }
}
