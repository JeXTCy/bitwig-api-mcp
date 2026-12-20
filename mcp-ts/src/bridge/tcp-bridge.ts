/**
 * TCP client for the Bitwig extension bridge with an explicit connection state machine:
 * DISCONNECTED -> CONNECTING -> CONNECTED -> BITWIG_READY (after hello + ping) <-> DEGRADED (missed heartbeats)
 * STOPPING is entered by stop() and is terminal.
 */
import net from "node:net";
import { randomUUID } from "node:crypto";
import { BitwigError } from "../errors/errors.js";
import type { Logger } from "../logging/logger.js";
import { decodeLine, encodeRequest, LineSplitter, PROTOCOL_VERSION, type BridgeEvent } from "../protocol/bridge-protocol.js";
import type { AdapterStatus, BitwigHostInfo, BufferedEvent, CallOptions, ConnectionState } from "../types/adapter.js";

export interface TcpBridgeOptions {
  host: string;
  /** First bridge port. With portRange > 1 the client tries port..port+portRange-1 until an extension says hello. */
  port: number;
  portRange?: number;
  /** With portRange > 1: how long a connected peer may stay silent before the next port is tried. */
  helloTimeoutMs?: number;
  heartbeatIntervalMs?: number;
  heartbeatTimeoutMs?: number;
  reconnectMinMs?: number;
  reconnectMaxMs?: number;
  eventBufferSize?: number;
}

interface Pending {
  method: string;
  resolve: (result: Record<string, unknown>) => void;
  reject: (error: BitwigError) => void;
  timer: NodeJS.Timeout;
  cleanup: () => void;
}

const EMPTY_HOST: BitwigHostInfo = { apiVersion: null, hostVersion: null, hostProduct: null, extensionVersion: null, protocolVersion: null };

export class TcpBridge {
  private state: ConnectionState = "DISCONNECTED";
  private socket: net.Socket | null = null;
  private splitter = new LineSplitter();
  private readonly pending = new Map<string, Pending>();
  private readonly eventBuffer: BufferedEvent[] = [];
  private readonly eventListeners = new Set<(event: BufferedEvent) => void>();
  private host: BitwigHostInfo = { ...EMPTY_HOST };
  private lastSuccessAt: number | null = null;
  private lastHeartbeatAt: number | null = null;
  private lastError: AdapterStatus["lastError"] = null;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private heartbeatTimer: NodeJS.Timeout | null = null;
  private reconnectDelay: number;
  private started = false;
  /** Index into port..port+portRange-1 of the port currently used or tried. */
  private portIndex = 0;
  private helloTimer: NodeJS.Timeout | null = null;
  private readonly opts: Required<TcpBridgeOptions>;

  constructor(options: TcpBridgeOptions, private readonly logger: Logger) {
    this.opts = {
      heartbeatIntervalMs: 2000,
      heartbeatTimeoutMs: 6000,
      reconnectMinMs: 500,
      reconnectMaxMs: 5000,
      eventBufferSize: 500,
      portRange: 1,
      helloTimeoutMs: 3000,
      ...options,
    };
    this.reconnectDelay = this.opts.reconnectMinMs;
  }

  get connectionState(): ConnectionState {
    return this.state;
  }

  start(): void {
    if (this.started) return;
    this.started = true;
    this.connect();
    this.heartbeatTimer = setInterval(() => this.heartbeat(), this.opts.heartbeatIntervalMs);
    this.heartbeatTimer.unref();
  }

  async stop(): Promise<void> {
    this.setState("STOPPING");
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    this.clearHelloTimer();
    this.failAll(new BitwigError("BITWIG_NOT_CONNECTED", "Bridge is stopping"));
    const socket = this.socket;
    this.socket = null;
    if (socket) await new Promise<void>((resolve) => socket.end(() => resolve()));
  }

  status(): AdapterStatus {
    return {
      adapter: "live",
      state: this.state,
      bridgeConnected: this.state === "CONNECTED" || this.state === "BITWIG_READY" || this.state === "DEGRADED",
      bitwigReady: this.state === "BITWIG_READY",
      host: { ...this.host },
      lastSuccessfulRequestAt: this.lastSuccessAt === null ? null : new Date(this.lastSuccessAt).toISOString(),
      lastError: this.lastError,
      msSinceLastHeartbeat: this.lastHeartbeatAt === null ? null : Date.now() - this.lastHeartbeatAt,
      bridgeEndpoint: `${this.opts.host}:${this.currentPort()}`,
    };
  }

