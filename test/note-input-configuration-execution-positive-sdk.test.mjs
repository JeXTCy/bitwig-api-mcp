import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { createService, definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const byName = new Map(definitions.map(definition => [definition.name, definition]));
const context = 'offline-note-input-configuration-context';
const project = 'Offline Note Input Configuration Test';
const extensionInstanceId = '00000000-0000-4000-8000-000000000307';
const buildId = 'e'.repeat(64);
const identityTable = () => Array.from({ length: 128 }, (_, index) => index);

const scenarios = [
  {
    tool: 'bitwig_set_note_input_key_translation',
    input: { port: 1, configurationContext: context, confirm: true, allowUnverifiedProcessing: true, table: identityTable() },
    action: 'keyTranslation',
  },
  {
    tool: 'bitwig_set_note_input_velocity_translation',
    input: { port: 1, configurationContext: context, confirm: true, allowUnverifiedProcessing: true, table: identityTable() },
    action: 'velocityTranslation',
  },
  {
    tool: 'bitwig_configure_note_input_mpe',
    input: { port: 1, configurationContext: context, confirm: true, allowUnverifiedProcessing: true, enabled: true, baseChannel: 15, pitchBendRange: 48 },
    action: 'expressiveMidi',
  },
  {
    tool: 'bitwig_map_note_input_aftertouch',
    input: { port: 1, configurationContext: context, confirm: true, allowUnverifiedProcessing: true, channel: 15, expression: 'TIMBRE_UP', pitchRange: 12 },
    action: 'aftertouchExpression',
  },
];

for (const scenario of scenarios) {
  test(`${scenario.tool} surfaces a known API return as unverified and blocks retry`, async () => {
    const definition = byName.get(scenario.tool);
    assert.ok(definition, `${scenario.tool} is registered`);
    const input = z.object(definition.schema).strict().parse(scenario.input);
    const commands = [];
    const bridge = {
      connected: true,
      compatible: true,
      syntheticOnly: true,
      state: { projectName: project, extensionInstanceId, buildId },
      async call(command) {
        commands.push(structuredClone(command));
        assert.deepEqual(command, { op: 'midi', action: scenario.action, ...input });
        return {
          success: false,
          verified: false,
          executed: true,
          executionUnknown: false,
          guardExecutionUnknown: false,
          state: 'COMMAND_EXECUTED',
          noAutomaticRetry: true,
          configurationValuesReadbackAvailable: false,
          processingEffectVerified: false,
          inputIdleVerified: false,
          verificationScope: 'configuration_api_entry_and_return_only',
          error: {
            code: 'VERIFICATION_UNAVAILABLE',
            message: 'Synthetic API-return receipt; configuration and processing effects are intentionally unverified.',
          },
          nativeBitwigVerified: false,
        };
      },
      async send() {
        throw new Error('Input configuration must not send MIDI data.');
      },
    };
    const service = createService(bridge);
    const session = await connectOfflineMcpClient(service);

    try {
      const first = await session.client.callTool({ name: scenario.tool, arguments: input });
      assert.equal(first.isError, true, 'known setter return without a configuration getter must fail closed');
      assert.equal(first.structuredContent.executed, true);
      assert.equal(first.structuredContent.executionUnknown, false);
      assert.equal(first.structuredContent.verified, false);
      assert.equal(first.structuredContent.configurationValuesReadbackAvailable, false);
      assert.equal(first.structuredContent.processingEffectVerified, false);
      assert.equal(first.structuredContent.noAutomaticRetry, true);
      assert.equal(service.nativeSafety.status.quarantined, true);
      assert.deepEqual(commands, [{ op: 'midi', action: scenario.action, ...input }]);

      const retry = await session.client.callTool({ name: scenario.tool, arguments: input });
      assert.equal(retry.isError, true);
      assert.match(retry.content?.map(block => block.text || '').join('\n') || '', /NATIVE_SCOPE_QUARANTINED/);
      assert.equal(commands.length, 1, 'the API-return case is never retried');
      assert.equal(bridge.syntheticOnly, true);
    } finally {
      await session.close();
    }
  });
}
