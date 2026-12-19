package de.jextcy.bitwigmcp;

import com.bitwig.extension.callback.BooleanValueChangedCallback;
import com.bitwig.extension.callback.IntegerValueChangedCallback;
import com.bitwig.extension.callback.StringValueChangedCallback;
import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.lang.reflect.*;
import java.net.Socket;
import java.util.*;

/** Offline API-25 proxy regression for empty launcher-clip creation through Extension.execute. */
public final class CreateNoteClipApi25ProxyTest {
    private static final String PROJECT = "Offline Note Clip API-25 Project";
    private static final String ROOT_ID = "offline-note-clip-api25-root";
    private static final String TRACK_ID = "offline-note-clip-api25-track";
    private static final String BANK = "cursorTrack.clipLauncherSlotBank";
    private static final String SLOT = "cursorTrack.clips.1";
    private static final String CONTENT = SLOT + ".hasContent";
    private static final int SCENE = 1;
    private static final int LENGTH_BEATS = 8;
    private static int checks;

    private record CreateCall(Method signature, int lengthBeats) {}

    private static void check(boolean condition, String message) {
        checks++;
        if (!condition) throw new AssertionError(message);
    }

    private static void checkEquals(Object expected, Object actual, String message) {
        check(Objects.equals(expected, actual), message + ": expected=" + expected + ", actual=" + actual);
    }

    @SuppressWarnings("unchecked")
    private static <T> T proxy(Class<T> api, InvocationHandler handler) {
        return (T) Proxy.newProxyInstance(CreateNoteClipApi25ProxyTest.class.getClassLoader(),
            new Class<?>[] {api}, handler);
    }

    private static boolean isObjectMethod(Method method) {
        return method.getDeclaringClass() == Object.class;
    }

    private static Object objectMethod(Object receiver, Method method, Object[] args, String label) {
        return switch (method.getName()) {
            case "toString" -> label;
            case "hashCode" -> System.identityHashCode(receiver);
            case "equals" -> receiver == (args == null ? null : args[0]);
            default -> throw new AssertionError("Unexpected Object method: " + method.getName());
        };
    }

    private static final class ObservedValue {
        final Class<?> api;
        final String label;
        final List<Object> observers = new ArrayList<>();
        final Object handle;
        Object current;

        ObservedValue(Class<?> api, Object initial, String label) {
            this.api = api;
            this.label = label;
            this.current = initial;
            this.handle = Proxy.newProxyInstance(CreateNoteClipApi25ProxyTest.class.getClassLoader(),
                new Class<?>[] {api}, (receiver, method, args) -> {
                    if (isObjectMethod(method)) return objectMethod(receiver, method, args, label);
                    return switch (method.getName()) {
                        case "get" -> current;
                        case "markInterested" -> null;
                        case "addValueObserver" -> { observers.add(args[0]); yield null; }
                        default -> throw new AssertionError("Unexpected " + api.getSimpleName()
                            + " call for " + label + ": " + method.getName());
                    };
                });
        }

        void change(Object value) {
            current = value;
            publish();
        }

        void publish() {
            for (Object observer : List.copyOf(observers)) {
                if (observer instanceof BooleanValueChangedCallback callback)
                    callback.valueChanged((Boolean) current);
                else if (observer instanceof IntegerValueChangedCallback callback)
                    callback.valueChanged((Integer) current);
                else if (observer instanceof StringValueChangedCallback callback)
                    callback.valueChanged((String) current);
                else throw new AssertionError("Unexpected observer type: " + observer.getClass().getName());
            }
        }
    }

    private static final class Fixture implements AutoCloseable {
        final Extension extension;
        final Graph graph;
        final ObservedValue projectName;
        final ObservedValue rootId;
        final ObservedValue trackId;
        final ObservedValue trackExists;
        final ObservedValue trackName;
        final ObservedValue bankExists;
        final ObservedValue bankScroll;
        final ObservedValue bankCount;
        final ObservedValue slotExists;
        final ObservedValue slotScene;
        final ObservedValue slotName;
        final ObservedValue hasContent;
        final List<CreateCall> createCalls = new ArrayList<>();
        final ClipLauncherSlot slot;
        final ClipLauncherSlotBank bank;
        boolean throwFromCreate;
        boolean publishContentOnReturn = true;

