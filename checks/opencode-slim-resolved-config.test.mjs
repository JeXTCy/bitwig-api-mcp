import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyResolvedSlimConfig, gateSlimModelStart } from '../src/opencode-slim-resolved-config.mjs';
import { OPENCODE_ROUTER_TOOLS } from '../src/opencode-slim-tool-router.mjs';
const permission = () => ({ '*': 'deny', ...Object.fromEntries(OPENCODE_ROUTER_TOOLS.map(tool => [`bitwig-slim_${tool.name}`, 'allow'])) });
function config() {
  return { model: 'openrouter/SYNTHETIC_FREE:free', small_model: 'openrouter/SYNTHETIC_FREE:free', snapshot: false, autoupdate: false, share: 'disabled',
    mcp: { 'bitwig-slim': { type: 'local', command: ['SYNTHETIC_NODE', 'SYNTHETIC_ROUTER'], cwd: 'SYNTHETIC_CWD', enabled: true, timeout: 60000, environment: { OPENCODE_SLIM_SESSION_MANIFEST: 'SYNTHETIC_FRESH_MANIFEST' } }, unrelated: { enabled: false } },
    permission: permission(), agent: { 'slim-router': { model: 'openrouter/SYNTHETIC_FREE:free', mode: 'primary', steps: 48, prompt: 'SYNTHETIC_ROUTER_INSTRUCTIONS', permission: permission() } },
    provider: { openrouter: { models: { 'SYNTHETIC_FREE:free': { options: { provider: { allow_fallbacks: false } } } } } } };
}
const observation = value => ({ stdout: JSON.stringify(value), exitCode: 0, timedOut: false, outputExceeded: false, spawnError: null });
test('resolved gate accepts one bound router and returns only hashes/counts', () => {
  const expectedConfig = config(), value = config(); value.secret = 'PRIVATE_CREDENTIAL_CANARY';
  const proof = verifyResolvedSlimConfig({ ...observation(value), expectedConfig });
  assert.equal(proof.status, 'RESOLVED_SLIM_CONFIG_VERIFIED'); assert.equal(proof.allowedRouterTools, 4);
  assert.doesNotMatch(JSON.stringify(proof), /PRIVATE|CREDENTIAL|SYNTHETIC_FRESH_MANIFEST/);
});
for (const enabled of [true, undefined, 'false']) test('inherited extra server is rejected unless explicitly false: ' + String(enabled), () => {
  const value = config(); value.mcp['inherited-server'] = { type: 'local', command: ['PRIVATE_COMMAND'], ...(enabled === undefined ? {} : { enabled }) };
  assert.throws(() => verifyResolvedSlimConfig({ ...observation(value), expectedConfig: config() }), /RESOLVED_CONFIG_UNEXPECTED_ACTIVE_MCP/);
});
for (const key of ['command', 'cwd', 'environment', 'timeout']) test('router binding mutation rejected without credential-bearing object diff: ' + key, () => {
  const value = config(); value.mcp['bitwig-slim'][key] = key === 'environment' ? { SECRET: 'PRIVATE_CANARY' } : 'PRIVATE_CANARY';
  assert.throws(() => verifyResolvedSlimConfig({ ...observation(value), expectedConfig: config() }), error => /RESOLVED_CONFIG_ROUTER_BINDING_CHANGED/.test(error.message) && !/PRIVATE_CANARY/.test(error.message));
});
test('model, sharing, snapshots, fallback and agent instructions must match', () => {
  const changes = [value => value.model = 'OTHER', value => value.small_model = 'OTHER', value => value.snapshot = true, value => value.share = 'auto', value => value.autoupdate = true, value => value.agent['slim-router'].prompt = 'OTHER', value => value.provider.openrouter.models['SYNTHETIC_FREE:free'].options.provider.allow_fallbacks = true];
  for (const mutate of changes) { const value = config(); mutate(value); assert.throws(() => verifyResolvedSlimConfig({ ...observation(value), expectedConfig: config() }), /RESOLVED_CONFIG_/); }
});
test('extra allow, nested ask and missing deny fail before model', () => {
  for (const change of [value => value.permission.shell = 'allow', value => value.permission['*'] = 'ask', value => value.agent['slim-router'].permission.shell = { '*': 'allow' }]) {
    const value = config(); change(value); assert.throws(() => verifyResolvedSlimConfig({ ...observation(value), expectedConfig: config() }), /RESOLVED_CONFIG_PERMISSION_/);
  }
});
test('JSON/process errors, unknown version and response bounds cannot pass', () => {
  for (const observed of [{ stdout: '{' }, { exitCode: 1 }, { timedOut: true }, { outputExceeded: true }, { spawnError: 'ENOENT' }, { stdout: JSON.stringify({ mcp: { servers: {} } }) }]) assert.throws(() => verifyResolvedSlimConfig({ ...observation(config()), ...observed, expectedConfig: config() }), /RESOLVED_CONFIG_/);
});
test('authority is checked on both sides and proof acknowledgement is mandatory', async () => {
  const order = [], proof = await gateSlimModelStart({ expectedConfig: config(), verifyAuthority: async () => order.push('authority'), runConfig: async () => { order.push('config'); return observation(config()); }, recordProof: async () => { order.push('proof'); return true; } });
  assert.deepEqual(order, ['authority', 'config', 'proof', 'authority']); assert.equal(proof.modelRequests, 0);
  await assert.rejects(gateSlimModelStart({ expectedConfig: config(), verifyAuthority: async () => {}, runConfig: async () => observation(config()), recordProof: async () => false }), /RESOLVED_CONFIG_PROOF_NOT_SAVED/);
});
test('expired authority never reaches resolver; expiry after resolution prevents continuation', async () => {
  let calls = 0;
  await assert.rejects(gateSlimModelStart({ expectedConfig: config(), verifyAuthority: async () => { throw Error('SYNTHETIC_EXPIRED'); }, runConfig: async () => { calls++; }, recordProof: async () => true }), /SYNTHETIC_EXPIRED/); assert.equal(calls, 0);
  let checks = 0, continued = false;
  await assert.rejects((async () => { await gateSlimModelStart({ expectedConfig: config(), verifyAuthority: async () => { if (++checks === 2) throw Error('SYNTHETIC_EXPIRED'); }, runConfig: async () => observation(config()), recordProof: async () => true }); continued = true; })(), /SYNTHETIC_EXPIRED/); assert.equal(continued, false);
});
test('a config without a bound manifest cannot claim live manifest verification', () => {
  const expected=config();delete expected.mcp['bitwig-slim'].environment;
  assert.throws(()=>verifyResolvedSlimConfig({...observation(expected),expectedConfig:expected}),/RESOLVED_CONFIG_EXPECTED_MANIFEST_REQUIRED/);
});
