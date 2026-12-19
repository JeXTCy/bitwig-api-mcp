// Metadata only: never imports Bridge, starts a host or calls a Bitwig tool.
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { homedir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv';

export const endpoint = 'http://127.0.0.1:8875/mcp';
const root = resolve(import.meta.dirname, '..');
const need = (condition, code) => { if (!condition) throw new CheckError(code); };
class CheckError extends Error { constructor(code) { super(code); this.code = code; } }
const canonical = value => Array.isArray(value) ? value.map(canonical) : value && typeof value === 'object'
  ? Object.fromEntries(Object.keys(value).sort().map(k => [k, canonical(value[k])])) : value;
const digest = value => createHash('sha256').update(JSON.stringify(canonical(value))).digest('hex');

export function inspectConfig(config) {
  const selected = config?.mcp?.['bitwig-mcp'];
  need(selected?.type === 'remote', 'REMOTE_ENTRY_MISSING');
  need(selected.enabled !== false, 'REMOTE_ENTRY_DISABLED');
  need(selected.url === endpoint, 'REMOTE_ENDPOINT_MISMATCH');
  // Credentials are neither copied into requests nor included in diagnostics.
  need(!selected.headers || Object.keys(selected.headers).length === 0, 'AUTHENTICATED_CONFIG_REQUIRES_SEPARATE_CHECK');
  need(!selected.oauth || selected.oauth === false, 'AUTHENTICATED_CONFIG_REQUIRES_SEPARATE_CHECK');
  return {
    entry: 'bitwig-mcp', type: 'remote', endpoint, enabled: true,
    modelBindingInMcpEntry: Object.hasOwn(selected, 'model'),
    legacyBitwigApiEnabled: Boolean(config.mcp['bitwig-api'] && config.mcp['bitwig-api'].enabled !== false)
  };
}

export function checkCatalog(tools, expectedTools) {
  need(Array.isArray(tools) && tools.length > 0 && tools.length <= 4096, 'INVALID_CATALOG');
  const names = new Set(), validator = new AjvJsonSchemaValidator();
  for (const tool of tools) {
    need(typeof tool.name === 'string' && /^[a-zA-Z0-9_.-]{1,128}$/.test(tool.name), 'INVALID_TOOL_NAME');
    need(!names.has(tool.name), 'DUPLICATE_TOOL_NAME'); names.add(tool.name);
    need(tool.inputSchema?.type === 'object', 'INVALID_INPUT_SCHEMA');
    try { validator.getValidator(tool.inputSchema); }
    catch { throw new CheckError('INPUT_SCHEMA_COMPILATION_FAILED'); }
  }
  const sorted = rows => [...rows].sort((a, b) => a.name.localeCompare(b.name, 'en'));
  const actualSha256 = digest(sorted(tools)), expectedSha256 = digest(sorted(expectedTools));
  need(actualSha256 === expectedSha256, 'CATALOG_DIFFERS_FROM_CC53B7');
  return { toolCount: tools.length, schemasCompiled: tools.length, matchesCc53b7: true, catalogSha256: actualSha256 };
}

// Enforce the probe's scope at the HTTP boundary, including SDK background GET.
export function metadataFetch(fetchImpl, signal, methods) {
  return async (input, init = {}) => {
    const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
    need(url.origin === 'http://127.0.0.1:8875' && !url.search && !url.hash && !url.username && !url.password, 'PROBE_DESTINATION_DENIED');
    const method = (init.method || 'GET').toUpperCase();
    if (url.pathname === '/mcp') {
      need(['GET', 'POST', 'DELETE'].includes(method), 'PROBE_HTTP_METHOD_DENIED');
      if (method === 'POST') {
        let body; try { body = JSON.parse(init.body); } catch { throw new CheckError('PROBE_BODY_DENIED'); }
        need(!Array.isArray(body) && ['initialize', 'notifications/initialized', 'tools/list'].includes(body?.method), 'PROBE_RPC_DENIED');
        methods.push(body.method);
      }
    } else need(method === 'GET' && ['/version', '/health'].includes(url.pathname), 'PROBE_ROUTE_DENIED');
    return fetchImpl(url, { ...init, redirect: 'error', signal: init.signal ? AbortSignal.any([init.signal, signal]) : signal });
  };
}

export async function probeMetadata({ expected, checkpoint, fetchImpl = globalThis.fetch, timeoutMs = 10000 }) {
  need(Number.isInteger(timeoutMs) && timeoutMs >= 100 && timeoutMs <= 30000, 'INVALID_TIMEOUT');
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(), timeoutMs);
  const rpcMethods = [], guardedFetch = metadataFetch(fetchImpl, controller.signal, rpcMethods);
  const report = {
    status: 'NOT_CHECKED', endpoint, stage: 'HTTP_VERSION', rpcMethods,
    nativeScopeHeldInCheckpoint: checkpoint?.currentScopeHeld !== false,
    nativeControlVerified: false, writePermissionVerified: false, openCodeE2EVerified: false
  };
  const client = new Client({ name: 'bitwig-opencode-metadata-check', version: '20261020' });
  const transport = new StreamableHTTPClientTransport(new URL(endpoint), {
    fetch: guardedFetch, reconnectionOptions: { maxRetries: 0, initialReconnectionDelay: 1000, maxReconnectionDelay: 1000, reconnectionDelayGrowFactor: 1 }
  });
  try {
    const versionResponse = await guardedFetch('http://127.0.0.1:8875/version');
    need(versionResponse.ok, 'HTTP_VERSION_REJECTED');
    const version = await versionResponse.json();
    need(version.buildId === expected.candidateBuildId, 'HTTP_BUILD_MISMATCH');
    report.httpBuildMatchesCc53b7 = true;
    report.stage = 'MCP_INITIALIZE';
    await client.connect(transport, { timeout: timeoutMs });
    const server = client.getServerVersion();
    need(server?.name === 'bitwig-api-mcp' && server.version === '0.1.0', 'MCP_SERVER_IDENTITY_MISMATCH');
    report.mcpHandshakeVerified = true;
    report.stage = 'TOOLS_LIST';
    const tools = [], cursors = new Set(); let cursor;
    do {
      need(cursors.size < 16, 'CATALOG_PAGE_LIMIT');
      const page = await client.listTools(cursor ? { cursor } : {}, { timeout: timeoutMs });
      tools.push(...page.tools);
      need(tools.length <= 4096, 'CATALOG_SIZE_LIMIT');
      cursor = page.nextCursor;
      if (cursor) { need(!cursors.has(cursor), 'CATALOG_CURSOR_LOOP'); cursors.add(cursor); }
    } while (cursor);
    report.catalog = checkCatalog(tools, expected.tools);
    report.stage = 'CACHED_HEALTH';
    const healthResponse = await guardedFetch('http://127.0.0.1:8875/health');
    need(healthResponse.ok, 'HTTP_HEALTH_REJECTED');
    const health = await healthResponse.json();
    report.cachedHealth = {
      bitwigConnected: health.bitwigConnected === true,
      buildMatches: health.buildMatches === true,
      nativeQuarantined: health.nativeSafety?.quarantined === true,
      projectClass: /^MCP TEST /.test(health.state?.projectName || '') ? 'OWN_TEST_NAME_REPORTED' : 'PERSONAL_OR_UNVERIFIED',
      evidence: 'CACHED_HOST_STATE_ONLY'
    };
    report.status = 'PASS_METADATA_ONLY';
    report.stage = 'COMPLETE';
  } catch (error) {
    report.status = 'FAIL';
    report.reason = error instanceof CheckError ? error.code : controller.signal.aborted ? 'PROBE_TIMEOUT' :
      report.stage === 'HTTP_VERSION' ? 'HTTP_UNREACHABLE_OR_INVALID' : 'MCP_OR_HTTP_CHECK_FAILED';
    // Never print remote exception text, headers, config, session IDs or payloads.
  } finally {
    controller.abort(); clearTimeout(timer);
    await client.close().catch(() => {});
    await transport.close().catch(() => {});
  }
  return report;
}