  events(afterEventId?: string, limit = 100): BufferedEvent[] {
    let start = 0;
    if (afterEventId !== undefined) {
      const index = this.eventBuffer.findIndex((event) => event.eventId === afterEventId);
      start = index >= 0 ? index + 1 : 0;
    }
    return this.eventBuffer.slice(start, start + limit);
  }

  /** Sends a request. Rejects with BITWIG_NOT_CONNECTED unless the bridge is usable. */
  call(method: string, params: Record<string, unknown>, options: CallOptions, requireReady = true): Promise<Record<string, unknown>> {
    const socket = this.socket;
    const usable = requireReady ? this.state === "BITWIG_READY" || this.state === "DEGRADED" : this.state !== "DISCONNECTED" && this.state !== "CONNECTING" && this.state !== "STOPPING";
    if (!socket || !usable) {
      return Promise.reject(new BitwigError("BITWIG_NOT_CONNECTED", `Bitwig bridge is not connected (state ${this.state})`));
    }
    if (options.signal?.aborted) return Promise.reject(new BitwigError("BITWIG_TIMEOUT", "Request was cancelled before sending"));
    const requestId = options.requestId ?? randomUUID();
    const now = Date.now();
    return new Promise((resolve, reject) => {
      const onAbort = (): void => this.settle(requestId, new BitwigError("BITWIG_TIMEOUT", `Request ${method} was cancelled`));
      const timer = setTimeout(
        () => this.settle(requestId, new BitwigError("BITWIG_TIMEOUT", `Bitwig did not answer ${method} within ${options.timeoutMs} ms`)),
        options.timeoutMs,
      );
      options.signal?.addEventListener("abort", onAbort, { once: true });
      this.pending.set(requestId, {
        method,
        resolve,
        reject,
        timer,
        cleanup: () => options.signal?.removeEventListener("abort", onAbort),
      });
      socket.write(
        encodeRequest({ protocolVersion: PROTOCOL_VERSION, requestId, method, params, timestamp: now, deadline: now + options.timeoutMs }),
      );
    });
  }

  private settle(requestId: string, outcome: BitwigError | Record<string, unknown>): void {
    const entry = this.pending.get(requestId);
    if (!entry) return;
    this.pending.delete(requestId);
    clearTimeout(entry.timer);
    entry.cleanup();
    if (outcome instanceof BitwigError) {
      this.recordError(outcome);
      entry.reject(outcome);
    } else {
      this.lastSuccessAt = Date.now();
      entry.resolve(outcome);
    }
  }

  private recordError(error: BitwigError): void {
    this.lastError = { code: error.code, message: error.message, at: new Date().toISOString() };
  }

  private failAll(error: BitwigError): void {
    for (const id of [...this.pending.keys()]) this.settle(id, error);
  }

  private setState(next: ConnectionState): void {
    if (this.state === next) return;
    if (this.state === "STOPPING") return;
    const previous = this.state;
    this.state = next;
    this.logger.info("bridge state change", { status: next, previous });
    this.pushEvent({ protocolVersion: PROTOCOL_VERSION, event: "connection.state", eventId: randomUUID(), timestamp: Date.now(), data: { previous, state: next } });
  }

  onEvent(listener: (event: BufferedEvent) => void): () => void {
    this.eventListeners.add(listener);
    return () => this.eventListeners.delete(listener);
  }

  private pushEvent(event: BridgeEvent): void {
    const buffered: BufferedEvent = { eventId: event.eventId, event: event.event, timestamp: event.timestamp, data: event.data };
    this.eventBuffer.push(buffered);
    for (const listener of this.eventListeners) {
      try {
        listener(buffered);
      } catch (error) {
        this.logger.warn("event listener failed", { error: (error as Error).message });
      }
    }
    if (this.eventBuffer.length > this.opts.eventBufferSize) this.eventBuffer.splice(0, this.eventBuffer.length - this.opts.eventBufferSize);
  }

  private currentPort(): number {
    return this.opts.port + this.portIndex;
  }

  private clearHelloTimer(): void {
    if (this.helloTimer) clearTimeout(this.helloTimer);
    this.helloTimer = null;
  }

