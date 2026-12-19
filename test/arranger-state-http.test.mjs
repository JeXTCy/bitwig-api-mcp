import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter, once } from 'node:events';
import net from 'node:net';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { startServer } from '../src/server.mjs';
import { startIsolatedServer } from './fixtures/isolated-server.mjs';

const projectIdentity = {
  project: 'Synthetic Arranger State Project',
  projectRootId: 'synthetic-arranger-root',
};
const extensionScope = {
  extensionInstanceId: '00000000-0000-4000-8000-000000000091',
  buildId: 'a'.repeat(64),
};

async function freeLoopbackPort() {
  const server = net.createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  return port;
}

function registeredPage(prefix) {
  const target = `${prefix}syntheticValue`;
  const sample = {target, context: `synthetic-context:${prefix}`, value: `sample:${prefix}`};
  return {
    success: true,
    verified: true,
    executed: false,
    executionUnknown: false,
    projectIdentity,
    data: {[target]: sample},
    entries: [{target, verified: true, sample}],
    coverage: {
      prefix,
      offset: 0,
      limit: 256,
      totalRegisteredValues: 1,
      returnedEntries: 1,
      nextOffset: null,
      valuesRead: 1,
      unavailableTargets: 0,
      failedValues: 0,
    },
  };
}

function cursorNotesSample({cells = [{state: 'Empty', requestedCell: {step: 4, pitch: 60}}]} = {}) {
  return {
    success: true,
    verified: false,
    executed: false,
    state: 'SAMPLED_CURSOR_STATE_READ',
    verificationScope: 'sampled_public_arranger_cursor_note_getters_without_clip_identity',
    data: {
      notes: [],
      cells,
      context: 'synthetic-arranger-grid-context',
      cursor: 'arranger',
      bindingRoot: 'arrangerClip',
      samplesConsistent: true,
      clipIdentityVerified: false,
      fullClipVerified: false,
      cursorMayFollowUiSelection: true,
    },
  };
}

class OfflineBridge extends EventEmitter {
  constructor() {
    super();
    this.connected = true;
    this.compatible = true;
    this.state = structuredClone(extensionScope);
    this.calls = 0;
  }
  async call() {
    this.calls++;
    throw new Error('synthetic arranger snapshot must not contact Bitwig');
  }
}

