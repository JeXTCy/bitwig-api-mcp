import assert from 'node:assert/strict';
import test from 'node:test';
import { resolve } from 'node:path';
import {
  createOpenCodeSlimCliEnvironment,
  createOpenCodeSlimLiveCliPlan,
  summarizeOpenCodeSlimLiveRun,
  validateOpenCodeFreeToolModel
} from '../src/opencode-slim-live-cli-session.mjs';
import { OPENCODE_ROUTER_TOOLS } from '../src/opencode-slim-tool-router.mjs';

const ROOT = resolve('C:/workspace/bitwig-api-mcp');
const MODEL = 'kilo/cohere/north-mini-code:free';
const MODEL_METADATA = {
  id: 'cohere/north-mini-code:free',
  providerID: 'kilo',
  status: 'active',
  capabilities: { toolcall: true },
  cost: { input: 0, output: 0 },
  limit: { context: 1_000_000, output: 524_288 }
};
const APPROVED_WRITES = [
  'bitwig_create_track',
  'bitwig_insert_device',
  'bitwig_create_note_clip',
  'bitwig_set_notes',
  'bitwig_edit_notes',
  'bitwig_create_cue_marker'
];

function profile() {
  const permission = {
    '*': 'deny',
    ...Object.fromEntries(OPENCODE_ROUTER_TOOLS.map(tool => [`bitwig-slim_${tool.name}`, 'allow']))
  };
  return {
    model: 'ollama-cloud/minimax-m3',
    permission: { '*': 'ask' },
    mcp: {
      unrelated: { type: 'local', command: ['node', 'other.mjs'], enabled: true },
      'bitwig-slim': {
        type: 'local',
        command: [
          resolve('C:/Program Files/nodejs/node.exe'),
          resolve(ROOT, 'scripts/run-opencode-slim-router-stdio.mjs'),
          '--binding',
          resolve(ROOT, 'src/opencode-slim-router-binding.mjs')
        ],
        cwd: ROOT,
        enabled: true,
        timeout: 60_000
      }
    },
    agent: {
      'slim-router': { mode: 'primary', model: MODEL, permission }
    }
  };
}

function manifest() {
  return { approval: { approvedTools: { read: ['bitwig_list_tracks'], write: APPROVED_WRITES } } };
}

function makeTool(name, input, output, status = 'completed') {
  return {
    type: 'tool_use',
    part: {
      type: 'tool',
      tool: `bitwig-slim_${name}`,
      state: { status, input, output: { structuredContent: output } }
    }
  };
}

test('validates the exact OpenCode model metadata and rejects any non-free or non-tool model', () => {
  assert.deepEqual(validateOpenCodeFreeToolModel(MODEL, MODEL_METADATA), {
    providerId: 'kilo', model: 'cohere/north-mini-code:free', context: 1_000_000, output: 524_288
  });
  assert.throws(() => validateOpenCodeFreeToolModel(MODEL, { ...MODEL_METADATA, cost: { input: 0.001, output: 0 } }), /MODEL_INPUT_COST_NONZERO/);
  assert.throws(() => validateOpenCodeFreeToolModel(MODEL, { ...MODEL_METADATA, capabilities: { toolcall: false } }), /MODEL_TOOL_CALL_UNSUPPORTED/);
  assert.throws(() => validateOpenCodeFreeToolModel(MODEL, { ...MODEL_METADATA, status: 'deprecated' }), /MODEL_NOT_ACTIVE/);
});

test('builds a normal OpenCode CLI run with one live router, exact model, and explicit manifest only', () => {
  const manifestPath = resolve(ROOT, 'drafts/opencode-dynamic-tool-router-20261021/sessions/11111111-2222-4333-8444-555555555555.json');
  const plan = createOpenCodeSlimLiveCliPlan({
    profile: profile(),
    manifest: manifest(),
    manifestPath,
    modelId: MODEL,
    modelMetadata: MODEL_METADATA,
    prompt: 'Create and verify a short isolated Bitwig TEST sketch using only the authorized operations.',
    repoRoot: ROOT,
    cliPath: resolve('C:/Program Files/nodejs/opencode.exe'),
    requiredOriginalTools: ['bitwig_create_track', 'bitwig_set_notes']
  });

  assert.deepEqual(plan.routerNames, ['bitwig-slim']);
  assert.deepEqual(plan.agentNames, ['slim-router']);
  assert.equal(plan.config.model, MODEL);
  assert.equal(plan.config.agent['slim-router'].model, MODEL);
  assert.equal(plan.config.mcp['bitwig-slim'].environment.OPENCODE_SLIM_SESSION_MANIFEST, manifestPath);
  assert.deepEqual(plan.config.mcp.unrelated, { enabled: false });
  assert.equal(plan.config.permission['*'], 'deny');
  assert.equal(plan.config.provider.kilo.models['cohere/north-mini-code:free'].options.provider, undefined);
  assert.equal(plan.args.includes('--auto'), false);
  assert.deepEqual(plan.args.slice(0, 7), ['run', '--pure', '--format', 'json', '--agent', 'slim-router', '--model']);
  assert.equal(plan.args.includes('--prompt'), false);
  assert.deepEqual(plan.args.slice(-3), [
    '--title',
    'Bitwig native TEST via OpenCode slim router',
    'Create and verify a short isolated Bitwig TEST sketch using only the authorized operations.'
  ]);
  assert.equal(plan.args.at(-1), 'Create and verify a short isolated Bitwig TEST sketch using only the authorized operations.');
});

