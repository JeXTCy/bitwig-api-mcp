import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv';
import { OPENCODE_ROUTER_TOOLS, ORIGINAL_TOOL_CATALOG_COUNT, ORIGINAL_TOOL_CATALOG_SHA256, createOpenCodeSlimToolRouter, listToolGroups, safeFailureMetadata, searchToolCatalog } from '../src/opencode-slim-tool-router.mjs';
import { createOpenCodeSlimRouterBinding as createUnifiedBinding } from '../src/opencode-slim-router-binding.mjs';
import { boundedWireClone } from '../src/opencode-context-codec.mjs';
import { buildToolGroupIndex } from '../src/opencode-tool-groups.mjs';
import { clip } from './opencode-context-adapter-fixture.mjs';
import { connectRouter, fixtureScope, readCandidateCatalog, routerCallbacks } from './opencode-slim-router-fixture.mjs';

const catalog = await readCandidateCatalog();
const contractArchive = JSON.parse(await readFile(new URL('../drafts/bounded-observation-queue-review-20261020/native-harness/contracts.json', import.meta.url), 'utf8'));
const contractFields = tool => Object.fromEntries(['name', 'description', 'inputSchema', 'annotations'].filter(key => Object.hasOwn(tool, key)).map(key => [key, tool[key]]));

test('uses the current full candidate catalog and preserves all 191 wire contracts', () => {
  assert.equal(catalog.length, ORIGINAL_TOOL_CATALOG_COUNT);
  assert.equal(new Set(catalog.map(tool => tool.name)).size, ORIGINAL_TOOL_CATALOG_COUNT);
  assert.deepEqual(catalog.map(contractFields), contractArchive.map(contractFields));
  assert.equal(createHash('sha256').update(JSON.stringify(catalog.map(contractFields))).digest('hex'), ORIGINAL_TOOL_CATALOG_SHA256);
  const validate = new AjvJsonSchemaValidator();
  for (const tool of catalog) assert.equal(typeof validate.getValidator(tool.inputSchema), 'function', tool.name);
});

test('refuses to serve an incomplete or duplicate original catalog', () => {
  const callbacks = routerCallbacks().options(catalog);
  assert.throws(() => createOpenCodeSlimToolRouter({ ...callbacks, catalog: catalog.slice(1) }), /ROUTER_ORIGINAL_CATALOG_COUNT_MISMATCH/);
  const duplicate = catalog.slice();
  duplicate[0] = structuredClone(duplicate[1]);
  assert.throws(() => createOpenCodeSlimToolRouter({ ...callbacks, catalog: duplicate }), /ROUTER_ORIGINAL_CATALOG_DUPLICATE_NAME/);
  const changedContract = structuredClone(catalog);
  changedContract[0].description += ' changed';
  assert.throws(() => createOpenCodeSlimToolRouter({ ...callbacks, catalog: changedContract }), /ROUTER_ORIGINAL_CATALOG_CONTRACT_MISMATCH/);
});

test('the routed-call contract tells models to preserve original JSON argument types', () => {
  const call = OPENCODE_ROUTER_TOOLS.find(tool => tool.name === 'bitwig_catalog_call');
  assert.match(call.description, /Booleans als true\/false, Zahlen als JSON-Zahlen/i);
  assert.match(call.inputSchema.properties.arguments.description, /JSON-Typen beibehalten/i);
  assert.equal(call.inputSchema.properties.arguments.additionalProperties, true);
});

test('router descriptions separate catalog inspection from original handler execution', () => {
  const byName = new Map(OPENCODE_ROUTER_TOOLS.map(tool => [tool.name, tool]));
  assert.match(byName.get('bitwig_catalog_search').description, /Führt kein originales Bitwig-Werkzeug aus/i);
  assert.match(byName.get('bitwig_catalog_search').description, /nextOffset.*limit bis 12/i);
  assert.match(byName.get('bitwig_catalog_describe').description, /ruft das beschriebene originale Bitwig-Werkzeug nicht auf/i);
  assert.match(byName.get('bitwig_catalog_call').description, /Einziger Routerpfad/i);
  assert.match(byName.get('bitwig_catalog_call').description, /exakten Originalnamen/i);
});