test('bitwig_get_arranger_state reads Arranger and Transport windows without requesting an unbounded cursor page', async () => {
  const bridge = new OfflineBridge();
  const port = await freeLoopbackPort();
  const calls = [];
  let runtime;
  let client;

  try {
    runtime = await startIsolatedServer(startServer, {port, bridge});
    runtime.service.call = async command => {
      const captured = structuredClone(command);
      calls.push(captured);
      if (command.op === 'projectIdentity') {
        return {
          success: true,
          verified: true,
          data: structuredClone(projectIdentity),
        };
      }
      assert.equal(command.op, 'sessionSnapshot');
      return registeredPage(command.path);
    };

    client = new Client({name: 'full192-arranger-state-http', version: '1'});
    await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`)));
    const response = await client.callTool({name: 'bitwig_get_arranger_state', arguments: {}});

    assert.equal(response.isError, false, JSON.stringify({result:response.structuredContent,calls}));
    const result = response.structuredContent;
    assert.equal(result.success, true);
    assert.equal(result.verified, true);
    assert.equal(result.executed, false);
    assert.equal(result.state, 'REGISTERED_STATE_WINDOWS_READ');
    assert.equal(result.coverage.allRequestedPagesRead, true);
    assert.equal(result.coverage.completeProjectState, false);
    assert.equal(result.coverage.completeArrangerTimeline, false);
    assert.deepEqual(Object.keys(result.sections), ['arranger', 'transport']);
    assert.ok(Object.values(result.sections).every(section => section.complete));
    assert.deepEqual(result.arrangerClip, {});
    assert.equal(result.arrangerCursorSample.requested, false);
    assert.deepEqual(calls, [
      {op: 'sessionSnapshot', path: 'arranger.', offset: 0, limit: 256},
      {op: 'sessionSnapshot', path: 'transport.', offset: 0, limit: 256},
      {op: 'projectIdentity'},
    ]);
    assert.equal(bridge.calls, 0);
  } finally {
    try {
      await client?.close().catch(() => {});
    } finally {
      await runtime?.close();
    }
  }
});

test('bitwig_get_arranger_state reads only explicitly requested cells through the limited Arranger cursor reader', async () => {
  const bridge = new OfflineBridge();
  const port = await freeLoopbackPort();
  const calls = [];
  let runtime;
  let client;

  try {
    runtime = await startIsolatedServer(startServer, {port, bridge});
    runtime.service.call = async command => {
      const captured = structuredClone(command);
      calls.push(captured);
      if (command.op === 'projectIdentity') {
        return {
          success: true,
          verified: true,
          executed: false,
          executionUnknown: false,
          data: structuredClone(projectIdentity),
        };
      }
      if (command.op === 'notes') return cursorNotesSample();
      assert.equal(command.op, 'sessionSnapshot');
      return registeredPage(command.path);
    };

    client = new Client({name: 'full192-arranger-state-incomplete-http', version: '1'});
    await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`)));
    const cells = [{step: 4, pitch: 60}];
    const response = await client.callTool({name: 'bitwig_get_arranger_state', arguments: {cells}});

    assert.equal(response.isError, false);
    const result = response.structuredContent;
    assert.equal(result.success, true);
    assert.equal(result.verified, false);
    assert.equal(result.executed, false);
    assert.equal(result.state, 'SAMPLED_ARRANGER_CURSOR_STATE');
    assert.equal(result.coverage.allRequestedPagesRead, true);
    assert.equal(result.coverage.completeArrangerTimeline, false);
    assert.equal(result.sections.arranger.complete, true);
    assert.equal(result.sections.transport.complete, true);
    assert.equal(result.arrangerCursorSample.requested, true);
    assert.equal(result.arrangerCursorSample.success, true);
    assert.equal(result.arrangerCursorSample.verified, false);
    assert.equal(result.arrangerCursorSample.clipIdentityVerified, false);
    assert.equal(result.arrangerClip.cursorMayFollowUiSelection, true);
    assert.deepEqual(result.arrangerClip.cells[0].requestedCell, cells[0]);
    assert.deepEqual(calls, [
      {op: 'sessionSnapshot', path: 'arranger.', offset: 0, limit: 256},
      {op: 'sessionSnapshot', path: 'transport.', offset: 0, limit: 256},
      {op: 'projectIdentity'},
      {op: 'projectIdentity'},
      {op: 'notes', cursor: 'arranger', channel: 0, cells},
      {op: 'projectIdentity'},
    ]);
    assert.equal(bridge.calls, 0);
  } finally {
    try {
      await client?.close().catch(() => {});
    } finally {
      await runtime?.close();
    }
  }
});

