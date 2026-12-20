package de.jextcy.bitwigmcpts;

import com.bitwig.extension.callback.BooleanValueChangedCallback;
import com.bitwig.extension.callback.DoubleValueChangedCallback;
import com.bitwig.extension.callback.IntegerValueChangedCallback;
import com.bitwig.extension.callback.StringValueChangedCallback;
import com.bitwig.extension.controller.ControllerExtension;
import com.bitwig.extension.controller.api.Application;
import com.bitwig.extension.controller.api.Arranger;
import com.bitwig.extension.controller.api.Clip;
import com.bitwig.extension.controller.api.ClipLauncherSlot;
import com.bitwig.extension.controller.api.NoteStep;
import com.bitwig.extension.controller.api.CueMarker;
import com.bitwig.extension.controller.api.CursorRemoteControlsPage;
import com.bitwig.extension.controller.api.CursorTrack;
import com.bitwig.extension.controller.api.Device;
import com.bitwig.extension.controller.api.DeviceBank;
import com.bitwig.extension.controller.api.PinnableCursorDevice;
import com.bitwig.extension.controller.api.RemoteControl;
import com.bitwig.extension.controller.api.CueMarkerBank;
import com.bitwig.extension.controller.api.MasterTrack;
import com.bitwig.extension.controller.api.Send;
import com.bitwig.extension.controller.api.SendBank;
import com.bitwig.extension.controller.api.ClipLauncherSlotBank;
import com.bitwig.extension.controller.api.ControllerHost;
import com.bitwig.extension.controller.api.Project;
import com.bitwig.extension.controller.api.SettableRangedValue;
import com.bitwig.extension.controller.api.Scene;
import com.bitwig.extension.controller.api.SceneBank;
import com.bitwig.extension.controller.api.Track;
import com.bitwig.extension.controller.api.TrackBank;
import com.bitwig.extension.controller.api.Transport;
import java.io.IOException;
import java.util.ArrayList;
import java.util.HashMap;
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
    /** Default first bridge port; outside the ranges Windows (Hyper-V/WinNAT) often reserves around 50000-62999. */
    static final int DEFAULT_BRIDGE_PORT = 41170;
    static final int MIN_BRIDGE_PORT = 1024;
    static final int MAX_BRIDGE_PORT = 65535 - BridgeServer.PORT_RANGE + 1;
    static final int TRACKS = 64;
    static final int SENDS = 8;
    static final int RETURNS = 8;
    static final int MARKERS = 64;
    static final int DEVICES = 8;
    static final int REMOTE_CONTROLS = 8;
    static final int SCENES = 32;
    static final int GRID_STEPS = 64;
    static final int GRID_KEYS = 128;
    private static final long PUMP_MS = 10;

    private final ControllerHost host;
    private BridgeServer bridge;
    private SettableRangedValue bridgePortSetting;
    private int bridgeBasePort = DEFAULT_BRIDGE_PORT;
    private Transport transport;
    private Application application;
    private Project project;
    private TrackBank trackBank;
    private SceneBank sceneBank;
    private TrackBank effectBank;
    private MasterTrack master;
    private Arranger arranger;
    private CueMarkerBank cueBank;
    private final DeviceBank[] deviceBanks = new DeviceBank[TRACKS];
    private CursorTrack cursorTrack;
    private PinnableCursorDevice cursorDevice;
    private CursorRemoteControlsPage remotes;
    /** One cursor clip (launcher or arranger) with the note starts its observer reported, keyed "channel:step:key". */
    private static final class ClipView {
        final Clip clip;
        final boolean launcher;
        final Map<String, NoteStep> notes = new HashMap<>();
        double stepBeats = 0.25;

        ClipView(Clip clip, boolean launcher) {
            this.clip = clip;
            this.launcher = launcher;
        }
    }

    private ClipView launcherView;
    private ClipView arrangerView;
    private volatile boolean helloPending;
    private boolean running;
    private long quietUntil;
    static final long QUIET_AFTER_INIT_MS = 2000;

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
        effectBank = host.createEffectTrackBank(RETURNS, 0);
        master = host.createMasterTrack(0);
        arranger = host.createArranger();
        cueBank = arranger.createCueMarkerBank(MARKERS);
        cursorTrack = host.createCursorTrack("mcp-ts-cursor-track", "MCP TS cursor track", 0, 0, true);
        cursorDevice = cursorTrack.createCursorDevice();
        remotes = cursorDevice.createCursorRemoteControlsPage(REMOTE_CONTROLS);
        launcherView = setUpClipView(host.createLauncherCursorClip(GRID_STEPS, GRID_KEYS), true);
        arrangerView = setUpClipView(host.createArrangerCursorClip(GRID_STEPS, GRID_KEYS), false);
        markInterested();
        bridgePortSetting = host.getPreferences().getNumberSetting(
            "Bridge base port", "MCP Bridge", MIN_BRIDGE_PORT, MAX_BRIDGE_PORT, 1, "", DEFAULT_BRIDGE_PORT);
        bridgePortSetting.markInterested();
        bridgeBasePort = clampPort(bridgePortSetting.getRaw());
        // The stored preference may arrive after init and the user may change it later: rebind on change.
        bridgePortSetting.addRawValueObserver(raw -> {
            int next = clampPort(raw);
            if (running && next != bridgeBasePort) {
                bridgeBasePort = next;
                startBridge();
            }
        });
        startBridge();
        quietUntil = System.currentTimeMillis() + QUIET_AFTER_INIT_MS;
        running = true;
        host.scheduleTask(this::pump, PUMP_MS);
    }

    private static int clampPort(double raw) {
        long value = Math.round(raw);
        if (value < MIN_BRIDGE_PORT || value > MAX_BRIDGE_PORT) return DEFAULT_BRIDGE_PORT;
        return (int) value;
    }

    /** (Re)binds the bridge to the first free port of bridgeBasePort..+PORT_RANGE-1. Controller thread only. */
    private void startBridge() {
        if (bridge != null) bridge.stop();
        bridge = new BridgeServer(bridgeBasePort, host::println, () -> helloPending = true);
        try {
            bridge.start();
            host.println("MCP TS bridge listening on 127.0.0.1:" + bridge.port());
        } catch (IOException e) {
            host.errorln("MCP TS bridge found no free port in " + bridgeBasePort + ".." + (bridgeBasePort + BridgeServer.PORT_RANGE - 1)
                + " (change 'Bridge base port' in the controller preferences): " + e.getMessage());
        }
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
        transport.crossfade().markInterested();
        transport.crossfade().displayedValue().markInterested();
        effectBank.itemCount().markInterested();
        cursorTrack.exists().markInterested();
        cursorTrack.name().markInterested();
        cursorTrack.channelId().markInterested();
        cursorTrack.position().markInterested();
        markDevice(cursorDevice);
        remotes.pageCount().markInterested();
        remotes.selectedPageIndex().markInterested();
        remotes.pageNames().markInterested();
        remotes.getName().markInterested();
        for (ClipView v : new ClipView[] {launcherView, arrangerView}) {
            Clip c = v.clip;
            c.exists().markInterested();
            c.getLoopStart().markInterested();
            c.getLoopLength().markInterested();
            c.isLoopEnabled().markInterested();
            c.getPlayStart().markInterested();
            c.getPlayStop().markInterested();
            c.getShuffle().markInterested();
            c.getAccent().markInterested();
            c.playingStep().markInterested();
            c.getTrack().exists().markInterested();
            c.getTrack().name().markInterested();
            c.getTrack().position().markInterested();
        }
        launcherView.clip.clipLauncherSlot().sceneIndex().markInterested();
        launcherView.clip.clipLauncherSlot().name().markInterested();
        for (int k = 0; k < REMOTE_CONTROLS; k++) {
            RemoteControl control = remotes.getParameter(k);
            control.exists().markInterested();
            control.name().markInterested();
            control.value().markInterested();
            control.displayedValue().markInterested();
        }
        cueBank.itemCount().markInterested();
        markChannel(master);
        for (int r = 0; r < RETURNS; r++) markChannel((Track) effectBank.getItemAt(r));
        for (int m = 0; m < MARKERS; m++) {
            CueMarker marker = (CueMarker) cueBank.getItemAt(m);
            marker.exists().markInterested();
            marker.name().markInterested();
            marker.position().markInterested();
            marker.getColor().markInterested();
        }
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
            track.solo().addValueObserver((BooleanValueChangedCallback) v -> event("track.solo", map("trackIndex", index, "solo", v)));
            track.arm().addValueObserver((BooleanValueChangedCallback) v -> event("track.arm", map("trackIndex", index, "arm", v)));
            track.monitorMode().markInterested();
            DeviceBank devices = track.createDeviceBank(DEVICES);
            deviceBanks[i] = devices;
            devices.itemCount().markInterested();
            devices.itemCount().addValueObserver((IntegerValueChangedCallback) count -> observed("device.count", map("trackIndex", index, "count", count)));
            for (int d = 0; d < DEVICES; d++) {
                final int deviceIndex = d;
                Device device = (Device) devices.getItemAt(d);
                markDevice(device);
                device.isEnabled().addValueObserver((BooleanValueChangedCallback) v -> {
                    if (device.exists().get()) observed("device.enabled", map("trackIndex", index, "deviceIndex", deviceIndex, "name", device.name().get(), "enabled", v));
                });
            }
            SendBank sends = track.sendBank();
            for (int k = 0; k < SENDS; k++) {
                Send send = (Send) sends.getItemAt(k);
                send.exists().markInterested();
                send.name().markInterested();
                send.value().markInterested();
                send.displayedValue().markInterested();
                send.isEnabled().markInterested();
            }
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
                slot.isSelected().markInterested();
                final int slotIndex = s;
                slot.hasContent().addValueObserver((BooleanValueChangedCallback) v -> observed("clipslot.content", map("trackIndex", index, "slotIndex", slotIndex, "hasContent", v)));
                slot.isPlaying().addValueObserver((BooleanValueChangedCallback) v -> observed("clipslot.playing", map("trackIndex", index, "slotIndex", slotIndex, "isPlaying", v)));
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

    /**
     * Observer events. Bitwig reports every observed value once right after init; those initial reports are not
     * changes, so they are dropped for a short quiet period after init.
     */
    private void observed(String name, Map<String, Object> data) {
        if (System.currentTimeMillis() < quietUntil) return;
        event(name, data);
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
            case "track.monitorGet" -> monitorState(existingTrack(p), integer(p, "trackIndex", 0, TRACKS - 1));
            case "track.monitorSet" -> {
                Track t = existingTrack(p);
                String mode = p.get("mode") instanceof String m ? m : "";
                if (t.monitorMode().enumDefinition().valueDefinitionFor(mode) == null)
                    throw new BridgeException("BITWIG_INVALID_ARGUMENT", "Unknown monitor mode " + mode + "; read the valid ids with track.monitorGet");
                t.monitorMode().set(mode);
                yield dispatched();
            }
            case "track.create" -> trackCreate(p);
            case "track.delete" -> { Track t = existingTrack(p); t.deleteObject(); yield dispatched(); }
            case "track.stopClips" -> { Track t = existingTrack(p); t.clipLauncherSlotBank().stop(); yield dispatched(); }
            case "scene.list" -> sceneList();
            case "scene.create" -> { project.createScene(); yield dispatched(); }
            case "scene.launch" -> { existingScene(p).launch(); yield dispatched(); }
            case "scene.duplicate" -> { existingScene(p).duplicateObject(); yield dispatched(); }
            case "scene.delete" -> {
                Scene scene = existingScene(p);
                if (!(p.get("expectedName") instanceof String expected) || !expected.equals(scene.name().get()))
                    throw new BridgeException("BITWIG_INVALID_ID", "Scene name does not match expectedName");
                scene.deleteObject();
                yield dispatched();
            }
            case "scene.rowState" -> sceneRowState(integer(p, "sceneIndex", 0, SCENES - 1));
            case "send.list" -> sendList(existingTrack(p), integer(p, "trackIndex", 0, TRACKS - 1));
            case "send.set" -> {
                Send send = existingSend(existingTrack(p), integer(p, "sendIndex", 0, SENDS - 1));
                send.value().setImmediately(number(p, "value", 0, 1));
                yield dispatched();
            }
            case "return.list" -> returnList();
            case "master.get" -> channelState(master, "master");
            case "master.set" -> { channelSet(master, p); yield dispatched(); }
            case "crossfade.set" -> { transport.crossfade().setImmediately(number(p, "value", 0, 1)); yield dispatched(); }
            case "marker.list" -> markerList();
            case "marker.create" -> { transport.addCueMarkerAtPlaybackPosition(); yield dispatched(); }
            case "marker.rename" -> {
                if (!(p.get("name") instanceof String name) || name.isEmpty() || name.length() > 128)
                    throw new BridgeException("BITWIG_INVALID_ARGUMENT", "name must be 1..128 characters");
                existingMarker(p).name().set(name);
                yield dispatched();
            }
            case "marker.move" -> { existingMarker(p).position().set(number(p, "beats", 0, 1_000_000)); yield dispatched(); }
            case "marker.delete" -> { existingMarker(p).deleteObject(); yield dispatched(); }
            case "device.list" -> deviceList(integer(p, "trackIndex", 0, TRACKS - 1));
            case "device.setEnabled" -> { existingDevice(p).isEnabled().set(bool(p, "enabled")); yield dispatched(); }
            case "device.insertFile" -> {
                Track t = existingTrack(p);
                if (!(p.get("path") instanceof String path) || path.isBlank()) throw new BridgeException("BITWIG_INVALID_ARGUMENT", "path is required");
                t.endOfDeviceChainInsertionPoint().insertFile(path);
                yield dispatched();
            }
            case "device.delete" -> {
                if (!(p.get("expectedName") instanceof String)) throw new BridgeException("BITWIG_INVALID_ARGUMENT", "expectedName is required");
                existingDevice(p).deleteObject();
                yield dispatched();
            }
            case "cursor.get" -> cursorState();
            case "cursor.selectTrack" -> { cursorTrack.selectChannel(existingTrack(p)); yield dispatched(); }
            case "cursor.selectDevice" -> { cursorDevice.selectDevice(existingDevice(p)); yield dispatched(); }
            case "remote.selectPage" -> {
                int page = integer(p, "pageIndex", 0, 1023);
                if (page >= remotes.pageCount().get()) throw new BridgeException("BITWIG_INVALID_ID", "No remote-control page " + page);
                remotes.selectedPageIndex().set(page);
                yield dispatched();
            }
            case "remote.set" -> { existingRemote(p).setImmediately(number(p, "value", 0, 1)); yield dispatched(); }
            case "remote.reset" -> { existingRemote(p).reset(); yield dispatched(); }
            case "clip.select" -> {
                ClipLauncherSlot slot = existingClipSlot(p);
                slot.select();
                yield dispatched();
            }
            case "clip.get" -> clipState(view(p));
            case "clip.notes" -> noteList(view(p));
            case "clip.setStepSize" -> {
                double size = number(p, "stepBeats", 1.0 / 64, 16);
                ClipView v = view(p);
                v.stepBeats = size;
                v.clip.setStepSize(size);
                yield dispatched();
            }
            case "clip.noteSet" -> {
                Clip clip = requireCursorClip(p);
                clip.setStep(integer(p, "channel", 0, 15), integer(p, "step", 0, GRID_STEPS - 1), integer(p, "key", 0, GRID_KEYS - 1),
                    integer(p, "velocity", 1, 127), number(p, "durationBeats", 1.0 / 256, 4096));
                yield dispatched();
            }
            case "clip.noteClear" -> {
                Clip clip = requireCursorClip(p);
                clip.clearStep(integer(p, "channel", 0, 15), integer(p, "step", 0, GRID_STEPS - 1), integer(p, "key", 0, GRID_KEYS - 1));
                yield dispatched();
            }
            case "clip.noteUpdate" -> {
                Clip clip = requireCursorClip(p);
                NoteStep note = clip.getStep(integer(p, "channel", 0, 15), integer(p, "step", 0, GRID_STEPS - 1), integer(p, "key", 0, GRID_KEYS - 1));
                if (!isNoteOn(note)) throw new BridgeException("BITWIG_INVALID_ID", "No note starts at this step and key");
                if (p.containsKey("velocity")) note.setVelocity(number(p, "velocity", 0, 1));
                if (p.containsKey("durationBeats")) note.setDuration(number(p, "durationBeats", 1.0 / 256, 4096));
                if (p.containsKey("muted")) note.setIsMuted(bool(p, "muted"));
                yield dispatched();
            }
            case "clip.notesClear" -> {
                Clip clip = requireCursorClip(p);
                clip.clearSteps();
                yield dispatched();
            }
            case "clip.setLoop" -> {
                Clip clip = requireCursorClip(p);
                if (p.containsKey("loopStartBeats")) clip.getLoopStart().set(number(p, "loopStartBeats", 0, 65536));
                if (p.containsKey("loopLengthBeats")) clip.getLoopLength().set(number(p, "loopLengthBeats", 1.0 / 64, 65536));
                if (p.containsKey("loopEnabled")) clip.isLoopEnabled().set(bool(p, "loopEnabled"));
                yield dispatched();
            }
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
            "crossfade", transport.crossfade().get(),
            "crossfadeDisplay", transport.crossfade().displayedValue().get(),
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

    /** Monitor mode and its valid ids, read from the value's EnumDefinition at runtime (the ids are not documented). */
    private Map<String, Object> monitorState(Track t, int trackIndex) {
        var definition = t.monitorMode().enumDefinition();
        List<Object> values = new ArrayList<>();
        for (int i = 0; i < definition.getValueCount(); i++) {
            var value = definition.valueDefinitionAt(i);
            values.add(map("id", value.getId(), "displayName", value.getDisplayName()));
        }
        return map("trackIndex", trackIndex, "channelId", t.channelId().get(), "mode", t.monitorMode().get(), "values", values);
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

    // ---------------------------------------------------------------- cursor clip and notes

    /** bitwig.jar carries no InnerClasses attribute, so NoteStep.State cannot be named in source; compare by enum name. */
    private static boolean isNoteOn(NoteStep step) {
        return "NoteOn".equals(String.valueOf((Object) step.state()));
    }

    private ClipLauncherSlot existingClipSlot(Map<String, Object> p) {
        Track t = existingTrack(p);
        int slotIndex = integer(p, "slotIndex", 0, SCENES - 1);
        ClipLauncherSlot slot = (ClipLauncherSlot) t.clipLauncherSlotBank().getItemAt(slotIndex);
        if (!slot.hasContent().get()) throw new BridgeException("BITWIG_INVALID_ID", "Slot " + slotIndex + " has no clip");
        return slot;
    }

    private ClipView setUpClipView(Clip clip, boolean launcher) {
        ClipView v = new ClipView(clip, launcher);
        clip.setStepSize(v.stepBeats);
        clip.scrollToKey(0);
        clip.scrollToStep(0);
        clip.addNoteStepObserver(step -> {
            String key = step.channel() + ":" + step.x() + ":" + step.y();
            String which = launcher ? "launcher" : "arranger";
            if (isNoteOn(step)) {
                v.notes.put(key, step);
                observed("clip.note", map("clip", which, "channel", step.channel(), "step", step.x(), "key", step.y(), "present", true,
                    "velocity", step.velocity(), "durationBeats", step.duration(), "muted", step.isMuted()));
            } else if (v.notes.remove(key) != null) {
                observed("clip.note", map("clip", which, "channel", step.channel(), "step", step.x(), "key", step.y(), "present", false));
            }
        });
        return v;
    }

    private ClipView view(Map<String, Object> p) {
        Object which = p.get("clip");
        if (which == null || "launcher".equals(which)) return launcherView;
        if ("arranger".equals(which)) return arrangerView;
        throw new BridgeException("BITWIG_INVALID_ARGUMENT", "clip must be launcher or arranger");
    }

    /**
     * Refuses a note write unless the cursor clip is the clip the caller named: track and slot for the launcher,
     * the track for the arranger (an arranger clip can only be selected in Bitwig itself).
     */
    private Clip requireCursorClip(Map<String, Object> p) {
        ClipView v = view(p);
        if (!v.clip.exists().get()) throw new BridgeException("BITWIG_INVALID_ID", v.launcher ? "No launcher clip is selected" : "No arranger clip is selected in Bitwig");
        int trackIndex = integer(p, "trackIndex", 0, TRACKS - 1);
        if (v.clip.getTrack().position().get() != trackIndex)
            throw new BridgeException("BITWIG_INVALID_ID", "The selected clip is not on track " + trackIndex);
        if (v.launcher) {
            int slotIndex = integer(p, "slotIndex", 0, SCENES - 1);
            if (v.clip.clipLauncherSlot().sceneIndex().get() != slotIndex)
                throw new BridgeException("BITWIG_INVALID_ID", "The selected clip is not in slot " + slotIndex);
        }
        return v.clip;
    }

    private Map<String, Object> clipState(ClipView v) {
        Clip c = v.clip;
        Map<String, Object> state = map("clip", v.launcher ? "launcher" : "arranger", "exists", c.exists().get(),
            "trackIndex", c.getTrack().position().get(), "trackName", c.getTrack().name().get());
        if (v.launcher) {
            state.put("slotIndex", c.clipLauncherSlot().sceneIndex().get());
            state.put("clipName", c.clipLauncherSlot().name().get());
        }
        state.putAll(map("loopStartBeats", c.getLoopStart().get(), "loopLengthBeats", c.getLoopLength().get(),
            "loopEnabled", c.isLoopEnabled().get(), "playStartBeats", c.getPlayStart().get(),
            "playStopBeats", c.getPlayStop().get(), "shuffle", c.getShuffle().get(), "accent", c.getAccent().get(),
            "playingStep", c.playingStep().get(), "stepBeats", v.stepBeats, "gridSteps", GRID_STEPS, "gridKeys", GRID_KEYS,
            "noteCount", v.notes.size()));
        return state;
    }

    private Map<String, Object> noteList(ClipView v) {
        double stepBeats = v.stepBeats;
        List<NoteStep> sorted = new ArrayList<>(v.notes.values());
        sorted.sort((a, b) -> a.x() != b.x() ? Integer.compare(a.x(), b.x()) : a.y() != b.y() ? Integer.compare(a.y(), b.y()) : Integer.compare(a.channel(), b.channel()));
        List<Object> out = new ArrayList<>();
        for (NoteStep n : sorted)
            out.add(map("channel", n.channel(), "step", n.x(), "key", n.y(), "startBeats", n.x() * stepBeats, "velocity", n.velocity(),
                "durationBeats", n.duration(), "muted", n.isMuted(), "gain", n.gain(), "pan", n.pan(), "chance", n.chance()));
        Map<String, Object> state = clipState(v);
        state.put("notes", out);
        return state;
    }

    // ---------------------------------------------------------------- devices, cursor, remote controls

    private static void markDevice(Device d) {
        d.exists().markInterested();
        d.name().markInterested();
        d.position().markInterested();
        d.isEnabled().markInterested();
        d.isPlugin().markInterested();
        d.deviceType().markInterested();
        d.presetName().markInterested();
    }

    private static Map<String, Object> deviceState(Device d, int index) {
        return map("deviceIndex", index, "exists", d.exists().get(), "name", d.name().get(), "position", d.position().get(),
            "enabled", d.isEnabled().get(), "isPlugin", d.isPlugin().get(), "deviceType", d.deviceType().get(), "presetName", d.presetName().get());
    }

    private Map<String, Object> deviceList(int trackIndex) {
        Track t = (Track) trackBank.getItemAt(trackIndex);
        if (!t.exists().get()) throw new BridgeException("BITWIG_INVALID_ID", "No track at index " + trackIndex);
        List<Object> devices = new ArrayList<>();
        for (int d = 0; d < DEVICES; d++) {
            Device device = (Device) deviceBanks[trackIndex].getItemAt(d);
            if (device.exists().get()) devices.add(deviceState(device, d));
        }
        return map("trackIndex", trackIndex, "channelId", t.channelId().get(), "count", deviceBanks[trackIndex].itemCount().get(), "window", DEVICES, "devices", devices);
    }

    private Device existingDevice(Map<String, Object> p) {
        existingTrack(p);
        int trackIndex = integer(p, "trackIndex", 0, TRACKS - 1);
        int index = integer(p, "deviceIndex", 0, DEVICES - 1);
        Device device = (Device) deviceBanks[trackIndex].getItemAt(index);
        if (!device.exists().get()) throw new BridgeException("BITWIG_INVALID_ID", "No device at index " + index);
        if (p.get("expectedName") instanceof String expected && !expected.equals(device.name().get()))
            throw new BridgeException("BITWIG_INVALID_ID", "Device " + index + " has a different name");
        return device;
    }

    private RemoteControl existingRemote(Map<String, Object> p) {
        if (!cursorDevice.exists().get()) throw new BridgeException("BITWIG_INVALID_ID", "No device is selected");
        if (p.get("expectedDeviceName") instanceof String expected && !expected.equals(cursorDevice.name().get()))
            throw new BridgeException("BITWIG_INVALID_ID", "The selected device is not " + expected);
        int index = integer(p, "paramIndex", 0, REMOTE_CONTROLS - 1);
        RemoteControl control = remotes.getParameter(index);
        if (!control.exists().get()) throw new BridgeException("BITWIG_INVALID_ID", "No remote control at index " + index);
        return control;
    }

    private Map<String, Object> cursorState() {
        List<Object> params = new ArrayList<>();
        for (int k = 0; k < REMOTE_CONTROLS; k++) {
            RemoteControl control = remotes.getParameter(k);
            if (control.exists().get()) params.add(map("paramIndex", k, "name", control.name().get(), "value", control.value().get(), "display", control.displayedValue().get()));
        }
        String[] pages = remotes.pageNames().get();
        return map(
            "track", map("exists", cursorTrack.exists().get(), "name", cursorTrack.name().get(), "channelId", cursorTrack.channelId().get(), "position", cursorTrack.position().get()),
            "device", deviceState(cursorDevice, cursorDevice.position().get()),
            "remoteControls", map("pageCount", remotes.pageCount().get(), "selectedPageIndex", remotes.selectedPageIndex().get(),
                "pageName", remotes.getName().get(), "pageNames", pages == null ? List.of() : List.of(pages), "parameters", params));
    }

    // ---------------------------------------------------------------- mixer and markers

    private static void markChannel(Track t) {
        t.exists().markInterested();
        t.name().markInterested();
        t.channelId().markInterested();
        t.mute().markInterested();
        t.solo().markInterested();
        t.volume().markInterested();
        t.volume().displayedValue().markInterested();
        t.pan().markInterested();
        t.pan().displayedValue().markInterested();
    }

    private Map<String, Object> channelState(Track t, String id) {
        return map("id", id, "exists", t.exists().get(), "channelId", t.channelId().get(), "name", t.name().get(),
            "mute", t.mute().get(), "solo", t.solo().get(),
            "volume", t.volume().get(), "volumeDisplay", t.volume().displayedValue().get(),
            "pan", t.pan().get(), "panDisplay", t.pan().displayedValue().get());
    }

    private void channelSet(Track t, Map<String, Object> p) {
        String field = p.get("field") instanceof String f ? f : "";
        switch (field) {
            case "mute" -> t.mute().set(bool(p, "value"));
            case "volume" -> t.volume().setImmediately(number(p, "value", 0, 1));
            case "pan" -> t.pan().setImmediately(number(p, "value", 0, 1));
            default -> throw new BridgeException("BITWIG_INVALID_ARGUMENT", "field must be mute, volume or pan");
        }
    }

    private Send existingSend(Track t, int sendIndex) {
        Send send = (Send) t.sendBank().getItemAt(sendIndex);
        if (!send.exists().get()) throw new BridgeException("BITWIG_INVALID_ID", "No send at index " + sendIndex);
        return send;
    }

    private Map<String, Object> sendList(Track t, int trackIndex) {
        List<Object> sends = new ArrayList<>();
        for (int k = 0; k < SENDS; k++) {
            Send send = (Send) t.sendBank().getItemAt(k);
            if (!send.exists().get()) continue;
            sends.add(map("sendIndex", k, "name", send.name().get(), "value", send.value().get(),
                "display", send.displayedValue().get(), "enabled", send.isEnabled().get()));
        }
        return map("trackIndex", trackIndex, "sends", sends);
    }

    private Map<String, Object> returnList() {
        List<Object> returns = new ArrayList<>();
        for (int r = 0; r < RETURNS; r++) {
            Track t = (Track) effectBank.getItemAt(r);
            if (t.exists().get()) returns.add(channelState(t, "return-" + r));
        }
        return map("count", effectBank.itemCount().get(), "window", RETURNS, "returns", returns);
    }

    private CueMarker existingMarker(Map<String, Object> p) {
        int index = integer(p, "markerIndex", 0, MARKERS - 1);
        CueMarker marker = (CueMarker) cueBank.getItemAt(index);
        if (!marker.exists().get()) throw new BridgeException("BITWIG_INVALID_ID", "No cue marker at index " + index);
        if (p.get("expectedName") instanceof String expected && !expected.equals(marker.name().get()))
            throw new BridgeException("BITWIG_INVALID_ID", "Cue marker " + index + " has a different name");
        return marker;
    }

    private Map<String, Object> markerList() {
        List<Object> markers = new ArrayList<>();
        for (int m = 0; m < MARKERS; m++) {
            CueMarker marker = (CueMarker) cueBank.getItemAt(m);
            if (!marker.exists().get()) continue;
            markers.add(map("markerIndex", m, "name", marker.name().get(), "positionBeats", marker.position().get(),
                "color", map("red", (double) marker.getColor().red(), "green", (double) marker.getColor().green(), "blue", (double) marker.getColor().blue())));
        }
        return map("count", cueBank.itemCount().get(), "window", MARKERS, "markers", markers);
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
