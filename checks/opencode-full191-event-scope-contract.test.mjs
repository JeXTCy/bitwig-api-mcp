import assert from 'node:assert/strict';
import test from 'node:test';
import { eventEnvelopeMatches } from '../release-candidates/note-preflight-evidence-20261010/src/event-origin.mjs';

const instanceId = '11111111-2222-4333-8444-555555555555';
const buildId = 'a'.repeat(64);

test('accepts a state event when the envelope and payload bind the same extension instance and build', () => {
  const message = {
    event: 'state',
    extensionInstanceId: instanceId,
    buildId,
    data: { extensionInstanceId: instanceId, buildId, projectName: 'MCP TEST' }
  };
  assert.equal(eventEnvelopeMatches(message, null), true);
});

test('accepts later scoped events only when their envelope matches the established state', () => {
  const state = { extensionInstanceId: instanceId, buildId };
  const message = {
    event: 'track.selection_changed',
    extensionInstanceId: instanceId,
    buildId,
    data: { updates: [] }
  };
  assert.equal(eventEnvelopeMatches(message, state), true);
  assert.equal(eventEnvelopeMatches({ ...message, buildId: 'b'.repeat(64) }, state), false);
});

test('rejects the old unscoped event shape emitted by the Full191 candidate', () => {
  const message = {
    event: 'state',
    data: { extensionInstanceId: instanceId, buildId, projectName: 'MCP TEST' }
  };
  assert.equal(eventEnvelopeMatches(message, null), false);
});

test('rejects mismatched top-level and payload identities', () => {
  const message = {
    event: 'state',
    extensionInstanceId: instanceId,
    buildId,
    data: { extensionInstanceId: '99999999-2222-4333-8444-555555555555', buildId, projectName: 'MCP TEST' }
  };
  assert.equal(eventEnvelopeMatches(message, null), false);
});
