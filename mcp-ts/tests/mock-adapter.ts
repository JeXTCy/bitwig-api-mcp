/**
 * TEST-ONLY in-memory Bitwig adapter. It lives under tests/ and is never imported by src/.
 * A green test with this adapter proves the server logic, not a live Bitwig connection.
 */
import { BitwigError } from "../src/errors/errors.js";
import type { AdapterStatus, BitwigAdapter, BufferedEvent, CallOptions } from "../src/types/adapter.js";

interface MockTrack {
  channelId: string;
  name: string;
  mute: boolean;
  solo: boolean;
  arm: boolean;
  volume: number;
  pan: number;
  color: { red: number; green: number; blue: number };
}

export interface MockOptions {
  projectName?: string;
  /** When true, mutations are acknowledged but the state never changes (readback must fail). */
  ignoreWrites?: boolean;
  /** Methods that never answer (simulates a stuck host). */
  hangMethods?: string[];
  connected?: boolean;
}

export class MockBitwigAdapter implements BitwigAdapter {
  readonly calls: { method: string; params: Record<string, unknown> }[] = [];
  transport = { isPlaying: false, isRecording: false, tempoBpm: 120, positionBeats: 0, playPositionBeats: 0, loopEnabled: false, loopStartBeats: 0, loopDurationBeats: 16, metronomeEnabled: false, timeSignature: "4/4" };
  tracks: MockTrack[] = [
    { channelId: "ch-a", name: "Synth", mute: false, solo: false, arm: false, volume: 0.79, pan: 0.5, color: { red: 1, green: 0, blue: 0 } },
    { channelId: "ch-b", name: "Drums", mute: false, solo: false, arm: false, volume: 0.79, pan: 0.5, color: { red: 0, green: 1, blue: 0 } },
  ];

  sends: number[][] = [[0, 0.5], [0, 0]];
  master = { mute: false, volume: 0.7, pan: 0.5 };
  crossfade = 0.5;
  markers: { name: string; positionBeats: number }[] = [{ name: "Intro", positionBeats: 0 }];
  devices: { name: string; enabled: boolean; params: { name: string; value: number; defaultValue: number }[] }[][] = [
    [{ name: "Polysynth", enabled: true, params: [{ name: "Cutoff", value: 0.5, defaultValue: 0.5 }, { name: "Reso", value: 0.2, defaultValue: 0 }] }, { name: "EQ+", enabled: true, params: [] }],
    [],
  ];
  cursor = { track: 0, device: -1, page: 0 };
  clipSel: { track: number; slot: number } | null = null;
  clipNotes = new Map<string, { channel: number; step: number; key: number; velocity: number; durationBeats: number; muted: boolean }>();
  clipLoop = { loopStartBeats: 0, loopLengthBeats: 4, loopEnabled: true };
  /** Arranger clip "selected by the user" in the mock (the API cannot select one); null = none. */
  arrangerSel: { track: number; slot: number } | null = null;
  arrangerNotes = new Map<string, { channel: number; step: number; key: number; velocity: number; durationBeats: number; muted: boolean }>();
  arrangerLoop = { loopStartBeats: 0, loopLengthBeats: 8, loopEnabled: false };

  private clipView(params: Record<string, unknown>) {
    return params.clip === "arranger"
      ? { kind: "arranger" as const, sel: this.arrangerSel, notes: this.arrangerNotes, loop: this.arrangerLoop }
      : { kind: "launcher" as const, sel: this.clipSel, notes: this.clipNotes, loop: this.clipLoop };
  }

  constructor(private readonly options: MockOptions = {}) {}

  start(): void {}
  async stop(): Promise<void> {}
  private readonly emitted: BufferedEvent[] = [];
  private readonly listeners = new Set<(event: BufferedEvent) => void>();
  monitor = ["OFF", "AUTO", "OFF"];

  events(afterEventId?: string, limit = 100): BufferedEvent[] {
    const index = afterEventId === undefined ? -1 : this.emitted.findIndex((e) => e.eventId === afterEventId);
    return this.emitted.slice(index + 1, index + 1 + limit);
  }

