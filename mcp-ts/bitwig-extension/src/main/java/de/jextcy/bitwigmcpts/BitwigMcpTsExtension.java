package de.jextcy.bitwigmcpts;

import com.bitwig.extension.callback.BooleanValueChangedCallback;
import com.bitwig.extension.callback.DoubleValueChangedCallback;
import com.bitwig.extension.callback.StringValueChangedCallback;
import com.bitwig.extension.controller.ControllerExtension;
import com.bitwig.extension.controller.api.Application;
import com.bitwig.extension.controller.api.ClipLauncherSlot;
import com.bitwig.extension.controller.api.ClipLauncherSlotBank;
import com.bitwig.extension.controller.api.ControllerHost;
import com.bitwig.extension.controller.api.Project;
import com.bitwig.extension.controller.api.Scene;
import com.bitwig.extension.controller.api.SceneBank;
import com.bitwig.extension.controller.api.Track;
import com.bitwig.extension.controller.api.TrackBank;
import com.bitwig.extension.controller.api.Transport;
import java.io.IOException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Controller extension that serves the MCP TypeScript server over a local NDJSON bridge.
 * Every Bitwig API call happens on the Bitwig controller thread inside pump(), which reschedules
 * itself with ControllerHost.scheduleTask. Network I/O lives in BridgeServer threads.
 */
public final class BitwigMcpTsExtension extends ControllerExtension {
    static final int PROTOCOL_VERSION = 1;
    static final int BRIDGE_PORT = 61170;
    static final int TRACKS = 64;
    static final int SENDS = 0;
    static final int SCENES = 32;
    private static final long PUMP_MS = 10;

    private final ControllerHost host;
    private BridgeServer bridge;
    private Transport transport;
    private Application application;
    private Project project;
    private TrackBank trackBank;
    private SceneBank sceneBank;
    private volatile boolean helloPending;
    private boolean running;

    BitwigMcpTsExtension(BitwigMcpTsExtensionDefinition definition, ControllerHost host) {
        super(definition, host);
        this.host = host;
    }

    @Override
    public void init() {
        transport = host.createTransport();
        application = host.createApplication();
        project = host.getProject();
        trackBank = host.createMainTrackBank(TRACKS, SENDS, SCENES);
        sceneBank = trackBank.sceneBank();
        markInterested();
        bridge = new BridgeServer(BRIDGE_PORT, host::println, () -> helloPending = true);
        try {
            bridge.start();
            host.println("MCP TS bridge listening on 127.0.0.1:" + bridge.port());
        } catch (IOException e) {
            host.errorln("MCP TS bridge found no free port in " + BRIDGE_PORT + ".." + (BRIDGE_PORT + BridgeServer.PORT_RANGE - 1) + ": " + e.getMessage());
        }
        running = true;
        host.scheduleTask(this::pump, PUMP_MS);
    }

    @Override
    public void exit() {
        running = false;
        if (bridge != null) bridge.stop();
    }

    @Override
    public void flush() { }

    // ---------------------------------------------------------------- observation setup (init only)