        Fixture(boolean initiallyHasContent) throws Exception {
            ControllerHost host = proxy(ControllerHost.class, (receiver, method, args) -> {
                if (isObjectMethod(method)) return objectMethod(receiver, method, args, "synthetic ControllerHost");
                if (method.getReturnType() == void.class) return null;
                if (!method.getReturnType().isPrimitive()) return null;
                if (method.getReturnType() == boolean.class) return false;
                if (method.getReturnType() == int.class) return 0;
                if (method.getReturnType() == long.class) return 0L;
                if (method.getReturnType() == double.class) return 0d;
                if (method.getReturnType() == float.class) return 0f;
                if (method.getReturnType() == short.class) return (short) 0;
                if (method.getReturnType() == byte.class) return (byte) 0;
                if (method.getReturnType() == char.class) return '\0';
                throw new AssertionError("Unexpected ControllerHost return type: " + method.getReturnType());
            });
            extension = new Extension(new Definition(), host);
            graph = extension.graph;

            projectName = addValue("application.projectName", StringValue.class, PROJECT, "project name");
            rootId = addValue(LaterReadback.ROOT, StringValue.class, ROOT_ID, "project root ID");
            trackId = addValue("cursorTrack.channelId", StringValue.class, TRACK_ID, "track ID");
            trackExists = addValue("cursorTrack.exists", BooleanValue.class, true, "track exists");
            trackName = addValue("cursorTrack.name", SettableStringValue.class, "Offline Clip Track", "track name");
            addValue("tracks.scrollPosition", IntegerValue.class, 0, "track scroll position");
            addValue("devices.scrollPosition", IntegerValue.class, 0, "device scroll position");
            bankExists = addValue(BANK + ".exists", BooleanValue.class, true, "clip bank exists");
            bankScroll = addValue(BANK + ".scrollPosition", IntegerValue.class, 0, "clip bank scroll position");
            bankCount = addValue(BANK + ".itemCount", IntegerValue.class, 4, "clip bank item count");
            slotExists = addValue(SLOT + ".exists", BooleanValue.class, true, "clip slot exists");
            slotScene = addValue(SLOT + ".sceneIndex", IntegerValue.class, SCENE, "clip slot scene index");
            slotName = addValue(SLOT + ".name", SettableStringValue.class, "", "clip slot name");
            hasContent = addValue(CONTENT, BooleanValue.class, initiallyHasContent, "clip slot content");

            Application application = proxy(Application.class, (receiver, method, args) -> {
                if (isObjectMethod(method)) return objectMethod(receiver, method, args, "synthetic Application");
                if (method.getName().equals("projectName")) return projectName.handle;
                throw new AssertionError("Unexpected Application call: " + method.getName());
            });
            extension.application = application;
            graph.register("application", application, 0);

            CursorTrack track = proxy(CursorTrack.class, (receiver, method, args) -> {
                if (isObjectMethod(method)) return objectMethod(receiver, method, args, "synthetic CursorTrack");
                return switch (method.getName()) {
                    case "channelId" -> trackId.handle;
                    case "exists" -> trackExists.handle;
                    case "name" -> trackName.handle;
                    default -> throw new AssertionError("Unexpected CursorTrack call: " + method.getName());
                };
            });
            graph.register("cursorTrack", track, 0);

            slot = proxy(ClipLauncherSlot.class, (receiver, method, args) -> {
                if (isObjectMethod(method)) return objectMethod(receiver, method, args, "synthetic ClipLauncherSlot");
                return switch (method.getName()) {
                    case "exists" -> slotExists.handle;
                    case "sceneIndex" -> slotScene.handle;
                    case "name" -> slotName.handle;
                    case "createEmptyClip" -> {
                        Method apiMethod = ClipLauncherSlot.class.getMethod("createEmptyClip", int.class);
                        check(method.equals(apiMethod), "Dispatcher must enter the exact public API-25 method");
                        check(method.getParameterCount() == 1 && method.getParameterTypes()[0] == int.class
                            && method.getReturnType() == void.class, "createEmptyClip API signature changed");
                        check(args != null && args.length == 1 && args[0] instanceof Integer,
                            "createEmptyClip must receive exactly one integer length");
                        createCalls.add(new CreateCall(method, (Integer) args[0]));
                        if (throwFromCreate) throw new IllegalStateException("synthetic createEmptyClip proxy failure");
                        if (publishContentOnReturn) hasContent.change(true);
                        yield null;
                    }
                    default -> throw new AssertionError("Unexpected ClipLauncherSlot call: " + method.getName());
                };
            });
            bank = proxy(ClipLauncherSlotBank.class, (receiver, method, args) -> {
                if (isObjectMethod(method)) return objectMethod(receiver, method, args, "synthetic ClipLauncherSlotBank");
                return switch (method.getName()) {
                    case "exists" -> bankExists.handle;
                    case "getSizeOfBank" -> 16;
                    case "getCapacityOfBank" -> 16;
                    case "getItemAt" -> {
                        check(args != null && args.length == 1 && (Integer) args[0] == SCENE,
                            "Clip bank guard must resolve only the observed local scene slot");
                        yield slot;
                    }
                    default -> throw new AssertionError("Unexpected ClipLauncherSlotBank call: " + method.getName());
                };
            });
            graph.register(BANK, bank, 0);
            graph.register(SLOT, slot, 0);
            for (ObservedValue cell : List.of(projectName, rootId, trackId, trackExists, trackName,
                    bankExists, bankScroll, bankCount, slotExists, slotScene, slotName, hasContent))
                cell.publish();
            extension.network.client = new Socket();
        }