export async function runConnectionCheck({ configFile = resolve(homedir(), '.config/opencode/opencode.json'), configOnly = false } = {}) {
  const report = { timestamp: new Date().toISOString(), status: 'FAIL', nativeCalls: 0,
    nativeControlVerified: false, openCodeE2EVerified: false, writePermissionVerified: false };
  try {
    let config; try { config = JSON.parse(await readFile(configFile, 'utf8')); }
    catch { throw new CheckError('CONFIG_UNREADABLE_OR_NOT_JSON'); }
    report.config = inspectConfig(config);
    const expected = JSON.parse(await readFile(resolve(root, 'docs/SCOPE_TERMINAL_20261019_CONTRACTS.json'), 'utf8'));
    const checkpoint = JSON.parse(await readFile(resolve(root, 'docs/STATUS_WIRE_CLUSTER_CURRENT_CHECKPOINT_20261016.json'), 'utf8'));
    report.nativeScopeHeldInCheckpoint = checkpoint.currentScopeHeld !== false;
    if (configOnly) { report.status = 'PASS_CONFIG_ONLY'; return report; }
    report.transport = await probeMetadata({ expected, checkpoint });
    report.status = report.transport.status;
  } catch (error) { report.reason = error instanceof CheckError ? error.code : 'LOCAL_REFERENCE_CHECK_FAILED'; }
  return report;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  let result;
  const args = process.argv.slice(2), configOnly = args.includes('--config-only');
  const remaining = args.filter(x => x !== '--config-only');
  if (args.filter(x => x === '--config-only').length > 1 || remaining.length && (remaining.length !== 2 || remaining[0] !== '--config')) {
    result = { status: 'FAIL', reason: 'USAGE: node scripts/check-opencode-connection.mjs [--config-only] [--config PATH]' };
  } else result = await runConnectionCheck({ configOnly, ...(remaining.length ? { configFile: remaining[1] } : {}) });
  console.log(JSON.stringify(result, null, 2));
  process.exitCode = result.status.startsWith('PASS_') ? 0 : 1;
}