test('assigns every original contract to one of the seven declared groups', () => {
  const index = buildToolGroupIndex(catalog);
  const counts = Object.fromEntries([...index].map(([id, tools]) => [id, tools.length]));
  assert.deepEqual(counts, {
    'project-transport': 37,
    'tracks-instruments': 59,
    'midi-clips': 64,
    arrangement: 3,
    'mixing-effects': 24,
    automations: 4,
    'save-project-management': 0
  });
  assert.equal(Object.values(counts).reduce((sum, count) => sum + count, 0), 191);
  assert.equal(listToolGroups(catalog).find(group => group.id === 'save-project-management').hasTools, false);
});

test('text search and group paging return compact references without exposing schemas', () => {
  const midi = searchToolCatalog(catalog, { group: 'midi-clips', query: 'create note clip', limit: 8 });
  assert.ok(midi.total >= midi.matches.length);
  assert.ok(midi.matches.some(match => match.name === 'bitwig_create_note_clip'));
  assert.equal(midi.matches.length, 8);
  assert.equal(Object.hasOwn(midi.matches[0], 'inputSchema'), false);
  assert.ok(midi.matches.every(match => match.descriptionPreview.length <= 240));
  const broadNoteActions = searchToolCatalog(catalog, { group: 'midi-clips', query: 'note create edit pitch duration velocity', limit: 12 });
  assert.ok(broadNoteActions.matches.some(match => match.name === 'bitwig_set_notes'));
  assert.equal(broadNoteActions.nextOffset, 12);
  const instruments = searchToolCatalog(catalog, { group: 'tracks-instruments', query: 'polysynth', limit: 8 });
  assert.equal(instruments.matches.length, 8);
  assert.ok(instruments.matches.every(match => match.group === 'tracks-instruments'));
  assert.equal(searchToolCatalog(catalog, { group: 'arrangement', offset: 0, limit: 2 }).nextOffset, 2);
  assert.throws(() => searchToolCatalog(catalog), /CATALOG_QUERY_OR_GROUP_REQUIRED/);
});

test('normal MCP discovery remains a stable four-tool catalog; search and describe are local only', async () => {
  const audit = routerCallbacks();
  let backendCreated = 0;
  const options = audit.options(catalog);
  const backendFactory = options.backendFactory;
  const router = createOpenCodeSlimToolRouter({ ...options, backendFactory: () => { backendCreated++; return backendFactory(); } });
  const link = await connectRouter(router);
  try {
    const first = await link.client.listTools();
    assert.equal(first.tools.length, 4);
    assert.deepEqual(first.tools.map(tool => tool.name), OPENCODE_ROUTER_TOOLS.map(tool => tool.name));
    const validate = new AjvJsonSchemaValidator();
    for (const tool of first.tools) assert.equal(typeof validate.getValidator(tool.inputSchema), 'function');
    const routedArgumentsSchema = first.tools.find(tool => tool.name === 'bitwig_catalog_call').inputSchema.properties.arguments;
    assert.equal(routedArgumentsSchema.additionalProperties, true);
    assert.equal(routedArgumentsSchema.properties, undefined);
    const groups = (await link.client.callTool({ name: 'bitwig_catalog_groups', arguments: {} })).structuredContent;
    assert.equal(groups.catalogToolCount, 191);
    assert.equal(groups.authorizationGranted, false);
    const search = (await link.client.callTool({ name: 'bitwig_catalog_search', arguments: { group: 'midi-clips', query: 'set notes', limit: 8 } })).structuredContent;
    assert.ok(search.matches.some(match => match.name === 'bitwig_set_notes'));
    const pagedSearch = (await link.client.callTool({ name: 'bitwig_catalog_search', arguments: { group: 'midi-clips', query: 'note create edit pitch duration velocity', limit: 12 } })).structuredContent;
    assert.ok(pagedSearch.matches.some(match => match.name === 'bitwig_set_notes'));
    const names = ['bitwig_create_note_clip', 'bitwig_get_notes', 'bitwig_set_notes', 'bitwig_edit_notes'];
    const described = (await link.client.callTool({ name: 'bitwig_catalog_describe', arguments: { names } })).structuredContent;
    assert.deepEqual(described.tools.map(item => item.tool), names.map(name => boundedWireClone(catalog.find(tool => tool.name === name))));
    assert.equal(described.authorizationGranted, false);
    assert.equal(backendCreated, 0);
    assert.equal(audit.events.length, 0);
    assert.deepEqual((await link.client.listTools()).tools, first.tools);
    assert.equal(router.status().dynamicToolListUpdatesRequired, false);
    assert.equal(router.status().toolListRequests, 2);
    assert.equal(router.status().catalogCalls, 4);
  } finally {
    await link.close();
  }
});

