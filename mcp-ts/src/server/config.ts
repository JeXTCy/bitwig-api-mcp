import { parseLogLevel, type LogLevel } from "../logging/logger.js";

export interface ServerConfig {
  host: string;
  port: number;
  logLevel: LogLevel;
  bridgeHost: string;
  bridgePort: number;
  bridgePortRange: number;
  timeoutMs: number;
  readbackTimeoutMs: number;
  jsonResponse: boolean;
  writeProjectPattern: RegExp;
  authToken: string | undefined;
}

function intFrom(value: string | undefined, fallback: number, min: number, max: number, name: string): number {
  if (value === undefined || value === "") return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) throw new Error(`${name} must be an integer between ${min} and ${max}`);
  return parsed;
}

/** Reads configuration from the environment. Never logs or returns the auth token itself. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const token = env.BITWIG_MCP_AUTH_TOKEN;
  return {
    host: env.BITWIG_MCP_HOST || "127.0.0.1",
    port: intFrom(env.BITWIG_MCP_PORT, 61169, 1, 65535, "BITWIG_MCP_PORT"),
    logLevel: parseLogLevel(env.BITWIG_MCP_LOG_LEVEL),
    bridgeHost: env.BITWIG_BRIDGE_HOST || "127.0.0.1",
    bridgePort: intFrom(env.BITWIG_BRIDGE_PORT, 41170, 1, 65535, "BITWIG_BRIDGE_PORT"),
    bridgePortRange: intFrom(env.BITWIG_BRIDGE_PORT_RANGE, 10, 1, 100, "BITWIG_BRIDGE_PORT_RANGE"),
    timeoutMs: intFrom(env.BITWIG_MCP_TIMEOUT_MS, 5000, 100, 120000, "BITWIG_MCP_TIMEOUT_MS"),
    readbackTimeoutMs: intFrom(env.BITWIG_MCP_READBACK_TIMEOUT_MS, 2000, 100, 60000, "BITWIG_MCP_READBACK_TIMEOUT_MS"),
    jsonResponse: env.BITWIG_MCP_JSON_RESPONSE === "true",
    writeProjectPattern: new RegExp(env.BITWIG_MCP_WRITE_PROJECT_PATTERN || "^MCP TEST"),
    authToken: token && token.length > 0 ? token : undefined,
  };
}