        private ObservedValue addValue(String path, Class<?> api, Object value, String label) {
            ObservedValue cell = new ObservedValue(api, value, "synthetic " + label);
            graph.register(path, cell.handle, 0);
            cell.publish();
            return cell;
        }

        JsonObject request(String id, boolean confirm, boolean contentPrecondition) throws Exception {
            JsonObject request = new JsonObject();
            request.addProperty("id", id);
            request.addProperty("deadline", System.currentTimeMillis() + 30_000L);
            request.addProperty("op", "invoke");
            request.addProperty("path", SLOT);
            request.addProperty("method", "createEmptyClip");
            request.addProperty("signature", ClipLauncherSlot.class.getMethod("createEmptyClip", int.class).toGenericString());
            request.addProperty("context", graph.context(SLOT));
            if (confirm) request.addProperty("confirm", true);
            JsonArray args = new JsonArray();
            args.add(LENGTH_BEATS);
            request.add("args", args);
            request.addProperty("verifyPath", CONTENT);
            request.addProperty("verifyMode", "normalized");
            request.addProperty("expected", true);
            request.addProperty("clipSlotPath", SLOT);

            JsonObject projectScope = new JsonObject();
            projectScope.addProperty("project", PROJECT);
            projectScope.addProperty("projectRootId", ROOT_ID);
            projectScope.addProperty("rootRevision", graph.revisions.get(LaterReadback.ROOT));
            projectScope.addProperty("nameRevision", graph.revisions.get("application.projectName"));
            request.add("projectScope", projectScope);

            JsonObject bankWindow = new JsonObject();
            bankWindow.addProperty("size", 16);
            bankWindow.addProperty("capacity", 16);
            bankWindow.addProperty("totalItems", 4);
            bankWindow.addProperty("offset", 0);
            request.add("bankWindow", bankWindow);

            JsonArray preconditions = new JsonArray();
            addCondition(preconditions, "cursorTrack.channelId", TRACK_ID, true, false);
            addCondition(preconditions, "cursorTrack.exists", true, false, false);
            addCondition(preconditions, SLOT + ".sceneIndex", SCENE, true, false);
            addCondition(preconditions, SLOT + ".exists", true, true, false);
            addCondition(preconditions, LaterReadback.ROOT, ROOT_ID, false, true);
            addCondition(preconditions, "application.projectName", PROJECT, false, true);
            addCondition(preconditions, BANK + ".itemCount", 4, false, false);
            addCondition(preconditions, BANK + ".scrollPosition", 0, false, false);
            if (contentPrecondition) addCondition(preconditions, CONTENT, false, true, true);
            request.add("preconditions", preconditions);
            return request;
        }

        private void addCondition(JsonArray list, String path, Object value, boolean withContext,
                boolean withRevision) {
            JsonObject condition = new JsonObject();
            condition.addProperty("path", path);
            condition.add("value", new Gson().toJsonTree(value));
            if (withContext) condition.addProperty("context", graph.context(path));
            if (withRevision) condition.addProperty("observedRevision", graph.revisions.get(path));
            list.add(condition);
        }

        JsonObject execute(JsonObject request) {
            extension.execute(request);
            String line = extension.network.output.poll();
            check(line != null, "Extension.execute must serialize an immediate response");
            JsonObject envelope = JsonParser.parseString(line).getAsJsonObject();
            checkEquals(request.get("id").getAsString(), envelope.get("id").getAsString(),
                "Serialized response ID changed");
            return envelope.getAsJsonObject("result");
        }