test('forwards one exact original call only after scope, authorization and durable reservation', async () => {
  const calls = [];
  const audit = routerCallbacks({ calls, allowed: request => request.name === 'bitwig_get_capabilities' });
  const router = createOpenCodeSlimToolRouter(audit.options(catalog));
  const link = await connectRouter(router);
  try {
    const response = await link.client.callTool({ name: 'bitwig_catalog_call', arguments: { name: 'bitwig_get_capabilities', arguments: {} } });
    assert.equal(response.isError, false);
    assert.deepEqual(calls, [{ name: 'bitwig_get_capabilities', arguments: {} }]);
    assert.deepEqual(audit.events.filter(event => event.callback === 'record').map(event => event.type), ['router_reserved', 'router_returned_verified']);
    assert.deepEqual(audit.events.filter(event => event.callback === 'admit' || event.callback === 'verify').map(event => event.callback), ['admit', 'verify']);
    assert.equal(router.status().held, false);
    assert.equal(router.status().calls, 1);
    assert.equal(router.status().forwarded, 1);
    assert.equal(router.status().verified, 1);
  } finally {
    await link.close();
  }
});

test('live manifest expiry after reservation is a certain pre-dispatch rejection', async () => {
  const calls = [];
  let authorizationChecks = 0;
  const audit = routerCallbacks({ calls, allowed: request => request.name === 'bitwig_get_capabilities' });
  const router = createOpenCodeSlimToolRouter(audit.options(catalog, {
    options: { authorizationActive: () => ++authorizationChecks < 4 }
  }));
  const link = await connectRouter(router);
  try {
    const response = await link.client.callTool({
      name: 'bitwig_catalog_call',
      arguments: { name: 'bitwig_get_capabilities', arguments: {} }
    });
    assert.equal(response.isError, true);
    assert.equal(response.structuredContent.state, 'ROUTER_LIVE_SESSION_EXPIRED');
    assert.equal(response.structuredContent.executed, false);
    assert.equal(response.structuredContent.executionUnknown, false);
    assert.equal(response.structuredContent.noAutomaticRetry, true);
    assert.equal(authorizationChecks, 4);
    assert.equal(calls.length, 0, 'the backend original handler was not called');
    assert.equal(router.status().forwarded, 0);
    assert.equal(router.status().preDispatchRejected, 1);
    assert.equal(router.status().held, true);
    assert.equal(router.status().failure, 'ROUTER_LIVE_SESSION_EXPIRED');
    assert.deepEqual(audit.events.filter(event => event.callback === 'record').map(event => event.type), [
      'router_reserved', 'router_pre_dispatch_rejected'
    ]);
  } finally {
    await link.close();
  }
});

test('a manifest expired before a routed call creates no reservation or backend', async () => {
  const calls = [];
  const audit = routerCallbacks({ calls });
  const router = createOpenCodeSlimToolRouter(audit.options(catalog, {
    options: { authorizationActive: () => false }
  }));
  const link = await connectRouter(router);
  try {
    const failure = await link.client.callTool({
      name: 'bitwig_catalog_call',
      arguments: { name: 'bitwig_get_capabilities', arguments: {} }
    }).catch(error => error);
    assert.match(failure.message, /ROUTER_LIVE_SESSION_EXPIRED/);
    assert.equal(calls.length, 0);
    assert.equal(router.status().calls, 0);
    assert.equal(router.status().forwarded, 0);
    assert.equal(router.status().failure, 'ROUTER_LIVE_SESSION_EXPIRED');
    assert.equal(audit.events.some(event => event.type === 'router_reserved'), false);
  } finally {
    await link.close();
  }
});