    private void markInterested() {
        transport.isPlaying().markInterested();
        transport.isArrangerRecordEnabled().markInterested();
        transport.tempo().markInterested();
        transport.getPosition().markInterested();
        transport.playPosition().markInterested();
        transport.isArrangerLoopEnabled().markInterested();
        transport.arrangerLoopStart().markInterested();
        transport.arrangerLoopDuration().markInterested();
        transport.isMetronomeEnabled().markInterested();
        transport.timeSignature().markInterested();
        application.projectName().markInterested();
        application.hasActiveEngine().markInterested();
        project.isModified().markInterested();
        trackBank.itemCount().markInterested();
        sceneBank.itemCount().markInterested();

        transport.isPlaying().addValueObserver((BooleanValueChangedCallback) v -> event("transport.isPlaying", map("isPlaying", v)));
        transport.tempo().value().addRawValueObserver((DoubleValueChangedCallback) v -> event("transport.tempo", map("tempoBpm", v)));
        application.projectName().addValueObserver((StringValueChangedCallback) v -> event("project.name", map("projectName", v)));

        for (int i = 0; i < TRACKS; i++) {
            Track track = (Track) trackBank.getItemAt(i);
            final int index = i;
            track.exists().markInterested();
            track.channelId().markInterested();
            track.name().markInterested();
            track.trackType().markInterested();
            track.isGroup().markInterested();
            track.color().markInterested();
            track.mute().markInterested();
            track.solo().markInterested();
            track.arm().markInterested();
            track.volume().markInterested();
            track.volume().displayedValue().markInterested();
            track.pan().markInterested();
            track.pan().displayedValue().markInterested();
            track.canHoldNoteData().markInterested();
            track.canHoldAudioData().markInterested();
            track.name().addValueObserver((StringValueChangedCallback) v -> event("track.name", map("trackIndex", index, "name", v)));
            track.mute().addValueObserver((BooleanValueChangedCallback) v -> event("track.mute", map("trackIndex", index, "mute", v)));
            ClipLauncherSlotBank slots = track.clipLauncherSlotBank();
            for (int s = 0; s < SCENES; s++) {
                ClipLauncherSlot slot = (ClipLauncherSlot) slots.getItemAt(s);
                slot.exists().markInterested();
                slot.hasContent().markInterested();
                slot.isPlaying().markInterested();
                slot.isPlaybackQueued().markInterested();
                slot.isRecording().markInterested();
                slot.isStopQueued().markInterested();
                slot.name().markInterested();
                slot.color().markInterested();
            }
        }
        for (int s = 0; s < SCENES; s++) {
            Scene scene = (Scene) sceneBank.getItemAt(s);
            scene.exists().markInterested();
            scene.name().markInterested();
            scene.clipCount().markInterested();
        }
    }

    // ---------------------------------------------------------------- Bitwig-thread pump

    private void pump() {
        if (!running) return;
        try {
            if (helloPending) {
                helloPending = false;
                event("bridge.hello", hostInfo());
            }
            String line;
            int budget = 64;
            while (budget-- > 0 && (line = bridge.inbound.poll()) != null) handleLine(line);
        } catch (RuntimeException e) {
            host.errorln("MCP TS bridge pump error: " + e.getMessage());
        } finally {
            if (running) host.scheduleTask(this::pump, PUMP_MS);
        }
    }

    @SuppressWarnings("unchecked")
    private void handleLine(String line) {
        String requestId = null;
        try {
            Object parsed = Json.parse(line);
            if (!(parsed instanceof Map<?, ?> raw)) throw new BridgeException("BITWIG_INVALID_ARGUMENT", "request is not an object");
            Map<String, Object> request = (Map<String, Object>) raw;
            requestId = request.get("requestId") instanceof String id ? id : null;
            if (requestId == null) throw new BridgeException("BITWIG_INVALID_ARGUMENT", "missing requestId");
            if (!(request.get("protocolVersion") instanceof Number v) || v.intValue() != PROTOCOL_VERSION)
                throw new BridgeException("BITWIG_BRIDGE_ERROR", "unsupported protocolVersion");
            if (request.get("deadline") instanceof Number deadline && System.currentTimeMillis() > deadline.longValue())
                throw new BridgeException("BITWIG_TIMEOUT", "request expired before execution");
            String method = request.get("method") instanceof String m ? m : "";
            Map<String, Object> params = request.get("params") instanceof Map<?, ?> p ? (Map<String, Object>) p : new LinkedHashMap<>();
            respond(requestId, dispatch(method, params), null);
        } catch (BridgeException e) {
            if (requestId != null) respond(requestId, null, e);
        } catch (IllegalArgumentException e) {
            if (requestId != null) respond(requestId, null, new BridgeException("BITWIG_INVALID_ARGUMENT", e.getMessage()));
        } catch (RuntimeException e) {
            if (requestId != null) respond(requestId, null, new BridgeException("BITWIG_INTERNAL_ERROR", String.valueOf(e.getMessage())));
        }
    }

