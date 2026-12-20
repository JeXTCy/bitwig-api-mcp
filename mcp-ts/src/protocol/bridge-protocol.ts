/**
 * Internal Node <-> Bitwig extension protocol, version 1.
 * Transport: newline-delimited JSON (one UTF-8 JSON object per line) over a local TCP socket.
 * It is unrelated to MCP Streamable HTTP framing and never carries MCP messages.
 */
import { isErrorCode, type ErrorCode } from "../errors/errors.js";

export const PROTOCOL_VERSION = 1;
/** Hard cap for one line; protects both sides from runaway buffers. */
export const MAX_LINE_BYTES = 1024 * 1024;

export interface BridgeRequest {
  protocolVersion: number;
  requestId: string;
  method: string;
  params: Record<string, unknown>;
  timestamp: number;
  /** Absolute epoch milliseconds after which the extension must not execute the request. */
  deadline: number;
}

export interface BridgeErrorBody {
  code: ErrorCode;
  message: string;
}

export interface BridgeResponse {
  protocolVersion: number;
  requestId: string;
  timestamp?: number;
  result?: Record<string, unknown>;
  error?: BridgeErrorBody;
}

export interface BridgeEvent {
  protocolVersion: number;
  event: string;
  eventId: string;
  timestamp: number;
  data: Record<string, unknown>;
}

export type BridgeInbound = { kind: "response"; message: BridgeResponse } | { kind: "event"; message: BridgeEvent };

export function encodeRequest(request: BridgeRequest): string {
  return JSON.stringify(request) + "\n";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** Parses one received line. Throws on anything that is not a valid protocol-1 message. */
export function decodeLine(line: string): BridgeInbound {
  const parsed: unknown = JSON.parse(line);
  if (!isRecord(parsed)) throw new Error("bridge message is not an object");
  if (parsed.protocolVersion !== PROTOCOL_VERSION) throw new Error(`unsupported protocolVersion ${String(parsed.protocolVersion)}`);
  if (typeof parsed.event === "string") {
    if (typeof parsed.eventId !== "string" || typeof parsed.timestamp !== "number") throw new Error("event lacks eventId or timestamp");
    return {
      kind: "event",
      message: {
        protocolVersion: PROTOCOL_VERSION,
        event: parsed.event,
        eventId: parsed.eventId,
        timestamp: parsed.timestamp,
        data: isRecord(parsed.data) ? parsed.data : {},
      },
    };
  }
  if (typeof parsed.requestId !== "string") throw new Error("response lacks requestId");
  const response: BridgeResponse = { protocolVersion: PROTOCOL_VERSION, requestId: parsed.requestId };
  if (typeof parsed.timestamp === "number") response.timestamp = parsed.timestamp;
  if (parsed.error !== undefined) {
    if (!isRecord(parsed.error)) throw new Error("error is not an object");
    const code = isErrorCode(parsed.error.code) ? parsed.error.code : "BITWIG_BRIDGE_ERROR";
    const message = typeof parsed.error.message === "string" ? parsed.error.message : "bridge error";
    response.error = { code, message };
  } else if (isRecord(parsed.result)) {
    response.result = parsed.result;
  } else {
    throw new Error("response has neither result nor error");
  }
  return { kind: "response", message: response };
}

/** Splits a TCP byte stream into complete lines. */
export class LineSplitter {
  private buffer = "";

  push(chunk: string): string[] {
    this.buffer += chunk;
    if (Buffer.byteLength(this.buffer, "utf8") > MAX_LINE_BYTES && !this.buffer.includes("\n")) {
      this.buffer = "";
      throw new Error("bridge line exceeds maximum size");
    }
    const lines = this.buffer.split("\n");
    this.buffer = lines.pop() ?? "";
    return lines.map((line) => line.trim()).filter((line) => line.length > 0);
  }
}