test('a typed-schema rejection proves no dispatch and permits a corrected call within the call budget', async () => {
  const calls = [];
  const audit = routerCallbacks({ calls, allowed: request => request.name === 'bitwig_search_tools' });
  const router = createOpenCodeSlimToolRouter({ ...audit.options(catalog), maxCalls: 1, maxValidationRejections: 1 });
  const link = await connectRouter(router);
  try {
    const rejected = await link.client.callTool({
      name: 'bitwig_catalog_call',
      arguments: {
        name: 'bitwig_search_tools',
        arguments: { query: 'metronome settings', readOnly: 'true', offset: '0', limit: '8' }
      }
    }).catch(error => ({ error }));
    assert.ok(rejected.error);
    assert.match(rejected.error.message, /ROUTED_TOOL_ARGUMENT_SCHEMA_INVALID_NOT_DISPATCHED/);
    assert.match(rejected.error.message, /readOnly.*boolean/);
    assert.match(rejected.error.message, /offset.*integer/);
    assert.match(rejected.error.message, /limit.*integer/);
    assert.equal(router.status().held, false);
    assert.equal(router.status().validationRejections, 1);
    assert.equal(router.status().calls, 0);
    assert.equal(router.status().forwarded, 0);
    assert.equal(calls.length, 0);

    const corrected = await link.client.callTool({
      name: 'bitwig_catalog_call',
      arguments: {
        name: 'bitwig_search_tools',
        arguments: { query: 'metronome settings', readOnly: true, offset: 0, limit: 8 }
      }
    });
    assert.equal(corrected.isError, false);
    assert.deepEqual(calls, [{ name: 'bitwig_search_tools', arguments: { query: 'metronome settings', readOnly: true, offset: 0, limit: 8 } }]);
    assert.equal(router.status().calls, 1);
    assert.equal(router.status().forwarded, 1);
    assert.equal(router.status().validationRejections, 1);
    assert.equal(router.status().verified, 1);
  } finally {
    await link.close();
  }
});

test('a group selection cannot authorize a write; an unapproved clip request never reaches the backend', async () => {
  const calls = [];
  const audit = routerCallbacks({ calls, allowed: () => false });
  const options = audit.options(catalog);
  let backendCreated = 0;
  const backendFactory = options.backendFactory;
  const router = createOpenCodeSlimToolRouter({ ...options, backendFactory: () => { backendCreated++; return backendFactory(); } });
  const link = await connectRouter(router);
  try {
    await link.client.callTool({ name: 'bitwig_catalog_groups', arguments: {} });
    const response = await link.client.callTool({ name: 'bitwig_catalog_call', arguments: { name: clip.name, arguments: clip.arguments } }).catch(error => ({ error }));
    assert.ok(response.error || response.isError === true);
    assert.equal(backendCreated, 0);
    assert.deepEqual(calls, []);
    assert.equal(router.status().forwarded, 0);
    assert.equal(router.status().held, true);
  } finally {
    await link.close();
  }
});

test('an unknown result holds the session and is never retried', async () => {
  const calls = [];
  const audit = routerCallbacks({ calls, verify: () => false });
  const router = createOpenCodeSlimToolRouter(audit.options(catalog));
  const link = await connectRouter(router);
  try {
    const failure = await link.client.callTool({ name: 'bitwig_catalog_call', arguments: { name: 'bitwig_get_capabilities', arguments: {} } }).catch(error => error);
    assert.match(failure.message, /INDEPENDENT_ROUTED_RESULT_PROOF_REQUIRED/);
    assert.match(failure.message, /NO_AUTOMATIC_RETRY/);
    assert.equal(calls.length, 1);
    assert.equal(router.status().held, true);
    assert.equal(router.status().failure, 'ROUTED_RESULT_UNCONFIRMED');
    assert.equal(router.status().forwarded, 1);
    await link.client.callTool({ name: 'bitwig_catalog_call', arguments: { name: 'bitwig_get_capabilities', arguments: {} } }).catch(() => null);
    assert.equal(calls.length, 1);
  } finally {
    await link.close();
  }
});

test('a verified safe read without a backend requestId uses a unique router receipt', async () => {
  const calls = [];
  const audit = routerCallbacks({ calls });
  const router = createOpenCodeSlimToolRouter(audit.options(catalog, {
    result: { success: true, verified: true, executed: true, tracks: [] }
  }));
  const link = await connectRouter(router);
  try {
    const result = await link.client.callTool({
      name: 'bitwig_catalog_call',
      arguments: { name: 'bitwig_list_tracks', arguments: {} }
    });
    assert.equal(result.isError, false);
    assert.equal(calls.length, 1);
    assert.equal(router.status().held, false);
    assert.equal(router.status().verified, 1);
    assert.deepEqual(audit.events.filter(event => event.callback === 'record').map(event => event.type), ['router_reserved', 'router_returned_verified']);
  } finally {
    await link.close();
  }
});

