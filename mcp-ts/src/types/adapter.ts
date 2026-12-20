/** The only interface the tool layer uses to reach Bitwig. */
export type ConnectionState = "DISCONNECTED" | "CONNECTING" | "CONNECTED" | "BITWIG_READY" | "DEGRADED" | "STOPPING";

export interface BitwigHostInfo {
  apiVersion: number | null;
  hostVersion: string | null;
  hostProduct: string | null;
  extensionVersion: string | null;
  protocolVersion: number | null;
}

export interface AdapterStatus {
  adapter: "live" | "mock";
  state: ConnectionState;
  bridgeConnected: boolean;
  bitwigReady: boolean;
  host: BitwigHostInfo;
  lastSuccessfulRequestAt: string | null;
  lastError: { code: string; message: string; at: string } | null;
  msSinceLastHeartbeat: number | null;
  bridgeEndpoint: string;
}

export interface BufferedEvent {
  eventId: string;
  event: string;
  timestamp: number;
  data: Record<string, unknown>;
}

export interface CallOptions {
  timeoutMs: number;
  signal?: AbortSignal;
  requestId?: string;
}

export interface BitwigAdapter {
  /** Sends one bridge method and resolves with its result or rejects with a BitwigError. */
  call(method: string, params: Record<string, unknown>, options: CallOptions): Promise<Record<string, unknown>>;
  status(): AdapterStatus;
  /** Events received since `afterEventId` (exclusive), oldest first. */
  events(afterEventId?: string, limit?: number): BufferedEvent[];
  /** Calls the listener for every event as it arrives; returns a function that removes the listener. */
  onEvent(listener: (event: BufferedEvent) => void): () => void;
  start(): void;
  stop(): Promise<void>;
}