    private void respond(String requestId, Map<String, Object> result, BridgeException error) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("protocolVersion", PROTOCOL_VERSION);
        out.put("requestId", requestId);
        out.put("timestamp", System.currentTimeMillis());
        if (error != null) out.put("error", map("code", error.code, "message", error.getMessage()));
        else out.put("result", result);
        bridge.send(Json.stringify(out));
    }

    private void event(String name, Map<String, Object> data) {
        if (bridge == null || !bridge.hasClient()) return;
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("protocolVersion", PROTOCOL_VERSION);
        out.put("event", name);
        out.put("eventId", UUID.randomUUID().toString());
        out.put("timestamp", System.currentTimeMillis());
        out.put("data", data);
        bridge.send(Json.stringify(out));
    }

    // ---------------------------------------------------------------- dispatch

    private Map<String, Object> dispatch(String method, Map<String, Object> p) {
        return switch (method) {
            case "host.ping" -> map("ok", true);
            case "host.info" -> hostInfo();
            case "project.get" -> map("projectName", application.projectName().get(), "isModified", project.isModified().get(), "hasActiveEngine", application.hasActiveEngine().get());
            case "transport.get" -> transportState();
            case "transport.play" -> { transport.play(); yield dispatched(); }
            case "transport.stop" -> { transport.stop(); yield dispatched(); }
            case "transport.record" -> { transport.record(); yield dispatched(); }
            case "transport.setTempo" -> { transport.tempo().setRaw(number(p, "bpm", 20, 666)); yield dispatched(); }
            case "transport.setPosition" -> { transport.setPosition(number(p, "beats", 0, 1_000_000)); yield dispatched(); }
            case "transport.setLoop" -> {
                if (p.containsKey("enabled")) transport.isArrangerLoopEnabled().set(bool(p, "enabled"));
                if (p.containsKey("startBeats")) transport.arrangerLoopStart().set(number(p, "startBeats", 0, 1_000_000));
                if (p.containsKey("durationBeats")) transport.arrangerLoopDuration().set(number(p, "durationBeats", 0.000001, 1_000_000));
                yield dispatched();
            }
            case "transport.setMetronome" -> { transport.isMetronomeEnabled().set(bool(p, "enabled")); yield dispatched(); }
            case "track.list" -> trackList();
            case "track.get" -> trackState(integer(p, "trackIndex", 0, TRACKS - 1));
            case "track.set" -> trackSet(p);
            case "track.create" -> trackCreate(p);
            case "track.delete" -> { Track t = existingTrack(p); t.deleteObject(); yield dispatched(); }
            case "track.stopClips" -> { Track t = existingTrack(p); t.clipLauncherSlotBank().stop(); yield dispatched(); }
            case "scene.list" -> sceneList();
            case "scene.create" -> { project.createScene(); yield dispatched(); }
            case "scene.launch" -> { existingScene(p).launch(); yield dispatched(); }
            case "scene.duplicate" -> { existingScene(p).duplicateObject(); yield dispatched(); }
            case "scene.rowState" -> sceneRowState(integer(p, "sceneIndex", 0, SCENES - 1));
            case "clipslot.list" -> slotList(existingTrack(p), integer(p, "trackIndex", 0, TRACKS - 1));
            case "clip.create" -> clipCreate(p);
            case "clip.delete" -> clipAction(p, "delete");
            case "clip.launch" -> clipAction(p, "launch");
            default -> throw new BridgeException("BITWIG_UNSUPPORTED", "Unknown bridge method " + method);
        };
    }

    private Map<String, Object> hostInfo() {
        return map(
            "apiVersion", host.getHostApiVersion(),
            "hostVersion", host.getHostVersion(),
            "hostProduct", host.getHostProduct(),
            "extensionVersion", BitwigMcpTsExtensionDefinition.VERSION,
            "protocolVersion", PROTOCOL_VERSION,
            "bridgePort", bridge == null ? -1 : bridge.port(),
            "projectName", application.projectName().get());
    }

    private Map<String, Object> transportState() {
        return map(
            "isPlaying", transport.isPlaying().get(),
            "isRecording", transport.isArrangerRecordEnabled().get(),
            "tempoBpm", transport.tempo().getRaw(),
            "positionBeats", transport.getPosition().get(),
            "playPositionBeats", transport.playPosition().get(),
            "loopEnabled", transport.isArrangerLoopEnabled().get(),
            "loopStartBeats", transport.arrangerLoopStart().get(),
            "loopDurationBeats", transport.arrangerLoopDuration().get(),
            "metronomeEnabled", transport.isMetronomeEnabled().get(),
            "timeSignature", transport.timeSignature().get());
    }

    private Map<String, Object> trackState(int index) {
        Track t = (Track) trackBank.getItemAt(index);
        Map<String, Object> out = map("trackIndex", index, "trackId", "track-" + index, "exists", t.exists().get());
        if (!t.exists().get()) return out;
        out.put("channelId", t.channelId().get());
        out.put("name", t.name().get());
        out.put("type", t.trackType().get());
        out.put("isGroup", t.isGroup().get());
        out.put("color", map("red", (double) t.color().red(), "green", (double) t.color().green(), "blue", (double) t.color().blue()));
        out.put("mute", t.mute().get());
        out.put("solo", t.solo().get());
        out.put("arm", t.arm().get());
        out.put("volume", t.volume().get());
        out.put("volumeDisplay", t.volume().displayedValue().get());
        out.put("pan", t.pan().get());
        out.put("panDisplay", t.pan().displayedValue().get());
        out.put("canHoldNoteData", t.canHoldNoteData().get());
        out.put("canHoldAudioData", t.canHoldAudioData().get());
        return out;
    }

    private Map<String, Object> trackList() {
        List<Object> tracks = new ArrayList<>();
        for (int i = 0; i < TRACKS; i++) if (((Track) trackBank.getItemAt(i)).exists().get()) tracks.add(trackState(i));
        return map("count", trackBank.itemCount().get(), "window", TRACKS, "tracks", tracks);
    }

    private Track existingTrack(Map<String, Object> p) {
        int index = integer(p, "trackIndex", 0, TRACKS - 1);
        Track t = (Track) trackBank.getItemAt(index);
        if (!t.exists().get()) throw new BridgeException("BITWIG_INVALID_ID", "No track at index " + index);
        if (p.get("channelId") instanceof String expected && !expected.equals(t.channelId().get()))
            throw new BridgeException("BITWIG_INVALID_ID", "Track at index " + index + " has a different channelId");
        return t;
    }

    private Map<String, Object> trackSet(Map<String, Object> p) {
        Track t = existingTrack(p);
        String field = p.get("field") instanceof String f ? f : "";
        switch (field) {
            case "mute" -> t.mute().set(bool(p, "value"));
            case "solo" -> t.solo().set(bool(p, "value"));
            case "arm" -> t.arm().set(bool(p, "value"));
            // setImmediately: SettableRangedValue.set(double) honours the user's controller take-over mode
            // (Bitwig default "Abholen"/pick-up) and may silently not apply; setImmediately ignores it (API 4).
            case "volume" -> t.volume().setImmediately(number(p, "value", 0, 1));
            case "pan" -> t.pan().setImmediately(number(p, "value", 0, 1));
            case "name" -> {
                if (!(p.get("value") instanceof String name) || name.isEmpty() || name.length() > 128)
                    throw new BridgeException("BITWIG_INVALID_ARGUMENT", "name must be 1..128 characters");
                t.name().set(name);
            }
            case "color" -> {
                if (!(p.get("value") instanceof Map<?, ?> c)) throw new BridgeException("BITWIG_INVALID_ARGUMENT", "color must be {red,green,blue}");
                t.color().set((float) unit(c.get("red")), (float) unit(c.get("green")), (float) unit(c.get("blue")));
            }
            default -> throw new BridgeException("BITWIG_INVALID_ARGUMENT", "Unknown track field " + field);
        }
        return dispatched();
    }

    private Map<String, Object> trackCreate(Map<String, Object> p) {
        int position = integer(p, "position", -1, 1024);
        String type = p.get("type") instanceof String s ? s : "";
        switch (type) {
            case "instrument" -> application.createInstrumentTrack(position);
            case "audio" -> application.createAudioTrack(position);
            case "effect" -> application.createEffectTrack(position);
            default -> throw new BridgeException("BITWIG_INVALID_ARGUMENT", "type must be instrument, audio or effect");
        }
        return dispatched();
    }

    private Map<String, Object> sceneList() {
        List<Object> scenes = new ArrayList<>();
        for (int s = 0; s < SCENES; s++) {
            Scene scene = (Scene) sceneBank.getItemAt(s);
            if (!scene.exists().get()) continue;
            scenes.add(map("sceneIndex", s, "name", scene.name().get(), "clipCount", scene.clipCount().get()));
        }
        return map("count", sceneBank.itemCount().get(), "window", SCENES, "scenes", scenes);
    }

    private Scene existingScene(Map<String, Object> p) {
        int index = integer(p, "sceneIndex", 0, SCENES - 1);
        Scene scene = (Scene) sceneBank.getItemAt(index);
        if (!scene.exists().get()) throw new BridgeException("BITWIG_INVALID_ID", "No scene at index " + index);
        return scene;
    }

    private Map<String, Object> sceneRowState(int sceneIndex) {
        int playingOrQueued = 0;
        for (int i = 0; i < TRACKS; i++) {
            Track t = (Track) trackBank.getItemAt(i);
            if (!t.exists().get()) continue;
            ClipLauncherSlot slot = (ClipLauncherSlot) t.clipLauncherSlotBank().getItemAt(sceneIndex);
            if (slot.isPlaying().get() || slot.isPlaybackQueued().get()) playingOrQueued++;
        }
        return map("sceneIndex", sceneIndex, "playingOrQueued", playingOrQueued);
    }

    private Map<String, Object> slotList(Track t, int trackIndex) {
        List<Object> slots = new ArrayList<>();
        ClipLauncherSlotBank bank = t.clipLauncherSlotBank();
        for (int s = 0; s < SCENES; s++) {
            ClipLauncherSlot slot = (ClipLauncherSlot) bank.getItemAt(s);
            if (!slot.exists().get()) continue;
            slots.add(map(
                "slotIndex", s,
                "hasContent", slot.hasContent().get(),
                "isPlaying", slot.isPlaying().get(),
                "isPlaybackQueued", slot.isPlaybackQueued().get(),
                "isRecording", slot.isRecording().get(),
                "isStopQueued", slot.isStopQueued().get(),
                "name", slot.name().get(),
                "color", map("red", (double) slot.color().red(), "green", (double) slot.color().green(), "blue", (double) slot.color().blue())));
        }
        return map("trackIndex", trackIndex, "slots", slots);
    }

    private Map<String, Object> clipCreate(Map<String, Object> p) {
        Track t = existingTrack(p);
        int slotIndex = integer(p, "slotIndex", 0, SCENES - 1);
        int length = integer(p, "lengthBeats", 1, 4096);
        ClipLauncherSlotBank bank = t.clipLauncherSlotBank();
        if (((ClipLauncherSlot) bank.getItemAt(slotIndex)).hasContent().get()) throw new BridgeException("BITWIG_MUTATION_REJECTED", "Slot " + slotIndex + " already has a clip");
        bank.createEmptyClip(slotIndex, length);
        return dispatched();
    }

    private Map<String, Object> clipAction(Map<String, Object> p, String action) {
        Track t = existingTrack(p);
        int slotIndex = integer(p, "slotIndex", 0, SCENES - 1);
        ClipLauncherSlotBank bank = t.clipLauncherSlotBank();
        if (!((ClipLauncherSlot) bank.getItemAt(slotIndex)).hasContent().get()) throw new BridgeException("BITWIG_INVALID_ID", "Slot " + slotIndex + " has no clip");
        if (action.equals("delete")) ((ClipLauncherSlot) bank.getItemAt(slotIndex)).deleteObject();
        else bank.launch(slotIndex);
        return dispatched();
    }

    // ---------------------------------------------------------------- helpers

    private static Map<String, Object> dispatched() {
        return map("dispatched", true);
    }

    static Map<String, Object> map(Object... kv) {
        Map<String, Object> out = new LinkedHashMap<>();
        for (int i = 0; i + 1 < kv.length; i += 2) out.put(String.valueOf(kv[i]), kv[i + 1]);
        return out;
    }

    private static double number(Map<String, Object> p, String key, double min, double max) {
        if (!(p.get(key) instanceof Number n)) throw new BridgeException("BITWIG_INVALID_ARGUMENT", key + " must be a number");
        double v = n.doubleValue();
        if (Double.isNaN(v) || v < min || v > max) throw new BridgeException("BITWIG_INVALID_ARGUMENT", key + " out of range");
        return v;
    }

    private static int integer(Map<String, Object> p, String key, int min, int max) {
        double v = number(p, key, min, max);
        if (v != Math.rint(v)) throw new BridgeException("BITWIG_INVALID_ARGUMENT", key + " must be an integer");
        return (int) v;
    }

    private static boolean bool(Map<String, Object> p, String key) {
        if (!(p.get(key) instanceof Boolean b)) throw new BridgeException("BITWIG_INVALID_ARGUMENT", key + " must be a boolean");
        return b;
    }

    private static double unit(Object value) {
        if (!(value instanceof Number n) || n.doubleValue() < 0 || n.doubleValue() > 1)
            throw new BridgeException("BITWIG_INVALID_ARGUMENT", "color components must be numbers 0..1");
        return n.doubleValue();
    }

    static final class BridgeException extends RuntimeException {
        final String code;

        BridgeException(String code, String message) {
            super(message);
            this.code = code;
        }
    }
}
