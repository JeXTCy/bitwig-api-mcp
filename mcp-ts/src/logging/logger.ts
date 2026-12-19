/** Structured JSON logging to stderr (stdout stays free). Sensitive keys are redacted. */
export type LogLevel = "error" | "warn" | "info" | "debug";

const ORDER: Record<LogLevel, number> = { error: 0, warn: 1, info: 2, debug: 3 };
const SENSITIVE = /token|secret|password|passwd|authorization|cookie|api[_-]?key/i;

export interface LogFields {
  requestId?: string;
  tool?: string;
  bitwigMethod?: string;
  durationMs?: number;
  status?: string;
  errorCode?: string;
  [key: string]: unknown;
}

export function parseLogLevel(value: string | undefined): LogLevel {
  return value === "error" || value === "warn" || value === "info" || value === "debug" ? value : "info";
}

function redact(value: unknown, depth = 0): unknown {
  if (depth > 4) return "[depth]";
  if (Array.isArray(value)) return value.map((item) => redact(item, depth + 1));
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) out[key] = SENSITIVE.test(key) ? "[redacted]" : redact(item, depth + 1);
    return out;
  }
  return value;
}

export class Logger {
  constructor(
    private readonly level: LogLevel,
    private readonly sink: (line: string) => void = (line) => process.stderr.write(line + "\n"),
  ) {}

  log(level: LogLevel, message: string, fields: LogFields = {}): void {
    if (ORDER[level] > ORDER[this.level]) return;
    const entry = { timestamp: new Date().toISOString(), level, message, ...(redact(fields) as Record<string, unknown>) };
    this.sink(JSON.stringify(entry));
  }

  error(message: string, fields?: LogFields): void { this.log("error", message, fields); }
  warn(message: string, fields?: LogFields): void { this.log("warn", message, fields); }
  info(message: string, fields?: LogFields): void { this.log("info", message, fields); }
  debug(message: string, fields?: LogFields): void { this.log("debug", message, fields); }
}

export const silentLogger = new Logger("error", () => undefined);