test('a note target-state proof is returned explicitly while the backend execution receipt remains unknown', async () => {
  const calls = [];
  const audit = routerCallbacks({
    calls,
    allowed: request => request.name === 'bitwig_set_notes',
    verify: () => ({
      proofType: 'NOTE_TARGET_STATE_VERIFIED_AFTER_UNCERTAIN_RECEIPT',
      targetStateVerified: true,
      executionUnknown: true,
      noAutomaticRetry: true,
      verificationCode: 'NOTE_TARGET_STATE_TRANSITION_MATCHED'
    })
  });
  const router = createOpenCodeSlimToolRouter(audit.options(catalog, {
    result: {
      success: false, verified: false, executed: null, executionUnknown: true,
      noAutomaticRetry: true, requestId: 'uncertain-note-write-1'
    }
  }));
  const link = await connectRouter(router);
  try {
    const response = await link.client.callTool({
      name: 'bitwig_catalog_call',
      arguments: {
        name: 'bitwig_set_notes',
        arguments: {
          cursor: 'selection', context: 'fresh-note-context', confirm: true, dryRun: false,
          notes: [{ channel: 0, step: 0, pitch: 60, velocity: 64, duration: 0.5 }]
        }
      }
    });
    assert.equal(response.isError, false);
    assert.deepEqual(response.structuredContent.routerVerification, {
      state: 'TARGET_STATE_VERIFIED',
      targetStateVerified: true,
      evidence: 'INDEPENDENT_BITWIG_NOTE_WINDOW_READBACK_AFTER_DISPATCH',
      executionUnknown: true,
      noAutomaticRetry: true,
      verificationCode: 'NOTE_TARGET_STATE_TRANSITION_MATCHED'
    });
    assert.equal(response.structuredContent.success, false, 'the router must not rewrite the backend success claim');
    assert.equal(response.structuredContent.executionUnknown, true, 'the execution receipt remains explicitly unknown');
    assert.equal(response.content[0].text, JSON.stringify(response.structuredContent));
    assert.equal(calls.length, 1);
    assert.equal(router.status().held, false);
    assert.equal(router.status().verified, 0);
    assert.equal(router.status().targetStateVerified, 1);
    assert.equal(router.status().forwarded, 1);
    assert.deepEqual(audit.events.filter(event => event.callback === 'record').map(event => event.type), [
      'router_reserved', 'router_backend_receipt_received', 'router_target_state_verified'
    ]);
  } finally {
    await link.close();
  }
});

test('a note target-state proof with a confirmed backend execution is an unambiguous one-shot router receipt', async () => {
  const calls = [];
  const audit = routerCallbacks({
    calls,
    allowed: request => request.name === 'bitwig_set_notes',
    verify: () => ({
      proofType: 'NOTE_TARGET_STATE_VERIFIED_AFTER_UNCERTAIN_RECEIPT',
      targetStateVerified: true,
      executionUnknown: false,
      noAutomaticRetry: true,
      verificationCode: 'NOTE_TARGET_STATE_TRANSITION_MATCHED'
    })
  });
  const router = createOpenCodeSlimToolRouter(audit.options(catalog, {
    result: {
      success: false, verified: false, executed: true, executionUnknown: false,
      noAutomaticRetry: true, nativeCallEvidence: { effectsTruncated: true },
      requestId: 'known-note-write-with-truncated-effects'
    }
  }));
  const link = await connectRouter(router);
  try {
    const response = await link.client.callTool({
      name: 'bitwig_catalog_call',
      arguments: {
        name: 'bitwig_set_notes',
        arguments: {
          cursor: 'selection', context: 'fresh-note-context', confirm: true, dryRun: false,
          notes: [{ channel: 0, step: 0, pitch: 60, velocity: 64, duration: 0.5 }]
        }
      }
    });
    assert.equal(response.isError, false);
    assert.equal(response.structuredContent.routerVerification.targetStateVerified, true);
    assert.equal(response.structuredContent.routerVerification.executionUnknown, false);
    assert.equal(response.structuredContent.executed, true);
    assert.equal(response.structuredContent.success, false, 'backend status remains visible and is not rewritten');
    assert.equal(router.status().targetStateVerified, 1);
    assert.equal(router.status().forwarded, 1, 'the router made exactly one native dispatch');
    assert.equal(calls.length, 1);
  } finally {
    await link.close();
  }
});

test('safe assertion diagnostics preserve the specific uppercase gate code', () => {
  const error = new assert.AssertionError({ message: 'FRESH_ROUTED_RESULT_ID_REQUIRED' });
  assert.deepEqual(safeFailureMetadata(error), {
    failureClass: 'ROUTER_ASSERTION',
    failureCode: 'FRESH_ROUTED_RESULT_ID_REQUIRED'
  });
});

