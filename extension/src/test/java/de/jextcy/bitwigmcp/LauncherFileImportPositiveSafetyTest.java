package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import java.lang.reflect.InvocationHandler;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.net.Socket;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.util.List;
import java.util.Set;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.Supplier;

/** Offline API-proxy regression: an empty launcher slot imports only after the guarded dispatch. */
public final class LauncherFileImportPositiveSafetyTest {
    private static final String PROJECT = "Offline Project";
    private static final String ROOT_ID = "synthetic-root";
    private static final String TRACK_ID = "synthetic-pinned-track";
    private static final String INITIAL_CLIP_NAME = "Empty Slot";
    private static final String EXPECTED_CLIP_NAME = "Imported Clip";
    private static final byte[] MIDI_FILE = new byte[] {
        0x4d, 0x54, 0x68, 0x64, 0x00, 0x00, 0x00, 0x06,
        0x00, 0x00, 0x00, 0x01, 0x00, 0x60,
        0x4d, 0x54, 0x72, 0x6b, 0x00, 0x00, 0x00, 0x04,
        0x00, (byte) 0xff, 0x2f, 0x00
    };

    private record Fixture(
        Extension extension,
        AtomicReference<Boolean> hasContent,
        AtomicReference<String> clipName,
        AtomicInteger replaceCalls,
        AtomicInteger insertFileCalls,
        AtomicReference<String> insertedPath) {}

    private static void check(boolean condition, String message) {
        if (!condition) throw new AssertionError(message);
    }

    @SuppressWarnings("unchecked")
    private static <T> T proxy(Class<T> api, InvocationHandler handler) {
        return (T) Proxy.newProxyInstance(
            LauncherFileImportPositiveSafetyTest.class.getClassLoader(), new Class<?>[] {api}, handler);
    }

    private static boolean isObjectMethod(String method) {
        return Set.of("toString", "hashCode", "equals").contains(method);
    }

    private static Object objectMethod(Object target, Method method, Object[] args, String label) {
        return switch (method.getName()) {
            case "toString" -> label;
            case "hashCode" -> System.identityHashCode(target);
            case "equals" -> target == (args == null ? null : args[0]);
            default -> throw new AssertionError("Unexpected object method: " + method.getName());
        };
    }

    private static <T> T observedValue(Class<T> api, Supplier<?> current, String path) {
        return proxy(api, (p, m, a) -> {
            if (isObjectMethod(m.getName())) return objectMethod(p, m, a, "synthetic " + api.getSimpleName());
            return switch (m.getName()) {
                case "get" -> current.get();
                default -> throw new AssertionError("Unexpected " + api.getSimpleName() + " call for " + path + ": " + m.getName());
            };
        });
    }

    private static <T> T observedValue(Class<T> api, Object current, String path) {
        return observedValue(api, () -> current, path);
    }

    private static <T> void bind(Graph graph, String path, T value) {
        graph.nodes.put(path, value);
        graph.revisions.put(path, 1L);
    }

    private static Extension newExtension() {
        ControllerHost host = proxy(ControllerHost.class, (p, m, a) -> {
            if (isObjectMethod(m.getName())) return objectMethod(p, m, a, "synthetic ControllerHost");
            Class<?> type = m.getReturnType();
            if (type == void.class) return null;
            if (!type.isPrimitive()) return null;
            if (type == boolean.class) return false;
            if (type == char.class) return '\0';
            if (type == byte.class) return (byte) 0;
            if (type == short.class) return (short) 0;
            if (type == int.class) return 0;
            if (type == long.class) return 0L;
            if (type == float.class) return 0f;
            if (type == double.class) return 0d;
            throw new AssertionError("Unexpected ControllerHost return type: " + type.getName());
        });
        Extension extension = new Extension(new Definition(), host);
        // Network.emit only checks this non-null marker and enqueues the response; no socket is connected.
        extension.network.client = new Socket();
        return extension;
    }