  private connect(): void {
    if (this.state === "STOPPING") return;
    this.setState("CONNECTING");
    this.splitter = new LineSplitter();
    const port = this.currentPort();
    const socket = net.createConnection({ host: this.opts.host, port });
    socket.setEncoding("utf8");
    socket.setNoDelay(true);
    this.socket = socket;
    let helloSeen = false;
    socket.on("connect", () => {
      if (this.opts.portRange <= 1) this.reconnectDelay = this.opts.reconnectMinMs;
      this.setState("CONNECTED");
      if (this.opts.portRange > 1) {
        // Something answered on this port; only an extension hello proves it is the Bitwig bridge.
        this.clearHelloTimer();
        this.helloTimer = setTimeout(() => {
          this.helloTimer = null;
          if (this.socket === socket && this.host.protocolVersion === null) {
            this.logger.debug("no bridge hello on port, trying next", { port });
            socket.destroy();
          }
        }, this.opts.helloTimeoutMs);
        this.helloTimer.unref();
      }
    });
    socket.on("data", (chunk: string) => {
      this.onData(chunk);
      if (!helloSeen && this.host.protocolVersion !== null) {
        helloSeen = true;
        this.clearHelloTimer();
        this.reconnectDelay = this.opts.reconnectMinMs;
        this.logger.info("bridge found", { port });
      }
    });
    socket.on("error", (error: Error) => {
      this.logger.debug("bridge socket error", { errorCode: "BITWIG_BRIDGE_ERROR", detail: error.message, port });
    });
    socket.on("close", () => {
      if (this.socket === socket) this.socket = null;
      this.clearHelloTimer();
      this.host = { ...EMPTY_HOST };
      this.failAll(new BitwigError("BITWIG_NOT_CONNECTED", "Bridge connection closed"));
      if (this.state === "STOPPING") return;
      if (this.opts.portRange > 1 && !helloSeen) {
        // Nothing usable on this port: try the next one right away (one CONNECTING phase per sweep),
        // back off after a full sweep.
        this.portIndex = (this.portIndex + 1) % this.opts.portRange;
        if (this.portIndex !== 0) {
          this.connect();
          return;
        }
      }
      // Single port, a full sweep, or the bridge was here: come back later, same port first.
      this.setState("DISCONNECTED");
      this.scheduleReconnect();
    });
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer || this.state === "STOPPING") return;
    const delay = this.reconnectDelay;
    this.reconnectDelay = Math.min(this.reconnectDelay * 2, this.opts.reconnectMaxMs);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
    this.reconnectTimer.unref();
  }

  private onData(chunk: string): void {
    let lines: string[];
    try {
      lines = this.splitter.push(chunk);
    } catch (error) {
      this.recordError(new BitwigError("BITWIG_BRIDGE_ERROR", (error as Error).message));
      this.socket?.destroy();
      return;
    }
    for (const line of lines) {
      try {
        const inbound = decodeLine(line);
        if (inbound.kind === "event") this.handleEvent(inbound.message);
        else if (inbound.message.error) this.settle(inbound.message.requestId, new BitwigError(inbound.message.error.code, inbound.message.error.message));
        else this.settle(inbound.message.requestId, inbound.message.result ?? {});
      } catch (error) {
        this.recordError(new BitwigError("BITWIG_BRIDGE_ERROR", `Invalid bridge message: ${(error as Error).message}`));
      }
    }
  }

  private handleEvent(event: BridgeEvent): void {
    if (event.event === "bridge.hello") {
      const data = event.data;
      this.host = {
        apiVersion: typeof data.apiVersion === "number" ? data.apiVersion : null,
        hostVersion: typeof data.hostVersion === "string" ? data.hostVersion : null,
        hostProduct: typeof data.hostProduct === "string" ? data.hostProduct : null,
        extensionVersion: typeof data.extensionVersion === "string" ? data.extensionVersion : null,
        protocolVersion: typeof data.protocolVersion === "number" ? data.protocolVersion : null,
      };
      void this.heartbeat();
    }
    this.pushEvent(event);
  }

  /** A successful host.ping round trip is the only thing that marks Bitwig as ready. */
  private async heartbeat(): Promise<void> {
    if (!this.socket || this.state === "CONNECTING" || this.state === "DISCONNECTED" || this.state === "STOPPING") return;
    if (this.host.protocolVersion === null) return;
    try {
      const result = await this.call("host.ping", {}, { timeoutMs: this.opts.heartbeatTimeoutMs }, false);
      if (result.ok !== true) throw new BitwigError("BITWIG_NOT_READY", "Bitwig ping did not confirm readiness");
      this.lastHeartbeatAt = Date.now();
      this.setState("BITWIG_READY");
    } catch {
      const stale = this.lastHeartbeatAt === null || Date.now() - this.lastHeartbeatAt > this.opts.heartbeatTimeoutMs;
      if (stale && (this.state === "BITWIG_READY" || this.state === "CONNECTED")) this.setState("DEGRADED");
    }
  }
}
