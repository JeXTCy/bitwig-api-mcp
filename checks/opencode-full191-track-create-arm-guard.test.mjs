import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';

test('track creation stops before project inspection or dispatch when existing arm state is unsafe', async () => {
  const runtimeRoot = await mkdtemp(join(tmpdir(), 'bitwig-full191-track-arm-guard-'));
  const previousRuntimeRoot = process.env.BITWIG_MCP_RUNTIME_ROOT;
  process.env.BITWIG_MCP_RUNTIME_ROOT = runtimeRoot;
  try {
    const backendUrl = pathToFileURL(resolve(import.meta.dirname, '../src/opencode-full191-backend.mjs'));
    backendUrl.searchParams.set('arm-guard-test', `${process.pid}-${Date.now()}`);
    const { definitions } = await import(backendUrl.href);
    const createTrack = definitions.find(item => item.name === 'bitwig_create_track')?.handler;
    assert.equal(typeof createTrack, 'function');

    for (const scenario of [
      { name: 'armed', tracks: [{ id: 'seed-1', arm: true }], count: 1, expected: 'ARMED_TRACK_PROTECTED' },
      { name: 'unknown-arm', tracks: [{ id: 'seed-1' }], count: 1, expected: 'TRACK_ARM_STATE_UNKNOWN' },
      { name: 'incomplete-inventory', tracks: [{ id: 'seed-1', arm: false }], count: 2, expected: 'TRACK_INVENTORY_UNVERIFIED' }
    ]) {
      const calls = [];
      const service = {
        listTracks: async () => {
          calls.push('listTracks');
          return { success: true, verified: true, tracks: scenario.tracks, count: scenario.count };
        },
        read: async () => { calls.push('read'); throw new Error('TRACK_CREATE_PREFLIGHT_MUST_STOP'); },
        call: async () => { calls.push('call'); throw new Error('TRACK_CREATE_PREFLIGHT_MUST_STOP'); }
      };
      const result = await createTrack(service, {
        type: 'instrument', position: -1, name: `TEST ${scenario.name}`,
        confirm: true, dryRun: false
      });
      assert.equal(result.state, scenario.expected, scenario.name);
      assert.equal(result.success, false, scenario.name);
      assert.equal(result.executed, false, scenario.name);
      assert.equal(result.executionUnknown, false, scenario.name);
      assert.equal(result.noAutomaticRetry, true, scenario.name);
      assert.deepEqual(calls, ['listTracks'], `${scenario.name}: blocked before any further read or native dispatch`);
    }
  } finally {
    if (previousRuntimeRoot === undefined) delete process.env.BITWIG_MCP_RUNTIME_ROOT;
    else process.env.BITWIG_MCP_RUNTIME_ROOT = previousRuntimeRoot;
    if (runtimeRoot.startsWith(resolve(tmpdir()) + (process.platform === 'win32' ? '\\' : '/'))
      && runtimeRoot.includes('bitwig-full191-track-arm-guard-')) {
      await rm(runtimeRoot, { recursive: true, force: true });
    }
  }
});
