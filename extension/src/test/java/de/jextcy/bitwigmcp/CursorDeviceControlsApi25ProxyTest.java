package de.jextcy.bitwigmcp;

import com.bitwig.extension.callback.*;
import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.lang.reflect.*;
import java.net.Socket;
import java.util.*;

/** Offline API-25 proxy regression for Extension.execute -> cursorDeviceControls browse. */
public final class CursorDeviceControlsApi25ProxyTest {
    private static final String PROJECT = "Offline cursor browser proxy project";
    private static final String ROOT_ID = "synthetic-cursor-browser-root";
    private static final String TRACK_ID = "synthetic-cursor-browser-track";
    private static final String DEVICE_NAME = "Synthetic Cursor Device";
    private static final String PROBE_NAME = "Synthetic Pinned Probe";
    private static final String OPERATION_ID = "offline-cursor-device-browser-api25";

    private static void check(boolean condition, String message) {
        if (!condition) throw new AssertionError(message);
    }

    private static void checkEquals(Object expected, Object actual, String message) {
        if (!Objects.equals(expected, actual))
            throw new AssertionError(message + ": expected=" + expected + ", actual=" + actual);
    }

    @SuppressWarnings("unchecked")
    private static <T> T proxy(Class<T> api, InvocationHandler handler) {
        return (T)Proxy.newProxyInstance(CursorDeviceControlsApi25ProxyTest.class.getClassLoader(),
            new Class<?>[] {api}, handler);
    }

    private static Object objectMethod(Object receiver, Method method, Object[] args, String label) {
        return switch (method.getName()) {
            case "toString" -> label;
            case "hashCode" -> System.identityHashCode(receiver);
            case "equals" -> receiver == (args == null ? null : args[0]);
            default -> throw new AssertionError("Unexpected object method: " + method.getName());
        };
    }

    private static boolean isObjectMethod(String name) {
        return Set.of("toString", "hashCode", "equals").contains(name);
    }

    private static boolean isStringPath(String path) {
        return path.equals("application.projectName") || path.endsWith(".channelId")
            || path.equals("cursorDevice.name") || path.equals("deviceProbe.name");
    }

    private static boolean isSettableBooleanPath(String path) {
        return Set.of("transport.isPlaying", "transport.isArrangerRecordEnabled",
            "transport.isArrangerAutomationWriteEnabled", "transport.isClipLauncherAutomationWriteEnabled",
            "cursorTrack.isPinned", "cursorDevice.isPinned", "cursorDevice.isEnabled",
            "cursorDevice.isWindowOpen", "cursorDevice.isExpanded", "deviceProbe.isPinned").contains(path);
    }

    private static Object initialValue(String path) {
        if (isStringPath(path)) {
            return switch (path) {
                case "application.projectName" -> PROJECT;
                case ProjectIdentity.ROOT + ".channelId" -> ROOT_ID;
                case "cursorTrack.channelId", "cursorDevice.channel.channelId", "deviceProbe.channel.channelId" -> TRACK_ID;
                case "cursorDevice.name" -> DEVICE_NAME;
                case "deviceProbe.name" -> PROBE_NAME;
                default -> throw new AssertionError("No synthetic StringValue configured for " + path);
            };
        }
        if (path.endsWith(".position")) return path.equals("cursorDevice.position") ? 2 : 1;
        return switch (path) {
            case ProjectIdentity.ROOT + ".exists", "transport.exists", "cursorTrack.exists", "cursorTrack.isPinned",
                 "cursorDevice.channel.exists", "cursorDevice.exists", "cursorDevice.isPinned", "cursorDevice.isEnabled",
                 "cursorDevice.hasNext", "cursorDevice.hasPrevious", "deviceProbe.channel.exists", "deviceProbe.exists",
                 "deviceProbe.isPinned", CursorDeviceControls.EQUAL -> true;
            case "popupBrowser.exists", "cursorDevice.isWindowOpen", "cursorDevice.isExpanded", "transport.isPlaying",
                 "transport.isArrangerRecordEnabled", "transport.isArrangerAutomationWriteEnabled",
                 "transport.isClipLauncherAutomationWriteEnabled" -> false;
            default -> throw new AssertionError("No synthetic BooleanValue configured for " + path);
        };
    }

    private static final class Fixture {
        final Extension extension;
        final Graph graph;
        final Map<String,Object> values = new LinkedHashMap<>();
        final Map<String,Object> handles = new LinkedHashMap<>();
        final Map<String,List<Object>> observers = new LinkedHashMap<>();
        final Map<String,Integer> getterCalls = new HashMap<>();
        final Map<String,Integer> callbackCalls = new HashMap<>();
        final CursorTrack cursorTrack;
        final PinnableCursorDevice cursorDevice;
        final PinnableCursorDevice deviceProbe;
        final Channel cursorChannel;
        final Channel probeChannel;
        final PopupBrowser popupBrowser;
        final InsertionPoint beforeInsertionPoint;
        int popupObjectExistsCalls;
        int browseCalls;
        String browseApiSignature;