test('bitwig_get_arranger_state rejects out-of-range and duplicate cursor cells before service access', async () => {
  const bridge = new OfflineBridge();
  const port = await freeLoopbackPort();
  const calls = [];
  let runtime;
  let client;

  try {
    runtime = await startIsolatedServer(startServer, {port, bridge});
    runtime.service.call = async command => { calls.push(structuredClone(command)); throw new Error('invalid cells must stop before service access'); };
    client = new Client({name: 'full192-arranger-state-invalid-cells-http', version: '1'});
    await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`)));
    const invalidCalls = [
      [{step: 128, pitch: 60}],
      [{step: 4, pitch: 60}, {step: 4, pitch: 60}],
    ];
    for (const cells of invalidCalls) {
      const response = await client.callTool({name: 'bitwig_get_arranger_state', arguments: {cells}});
      assert.equal(response.isError, true);
      assert.equal(response.structuredContent.success, false);
      assert.equal(response.structuredContent.executionUnknown, false);
    }
    assert.deepEqual(calls, []);
    assert.equal(bridge.calls, 0);
  } finally {
    try {
      await client?.close().catch(() => {});
    } finally {
      await runtime?.close();
    }
  }
});

test('bitwig_get_arranger_state preserves a known cursor read failure and does not retry', async () => {
  const bridge = new OfflineBridge();
  const port = await freeLoopbackPort();
  const calls = [];
  let runtime;
  let client;

  try {
    runtime = await startIsolatedServer(startServer, {port, bridge});
    runtime.service.call = async command => {
      calls.push(structuredClone(command));
      if (command.op === 'projectIdentity') return {success: true, verified: true, data: structuredClone(projectIdentity)};
      if (command.op === 'notes') return {success: false, verified: false, executed: false, executionUnknown: false, state: 'READBACK_FAILED', error: {code: 'READBACK_FAILED', message: 'Synthetic bounded getter failure.'}};
      assert.equal(command.op, 'sessionSnapshot');
      return registeredPage(command.path);
    };

    client = new Client({name: 'full192-arranger-state-read-failure-http', version: '1'});
    await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`)));
    const response = await client.callTool({name: 'bitwig_get_arranger_state', arguments: {cells: [{step: 4, pitch: 60}]}});

    assert.equal(response.isError, true);
    assert.equal(response.structuredContent.success, false);
    assert.equal(response.structuredContent.executionUnknown, false);
    assert.equal(response.structuredContent.state, 'ARRANGER_CURSOR_SAMPLE_INCOMPLETE');
    assert.equal(response.structuredContent.arrangerCursorSample.error.code, 'READBACK_FAILED');
    assert.deepEqual(calls.map(call => call.op), ['sessionSnapshot', 'sessionSnapshot', 'projectIdentity', 'projectIdentity', 'notes']);
    assert.equal(bridge.calls, 0);
  } finally {
    try {
      await client?.close().catch(() => {});
    } finally {
      await runtime?.close();
    }
  }
});

