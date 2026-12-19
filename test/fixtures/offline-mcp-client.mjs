import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createMcp } from '../../src/server.mjs';

export async function connectOfflineMcpClient(service) {
  service.bridge ??= { connected: false, state: null };
  service.serial ??= { pending: 0, run: operation => operation() };
  const server = createMcp(service);
  const client = new Client({ name: 'full192-offline-case-client', version: '1.0.0' });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  try {
    await server.connect(serverTransport);
    await client.connect(clientTransport);
  } catch (error) {
    await client.close().catch(() => {});
    await server.close().catch(() => {});
    throw error;
  }
  let closing;
  return {
    client,
    close() {
      return closing ??= (async () => {
        try {
          await client.close();
        } finally {
          await server.close();
        }
      })();
    },
  };
}
