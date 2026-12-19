import assert from 'node:assert/strict';
import test from 'node:test';
import { z } from 'zod';
import { createService, definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const project = 'Offline MIDI Send SDK Test';
const extensionInstanceId = '00000000-0000-4000-8000-000000000320';
const buildId = 'a'.repeat(64);
const outputBinding = { destination: 'output', port: 0, context: 'synthetic-bound-midi-output-context' };

test('MCP SDK bitwig_midi forwards one synthetic NoteOn and preserves the unverified Java API receipt', async () => {
  const definition = definitions.find(item => item.name === 'bitwig_midi');
  assert.ok(definition, 'the registered MCP tool is available');

  const args = z.object(definition.schema).strict().parse({
    request: {
      action: 'send',
      destination: outputBinding.destination,
      port: outputBinding.port,
      message: { type: 'noteOn', channel: 2, note: 60, velocity: 96 },
      context: outputBinding.context,
      confirm: true,
      allowUnverifiedDestination: true,
      dryRun: false,
    },
  });
  const expectedCommand = { op: 'midi', ...args.request };
  const effect = {
    target: 'midi.outputs.0',
    apiCall: 'MidiOut.sendMidi(int,int,int)',
    returned: true,
  };
  const javaReceipt = {
    destination: 'output',
    port: 0,
    context: outputBinding.context,
    requested: { type: 'short', status: 146, data1: 60, data2: 96, channel: 2 },
    projectIdentity: { project, projectRootId: 'synthetic-project-root' },
    physicalDestinationVerified: false,
    musicalDeliveryVerified: false,
    noteInputChannelIgnoredByPublicApi: false,
    atomic: false,
    success: false,
    verified: false,
    executed: true,
    executionUnknown: false,
    state: 'COMMAND_EXECUTED',
    noAutomaticRetry: true,
    enteredApiCalls: 1,
    returnedApiCalls: 1,
    apiEffects: [effect],
    verificationScope: 'requested_public_midi_send_entry_and_return_only',
    error: {
      code: 'VERIFICATION_UNAVAILABLE',
      message: 'Öffentlicher MIDI-Aufruf kehrte zurück; tatsächliche Zustellung, Hardwareziel oder musikalische Wirkung sind nicht bestätigt.',
    },
    nativeCallEvidence: {
      available: true,
      coverage: 'instrumented_public_api_calls_only',
      entered: 1,
      returned: 1,
      effectsTruncated: false,
      untrackedMutationPossible: false,
      effects: [effect],
    },
    nativeBitwigVerified: false,
  };

  const commands = [];
  let dispatchCount = 0;
  const bridge = {
    connected: true,
    compatible: true,
    syntheticOnly: true,
    state: { projectName: project, extensionInstanceId, buildId },
    async call(command) {
      commands.push(structuredClone(command));
      assert.deepEqual(command, expectedCommand, 'the handler forwards exactly {op:"midi", ...request}');
      assert.equal(command.action, 'send');
      assert.equal(command.destination, outputBinding.destination);
      assert.equal(command.port, outputBinding.port);
      assert.equal(command.context, outputBinding.context);
      assert.deepEqual(command.message, { type: 'noteOn', channel: 2, note: 60, velocity: 96 });
      assert.equal(command.dryRun, false);

      dispatchCount += 1;
      assert.equal(dispatchCount, 1, 'the synthetic output is dispatched exactly once');
      return structuredClone(javaReceipt);
    },
  };

  const service = createService(bridge);
  const session = await connectOfflineMcpClient(service);
  let response;
  try {
    response = await session.client.callTool({ name: definition.name, arguments: args });
  } finally {
    await session.close();
  }

  assert.equal(response.isError, true, 'a Java API return without destination verification remains an MCP error');
  const receipt = response.structuredContent;
  assert.equal(receipt.success, javaReceipt.success);
  assert.equal(receipt.verified, javaReceipt.verified);
  assert.equal(receipt.executed, javaReceipt.executed);
  assert.equal(receipt.executionUnknown, javaReceipt.executionUnknown);
  assert.equal(receipt.state, javaReceipt.state);
  assert.equal(receipt.noAutomaticRetry, javaReceipt.noAutomaticRetry);
  assert.equal(receipt.enteredApiCalls, javaReceipt.enteredApiCalls);
  assert.equal(receipt.returnedApiCalls, javaReceipt.returnedApiCalls);
  assert.deepEqual(receipt.apiEffects, javaReceipt.apiEffects);
  assert.equal(receipt.verificationScope, javaReceipt.verificationScope);
  assert.equal(receipt.physicalDestinationVerified, javaReceipt.physicalDestinationVerified);
  assert.equal(receipt.musicalDeliveryVerified, javaReceipt.musicalDeliveryVerified);
  assert.equal(receipt.nativeBitwigVerified, javaReceipt.nativeBitwigVerified);
  assert.deepEqual(receipt.nativeCallEvidence, javaReceipt.nativeCallEvidence);
  assert.equal(receipt.error.code, javaReceipt.error.code);
  assert.equal(receipt.error.message, javaReceipt.error.message);

  assert.match(receipt.requestId, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    'the MCP error adapter attaches its request ID separately from the Java receipt');
  assert.equal(receipt.error.target, null, 'error enrichment records no inferred target for the nested request shape');
  assert.equal(receipt.error.candidates, null);
  assert.equal(receipt.error.previous, null);
  assert.equal(receipt.error.actual, null);
  assert.deepEqual(receipt.error.requested, javaReceipt.requested);
  assert.deepEqual(receipt.error.known, {
    target: false,
    candidates: false,
    previous: false,
    actual: false,
    requested: true,
  });
  assert.match(receipt.error.solution, /tatsächlichen Zielwert unabhängig beobachten/);

  assert.deepEqual(commands, [expectedCommand]);
  assert.equal(dispatchCount, 1);
  assert.equal(bridge.syntheticOnly, true);
  assert.equal(service.nativeSafety.status.quarantined, true, 'known execution without target verification fail-closes the synthetic scope');
});