        Fixture() {
            ControllerHost host = proxy(ControllerHost.class, (p,m,a) -> {
                if (isObjectMethod(m.getName())) return objectMethod(p,m,a,"synthetic ControllerHost");
                throw new AssertionError("Unexpected ControllerHost API call: " + m.getName());
            });
            extension = new Extension(new Definition(), host);
            graph = extension.graph;

            for (String path : CursorDeviceControls.PATHS) {
                if (isStringPath(path)) registerValue(path, StringValue.class, initialValue(path));
                else if (path.endsWith(".position")) registerValue(path, IntegerValue.class, initialValue(path));
                else if (isSettableBooleanPath(path)) registerValue(path, SettableBooleanValue.class, initialValue(path));
                else registerValue(path, BooleanValue.class, initialValue(path));
            }

            cursorChannel = channel("cursorDevice.channel");
            probeChannel = channel("deviceProbe.channel");
            cursorTrack = proxy(CursorTrack.class, (p,m,a) -> {
                if (isObjectMethod(m.getName())) return objectMethod(p,m,a,"synthetic cursor track");
                return switch (m.getName()) {
                    case "channelId" -> handles.get("cursorTrack.channelId");
                    case "exists" -> handles.get("cursorTrack.exists");
                    case "isPinned" -> handles.get("cursorTrack.isPinned");
                    default -> throw new AssertionError("Unexpected CursorTrack API call: " + m.getName());
                };
            });
            deviceProbe = device("deviceProbe", probeChannel, false);
            cursorDevice = device("cursorDevice", cursorChannel, true);
            popupBrowser = proxy(PopupBrowser.class, (p,m,a) -> {
                if (isObjectMethod(m.getName())) return objectMethod(p,m,a,"synthetic PopupBrowser");
                if (m.getName().equals("exists")) {
                    popupObjectExistsCalls++;
                    return handles.get("popupBrowser.exists");
                }
                throw new AssertionError("Unexpected PopupBrowser API call: " + m.getName());
            });
            beforeInsertionPoint = proxy(InsertionPoint.class, (p,m,a) -> {
                if (isObjectMethod(m.getName())) return objectMethod(p,m,a,"synthetic before InsertionPoint");
                if (m.getName().equals("browse")) {
                    check(a == null || a.length == 0, "InsertionPoint.browse must have no arguments");
                    check(m.getReturnType() == void.class, "API-25 InsertionPoint.browse must return void");
                    browseApiSignature = m.toGenericString();
                    browseCalls++;
                    return null;
                }
                throw new AssertionError("Unexpected InsertionPoint API call: " + m.getName());
            });

            graph.nodes.put("cursorTrack", cursorTrack);
            graph.nodes.put("cursorDevice", cursorDevice);
            graph.nodes.put("cursorDevice.channel", cursorChannel);
            graph.nodes.put("deviceProbe", deviceProbe);
            graph.nodes.put("deviceProbe.channel", probeChannel);
            graph.nodes.put("popupBrowser", popupBrowser);
            graph.nodes.put("cursorDevice.beforeDeviceInsertionPoint", beforeInsertionPoint);

            // Network.emitResponse only needs a non-null queue marker; it is never connected.
            extension.network.client = new Socket();
        }

        private Channel channel(String path) {
            return proxy(Channel.class, (p,m,a) -> {
                if (isObjectMethod(m.getName())) return objectMethod(p,m,a,"synthetic " + path);
                return switch (m.getName()) {
                    case "channelId" -> handles.get(path + ".channelId");
                    case "exists" -> handles.get(path + ".exists");
                    default -> throw new AssertionError("Unexpected Channel API call for " + path + ": " + m.getName());
                };
            });
        }