test('safe assertion diagnostics preserve the gate code before Node assertion values', () => {
  let error;
  try { assert.equal(false, true, 'ROUTER_SCOPE_NOT_VERIFIED'); } catch (caught) { error = caught; }
  assert.deepEqual(safeFailureMetadata(error), {
    failureClass: 'ROUTER_ASSERTION',
    failureCode: 'ROUTER_SCOPE_NOT_VERIFIED'
  });
});

test('backend MCP errors retain only the safe structured error code in the durable journal', async () => {
  const audit = routerCallbacks();
  const router = createOpenCodeSlimToolRouter(audit.options(catalog, {
    isError: true,
    result: {
      success: false,
      verified: false,
      executed: null,
      executionUnknown: true,
      noAutomaticRetry: true,
      nativeCallEvidence: {
        available: true,
        entered: 1,
        returned: 1,
        effectsTruncated: true,
        untrackedMutationPossible: false,
        effects: [{ apiCall: 'private detail must not persist' }]
      },
      notes: [{ pitch: 60, private: 'note payload must not persist' }],
      error: { code: 'EXECUTION_UNKNOWN', message: 'do not persist this detail' }
    }
  }));
  const link = await connectRouter(router);
  try {
    const failure = await link.client.callTool({
      name: 'bitwig_catalog_call',
      arguments: { name: 'bitwig_list_tracks', arguments: {} }
    }).catch(error => error);
    assert.match(failure.message, /ROUTED_RESULT_UNCONFIRMED:BACKEND_ERROR:EXECUTION_UNKNOWN:NO_AUTOMATIC_RETRY/);
    const recorded = audit.events.find(event => event.callback === 'record' && event.type === 'router_returned_unconfirmed');
    assert.deepEqual({ failureClass: recorded.failureClass, failureCode: recorded.failureCode }, {
      failureClass: 'BACKEND_ERROR',
      failureCode: 'EXECUTION_UNKNOWN'
    });
    const receipt = audit.events.find(event => event.callback === 'record' && event.type === 'router_backend_receipt_received');
    assert.deepEqual(receipt.receipt, {
      isError: true,
      structuredContentPresent: true,
      flags: {
        success: false,
        verified: false,
        executed: null,
        executionUnknown: true,
        noAutomaticRetry: true
      },
      nativeCallEvidence: {
        available: true,
        entered: 1,
        returned: 1,
        effectsTruncated: true,
        untrackedMutationPossible: false
      },
      failureCode: 'EXECUTION_UNKNOWN'
    });
    assert.deepEqual(audit.events.filter(event => event.callback === 'record').map(event => event.type), [
      'router_reserved', 'router_backend_receipt_received', 'router_returned_unconfirmed'
    ]);
    assert.equal(JSON.stringify(receipt).includes('do not persist this detail'), false);
    assert.equal(JSON.stringify(receipt).includes('private detail must not persist'), false);
    assert.equal(JSON.stringify(receipt).includes('note payload must not persist'), false);
    assert.equal(router.status().held, true);
  } finally {
    await link.close();
  }
});

test('a known create-track guard is journaled as a certain pre-dispatch rejection without holding the session', async () => {
  const calls = [];
  const audit = routerCallbacks({ calls });
  const router = createOpenCodeSlimToolRouter(audit.options(catalog, {
    isError: true,
    result: {
      success: false,
      verified: false,
      executed: false,
      executionUnknown: false,
      noAutomaticRetry: true,
      state: 'ARMED_TRACK_PROTECTED',
      error: { code: 'ARMED_TRACK_PROTECTED', message: 'local detail must not be mirrored' }
    }
  }));
  const link = await connectRouter(router);
  try {
    const result = await link.client.callTool({
      name: 'bitwig_catalog_call',
      arguments: {
        name: 'bitwig_create_track',
        arguments: { type: 'instrument', position: -1, name: 'TEST', confirm: true, dryRun: false }
      }
    });
    assert.equal(result.isError, true);
    assert.deepEqual(result.structuredContent, {
      success: false,
      verified: false,
      executed: false,
      executionUnknown: false,
      noAutomaticRetry: true,
      state: 'ARMED_TRACK_PROTECTED',
      error: { code: 'ARMED_TRACK_PROTECTED' }
    });
    assert.equal(JSON.stringify(result).includes('local detail must not be mirrored'), false);
    assert.deepEqual(calls.map(call => call.name), ['bitwig_create_track']);
    assert.deepEqual(audit.events.filter(event => event.callback === 'record').map(event => event.type), [
      'router_reserved', 'router_backend_receipt_received', 'router_pre_dispatch_rejected'
    ]);
    assert.equal(audit.events.some(event => event.callback === 'verify'), false);
    assert.equal(router.status().held, false);
    assert.equal(router.status().preDispatchRejected, 1);
    assert.equal(router.status().verified, 0);
    assert.equal(router.status().automaticRetry, false);
  } finally {
    await link.close();
  }
});

