import assert from 'node:assert/strict';
import test from 'node:test';
import { summarizeRouterToolFailure } from '../src/opencode-tool-error-metadata.mjs';

test('summarizes failed catalog search inputs and a whitelisted router code', () => {
  const result = summarizeRouterToolFailure('bitwig_catalog_search', {
    status: 'error',
    input: { query: 'edit note pitch', group: 'midi-clips', offset: 0, limit: 13 },
    output: {
      isError: true,
      content: [{ type: 'text', text: 'CATALOG_LIMIT_INVALID' }]
    }
  });

  assert.deepEqual(result, {
    name: 'bitwig_catalog_search',
    status: 'error',
    inputKeys: ['group', 'limit', 'offset', 'query'],
    outputIsError: true,
    queryType: 'string',
    query: 'edit note pitch',
    group: 'midi-clips',
    offsetType: 'number',
    offset: 0,
    limitType: 'number',
    limit: 13,
    errorCode: 'CATALOG_LIMIT_INVALID'
  });
});

test('does not persist an unrecognized group or arbitrary error text', () => {
  const result = summarizeRouterToolFailure('bitwig_catalog_search', {
    status: 'error',
    input: { group: 'private-account-label', query: 123 },
    output: {
      isError: true,
      content: [{ type: 'text', text: 'private-account-label CATALOG_LIMIT_INVALID_WITH_SECRET token-abc' }]
    }
  });

  assert.equal(result.group, '[invalid]');
  assert.equal(result.queryType, 'number');
  assert.equal(result.errorCode, undefined);
  assert.equal(JSON.stringify(result).includes('private-account-label'), false);
  assert.equal(JSON.stringify(result).includes('token-abc'), false);
});

test('extracts only known codes from nested structured MCP errors', () => {
  const result = summarizeRouterToolFailure('bitwig_catalog_describe', {
    status: 'error',
    input: { names: ['bitwig_create_track', 'not-a-tool', 'bitwig_set_notes'] },
    output: {
      isError: true,
      structuredContent: { details: JSON.stringify({ error: 'UNKNOWN_ROUTED_TOOL', apiKey: 'secret-value' }) }
    }
  });

  assert.deepEqual(result.requestedNames, ['bitwig_create_track', 'bitwig_set_notes']);
  assert.equal(result.errorCode, 'UNKNOWN_ROUTED_TOOL');
  assert.equal(JSON.stringify(result).includes('secret-value'), false);
});

test('bounds search query capture and does not copy unrelated tool arguments', () => {
  const longQuery = 'q'.repeat(200);
  const result = summarizeRouterToolFailure('bitwig_catalog_search', {
    status: 'failed',
    input: { query: longQuery, arguments: { password: 'hidden' } },
    output: { isError: false }
  });

  assert.equal(result.query.length, 120);
  assert.deepEqual(result.inputKeys, ['arguments', 'query']);
  assert.equal(JSON.stringify(result).includes('hidden'), false);
});