test('disables OpenRouter provider fallback and rejects required tools outside the live approval', () => {
  const manifestPath = resolve(ROOT, 'drafts/opencode-dynamic-tool-router-20261021/sessions/11111111-2222-4333-8444-555555555555.json');
  const openrouterModel = 'openrouter/minimax/minimax-m3.1-flash:free';
  const openrouterMetadata = {
    ...MODEL_METADATA,
    id: 'minimax/minimax-m3.1-flash:free',
    providerID: 'openrouter'
  };
  const plan = createOpenCodeSlimLiveCliPlan({
    profile: profile(), manifest: manifest(), manifestPath,
    modelId: openrouterModel, modelMetadata: openrouterMetadata,
    prompt: 'Create a short Bitwig TEST sketch using the authorized tools.',
    repoRoot: ROOT, cliPath: resolve('C:/Program Files/nodejs/opencode.exe')
  });
  assert.equal(plan.config.provider.openrouter.models['minimax/minimax-m3.1-flash:free'].options.provider.allow_fallbacks, false);
  assert.throws(() => createOpenCodeSlimLiveCliPlan({
    profile: profile(), manifest: manifest(), manifestPath,
    modelId: MODEL, modelMetadata: MODEL_METADATA,
    prompt: 'Create a short Bitwig TEST sketch using the authorized tools.',
    repoRoot: ROOT, cliPath: resolve('C:/Program Files/nodejs/opencode.exe'),
    requiredOriginalTools: ['bitwig_save_project']
  }), /REQUIRED_ORIGINAL_TOOL_NOT_AUTHORIZED/);
});

test('isolates the OpenCode process from inherited config and credential environment variables', () => {
  const env = createOpenCodeSlimCliEnvironment({
    PATH: 'path-value',
    APPDATA: 'appdata-value',
    API_KEY: 'must-not-copy',
    OPENCODE_CONFIG: 'must-not-copy',
    OPENCODE_SLIM_SESSION_MANIFEST: 'stale-manifest'
  }, resolve('C:/temp/opencode-run'), '{"model":"kilo/model"}');
  assert.equal(env.PATH, 'path-value');
  assert.equal(env.APPDATA, 'appdata-value');
  assert.equal(env.API_KEY, undefined);
  assert.equal(env.OPENCODE_CONFIG, undefined);
  assert.equal(env.OPENCODE_SLIM_SESSION_MANIFEST, undefined);
  assert.equal(env.OPENCODE_CONFIG_CONTENT, '{"model":"kilo/model"}');
  assert.equal(env.OPENCODE_DISABLE_TELEMETRY, 'true');
});

test('recognizes a model-selected router search, original contract, and call without claiming native success', () => {
  const events = [
    makeTool('bitwig_catalog_groups', {}, { groups: [{ id: 'tracks', toolCount: 8 }] }),
    makeTool('bitwig_catalog_search', { query: 'create instrument track' }, { matches: [{ name: 'bitwig_create_track' }] }),
    makeTool('bitwig_catalog_describe', { names: ['bitwig_create_track'] }, { tools: [{ tool: { name: 'bitwig_create_track', inputSchema: { type: 'object' } } }] }),
    makeTool('bitwig_catalog_call', { name: 'bitwig_create_track', arguments: { name: 'MCP TEST' } }, { result: { id: 'track-1' } })
  ];
  const result = summarizeOpenCodeSlimLiveRun({
    stdout: events.map(event => JSON.stringify(event)).join('\n'),
    stderr: '', exitCode: 0, requiredOriginalTools: ['bitwig_create_track']
  });
  assert.equal(result.classification, 'MODEL_TOOL_CHOICE_PASS');
  assert.equal(result.nativePass, false);
  assert.equal(result.independentBitwigReadback, false);
  assert.deepEqual(result.searchedNames, ['bitwig_create_track']);
  assert.deepEqual(result.describedNames, ['bitwig_create_track']);
  assert.deepEqual(result.toolCalls.map(call => call.name), [
    'bitwig_catalog_groups', 'bitwig_catalog_search', 'bitwig_catalog_describe', 'bitwig_catalog_call'
  ]);
});

test('does not pass when the model skips schema retrieval or a required original call', () => {
  const events = [
    makeTool('bitwig_catalog_groups', {}, { groups: [] }),
    makeTool('bitwig_catalog_search', { query: 'set notes' }, { matches: [{ name: 'bitwig_set_notes' }] }),
    makeTool('bitwig_catalog_call', { name: 'bitwig_set_notes', arguments: {} }, { result: true })
  ];
  const result = summarizeOpenCodeSlimLiveRun({
    stdout: events.map(event => JSON.stringify(event)).join('\n'),
    exitCode: 0,
    requiredOriginalTools: ['bitwig_set_notes']
  });
  assert.equal(result.classification, 'MODEL_TOOL_CHOICE_INCOMPLETE');

  const lateContractEvents = [
    makeTool('bitwig_catalog_groups', {}, { groups: [] }),
    makeTool('bitwig_catalog_search', { query: 'set notes' }, { matches: [{ name: 'bitwig_set_notes' }] }),
    makeTool('bitwig_catalog_call', { name: 'bitwig_set_notes', arguments: {} }, { result: true }),
    makeTool('bitwig_catalog_describe', { names: ['bitwig_set_notes'] }, { tools: [{ tool: { name: 'bitwig_set_notes', inputSchema: { type: 'object' } } }] })
  ];
  const lateContractResult = summarizeOpenCodeSlimLiveRun({
    stdout: lateContractEvents.map(event => JSON.stringify(event)).join('\n'),
    exitCode: 0,
    requiredOriginalTools: ['bitwig_set_notes']
  });
  assert.equal(lateContractResult.classification, 'MODEL_TOOL_CHOICE_INCOMPLETE');
});