        JsonObject finishPending(Extension.Pending pending) {
            Object result = pending.response().get();
            extension.pending = null;
            extension.respond(pending.id(), result, pending.evidence());
            String line = extension.network.output.poll();
            check(line != null, "Completed pending invoke must serialize its later-readback response");
            return JsonParser.parseString(line).getAsJsonObject().getAsJsonObject("result");
        }

        @Override public void close() {
            extension.network.close();
        }
    }

    public static void main(String[] args) throws Exception {
        try (Fixture fixture = new Fixture(false)) {
            String id = "create-note-clip-api25-positive";
            long initialRevision = fixture.graph.revisions.get(CONTENT);
            fixture.extension.execute(fixture.request(id, true, true));
            Extension.Pending pending = fixture.extension.pending;
            check(pending != null, "Trusted createEmptyClip invoke must await later target-state readback");
            check(fixture.extension.network.output.isEmpty(), "No verified response may precede later getter frames");
            checkEquals(1, fixture.createCalls.size(), "The public clip-creation API must be invoked exactly once");
            checkEquals(LENGTH_BEATS, fixture.createCalls.get(0).lengthBeats(), "Requested beat length must be forwarded exactly");
            check(fixture.createCalls.get(0).signature().equals(
                ClipLauncherSlot.class.getMethod("createEmptyClip", int.class)),
                "Invocation must match the public ClipLauncherSlot API-25 method");
            check(fixture.graph.revisions.get(CONTENT) > initialRevision,
                "Synthetic hasContent callback must advance the registered target revision");

            fixture.extension.pumpTick++;
            check(!pending.check().getAsBoolean(), "One later getter tick is insufficient to verify the created clip");
            long firstSampleRevision = fixture.graph.revisions.get(CONTENT);
            fixture.extension.pumpTick++;
            check(pending.check().getAsBoolean(), "Two distinct later getter ticks should verify hasContent=true");
            checkEquals(firstSampleRevision, fixture.graph.revisions.get(CONTENT),
                "Getter-only readback ticks must not fabricate another observer revision");

            JsonObject receipt = fixture.finishPending(pending);
            check(Boolean.TRUE.equals(receipt.get("success").getAsBoolean()), "Synthetic target state should verify");
            check(Boolean.TRUE.equals(receipt.get("verified").getAsBoolean()), "Verified receipt must say verified=true");
            check(Boolean.TRUE.equals(receipt.get("executed").getAsBoolean()), "Returned API command must say executed=true");
            checkEquals("TARGET_STATE_VERIFIED", receipt.get("state").getAsString(), "Receipt state must reflect the observed slot content");
            checkEquals(CONTENT, receipt.get("target").getAsString(), "Receipt target must be the bound hasContent value");
            check(Boolean.FALSE.equals(receipt.get("previous").getAsBoolean()), "Receipt must retain the observed empty-slot baseline");
            check(Boolean.TRUE.equals(receipt.get("actual").getAsBoolean()), "Two later public getter frames must observe slot content");
            checkEquals(2, receipt.get("getterPasses").getAsInt(), "Exactly two later getter passes are required");
            check(receipt.get("apiCall").getAsString().contains("createEmptyClip(int)"),
                "Receipt must name the public API method signature");
            JsonObject evidence = receipt.getAsJsonObject("nativeCallEvidence");
            check(Boolean.TRUE.equals(evidence.get("available").getAsBoolean()), "Receipt must retain scoped call evidence");
            checkEquals(1, evidence.get("entered").getAsInt(), "Exactly one API call should be entered");
            checkEquals(1, evidence.get("returned").getAsInt(), "The API call should return exactly once");
            JsonObject effect = evidence.getAsJsonArray("effects").get(0).getAsJsonObject();
            checkEquals(SLOT, effect.get("target").getAsString(), "Call effect must identify the clip slot");
            check(effect.get("apiCall").getAsString().contains("createEmptyClip(int)"),
                "Call effect must identify the public API signature");
            check(Boolean.TRUE.equals(effect.get("returned").getAsBoolean()), "Call effect must show normal API return");
            checkEquals(1, fixture.createCalls.size(), "Readback must not retry the public API call");
        }

        try (Fixture fixture = new Fixture(true)) {
            JsonObject receipt = fixture.execute(fixture.request("create-note-clip-already-filled", true, false));
            check(Boolean.FALSE.equals(receipt.get("success").getAsBoolean()), "An already-filled slot must fail closed");
            checkEquals("FAILED", receipt.get("state").getAsString(), "Already-filled slot must be rejected before dispatch");
            checkEquals("CLIP_ALREADY_EXISTS", receipt.getAsJsonObject("error").get("code").getAsString(),
                "Already-filled slot must preserve the specific guard code");
            check(fixture.createCalls.isEmpty(), "Existing content must block ClipLauncherSlot.createEmptyClip");
        }

        try (Fixture fixture = new Fixture(false)) {
            JsonObject receipt = fixture.execute(fixture.request("create-note-clip-missing-confirm", false, true));
            checkEquals("CONFIRM_REQUIRED", receipt.getAsJsonObject("error").get("code").getAsString(),
                "Missing explicit confirmation must be rejected");
            check(fixture.createCalls.isEmpty(), "Missing confirmation must not enter the public API");
        }

        try (Fixture fixture = new Fixture(false)) {
            JsonObject request = fixture.request("create-note-clip-stale-context", true, true);
            fixture.projectName.change("Changed synthetic project");
            JsonObject receipt = fixture.execute(request);
            checkEquals("STALE_TARGET", receipt.getAsJsonObject("error").get("code").getAsString(),
                "Changed project identity must invalidate the prepared clip context");
            check(fixture.createCalls.isEmpty(), "Stale project context must not enter the public API");
        }

        try (Fixture fixture = new Fixture(false)) {
            fixture.throwFromCreate = true;
            JsonObject receipt = fixture.execute(fixture.request("create-note-clip-unknown-api-return", true, true));
            check(Boolean.FALSE.equals(receipt.get("success").getAsBoolean()), "Thrown proxy invocation must not claim success");
            check(Boolean.FALSE.equals(receipt.get("verified").getAsBoolean()), "Thrown proxy invocation cannot verify the target");
            check(Boolean.TRUE.equals(receipt.get("executionUnknown").getAsBoolean()),
                "Entered API call without a return must remain execution-unknown");
            check(Boolean.TRUE.equals(receipt.get("noAutomaticRetry").getAsBoolean()),
                "Unknown API execution must prohibit an automatic retry");
            checkEquals(1, receipt.get("enteredApiCalls").getAsInt(), "Unknown receipt must retain API entry count");
            checkEquals(0, receipt.get("returnedApiCalls").getAsInt(), "Unknown receipt must retain missing API return");
            checkEquals(1, fixture.createCalls.size(), "Unknown API invocation must not be retried");
        }

        try (Fixture fixture = new Fixture(false)) {
            fixture.publishContentOnReturn = false;
            fixture.extension.execute(fixture.request("create-note-clip-noop-api", true, true));
            Extension.Pending pending = fixture.extension.pending;
            check(pending != null, "No-op API return must remain pending until readback resolves");
            checkEquals(1, fixture.createCalls.size(), "No-op API should still be entered exactly once");
            fixture.extension.pumpTick++;
            check(!pending.check().getAsBoolean(), "A no-op API result must not pass its first getter tick");
            fixture.extension.pumpTick++;
            check(!pending.check().getAsBoolean(), "A no-op API result must not pass its second getter tick");
            Object timed = CommandEvidence.pending(pending.check(), pending.response(), pending.deadline(),
                pending.deadline() + 1, pending.evidence());
            check(timed instanceof Map<?, ?>, "Expired no-op verification must produce a bounded receipt");
            @SuppressWarnings("unchecked") Map<String, Object> timedReceipt = (Map<String, Object>) timed;
            fixture.extension.pending = null;
            fixture.extension.respond(pending.id(), timedReceipt, pending.evidence());
            String line = fixture.extension.network.output.poll();
            check(line != null, "No-op verification result must serialize");
            JsonObject receipt = JsonParser.parseString(line).getAsJsonObject().getAsJsonObject("result");
            check(Boolean.FALSE.equals(receipt.get("success").getAsBoolean()), "No-op API must not claim success");
            check(Boolean.FALSE.equals(receipt.get("verified").getAsBoolean()), "No-op API target must remain unverified");
            check(Boolean.TRUE.equals(receipt.get("executed").getAsBoolean()), "Normal void return remains command-executed");
            checkEquals("READBACK_MISMATCH", receipt.get("state").getAsString(),
                "No-op API must report the missing target-state change");
            checkEquals(1, fixture.createCalls.size(), "Failed readback must not retry createEmptyClip");
        }

        System.out.println("CreateNoteClipApi25ProxyTest PASS: " + checks
            + " assertions; Extension.execute, exact API-25 call, two synthetic later hasContent getter ticks, guards, unknown/no-op fail-closed; proxy-only");
    }
}