test('an incomplete create-track guard response remains unconfirmed and holds the session', async () => {
  const audit = routerCallbacks();
  const router = createOpenCodeSlimToolRouter(audit.options(catalog, {
    isError: true,
    result: {
      success: false,
      verified: false,
      executed: null,
      executionUnknown: true,
      noAutomaticRetry: true,
      state: 'ARMED_TRACK_PROTECTED',
      error: { code: 'ARMED_TRACK_PROTECTED' }
    }
  }));
  const link = await connectRouter(router);
  try {
    const failure = await link.client.callTool({
      name: 'bitwig_catalog_call',
      arguments: {
        name: 'bitwig_create_track',
        arguments: { type: 'instrument', position: -1, name: 'TEST', confirm: true, dryRun: false }
      }
    }).catch(error => error);
    assert.match(failure.message, /ROUTED_RESULT_UNCONFIRMED:BACKEND_ERROR:ARMED_TRACK_PROTECTED:NO_AUTOMATIC_RETRY/);
    assert.equal(router.status().held, true);
    assert.equal(router.status().preDispatchRejected, 0);
    assert.deepEqual(audit.events.filter(event => event.callback === 'record').map(event => event.type), [
      'router_reserved', 'router_backend_receipt_received', 'router_returned_unconfirmed'
    ]);
  } finally {
    await link.close();
  }
});

test('a backend timeout records an unconfirmed result and never redispatches a late write', async () => {
  const audit = routerCallbacks();
  let backendCalls = 0;
  let resolveLateHandler;
  const lateHandlerFinished = new Promise(resolve => { resolveLateHandler = resolve; });
  const backend = new Server({ name: 'offline-timeout-backend', version: '1' }, { capabilities: { tools: {} } });
  backend.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: structuredClone(catalog) }));
  backend.setRequestHandler(CallToolRequestSchema, async () => {
    backendCalls++;
    await new Promise(resolve => setTimeout(resolve, 100));
    const value = { success: true, verified: true, executed: true, requestId: 'late-result-1' };
    resolveLateHandler();
    return { content: [{ type: 'text', text: JSON.stringify(value) }], structuredContent: value, isError: false };
  });

  const options = audit.options(catalog, { options: { backendFactory: () => backend } });
  const router = createOpenCodeSlimToolRouter({ ...options, timeoutMs: 20 });
  const link = await connectRouter(router);
  const call = { name: 'bitwig_catalog_call', arguments: { name: 'bitwig_get_capabilities', arguments: {} } };
  try {
    const failure = await link.client.callTool(call).catch(error => error);
    assert.match(failure.message, /NO_AUTOMATIC_RETRY/);
    assert.equal(backendCalls, 1);
    assert.equal(router.status().held, true);
    assert.equal(router.status().failure, 'ROUTED_RESULT_UNCONFIRMED');
    assert.equal(router.status().forwarded, 1);
    assert.deepEqual(audit.events.filter(event => event.callback === 'record').map(event => event.type), ['router_reserved', 'router_returned_unconfirmed']);

    await link.client.callTool(call).catch(() => null);
    await lateHandlerFinished;
    assert.equal(backendCalls, 1);
    assert.equal(router.status().forwarded, 1);
    assert.equal(router.status().verified, 0);
  } finally {
    await link.close();
  }
});

test('backend catalog mismatch stops before any routed tool call', async () => {
  const calls = [];
  const audit = routerCallbacks({ calls });
  const options = audit.options(catalog, { mutateCatalog: tools => { tools[0].description += ' changed'; return tools; } });
  const router = createOpenCodeSlimToolRouter(options);
  const link = await connectRouter(router);
  try {
    await link.client.callTool({ name: 'bitwig_catalog_call', arguments: { name: 'bitwig_get_capabilities', arguments: {} } }).catch(() => null);
    assert.deepEqual(calls, []);
    assert.equal(router.status().forwarded, 0);
    assert.equal(router.status().failure, 'ROUTER_BACKEND_CATALOG_MISMATCH');
  } finally {
    await link.close();
  }
});