  onEvent(listener: (event: BufferedEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Test helper: behaves like an event arriving from the extension. */
  emit(event: string, data: Record<string, unknown>): BufferedEvent {
    const e: BufferedEvent = { eventId: `ev-${this.emitted.length + 1}`, event, timestamp: Date.now(), data };
    this.emitted.push(e);
    for (const l of this.listeners) l(e);
    return e;
  }

  get listenerCount(): number {
    return this.listeners.size;
  }

  status(): AdapterStatus {
    const connected = this.options.connected !== false;
    return {
      adapter: "mock",
      state: connected ? "BITWIG_READY" : "DISCONNECTED",
      bridgeConnected: connected,
      bitwigReady: connected,
      host: { apiVersion: 25, hostVersion: "mock", hostProduct: "Mock", extensionVersion: "0.1.0", protocolVersion: 1 },
      lastSuccessfulRequestAt: null,
      lastError: null,
      msSinceLastHeartbeat: 0,
      bridgeEndpoint: "mock",
    };
  }

  async call(method: string, params: Record<string, unknown>, options: CallOptions): Promise<Record<string, unknown>> {
    this.calls.push({ method, params });
    if (this.options.connected === false) throw new BitwigError("BITWIG_NOT_CONNECTED", "mock disconnected");
    if (this.options.hangMethods?.includes(method)) {
      return new Promise((_resolve, reject) => {
        const timer = setTimeout(() => reject(new BitwigError("BITWIG_TIMEOUT", `mock ${method} timed out`)), options.timeoutMs);
        options.signal?.addEventListener("abort", () => {
          clearTimeout(timer);
          reject(new BitwigError("BITWIG_TIMEOUT", "aborted"));
        });
      });
    }
    const write = !this.options.ignoreWrites;
    const track = (): MockTrack => {
      const index = params.trackIndex as number;
      const t = this.tracks[index];
      if (!t) throw new BitwigError("BITWIG_INVALID_ID", `No track at index ${index}`);
      if (typeof params.channelId === "string" && params.channelId !== t.channelId) throw new BitwigError("BITWIG_INVALID_ID", "channelId mismatch");
      return t;
    };
    switch (method) {
      case "host.ping": return { ok: true };
      case "host.info": return { apiVersion: 25, hostVersion: "mock", hostProduct: "Mock", extensionVersion: "0.1.0", protocolVersion: 1 };
      case "project.get": return { projectName: this.options.projectName ?? "MCP TEST mock", isModified: false, hasActiveEngine: true };
      case "transport.get": return { ...this.transport, crossfade: this.crossfade, crossfadeDisplay: "C" };
      case "transport.setPosition": if (write) this.transport.positionBeats = params.beats as number; return { dispatched: true };
      case "send.list": {
        const t = track();
        void t;
        return { trackIndex: params.trackIndex, sends: (this.sends[params.trackIndex as number] ?? []).map((v, i) => ({ sendIndex: i, name: `FX ${i + 1}`, value: v, display: "x", enabled: true })) };
      }
      case "send.set": {
        track();
        const row = this.sends[params.trackIndex as number];
        if (!row || row[params.sendIndex as number] === undefined) throw new BitwigError("BITWIG_INVALID_ID", "no send");
        if (write) row[params.sendIndex as number] = params.value as number;
        return { dispatched: true };
      }
      case "master.get": return { id: "master", exists: true, name: "Master", ...this.master, volumeDisplay: "x", panDisplay: "x" };
      case "master.set": if (write) (this.master as Record<string, unknown>)[params.field as string] = params.value; return { dispatched: true };
      case "crossfade.set": if (write) this.crossfade = params.value as number; return { dispatched: true };
      case "return.list": return { count: 1, window: 8, returns: [{ id: "return-0", exists: true, name: "FX 1", mute: false, solo: false, volume: 0.7, pan: 0.5 }] };
      case "marker.list": {
        const sorted = [...this.markers].sort((a, b) => a.positionBeats - b.positionBeats);
        return { count: sorted.length, window: 64, markers: sorted.map((m, i) => ({ markerIndex: i, ...m })) };
      }
      case "marker.create": if (write) this.markers.push({ name: `Marker ${this.markers.length + 1}`, positionBeats: this.transport.positionBeats }); return { dispatched: true };
      case "marker.rename":
      case "marker.move":
      case "marker.delete": {
        const sorted = [...this.markers].sort((a, b) => a.positionBeats - b.positionBeats);
        const m = sorted[params.markerIndex as number];
        if (!m) throw new BitwigError("BITWIG_INVALID_ID", "no marker");
        if (typeof params.expectedName === "string" && params.expectedName !== m.name) throw new BitwigError("BITWIG_INVALID_ID", "name mismatch");
        if (write) {
          if (method === "marker.rename") m.name = params.name as string;
          else if (method === "marker.move") m.positionBeats = params.beats as number;
          else this.markers.splice(this.markers.indexOf(m), 1);
        }
        return { dispatched: true };
      }
      case "transport.setTempo": if (write) this.transport.tempoBpm = params.bpm as number; return { dispatched: true };
      case "transport.setMetronome": if (write) this.transport.metronomeEnabled = params.enabled as boolean; return { dispatched: true };
      case "transport.play": if (write) this.transport.isPlaying = true; return { dispatched: true };
      case "transport.stop": if (write) this.transport.isPlaying = false; return { dispatched: true };
      case "device.list": {
        const ti = params.trackIndex as number;
        if (!this.tracks[ti]) throw new BitwigError("BITWIG_INVALID_ID", "no track");
        const list = this.devices[ti] ?? [];
        return { trackIndex: ti, channelId: this.tracks[ti]!.channelId, count: list.length, window: 8, devices: list.map((d, i) => ({ deviceIndex: i, exists: true, name: d.name, position: i, enabled: d.enabled, isPlugin: false, deviceType: "instrument", presetName: "" })) };
      }
      case "device.setEnabled":
      case "cursor.selectDevice": {
        const d = this.devices[params.trackIndex as number]?.[params.deviceIndex as number];
        if (!d) throw new BitwigError("BITWIG_INVALID_ID", "no device");
        if (typeof params.expectedName === "string" && params.expectedName !== d.name) throw new BitwigError("BITWIG_INVALID_ID", "name differs");
        if (write) {
          if (method === "device.setEnabled") d.enabled = params.enabled as boolean;
          else if (this.cursor.track === params.trackIndex) this.cursor.device = params.deviceIndex as number;
        }
        return { dispatched: true };
      }
      case "device.insertFile": {
        const list = this.devices[params.trackIndex as number];
        if (!list) throw new BitwigError("BITWIG_INVALID_ID", "no track");
        if (write) list.push({ name: "Preset Device", enabled: true, params: [] });
        return { dispatched: true };
      }
      case "device.delete": {
        const list = this.devices[params.trackIndex as number];
        const d = list?.[params.deviceIndex as number];
        if (!list || !d || d.name !== params.expectedName) throw new BitwigError("BITWIG_INVALID_ID", "no such device");
        if (write) list.splice(params.deviceIndex as number, 1);
        return { dispatched: true };
      }
      case "scene.delete": return { dispatched: true };
      case "clip.select":
        if (params.slotIndex !== 0) throw new BitwigError("BITWIG_INVALID_ID", "Slot has no clip");
        if (write) this.clipSel = { track: params.trackIndex as number, slot: params.slotIndex as number };
        return { dispatched: true };
      case "clip.get":
      case "clip.notes": {
        const v = this.clipView(params);
        const base = { clip: v.kind, exists: v.sel !== null, trackIndex: v.sel?.track ?? -1, ...(v.kind === "launcher" ? { slotIndex: v.sel?.slot ?? -1 } : {}), ...v.loop, stepBeats: 0.25, noteCount: v.notes.size };
        return method === "clip.get" ? base : { ...base, notes: [...v.notes.values()] };
      }
      case "clip.setStepSize": return { dispatched: true };
      case "clip.noteSet":
      case "clip.noteClear":
      case "clip.noteUpdate":
      case "clip.notesClear":
      case "clip.setLoop": {
        const v = this.clipView(params);
        if (!v.sel || v.sel.track !== params.trackIndex || (v.kind === "launcher" && v.sel.slot !== params.slotIndex)) throw new BitwigError("BITWIG_INVALID_ID", "other clip selected");
        const k = `${String(params.channel)}:${String(params.step)}:${String(params.key)}`;
        if (!write) return { dispatched: true };
        if (method === "clip.noteSet") v.notes.set(k, { channel: params.channel as number, step: params.step as number, key: params.key as number, velocity: (params.velocity as number) / 127, durationBeats: params.durationBeats as number, muted: false });
        else if (method === "clip.noteClear") v.notes.delete(k);
        else if (method === "clip.notesClear") v.notes.clear();
        else if (method === "clip.setLoop") Object.assign(v.loop, Object.fromEntries(Object.entries(params).filter(([n]) => n.startsWith("loop"))));
        else {
          const n = v.notes.get(k);
          if (!n) throw new BitwigError("BITWIG_INVALID_ID", "no note");
          if (typeof params.velocity === "number") n.velocity = params.velocity;
          if (typeof params.durationBeats === "number") n.durationBeats = params.durationBeats;
          if (typeof params.muted === "boolean") n.muted = params.muted;
        }
        return { dispatched: true };
      }
      case "track.monitorGet":
        if (!this.tracks[params.trackIndex as number]) throw new BitwigError("BITWIG_INVALID_ID", "no track");
        return { trackIndex: params.trackIndex, channelId: this.tracks[params.trackIndex as number]!.channelId, mode: this.monitor[params.trackIndex as number], values: [{ id: "OFF", displayName: "Off" }, { id: "AUTO", displayName: "Auto" }, { id: "ON", displayName: "On" }] };
      case "track.monitorSet":
        if (!["OFF", "AUTO", "ON"].includes(params.mode as string)) throw new BitwigError("BITWIG_INVALID_ARGUMENT", "Unknown monitor mode");
        if (write) this.monitor[params.trackIndex as number] = params.mode as string;
        return { dispatched: true };
      case "cursor.selectTrack":
        if (!this.tracks[params.trackIndex as number]) throw new BitwigError("BITWIG_INVALID_ID", "no track");
        if (write) this.cursor = { track: params.trackIndex as number, device: -1, page: 0 };
        return { dispatched: true };
      case "cursor.get": {
        const t = this.tracks[this.cursor.track]!;
        const d = this.devices[this.cursor.track]?.[this.cursor.device];
        return {
          track: { exists: true, name: t.name, channelId: t.channelId, position: this.cursor.track },
          device: d ? { deviceIndex: this.cursor.device, exists: true, name: d.name, enabled: d.enabled } : { exists: false, name: "" },
          remoteControls: { pageCount: d ? 1 : 0, selectedPageIndex: this.cursor.page, pageName: "Main", pageNames: d ? ["Main"] : [], parameters: (d?.params ?? []).map((q, i) => ({ paramIndex: i, name: q.name, value: q.value, display: String(q.value) })) },
        };
      }
      case "remote.selectPage": if (write) this.cursor.page = params.pageIndex as number; return { dispatched: true };
      case "remote.set":
      case "remote.reset": {
        const d = this.devices[this.cursor.track]?.[this.cursor.device];
        if (!d) throw new BitwigError("BITWIG_INVALID_ID", "no device selected");
        if (typeof params.expectedDeviceName === "string" && params.expectedDeviceName !== d.name) throw new BitwigError("BITWIG_INVALID_ID", "other device");
        const q = d.params[params.paramIndex as number];
        if (!q) throw new BitwigError("BITWIG_INVALID_ID", "no remote control");
        if (write) q.value = method === "remote.set" ? (params.value as number) : q.defaultValue;
        return { dispatched: true };
      }
      case "track.list":
        return { count: this.tracks.length, window: 64, tracks: this.tracks.map((t, i) => ({ trackIndex: i, trackId: `track-${i}`, exists: true, ...t })) };
      case "track.get": {
        const t = track();
        return { trackIndex: params.trackIndex, trackId: `track-${String(params.trackIndex)}`, exists: true, ...t, volumeDisplay: "0.0 dB", panDisplay: "C" };
      }
      case "track.set": {
        const t = track();
        if (write) (t as unknown as Record<string, unknown>)[params.field as string] = params.value;
        return { dispatched: true };
      }
      default:
        throw new BitwigError("BITWIG_UNSUPPORTED", `mock does not implement ${method}`);
    }
  }
}
