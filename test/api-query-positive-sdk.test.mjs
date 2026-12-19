import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { createService, definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const byName = new Map(definitions.map(definition => [definition.name, definition]));
const handle = 'application.syntheticAction';
const apiCall = 'public abstract java.lang.String com.bitwig.extension.controller.api.Action.getName()';
const readAt = 1793652523456;

test('registered API query returns one typed getter result and its complete synthetic receipt through MCP SDK', async () => {
  const listHandlesTool = byName.get('bitwig_api_list_handles');
  const queryTool = byName.get('bitwig_api_query');
  assert.ok(listHandlesTool, 'the registered handle-list tool exists');
  assert.ok(queryTool, 'the registered API-query tool exists');

  const handlesArgs = z.object(listHandlesTool.schema).strict().parse({ prefix: 'application' });
  const queryArgs = z.object(queryTool.schema).strict().parse({
    path: handle,
    method: 'getName',
    args: [],
  });
  const handlesReceipt = {
    success: true,
    verified: true,
    state: 'TARGET_STATE_READ',
    data: ['application', handle],
  };
  const queryReceipt = {
    success: true,
    verified: true,
    executed: true,
    executionUnknown: false,
    state: 'PUBLIC_QUERY_RESULT_READ',
    data: 'Synthetic Action',
    target: handle,
    apiCall,
    projectRootId: 'synthetic-project-root',
    context: 'synthetic-action-context',
    sourceBindingVerified: true,
    resultIdentityVerified: false,
    mutationStateVerified: false,
    atomic: false,
    readAt,
    verificationScope: 'public_readonly_query_return_and_observed_source_binding',
    executionScope: 'requested_public_getter_only',
    enteredApiCalls: 1,
    returnedApiCalls: 1,
    apiEffects: [{ target: handle, apiCall, returned: true }],
  };
  const calls = [];
  const bridge = {
    connected: true,
    compatible: true,
    syntheticOnly: true,
    state: {
      projectName: 'Offline API Query SDK Fixture',
      extensionInstanceId: '00000000-0000-4000-8000-000000000392',
      buildId: 'api-query-positive-sdk-test-build',
    },
    async call(command) {
      calls.push(structuredClone(command));
      if (command.op === 'handles') {
        assert.deepEqual(command, { op: 'handles', path: 'application' });
        return structuredClone(handlesReceipt);
      }
      if (command.op === 'query') {
        assert.deepEqual(command, {
          op: 'query',
          path: handle,
          method: 'getName',
          args: [],
        });
        return structuredClone(queryReceipt);
      }
      assert.fail(`Unexpected synthetic bridge operation: ${command.op}`);
    },
  };
  const service = createService(bridge);
  const session = await connectOfflineMcpClient(service);

  try {
    const handles = await session.client.callTool({
      name: listHandlesTool.name,
      arguments: handlesArgs,
    });
    assert.notEqual(handles.isError, true, JSON.stringify(handles));
    const { requestId: handlesRequestId, ...structuredHandlesReceipt } = handles.structuredContent;
    assert.match(handlesRequestId, /^[0-9a-f-]{36}$/i, 'the registered MCP handler adds a request correlation ID');
    assert.deepEqual(structuredHandlesReceipt, handlesReceipt);
    assert.ok(structuredHandlesReceipt.data.includes(handle), 'the synthetic handle was listed before the query');

    const query = await session.client.callTool({
      name: queryTool.name,
      arguments: queryArgs,
    });
    assert.notEqual(query.isError, true, JSON.stringify(query));
    const { requestId, ...structuredQueryReceipt } = query.structuredContent;
    assert.match(requestId, /^[0-9a-f-]{36}$/i, 'the registered MCP handler adds a request correlation ID');
    assert.deepEqual(structuredQueryReceipt, queryReceipt, 'the complete structured query receipt must survive the registered SDK handler');
    assert.equal(typeof structuredQueryReceipt.data, 'string');
    assert.equal(structuredQueryReceipt.data, 'Synthetic Action');
    const queryText = query.content.find(block => block.type === 'text');
    assert.ok(queryText, 'the SDK response includes the serialized receipt');
    const textQueryReceipt = JSON.parse(queryText.text);
    assert.equal(textQueryReceipt.requestId, requestId);
    delete textQueryReceipt.requestId;
    assert.deepEqual(textQueryReceipt, queryReceipt);

    assert.deepEqual(calls, [
      { op: 'handles', path: 'application' },
      { op: 'query', path: handle, method: 'getName', args: [] },
    ]);
    assert.equal(calls.filter(command => command.op === 'query').length, 1, 'exactly one getter query was dispatched');
    assert.equal(bridge.syntheticOnly, true, 'this fixture makes no native Bitwig claim');
    assert.equal(service.nativeSafety.status.quarantined, false);
  } finally {
    await session.close();
  }
});