test('bitwig_get_arranger_state stops after an unknown bounded cursor sample without retry or final identity read', async () => {
  const bridge = new OfflineBridge();
  const port = await freeLoopbackPort();
  const calls = [];
  let runtime;
  let client;

  try {
    runtime = await startIsolatedServer(startServer, {port, bridge});
    runtime.service.call = async command => {
      calls.push(structuredClone(command));
      if (command.op === 'projectIdentity') return {success: true, verified: true, data: structuredClone(projectIdentity)};
      if (command.op === 'notes') return {success: false, verified: false, executed: null, executionUnknown: true, state: 'EXECUTION_UNKNOWN'};
      assert.equal(command.op, 'sessionSnapshot');
      return registeredPage(command.path);
    };

    client = new Client({name: 'full192-arranger-state-unknown-http', version: '1'});
    await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`)));
    const response = await client.callTool({name: 'bitwig_get_arranger_state', arguments: {cells: [{step: 4, pitch: 60}]}});

    assert.equal(response.isError, true);
    assert.equal(response.structuredContent.success, false);
    assert.equal(response.structuredContent.executionUnknown, true);
    assert.equal(response.structuredContent.noAutomaticRetry, true);
    assert.equal(response.structuredContent.arrangerCursorSample.state, 'EXECUTION_UNKNOWN');
    assert.equal(calls.filter(call => call.op === 'notes').length, 1);
    assert.deepEqual(calls.map(call => call.op), ['sessionSnapshot', 'sessionSnapshot', 'projectIdentity', 'projectIdentity', 'notes']);
    assert.equal(bridge.calls, 0);
  } finally {
    try {
      await client?.close().catch(() => {});
    } finally {
      await runtime?.close();
    }
  }
});

test('bitwig_get_arranger_state discards combined windows if the extension stamp changes during a cursor sample', async () => {
  const bridge = new OfflineBridge();
  const port = await freeLoopbackPort();
  const calls = [];
  let runtime;
  let client;

  try {
    runtime = await startIsolatedServer(startServer, {port, bridge});
    runtime.service.call = async command => {
      calls.push(structuredClone(command));
      if (command.op === 'projectIdentity') return {success: true, verified: true, data: structuredClone(projectIdentity)};
      if (command.op === 'notes') {
        bridge.state.buildId = 'b'.repeat(64);
        return cursorNotesSample();
      }
      assert.equal(command.op, 'sessionSnapshot');
      return registeredPage(command.path);
    };

    client = new Client({name: 'full192-arranger-state-stale-http', version: '1'});
    await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`)));
    const response = await client.callTool({name: 'bitwig_get_arranger_state', arguments: {cells: [{step: 4, pitch: 60}]}});

    assert.equal(response.isError, true);
    const result = response.structuredContent;
    assert.equal(result.success, false);
    assert.equal(result.verified, false);
    assert.equal(result.state, 'STALE_TARGET');
    assert.deepEqual(result.pages, []);
    assert.deepEqual(result.arranger, {});
    assert.deepEqual(result.transport, {});
    assert.deepEqual(result.arrangerClip, {});
    assert.equal(result.coverage.allRequestedPagesRead, false);
    assert.deepEqual(calls.map(call => call.op), ['sessionSnapshot', 'sessionSnapshot', 'projectIdentity', 'projectIdentity', 'notes']);
    assert.equal(bridge.calls, 0);
  } finally {
    try {
      await client?.close().catch(() => {});
    } finally {
      await runtime?.close();
    }
  }
});

test('bitwig_get_arranger_state refuses to sample notes if the project changes before the cursor read', async () => {
  const bridge = new OfflineBridge();
  const port = await freeLoopbackPort();
  const calls = [];
  let identityReads = 0;
  let runtime;
  let client;

  try {
    runtime = await startIsolatedServer(startServer, {port, bridge});
    runtime.service.call = async command => {
      calls.push(structuredClone(command));
      if (command.op === 'projectIdentity') {
        identityReads++;
        const data = identityReads === 2
          ? {project: 'Synthetic Other Project', projectRootId: 'synthetic-other-root'}
          : projectIdentity;
        return {success: true, verified: true, data: structuredClone(data)};
      }
      assert.equal(command.op, 'sessionSnapshot');
      return registeredPage(command.path);
    };

    client = new Client({name: 'full192-arranger-state-project-drift-http', version: '1'});
    await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`)));
    const response = await client.callTool({name: 'bitwig_get_arranger_state', arguments: {cells: [{step: 4, pitch: 60}]}});

    assert.equal(response.isError, true);
    const result = response.structuredContent;
    assert.equal(result.success, false);
    assert.equal(result.verified, false);
    assert.equal(result.state, 'STALE_TARGET');
    assert.equal(result.executionUnknown, false);
    assert.deepEqual(result.pages, []);
    assert.deepEqual(result.arranger, {});
    assert.deepEqual(result.transport, {});
    assert.deepEqual(result.arrangerClip, {});
    assert.equal(calls.some(call => call.op === 'notes'), false);
    assert.deepEqual(calls.map(call => call.op), ['sessionSnapshot', 'sessionSnapshot', 'projectIdentity', 'projectIdentity']);
    assert.equal(bridge.calls, 0);
  } finally {
    try {
      await client?.close().catch(() => {});
    } finally {
      await runtime?.close();
    }
  }
});

test('bitwig_get_arranger_state discards the combined result if the project changes after a successful cursor sample', async () => {
  const bridge = new OfflineBridge();
  const port = await freeLoopbackPort();
  const calls = [];
  let identityReads = 0;
  let runtime;
  let client;

  try {
    runtime = await startIsolatedServer(startServer, {port, bridge});
    runtime.service.call = async command => {
      calls.push(structuredClone(command));
      if (command.op === 'projectIdentity') {
        identityReads++;
        const data = identityReads === 3
          ? {project: 'Synthetic Other Project', projectRootId: 'synthetic-other-root'}
          : projectIdentity;
        return {success: true, verified: true, data: structuredClone(data)};
      }
      if (command.op === 'notes') return cursorNotesSample();
      assert.equal(command.op, 'sessionSnapshot');
      return registeredPage(command.path);
    };

    client = new Client({name: 'full192-arranger-state-project-drift-after-sample-http', version: '1'});
    await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`)));
    const response = await client.callTool({name: 'bitwig_get_arranger_state', arguments: {cells: [{step: 4, pitch: 60}]}});

    assert.equal(response.isError, true);
    const result = response.structuredContent;
    assert.equal(result.success, false);
    assert.equal(result.verified, false);
    assert.equal(result.state, 'STALE_TARGET');
    assert.equal(result.executionUnknown, false);
    assert.deepEqual(result.pages, []);
    assert.deepEqual(result.arranger, {});
    assert.deepEqual(result.transport, {});
    assert.deepEqual(result.arrangerClip, {});
    assert.equal(result.projectIdentity, null);
    assert.deepEqual(calls.map(call => call.op), ['sessionSnapshot', 'sessionSnapshot', 'projectIdentity', 'projectIdentity', 'notes', 'projectIdentity']);
    assert.equal(bridge.calls, 0);
  } finally {
    try {
      await client?.close().catch(() => {});
    } finally {
      await runtime?.close();
    }
  }
});

