import assert from 'node:assert/strict';
import { parseArgs } from 'node:util';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const RUNNER = resolve(ROOT, 'scripts/run-opencode-slim-router-stdio.mjs');
const BINDING = resolve(ROOT, 'src/opencode-slim-router-binding.mjs');
const { values, positionals } = parseArgs({
  args: process.argv.slice(2), strict: true, allowPositionals: false,
  options: { manifest: { type: 'string' }, 'track-name': { type: 'string' } }
});
assert.equal(positionals.length, 0, 'ARGUMENT_POSITIONAL_NOT_ALLOWED');
assert.ok(typeof values.manifest === 'string' && resolve(values.manifest) === values.manifest, 'ABSOLUTE_MANIFEST_REQUIRED');
assert.ok(typeof values['track-name'] === 'string' && values['track-name'].length > 0, 'TRACK_NAME_REQUIRED');

const client = new Client({ name: 'bitwig-track-arm-read-diagnostic', version: '1' });
const transport = new StdioClientTransport({
  command: process.execPath,
  args: [RUNNER, '--binding', BINDING],
  cwd: ROOT,
  env: { ...process.env, OPENCODE_SLIM_SESSION_MANIFEST: values.manifest },
  stderr: 'pipe'
});

async function callOriginal(name, args) {
  const response = await client.callTool({
    name: 'bitwig_catalog_call',
    arguments: { name, arguments: args }
  });
  assert.equal(response?.isError, false, `${name.toUpperCase()}_MCP_ERROR`);
  const value = response?.structuredContent;
  assert.equal(value?.success, true, `${name.toUpperCase()}_SUCCESS_NOT_CONFIRMED`);
  assert.equal(value?.verified, true, `${name.toUpperCase()}_NOT_VERIFIED`);
  assert.notEqual(value?.executionUnknown, true, `${name.toUpperCase()}_EXECUTION_UNKNOWN`);
  return value;
}

try {
  await client.connect(transport);
  const inventory = await callOriginal('bitwig_list_tracks', {});
  const matches = (inventory.tracks ?? []).filter(track => track.name === values['track-name'] && track.type === 'Instrument');
  assert.equal(matches.length, 1, 'OWNED_INSTRUMENT_TRACK_NOT_UNIQUE');
  const track = matches[0];
  const result = await callOriginal('bitwig_get_track', {
    track: { id: track.id, name: track.name, nameMatch: 'exact' }
  });
  const armObservations = [];
  const visit = value => {
    if (!value || typeof value !== 'object') return;
    if (Array.isArray(value)) {
      for (const item of value) visit(item);
      return;
    }
    for (const [key, item] of Object.entries(value)) {
      if ((key === 'arm' || key.endsWith('.arm')) && item && typeof item === 'object'
        && Object.hasOwn(item, 'value')) {
        armObservations.push({ path: key, valueType: typeof item.value, value: item.value });
      }
      visit(item);
    }
  };
  visit(result.state);
  process.stdout.write(JSON.stringify({
    status: 'READ_ONLY_TRACK_ARM_DIAGNOSTIC_PASS',
    track: { id: track.id, name: track.name, type: track.type },
    trackCount: inventory.count,
    armObservations,
    stateKeys: Object.keys(result.state ?? {})
  }, null, 2) + '\n');
} catch (error) {
  const code = typeof error?.message === 'string' && /^[A-Z][A-Z0-9_:-]{1,100}$/.test(error.message)
    ? error.message : 'READ_ONLY_DIAGNOSTIC_FAILED';
  process.stderr.write(`${code}\n`);
  process.exitCode = 1;
} finally {
  await client.close().catch(() => {});
}