    private static Fixture fixture() {
        Extension extension = newExtension();
        Graph graph = extension.graph;
        AtomicReference<Boolean> hasContent = new AtomicReference<>(false);
        AtomicReference<String> clipName = new AtomicReference<>(INITIAL_CLIP_NAME);
        AtomicInteger replaceCalls = new AtomicInteger();
        AtomicInteger insertFileCalls = new AtomicInteger();
        AtomicReference<String> insertedPath = new AtomicReference<>();

        StringValue projectName = observedValue(StringValue.class, PROJECT, "application.projectName");
        StringValue rootChannelId = observedValue(StringValue.class, ROOT_ID, ProjectIdentity.ROOT + ".channelId");
        BooleanValue rootExists = observedValue(BooleanValue.class, true, ProjectIdentity.ROOT + ".exists");
        Application application = proxy(Application.class, (p, m, a) -> {
            if (isObjectMethod(m.getName())) return objectMethod(p, m, a, "synthetic Application");
            return switch (m.getName()) {
                case "projectName" -> projectName;
                default -> throw new AssertionError("Unexpected Application call: " + m.getName());
            };
        });
        extension.application = application;

        bind(graph, "application.projectName", projectName);
        bind(graph, ProjectIdentity.ROOT + ".channelId", rootChannelId);
        bind(graph, ProjectIdentity.ROOT + ".exists", rootExists);
        bind(graph, "launcherTarget.track.exists", observedValue(BooleanValue.class, true, "launcherTarget.track.exists"));
        bind(graph, "launcherTarget.track.channelId", observedValue(StringValue.class, TRACK_ID, "launcherTarget.track.channelId"));
        bind(graph, "launcherTarget.track.name", observedValue(StringValue.class, "Pinned Track", "launcherTarget.track.name"));
        bind(graph, "launcherTarget.track.isPinned", observedValue(BooleanValue.class, true, "launcherTarget.track.isPinned"));
        bind(graph, "launcherTarget.track.arm", observedValue(BooleanValue.class, false, "launcherTarget.track.arm"));
        bind(graph, "launcherTarget.bank.itemCount", observedValue(IntegerValue.class, 1, "launcherTarget.bank.itemCount"));
        bind(graph, "launcherTarget.bank.scrollPosition", observedValue(IntegerValue.class, 0, "launcherTarget.bank.scrollPosition"));
        bind(graph, "launcherTarget.slot.exists", observedValue(BooleanValue.class, true, "launcherTarget.slot.exists"));
        bind(graph, "launcherTarget.slot.sceneIndex", observedValue(IntegerValue.class, 0, "launcherTarget.slot.sceneIndex"));
        bind(graph, "launcherTarget.slot.name", observedValue(StringValue.class, clipName::get, "launcherTarget.slot.name"));
        bind(graph, "launcherTarget.slot.hasContent", observedValue(BooleanValue.class, hasContent::get, "launcherTarget.slot.hasContent"));
        bind(graph, "launcherTarget.slot.isPlaying", observedValue(BooleanValue.class, false, "launcherTarget.slot.isPlaying"));
        bind(graph, "launcherTarget.slot.isRecording", observedValue(BooleanValue.class, false, "launcherTarget.slot.isRecording"));
        bind(graph, "launcherTarget.slot.isPlaybackQueued", observedValue(BooleanValue.class, false, "launcherTarget.slot.isPlaybackQueued"));
        bind(graph, "launcherTarget.slot.isRecordingQueued", observedValue(BooleanValue.class, false, "launcherTarget.slot.isRecordingQueued"));
        bind(graph, "launcherTarget.slot.isStopQueued", observedValue(BooleanValue.class, false, "launcherTarget.slot.isStopQueued"));
        bind(graph, "launcherTarget.slot.color", proxy(ColorValue.class, (p, m, a) -> {
            if (isObjectMethod(m.getName())) return objectMethod(p, m, a, "synthetic ColorValue");
            return switch (m.getName()) {
                case "red" -> 0.25f;
                case "green" -> 0.5f;
                case "blue" -> 0.75f;
                case "alpha" -> 1.0f;
                default -> throw new AssertionError("Unexpected ColorValue call: " + m.getName());
            };
        }));
        for (String path : List.of(
            "transport.isPlaying", "transport.isArrangerRecordEnabled",
            "transport.isArrangerAutomationWriteEnabled", "transport.isClipLauncherAutomationWriteEnabled")) {
            bind(graph, path, observedValue(BooleanValue.class, false, path));
        }

        InsertionPoint insertionPoint = proxy(InsertionPoint.class, (p, m, a) -> {
            if (isObjectMethod(m.getName())) return objectMethod(p, m, a, "synthetic InsertionPoint");
            if (!m.getName().equals("insertFile") || a == null || a.length != 1) {
                throw new AssertionError("Unexpected InsertionPoint call: " + m.getName());
            }
            insertFileCalls.incrementAndGet();
            String suppliedPath = (String) a[0];
            insertedPath.set(suppliedPath);
            hasContent.set(true);
            clipName.set(EXPECTED_CLIP_NAME);
            graph.bump("launcherTarget.slot.hasContent");
            graph.bump("launcherTarget.slot.name");
            return null;
        });
        ClipLauncherSlot slot = proxy(ClipLauncherSlot.class, (p, m, a) -> {
            if (isObjectMethod(m.getName())) return objectMethod(p, m, a, "synthetic ClipLauncherSlot");
            return switch (m.getName()) {
                case "exists" -> graph.nodes.get("launcherTarget.slot.exists");
                case "replaceInsertionPoint" -> {
                    replaceCalls.incrementAndGet();
                    yield insertionPoint;
                }
                default -> throw new AssertionError("Unexpected ClipLauncherSlot call: " + m.getName());
            };
        });
        graph.nodes.put("launcherTarget.slot", slot);

        return new Fixture(extension, hasContent, clipName, replaceCalls, insertFileCalls, insertedPath);
    }