test('bitwig_get_arranger_state rejects missing or mismatched cursor cells from a success receipt', async () => {
  const bridge = new OfflineBridge();
  const port = await freeLoopbackPort();
  const calls = [];
  const returnedSamples = [
    cursorNotesSample({cells: []}),
    cursorNotesSample({cells: [{state: 'Empty', requestedCell: {step: 5, pitch: 60}}]}),
  ];
  let runtime;
  let client;

  try {
    runtime = await startIsolatedServer(startServer, {port, bridge});
    runtime.service.call = async command => {
      calls.push(structuredClone(command));
      if (command.op === 'projectIdentity') return {success: true, verified: true, data: structuredClone(projectIdentity)};
      if (command.op === 'notes') return returnedSamples.shift();
      assert.equal(command.op, 'sessionSnapshot');
      return registeredPage(command.path);
    };

    client = new Client({name: 'full192-arranger-state-cell-receipt-http', version: '1'});
    await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`)));
    for (let index = 0; index < 2; index++) {
      const response = await client.callTool({name: 'bitwig_get_arranger_state', arguments: {cells: [{step: 4, pitch: 60}]}});
      assert.equal(response.isError, true);
      assert.equal(response.structuredContent.success, false);
      assert.equal(response.structuredContent.verified, false);
      assert.equal(response.structuredContent.state, 'ARRANGER_CURSOR_SAMPLE_INCOMPLETE');
      assert.equal(response.structuredContent.arrangerCursorSample.success, false);
    }
    assert.equal(calls.filter(call => call.op === 'notes').length, 2);
    assert.equal(bridge.calls, 0);
  } finally {
    try {
      await client?.close().catch(() => {});
    } finally {
      await runtime?.close();
    }
  }
});

test('bitwig_get_arranger_state treats a thrown cursor timeout as execution unknown and never retries', async () => {
  const bridge = new OfflineBridge();
  const port = await freeLoopbackPort();
  const calls = [];
  let runtime;
  let client;

  try {
    runtime = await startIsolatedServer(startServer, {port, bridge});
    runtime.service.call = async command => {
      calls.push(structuredClone(command));
      if (command.op === 'projectIdentity') return {success: true, verified: true, data: structuredClone(projectIdentity)};
      if (command.op === 'notes') throw Object.assign(new Error('synthetic cursor timeout'), {code: 'TIMEOUT'});
      assert.equal(command.op, 'sessionSnapshot');
      return registeredPage(command.path);
    };

    client = new Client({name: 'full192-arranger-state-cursor-timeout-http', version: '1'});
    await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`)));
    const response = await client.callTool({name: 'bitwig_get_arranger_state', arguments: {cells: [{step: 4, pitch: 60}]}});

    assert.equal(response.isError, true);
    assert.equal(response.structuredContent.success, false);
    assert.equal(response.structuredContent.executionUnknown, true);
    assert.equal(response.structuredContent.noAutomaticRetry, true);
    assert.equal(response.structuredContent.arrangerCursorSample.state, 'EXECUTION_UNKNOWN');
    assert.deepEqual(calls.map(call => call.op), ['sessionSnapshot', 'sessionSnapshot', 'projectIdentity', 'projectIdentity', 'notes']);
    assert.equal(bridge.calls, 0);
  } finally {
    try {
      await client?.close().catch(() => {});
    } finally {
      await runtime?.close();
    }
  }
});

