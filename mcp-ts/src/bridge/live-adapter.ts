import type { Logger } from "../logging/logger.js";
import type { AdapterStatus, BitwigAdapter, BufferedEvent, CallOptions } from "../types/adapter.js";
import { TcpBridge, type TcpBridgeOptions } from "./tcp-bridge.js";

/** Production adapter: talks to the Bitwig extension over the local TCP bridge. Never falls back to a mock. */
export class LiveBitwigAdapter implements BitwigAdapter {
  private readonly bridge: TcpBridge;

  constructor(options: TcpBridgeOptions, logger: Logger) {
    this.bridge = new TcpBridge(options, logger);
  }

  call(method: string, params: Record<string, unknown>, options: CallOptions): Promise<Record<string, unknown>> {
    return this.bridge.call(method, params, options);
  }

  status(): AdapterStatus {
    return this.bridge.status();
  }

  onEvent(listener: (event: BufferedEvent) => void): () => void {
    return this.bridge.onEvent(listener);
  }

  events(afterEventId?: string, limit?: number): BufferedEvent[] {
    return this.bridge.events(afterEventId, limit);
  }

  start(): void {
    this.bridge.start();
  }

  stop(): Promise<void> {
    return this.bridge.stop();
  }
}
