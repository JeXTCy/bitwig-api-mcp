// Public SDK HTTP adapter. No CLI, implicit fetch, OAuth, reconnect or session DELETE.
import { isDeepStrictEqual } from 'node:util';
import { createControlledG0Assessment } from './controlled-g0-assessment-20261019.mjs';
import { controlledG0Requests } from './check-controlled-g0-plan-20261019.mjs';
import { auditControlledG0McpSources } from './check-controlled-g0-mcp-sources-20261019.mjs';
const origin = 'http://127.0.0.1:8875';
export async function createControlledG0McpAdapter({ plan, fetchImpl, token, timeoutMs = 120000 }) {
  const snapshot = structuredClone(plan);
  const assessment = createControlledG0Assessment(snapshot); // Actual gate before any callback.
  if (typeof fetchImpl !== 'function' || !Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 120000 ||
      token !== undefined && (typeof token !== 'string' || !/^[^\r\n]{1,8192}$/.test(token))) throw Error('G0_MCP_ADAPTER_OPTIONS_INVALID');
  const source = await auditControlledG0McpSources(snapshot);
  const [{ Client }, { StreamableHTTPClientTransport }] = await Promise.all([
    import('../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js'),
    import('../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/streamableHttp.js')
  ]);
  const requests = controlledG0Requests();
  let held = false, closed = false, phase = 'BEFORE_HEALTH', connected = false, activeSignal;
  const metrics = { forwardedHttpRequests: 0, forwardedToolCalls: 0, blockedOutgoingRequests: 0 };
  const ensure = () => { if (held || closed) throw Error('G0_MCP_ADAPTER_HELD_OR_CLOSED'); };
  async function guardedFetch(input, init = {}) {
    const url = new URL(input instanceof Request ? input.url : String(input));
    const method = (init.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
    let allowed = !held && !closed && url.origin === origin && !url.search && !url.hash && !url.username && !url.password &&
      (url.pathname === '/health' && method === 'GET' || url.pathname === '/mcp' && ['GET', 'POST'].includes(method));
    if (allowed && method === 'POST') {
      let rpc;
      try { rpc = JSON.parse(init.body); } catch { allowed = false; }
      if (rpc) {
        allowed = ['initialize', 'notifications/initialized', 'tools/list'].includes(rpc.method) ||
          rpc.method === 'tools/call' && phase === 'TOOL_CALL' && isDeepStrictEqual(rpc.params, requests[assessment.status.acceptedSamples]);
        if (allowed && rpc.method === 'tools/call') metrics.forwardedToolCalls++;
      }
    }
    if (!allowed) { metrics.blockedOutgoingRequests++; held = true; throw Error('G0_MCP_OUTGOING_REQUEST_FORBIDDEN'); }
    const signals = [init.signal, activeSignal, AbortSignal.timeout(timeoutMs)].filter(Boolean);
    const headers = new Headers(init.headers);
    if (token !== undefined) headers.set('authorization', 'Bearer ' + token);
    metrics.forwardedHttpRequests++;
    try {
      const r = await fetchImpl(url.href, { ...init, headers, signal: AbortSignal.any(signals), redirect: 'error' });
      if (r.redirected || r.status >= 300 && r.status < 400) throw Error('G0_MCP_REDIRECT_FORBIDDEN');
      return r;
    } catch { held = true; throw Error('G0_MCP_HTTP_REQUEST_UNCONFIRMED'); }
  }
  const transport = new StreamableHTTPClientTransport(new URL(origin + '/mcp'), { fetch: guardedFetch,
    requestInit: { redirect: 'error' }, reconnectionOptions: { initialReconnectionDelay: 1000, maxReconnectionDelay: 1000, reconnectionDelayGrowFactor: 1, maxRetries: 0 } });
  const client = new Client({ name: 'controlled-g0-read-only', version: '1' });
  client.onerror = () => { held = true; };
  async function connect(signal) {
    if (connected) return;
    await client.connect(transport, { signal, timeout: timeoutMs, maxTotalTimeout: timeoutMs });
    const catalog = await client.listTools(undefined, { signal, timeout: timeoutMs, maxTotalTimeout: timeoutMs });
    if (catalog.nextCursor !== undefined || catalog.tools.length !== 191 ||
        !isDeepStrictEqual(catalog.tools.map(t => t.name).sort(), source.expectedTools.map(t => t.name).sort())) throw Error('G0_MCP_TOOL_CATALOG_MISMATCH');
    for (const name of new Set(requests.map(r => r.name))) {
      const actual = catalog.tools.find(t => t.name === name), expected = source.expectedTools.find(t => t.name === name);
      if (actual.annotations?.readOnlyHint !== true || !isDeepStrictEqual(actual.inputSchema, expected.inputSchema)) throw Error('G0_MCP_TOOL_CONTRACT_MISMATCH');
    }
    connected = true;
  }
  async function boundedHealthJson(response) {
    if (!response.body) throw Error('G0_MCP_HEALTH_BODY_MISSING');
    const reader = response.body.getReader(), chunks = []; let bytes = 0;
    try {
      while (true) {
        const next = await reader.read(); if (next.done) break;
        bytes += next.value.byteLength;
        if (bytes > 1048576) { await reader.cancel(); throw Error('G0_MCP_HEALTH_BODY_LIMIT'); }
        chunks.push(Buffer.from(next.value));
      }
      return JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } finally { reader.releaseLock(); }
  }
  return {
    async health({ signal } = {}) {
      ensure(); activeSignal = signal;
      try {
        if (!['BEFORE_HEALTH', 'AFTER_RESPONSE'].includes(phase) || assessment.status.complete) throw Error('G0_MCP_PHASE_INVALID');
        const r = await guardedFetch(origin + '/health');
        if (!r.ok || !r.headers.get('content-type')?.includes('application/json')) throw Error('G0_MCP_HEALTH_INVALID');
        const value = await boundedHealthJson(r);
        if (phase === 'BEFORE_HEALTH') { assessment.begin({ request: requests[assessment.status.acceptedSamples], healthBefore: value }); phase = 'BEFORE_TOOL'; }
        else { assessment.complete(value); phase = 'BEFORE_HEALTH'; }
        return value;
      } catch { held = true; throw Error('G0_MCP_HEALTH_NOT_CONFIRMED'); }
      finally { activeSignal = undefined; }
    },
    async callTool(request, { signal } = {}) {
      ensure(); activeSignal = signal;
      try {
        if (phase !== 'BEFORE_TOOL' || !isDeepStrictEqual(request, requests[assessment.status.acceptedSamples])) throw Error('G0_MCP_REQUEST_NOT_PLANNED');
        phase = 'TOOL_CALL'; await connect(signal); ensure();
        const r = await client.callTool(structuredClone(request), undefined, { signal, timeout: timeoutMs, maxTotalTimeout: timeoutMs, resetTimeoutOnProgress: false });
        try { assessment.observeResponse(r); phase = 'AFTER_RESPONSE'; } catch { held = true; }
        return r;
      } catch { held = true; throw Error('G0_MCP_TOOL_RESULT_UNCONFIRMED'); }
      finally { activeSignal = undefined; }
    },
    async closeLocal() { if (closed) return; closed = true; await client.close(); },
    get status() { return { held, closed, phase, connected, ...metrics, sourceProofSha256: source.proofSha256, nativeG0Passed: false, writeAuthorizationGranted: false }; }
  };
}
