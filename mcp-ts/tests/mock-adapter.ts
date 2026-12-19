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

  constructor(private readonly options: MockOptions = {}) {}

  start(): void {}
  async stop(): Promise<void> {}
  events(): BufferedEvent[] {
    return [];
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
      case "transport.get": return { ...this.transport };
      case "transport.setTempo": if (write) this.transport.tempoBpm = params.bpm as number; return { dispatched: true };
      case "transport.setMetronome": if (write) this.transport.metronomeEnabled = params.enabled as boolean; return { dispatched: true };
      case "transport.play": if (write) this.transport.isPlaying = true; return { dispatched: true };
      case "transport.stop": if (write) this.transport.isPlaying = false; return { dispatched: true };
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