test('expired scope blocks execution before backend creation', async () => {
  const audit = routerCallbacks();
  const options = audit.options(catalog);
  options.observeScope = async () => ({ scopeVerified: true, executionUnknown: false, observedAt: Date.now() - 6000, scope: structuredClone(fixtureScope) });
  let backendCreated = 0;
  const backendFactory = options.backendFactory;
  const router = createOpenCodeSlimToolRouter({ ...options, backendFactory: () => { backendCreated++; return backendFactory(); } });
  const link = await connectRouter(router);
  try {
    await link.client.callTool({ name: 'bitwig_catalog_call', arguments: { name: 'bitwig_get_capabilities', arguments: {} } }).catch(() => null);
    assert.equal(backendCreated, 0);
    assert.equal(router.status().forwarded, 0);
    assert.equal(router.status().failure, 'ROUTED_CALL_NOT_ADMITTED');
  } finally {
    await link.close();
  }
});

test('catalog-only mode exposes all original contracts and refuses dispatch without a live session', async () => {
  const router = createOpenCodeSlimToolRouter({ catalog, catalogOnly: true });
  const link = await connectRouter(router);
  try {
    const listed = await link.client.listTools();
    assert.deepEqual(listed.tools.map(tool => tool.name), OPENCODE_ROUTER_TOOLS.map(tool => tool.name));

    const groups = (await link.client.callTool({ name: 'bitwig_catalog_groups', arguments: {} })).structuredContent;
    assert.equal(groups.catalogToolCount, 191);
    assert.equal(groups.executionMode, 'CATALOG_ONLY_NO_LIVE_SESSION');
    assert.equal(groups.dispatchAvailable, false);

    const matches = (await link.client.callTool({ name: 'bitwig_catalog_search', arguments: { query: 'polysynth', group: 'tracks-instruments' } })).structuredContent;
    assert.ok(matches.matches.some(match => match.name === 'bitwig_insert_device'));
    const described = (await link.client.callTool({ name: 'bitwig_catalog_describe', arguments: { names: ['bitwig_insert_device'] } })).structuredContent;
    assert.deepEqual(JSON.parse(JSON.stringify(described.tools[0].tool)), JSON.parse(JSON.stringify(catalog.find(tool => tool.name === 'bitwig_insert_device'))));

    let callError;
    try {
      await link.client.callTool({ name: 'bitwig_catalog_call', arguments: { name: 'bitwig_get_capabilities', arguments: {} } });
    } catch (error) {
      callError = error;
    }
    assert.match(String(callError), /ROUTER_LIVE_SESSION_REQUIRED_NO_G0_MANIFEST/);
    assert.equal(router.status().mode, 'CATALOG_ONLY_NO_LIVE_SESSION');
    assert.equal(router.status().dispatchAvailable, false);
    assert.equal(router.status().calls, 0);
    assert.equal(router.status().forwarded, 0);
    assert.equal(router.status().held, false);
  } finally {
    await link.close();
  }
});

test('the normal router binding selects catalog-only mode only when the manifest variable is absent', async () => {
  const binding = await createUnifiedBinding({ env: {} });
  assert.equal(binding.catalogOnly, true);
  assert.equal(binding.catalog.length, ORIGINAL_TOOL_CATALOG_COUNT);
  assert.equal(binding.scope, undefined);

  const router = createOpenCodeSlimToolRouter(binding);
  const link = await connectRouter(router);
  try {
    assert.equal((await link.client.listTools()).tools.length, 4);
  } finally {
    await link.close();
  }
});

test('an explicitly supplied but missing live manifest fails closed instead of downgrading to catalog-only', async () => {
  const { randomUUID } = await import('node:crypto');
  const { resolve } = await import('node:path');
  let processInspectionCount = 0;
  const missingPath = resolve(process.cwd(), `nonexistent-opencode-session-${randomUUID()}.json`);
  await assert.rejects(createUnifiedBinding({
    env: { OPENCODE_SLIM_SESSION_MANIFEST: missingPath },
    inspectHostProcess: async () => { processInspectionCount++; return true; }
  }), /ENOENT/);
  assert.equal(processInspectionCount, 0);
});
