import { LiveBitwigAdapter } from "../bridge/live-adapter.js";
import { Logger } from "../logging/logger.js";
import { ToolRegistry } from "../tools/registry.js";
import { loadConfig } from "./config.js";
import { BitwigHttpServer } from "./http-server.js";

export const SERVER_VERSION = "0.1.0";

async function main(): Promise<void> {
  const config = loadConfig();
  const logger = new Logger(config.logLevel);
  const registry = new ToolRegistry();
  // Production always uses the live adapter. There is no mock fallback.
  const adapter = new LiveBitwigAdapter({ host: config.bridgeHost, port: config.bridgePort, portRange: config.bridgePortRange }, logger);
  const server = new BitwigHttpServer(
    { host: config.host, port: config.port, authToken: config.authToken, jsonResponse: config.jsonResponse },
    {
      adapter,
      registry,
      logger,
      timeoutMs: config.timeoutMs,
      readbackTimeoutMs: config.readbackTimeoutMs,
      writeProjectPattern: config.writeProjectPattern,
      version: SERVER_VERSION,
    },
  );
  adapter.start();
  await server.listen();
  logger.info("bitwig-mcp-ts listening", {
    endpoint: `http://${config.host}:${config.port}/mcp`,
    bridge: `${config.bridgeHost}:${config.bridgePort}-${config.bridgePort + config.bridgePortRange - 1}`,
    toolCount: registry.count,
    auth: config.authToken ? "bearer" : "none",
  });

  const shutdown = async (signal: string): Promise<void> => {
    logger.info("shutting down", { signal });
    await server.close();
    await adapter.stop();
    process.exit(0);
  };
  process.once("SIGINT", () => void shutdown("SIGINT"));
  process.once("SIGTERM", () => void shutdown("SIGTERM"));
}

main().catch((error: unknown) => {
  process.stderr.write(JSON.stringify({ timestamp: new Date().toISOString(), level: "error", message: "startup failed", detail: (error as Error).message }) + "\n");
  process.exit(1);
});