        private PinnableCursorDevice device(String owner, Channel channel, boolean primary) {
            return proxy(PinnableCursorDevice.class, (p,m,a) -> {
                if (isObjectMethod(m.getName())) return objectMethod(p,m,a,"synthetic " + owner);
                if (m.getName().equals("channel")) return channel;
                if (owner.equals("cursorDevice") && m.getName().equals("beforeDeviceInsertionPoint"))
                    return beforeInsertionPoint;
                if (owner.equals("cursorDevice") && m.getName().equals("afterDeviceInsertionPoint"))
                    throw new AssertionError("The request must use only the before insertion point");
                if (owner.equals("cursorDevice") && m.getName().equals("replaceDeviceInsertionPoint"))
                    throw new AssertionError("The request must not use the replace insertion point");
                if (Set.of("exists","name","position","isPinned").contains(m.getName())
                    || primary && Set.of("isEnabled","isWindowOpen","isExpanded","hasNext","hasPrevious").contains(m.getName()))
                    return handles.get(owner + "." + m.getName());
                throw new AssertionError("Unexpected " + owner + " API call: " + m.getName());
            });
        }

        private <T> T registerValue(String path, Class<T> api, Object initial) {
            values.put(path, initial);
            List<Object> callbacks = new ArrayList<>();
            observers.put(path, callbacks);
            T handle = proxy(api, (p,m,a) -> {
                if (isObjectMethod(m.getName())) return objectMethod(p,m,a,"synthetic " + api.getSimpleName() + " " + path);
                return switch (m.getName()) {
                    case "markInterested" -> null;
                    case "addValueObserver" -> { callbacks.add(a[0]); yield null; }
                    case "get", "getRaw" -> {
                        getterCalls.merge(path,1,Integer::sum);
                        yield values.get(path);
                    }
                    default -> throw new AssertionError("Unexpected " + api.getSimpleName() + " call for " + path + ": " + m.getName());
                };
            });
            handles.put(path, handle);
            graph.register(path, handle, 0);
            publish(path, initial);
            return handle;
        }

        void publish(String path, Object value) {
            values.put(path, value);
            callbackCalls.merge(path,1,Integer::sum);
            for (Object observer : List.copyOf(observers.get(path))) {
                if (observer instanceof BooleanValueChangedCallback callback) callback.valueChanged((Boolean)value);
                else if (observer instanceof IntegerValueChangedCallback callback) callback.valueChanged((Integer)value);
                else if (observer instanceof StringValueChangedCallback callback) callback.valueChanged((String)value);
                else throw new AssertionError("Unexpected observer type for " + path + ": " + observer.getClass());
            }
        }

        JsonObject request(String context) {
            JsonObject request = new JsonObject();
            request.addProperty("id", OPERATION_ID);
            request.addProperty("deadline", System.currentTimeMillis() + 30_000L);
            request.addProperty("op", "cursorDeviceControls");
            request.addProperty("action", "browse");
            request.addProperty("context", context);
            request.addProperty("placement", "before");
            request.addProperty("confirm", true);
            request.addProperty("acknowledgeBrowserTarget", true);
            request.addProperty("allowUnverifiedAudibleImpact", true);
            request.addProperty("dryRun", false);
            return request;
        }
    }

    private static JsonObject takeResponse(Extension extension) {
        String line = extension.network.output.poll();
        check(line != null, "Expected Extension.execute pending response through Network.emitResponse");
        JsonObject envelope = JsonParser.parseString(line).getAsJsonObject();
        checkEquals(OPERATION_ID, envelope.get("id").getAsString(), "Response ID must match the Extension.execute request");
        return envelope.getAsJsonObject("result");
    }

