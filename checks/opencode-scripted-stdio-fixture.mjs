// Test-only backend: in-memory SDK transport, no bridge import or socket.
import assert from 'node:assert/strict';
import { appendFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { startOpenCodeSlimStdioRouter } from '../src/opencode-slim-stdio.mjs';
import { createMockBackend, fixtureScope, readCandidateCatalog, routerCallbacks } from './opencode-slim-router-fixture.mjs';

const file = process.argv[2];
assert.ok(file && resolve(file) === file && file.endsWith('MOCK_EVENTS.jsonl'));
const record = value => appendFileSync(file, JSON.stringify(value) + '\n');
const catalog = await readCandidateCatalog();
const calls = [];
const callbacks = routerCallbacks({ calls, allowed: request => request.name === 'bitwig_list_tracks' });
const binding = callbacks.options(catalog);
binding.backendFactory = () => createMockBackend({ catalog, calls, result: request => {
  assert.equal(request.name, 'bitwig_list_tracks');
  assert.deepEqual(request.arguments, {});
  record({ type:'mock_backend_call', name:request.name, backendMock:true, nativeRequests:0 });
  return { success:true, verified:true, executed:true, backendMock:true, requestId:'scripted-mock-only', tracks:[] };
} });
binding.record = async event => { record({type:event.type, tool:event.tool}); return true; };
assert.equal(binding.scope.project, fixtureScope.project);
record({type:'mock_started', backendMock:true, nativeRequests:0});
const handle = await startOpenCodeSlimStdioRouter({ binding });
const deadline = setTimeout(() => { void handle.close().finally(() => process.exit(92)); }, 120000);
process.stdin.once('end', () => { clearTimeout(deadline); record({type:'mock_stdin_ended',backendMock:true}); });