test('bitwig_get_arranger_state stops after an unknown snapshot receipt without requesting cursor notes', async () => {
  const bridge = new OfflineBridge();
  const port = await freeLoopbackPort();
  const calls = [];
  let runtime;
  let client;

  try {
    runtime = await startIsolatedServer(startServer, {port, bridge});
    runtime.service.call = async command => {
      calls.push(structuredClone(command));
      if (command.op === 'sessionSnapshot') return {success: false, verified: false, executed: null, executionUnknown: true, state: 'EXECUTION_UNKNOWN'};
      throw new Error('unknown snapshot must prevent all further service calls');
    };

    client = new Client({name: 'full192-arranger-state-snapshot-unknown-http', version: '1'});
    await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`)));
    const response = await client.callTool({name: 'bitwig_get_arranger_state', arguments: {cells: [{step: 4, pitch: 60}]}});

    assert.equal(response.isError, true);
    assert.equal(response.structuredContent.success, false);
    assert.equal(response.structuredContent.executionUnknown, true);
    assert.equal(response.structuredContent.noAutomaticRetry, true);
    assert.deepEqual(calls.map(call => call.op), ['sessionSnapshot']);
    assert.equal(bridge.calls, 0);
  } finally {
    try {
      await client?.close().catch(() => {});
    } finally {
      await runtime?.close();
    }
  }
});

test('bitwig_get_arranger_state treats a thrown snapshot timeout as unknown and does not continue', async () => {
  const bridge = new OfflineBridge();
  const port = await freeLoopbackPort();
  const calls = [];
  let runtime;
  let client;

  try {
    runtime = await startIsolatedServer(startServer, {port, bridge});
    runtime.service.call = async command => {
      calls.push(structuredClone(command));
      if (command.op === 'sessionSnapshot') throw Object.assign(new Error('synthetic snapshot timeout'), {code: 'TIMEOUT'});
      throw new Error('snapshot timeout must prevent all further service calls');
    };

    client = new Client({name: 'full192-arranger-state-snapshot-timeout-http', version: '1'});
    await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`)));
    const response = await client.callTool({name: 'bitwig_get_arranger_state', arguments: {cells: [{step: 4, pitch: 60}]}});

    assert.equal(response.isError, true);
    assert.equal(response.structuredContent.success, false);
    assert.equal(response.structuredContent.executionUnknown, true);
    assert.equal(response.structuredContent.noAutomaticRetry, true);
    assert.deepEqual(calls.map(call => call.op), ['sessionSnapshot']);
    assert.equal(bridge.calls, 0);
  } finally {
    try {
      await client?.close().catch(() => {});
    } finally {
      await runtime?.close();
    }
  }
});