    public static void main(String[] args) {
        Fixture fixture = new Fixture();
        try {
            Map<String,Object> initial = CursorDeviceControls.snapshot(fixture.graph,
                new CommandEvidence.Frame(new JsonObject()));
            long initialPopupRevision = fixture.graph.revisions.get("popupBrowser.exists");
            int initialPopupCallbacks = fixture.callbackCalls.get("popupBrowser.exists");
            JsonObject request = fixture.request((String)initial.get("context"));

            fixture.extension.execute(request);
            Extension.Pending pending = fixture.extension.pending;
            check(pending != null,
                "Extension.execute must route the browse command through CursorDeviceControls.Operation and wait for readback");
            check(fixture.extension.network.output.isEmpty(), "No result may be emitted before the later popup callback and getters");
            checkEquals(1, fixture.browseCalls, "Exactly one API-25 InsertionPoint.browse call is allowed");
            check("browse".equals(fixture.browseApiSignature.substring(fixture.browseApiSignature.lastIndexOf('.') + 1,
                    fixture.browseApiSignature.length() - 2)),
                "The invoked public API method must be InsertionPoint.browse(): " + fixture.browseApiSignature);
            checkEquals(initialPopupRevision, fixture.graph.revisions.get("popupBrowser.exists"),
                "The browse API return must not fabricate a PopupBrowser.exists callback");
            checkEquals(initialPopupCallbacks, fixture.callbackCalls.get("popupBrowser.exists"),
                "PopupBrowser.exists callback must arrive later than InsertionPoint.browse");
            checkEquals(Boolean.FALSE, fixture.values.get("popupBrowser.exists"),
                "The proxy popup remains closed until its later public observer callback");

            fixture.extension.pumpTick++;
            check(!pending.check().getAsBoolean(), "A closed popup getter sample must not finish the operation");
            fixture.publish("popupBrowser.exists", true);
            checkEquals(initialPopupRevision + 1, fixture.graph.revisions.get("popupBrowser.exists"),
                "The later PopupBrowser.exists callback must advance the registered API-25 observer revision once");
            checkEquals(initialPopupCallbacks + 1, fixture.callbackCalls.get("popupBrowser.exists"),
                "Exactly one later PopupBrowser.exists observer callback is simulated");

            fixture.extension.pumpTick++;
            check(!pending.check().getAsBoolean(), "One later open-state readback tick is insufficient");
            fixture.extension.pumpTick++;
            check(pending.check().getAsBoolean(), "Two distinct later open-state getter ticks should complete the Extension pending operation");

            Object raw = CommandEvidence.pending(pending.check(), pending.response(), pending.deadline(),
                System.currentTimeMillis(), pending.evidence());
            check(raw instanceof Map<?,?>, "The pending Extension service response must contain a result map");
            fixture.extension.pending = null;
            fixture.extension.respond(pending.id(), raw, pending.evidence());
            JsonObject receipt = takeResponse(fixture.extension);

            check(Boolean.TRUE.equals(receipt.get("success").getAsBoolean()), "Later popup-open getter samples should verify the requested browser opening");
            check(Boolean.TRUE.equals(receipt.get("verified").getAsBoolean()), "The Extension receipt must report its scoped later-readback verification");
            check(Boolean.TRUE.equals(receipt.get("executed").getAsBoolean()), "The Extension receipt must report the one returned API call as executed");
            check("TARGET_STATE_VERIFIED".equals(receipt.get("state").getAsString()), "Unexpected cursor-device browse result: " + receipt);
            checkEquals("cursorDevice.beforeDeviceInsertionPoint", receipt.get("target").getAsString(), "The mutation target must be the requested before insertion point");
            checkEquals(2, receipt.get("getterPasses").getAsInt(), "Exactly two later getter passes are required");
            checkEquals("browser_open_only_with_existing_device_scope_two_later_ticks", receipt.get("verificationScope").getAsString(),
                "The result must be limited to browser-open state, not device load or replacement");
            check(Boolean.TRUE.equals(receipt.getAsJsonObject("actual").get("popupBrowser.exists").getAsBoolean()),
                "The final public snapshot must read PopupBrowser.exists=true");
            checkEquals(1, fixture.browseCalls, "Later readback must not retry InsertionPoint.browse");
            check(fixture.popupObjectExistsCalls >= 2, "The production edges must reread PopupBrowser.exists through its API object getter");
            check(fixture.getterCalls.getOrDefault("popupBrowser.exists",0) >= 2,
                "The production operation must read the bound public PopupBrowser.exists Value after callback");

            JsonObject evidence = receipt.getAsJsonObject("nativeCallEvidence");
            check(evidence != null && Boolean.TRUE.equals(evidence.get("available").getAsBoolean()),
                "Extension response must retain scoped API-call evidence");
            checkEquals(1, evidence.get("entered").getAsInt(), "Exactly one public insertion API call must be entered");
            checkEquals(1, evidence.get("returned").getAsInt(), "The public insertion API call must return exactly once");
            JsonObject effect = evidence.getAsJsonArray("effects").get(0).getAsJsonObject();
            checkEquals("cursorDevice.beforeDeviceInsertionPoint", effect.get("target").getAsString(), "API evidence target must be exact");
            checkEquals("InsertionPoint.browse()", effect.get("apiCall").getAsString(), "API evidence must name the documented browse method");
            check(Boolean.TRUE.equals(effect.get("returned").getAsBoolean()), "API evidence must record normal return");
            check(Boolean.FALSE.equals(receipt.get("insertionVerified").getAsBoolean()), "Opening the browser must not claim device insertion");
            check(Boolean.FALSE.equals(receipt.get("browserTargetReusableByBrowserLoad").getAsBoolean()), "Opening the browser must not claim a reusable load target");
            check(!receipt.has("deviceCommitPrepared"), "This fixture must not prepare or claim a later device commit");
            System.out.println("CursorDeviceControlsApi25ProxyTest PASS: Extension.execute browse, one InsertionPoint.browse(), later PopupBrowser.exists observer callback and two public getter ticks; synthetic API proxy only, no native Bitwig proof");
        } finally {
            fixture.extension.network.close();
        }
    }
}