    private static String sha256(byte[] bytes) throws Exception {
        return java.util.HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
    }

    private static JsonObject request(Fixture fixture, Path file, boolean dryRun, String id) throws Exception {
        Extension extension = fixture.extension();
        Graph graph = extension.graph;
        JsonObject request = new JsonObject();
        request.addProperty("id", id);
        request.addProperty("deadline", System.currentTimeMillis() + 60_000L);
        request.addProperty("op", "importLauncherFile");
        request.addProperty("confirm", true);
        request.addProperty("project", PROJECT);
        request.addProperty("projectRootId", ROOT_ID);
        request.addProperty("expectedClipName", EXPECTED_CLIP_NAME);
        request.addProperty("expectedExtensionInstanceId", extension.extensionInstanceId);
        request.addProperty("filePath", file.toAbsolutePath().normalize().toString());
        request.addProperty("fileBytes", MIDI_FILE.length);
        request.addProperty("sha256", sha256(MIDI_FILE));
        request.addProperty("dryRun", dryRun);
        request.add("beforeTarget", graph.json.toJsonTree(LauncherScopes.snapshot(graph, "launcherTarget")));
        JsonArray preconditions = new JsonArray();
        for (String path : LauncherFileImport.PATHS) {
            JsonObject condition = new JsonObject();
            condition.addProperty("path", path);
            condition.add("value", graph.json.toJsonTree(graph.read(path, "normalized")));
            condition.addProperty("observedRevision", graph.revisions.get(path));
            preconditions.add(condition);
        }
        request.add("preconditions", preconditions);
        return request;
    }

    private static JsonObject takeResponse(Extension extension, String expectedId) {
        String line = extension.network.output.poll();
        check(line != null, "Expected a queued MCP response");
        JsonObject envelope = JsonParser.parseString(line).getAsJsonObject();
        check(expectedId.equals(envelope.get("id").getAsString()), "Response ID did not match request ID");
        return envelope.getAsJsonObject("result");
    }

    private static JsonObject callEvidence(JsonObject result) {
        check(result.has("nativeCallEvidence") && result.get("nativeCallEvidence").isJsonObject(),
            "Response omitted the mutation call receipt: " + result);
        return result.getAsJsonObject("nativeCallEvidence");
    }

    private static void checkDryRun(Path file) throws Exception {
        Fixture fixture = fixture();
        Extension extension = fixture.extension();
        try {
            String id = "launcher-import-dry-run";
            extension.execute(request(fixture, file, true, id));
            JsonObject result = takeResponse(extension, id);
            check(Boolean.TRUE.equals(result.get("success").getAsBoolean()), "Valid empty-slot dry run should pass preflight: " + result);
            check(Boolean.FALSE.equals(result.get("verified").getAsBoolean()), "Dry run must not claim target verification");
            check(Boolean.FALSE.equals(result.get("executed").getAsBoolean()), "Dry run must report executed=false");
            check("DRY_RUN".equals(result.get("state").getAsString()), "Unexpected dry-run state: " + result);
            check(fixture.replaceCalls().get() == 0, "Dry run must not acquire the slot insertion point");
            check(fixture.insertFileCalls().get() == 0, "Dry run must not call InsertionPoint.insertFile");
            check(Boolean.FALSE.equals(fixture.hasContent().get()), "Dry run must leave the synthetic slot empty");
            check(INITIAL_CLIP_NAME.equals(fixture.clipName().get()), "Dry run must preserve the synthetic slot name");
            JsonObject evidence = callEvidence(result);
            check(evidence.get("entered").getAsInt() == 0 && evidence.get("returned").getAsInt() == 0,
                "Dry-run mutation receipt must show zero API entries and returns: " + evidence);
            check(evidence.getAsJsonArray("effects").isEmpty(), "Dry-run mutation receipt must contain no API effects");
            check(extension.pending == null, "Dry-run request must not create a pending readback");
        } finally {
            extension.network.close();
        }
    }

