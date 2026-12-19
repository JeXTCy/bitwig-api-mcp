/** Structured error codes shared by the MCP layer and the bridge protocol. */
export const ERROR_CODES = [
  "BITWIG_NOT_CONNECTED",
  "BITWIG_NOT_READY",
  "BITWIG_UNSUPPORTED",
  "BITWIG_INVALID_ARGUMENT",
  "BITWIG_INVALID_ID",
  "BITWIG_TIMEOUT",
  "BITWIG_THREAD_ERROR",
  "BITWIG_BRIDGE_ERROR",
  "BITWIG_READBACK_FAILED",
  "BITWIG_MUTATION_REJECTED",
  "BITWIG_PERMISSION_DENIED",
  "BITWIG_INTERNAL_ERROR",
  "MCP_INVALID_REQUEST",
  "MCP_SESSION_ERROR",
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

const CODE_SET: ReadonlySet<string> = new Set(ERROR_CODES);

export function isErrorCode(value: unknown): value is ErrorCode {
  return typeof value === "string" && CODE_SET.has(value);
}

export class BitwigError extends Error {
  readonly code: ErrorCode;
  readonly details: Record<string, unknown> | undefined;

  constructor(code: ErrorCode, message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = "BitwigError";
    this.code = code;
    this.details = details;
  }

  toJSON(): { code: ErrorCode; message: string; details?: Record<string, unknown> } {
    return this.details === undefined
      ? { code: this.code, message: this.message }
      : { code: this.code, message: this.message, details: this.details };
  }
}

/** Converts anything thrown into a BitwigError without leaking stack traces or environment data. */
export function toBitwigError(error: unknown): BitwigError {
  if (error instanceof BitwigError) return error;
  if (error instanceof Error) return new BitwigError("BITWIG_INTERNAL_ERROR", error.message);
  return new BitwigError("BITWIG_INTERNAL_ERROR", "Unknown internal error");
}