    private static void checkPositiveImport(Path file) throws Exception {
        Fixture fixture = fixture();
        Extension extension = fixture.extension();
        try {
            String id = "launcher-import-positive";
            extension.execute(request(fixture, file, false, id));
            Extension.Pending pending = extension.pending;
            check(pending != null, "Positive import must schedule later slot readback");
            check(fixture.replaceCalls().get() == 1, "Positive import must acquire exactly one replacement insertion point");
            check(fixture.insertFileCalls().get() == 1, "Positive import must call InsertionPoint.insertFile exactly once");
            check(file.toAbsolutePath().normalize().toString().equals(fixture.insertedPath().get()),
                "InsertionPoint.insertFile received an unexpected file path");
            check(Boolean.TRUE.equals(fixture.hasContent().get()), "Synthetic API dispatch must report slot content after insertion");
            check(EXPECTED_CLIP_NAME.equals(fixture.clipName().get()), "Synthetic API dispatch must expose the expected clip name");
            check(extension.network.output.isEmpty(), "Positive import must wait for later readback before responding");

            extension.pumpTick++;
            boolean complete = pending.check().getAsBoolean();
            check(!complete, "One later synthetic controller tick must not satisfy the two-pass slot readback");
            extension.pumpTick++;
            complete = pending.check().getAsBoolean();
            check(complete, "Two later synthetic controller ticks should complete the expected slot readback");
            Object rawResult = pending.response().get();
            extension.respond(pending.id(), rawResult, pending.evidence());
            JsonObject result = takeResponse(extension, id);
            check(Boolean.TRUE.equals(result.get("success").getAsBoolean()), "Expected slot readback should verify the positive import: " + result);
            check(Boolean.TRUE.equals(result.get("verified").getAsBoolean()), "Positive import must report verified=true");
            check(Boolean.TRUE.equals(result.get("executed").getAsBoolean()), "Positive import must report executed=true");
            check(Boolean.FALSE.equals(result.get("executionUnknown").getAsBoolean()), "Returned API call must not be marked execution-unknown");
            check("TARGET_STATE_VERIFIED".equals(result.get("state").getAsString()), "Unexpected positive import state: " + result);
            check("InsertionPoint.insertFile".equals(result.get("apiCall").getAsString()), "Unexpected API operation in receipt: " + result);
            check(result.get("getterPasses").getAsInt() == 2, "Positive import must report exactly two later getter passes");
            check(Boolean.FALSE.equals(result.get("contentVerified").getAsBoolean()), "Slot metadata must not imply imported content verification");
            check(Boolean.FALSE.equals(result.get("sourceBytesConsumedByBitwigVerified").getAsBoolean()),
                "File API return must not imply independent source-byte consumption evidence");

            JsonObject evidence = callEvidence(result);
            check(evidence.get("entered").getAsInt() == 1 && evidence.get("returned").getAsInt() == 1,
                "Positive mutation receipt must contain exactly one returned API call: " + evidence);
            check(!evidence.get("effectsTruncated").getAsBoolean(), "Positive mutation receipt must not be truncated");
            JsonArray effects = evidence.getAsJsonArray("effects");
            check(effects.size() == 1, "Positive mutation receipt must contain exactly one API effect: " + evidence);
            JsonObject effect = effects.get(0).getAsJsonObject();
            check("launcherTarget.slot".equals(effect.get("target").getAsString()), "Mutation receipt target did not match the guarded slot");
            check("InsertionPoint.insertFile".equals(effect.get("apiCall").getAsString()), "Mutation receipt API call did not match insertFile");
            check(effect.get("returned").getAsBoolean(), "Mutation receipt must record normal API return");
            check(fixture.replaceCalls().get() == 1 && fixture.insertFileCalls().get() == 1,
                "Readback must not repeat insertion-point acquisition or file insertion");
        } finally {
            extension.network.close();
        }
    }

    public static void main(String[] args) throws Exception {
        Path tempDirectory = Path.of(System.getProperty("java.io.tmpdir")).toRealPath();
        Path file = Files.createTempFile(tempDirectory, "launcher-import-proxy-", ".mid");
        try {
            Files.write(file, MIDI_FILE);
            Path canonical = file.toAbsolutePath().normalize();
            check(file.toRealPath().equals(canonical), "Temporary MIDI file path must be canonical for file preflight");
            check(Files.size(file) == MIDI_FILE.length, "Temporary MIDI fixture has unexpected size");
            check(sha256(Files.readAllBytes(file)).equals(sha256(MIDI_FILE)), "Temporary MIDI fixture hash did not match request");
            checkDryRun(file);
            checkPositiveImport(file);
            System.out.println("LauncherFileImportPositiveSafetyTest PASS: dry run is inert and one empty-slot insertion verifies through proxy readback");
        } finally {
            Files.deleteIfExists(file);
        }
    }
}
