import assert from 'node:assert/strict';
import test from 'node:test';
import { OPENCODE_ROUTER_TOOLS } from '../src/opencode-slim-tool-router.mjs';
import {
  createOpenCodeSlimRouterConfig,
  createOpenCodeSlimStdioRouterConfig,
  createOpenCodeSlimCatalogProjection,
  createOpenCodeSlimLiveSessionProjection,
  mergeOpenCodeSlimV1StdioConfig,
  SLIM_ROUTER_AGENT_ID,
  SLIM_ROUTER_AGENT_STEPS,
  SLIM_ROUTER_MCP_ID
} from '../src/opencode-slim-client-config.mjs';

const options = { endpoint: 'http://127.0.0.1:34871/mcp', model: 'qwen3-bitwig-test-16k:20261020', contextLimit: 16384, providerId: 'ollama-local' };

test('normal OpenCode config exposes exactly the four static router tools and denies everything else', () => {
  const config = createOpenCodeSlimRouterConfig(options);
  const allowed = Object.entries(config.permission).filter(([, action]) => action === 'allow').map(([name]) => name);
  assert.deepEqual(allowed, OPENCODE_ROUTER_TOOLS.map(tool => `bitwig-slim_${tool.name}`));
  assert.equal(config.tools, undefined);
  assert.equal(config.permission['*'], 'deny');
  assert.deepEqual(Object.keys(config.provider), ['ollama-local']);
  assert.equal(config.model, 'ollama-local/qwen3-bitwig-test-16k:20261020');
  assert.equal(config.agent[SLIM_ROUTER_AGENT_ID].steps, 48);
  assert.equal(config.agent[SLIM_ROUTER_AGENT_ID].steps, SLIM_ROUTER_AGENT_STEPS);
  assert.equal(config.provider['ollama-local'].options.baseURL, 'http://127.0.0.1:11434/v1');
  assert.equal(config.mcp['bitwig-slim'].url, options.endpoint);
  assert.match(config.agent['slim-router'].prompt, /Break multi-step requests into separate action-and-object intents/i);
  assert.match(config.agent['slim-router'].prompt, /continue from nextOffset/i);
  assert.equal(config.autoupdate, false);
  assert.equal(config.share, 'disabled');
});

test('a built-in OpenCode cloud provider can use its exact model ID without a custom endpoint', () => {
  const config = createOpenCodeSlimRouterConfig({
    ...options,
    providerId: 'openrouter',
    model: 'minimax/minimax-m3.1-flash:free',
    modelOptions: { provider: { allow_fallbacks: false } }
  });
  assert.deepEqual(Object.keys(config.provider), ['openrouter']);
  assert.equal(config.model, 'openrouter/minimax/minimax-m3.1-flash:free');
  assert.equal(config.provider.openrouter.options, undefined);
  assert.deepEqual(config.provider.openrouter.models['minimax/minimax-m3.1-flash:free'].options.provider, { allow_fallbacks: false });
  assert.equal(config.provider.openrouter.models['minimax/minimax-m3.1-flash:free'].tool_call, undefined);
  assert.equal(config.provider.openrouter.models['minimax/minimax-m3.1-flash:free'].limit, undefined);
  assert.equal(config.agent['slim-router'].reasoningEffort, undefined);
});

test('Kilo cloud models inherit provider reasoning defaults instead of forcing reasoning off', () => {
  const model = 'minimax/minimax-m3.1-flash:free';
  const config = createOpenCodeSlimRouterConfig({
    ...options,
    providerId: 'kilo',
    model
  });
  assert.equal(config.model, `kilo/${model}`);
  assert.deepEqual(config.provider.kilo.models[model].options, {});
  assert.equal(config.agent['slim-router'].reasoningEffort, undefined);
});

test('a local OpenAI-compatible provider can be selected explicitly by ID and loopback endpoint', () => {
  const config = createOpenCodeSlimRouterConfig({
    ...options,
    providerId: 'llama.cpp',
    providerName: 'llama.cpp (local)',
    providerBaseURL: 'http://127.0.0.1:8080/v1',
    model: 'qwen/qwen3-4b',
    modelOptions: { reasoningEffort: 'low' }
  });
  const provider = config.provider['llama.cpp'];
  assert.equal(config.model, 'llama.cpp/qwen/qwen3-4b');
  assert.equal(provider.npm, '@ai-sdk/openai-compatible');
  assert.equal(provider.name, 'llama.cpp (local)');
  assert.equal(provider.options.baseURL, 'http://127.0.0.1:8080/v1');
  assert.equal(provider.models['qwen/qwen3-4b'].tool_call, true);
  assert.equal(provider.models['qwen/qwen3-4b'].options.reasoningEffort, 'low');
  assert.deepEqual(provider.models['qwen/qwen3-4b'].limit, { context: 16384, output: 512 });
});

test('the native OpenCode free-model provider keeps its exact model ID and uses saved auth', () => {
  const config = createOpenCodeSlimRouterConfig({
    ...options,
    providerId: 'opencode',
    model: 'minimax-m3.1-flash-free'
  });
  assert.deepEqual(Object.keys(config.provider), ['opencode']);
  assert.equal(config.model, 'opencode/minimax-m3.1-flash-free');
  assert.equal(config.provider.opencode.options, undefined);
  assert.deepEqual(config.provider.opencode.models['minimax-m3.1-flash-free'].options, {});
});

test('OpenCode Go free models preserve the Go provider ID in generated configs', () => {
  const model = 'minimax-m3.1-flash-free';
  const config = createOpenCodeSlimRouterConfig({
    ...options,
    providerId: 'opencode-go',
    model,
    contextLimit: 1_000_000,
    outputLimit: 512_000
  });
  assert.deepEqual(Object.keys(config.provider), ['opencode-go']);
  assert.deepEqual(config.enabled_providers, ['opencode-go']);
  assert.equal(config.model, `opencode-go/${model}`);
  assert.deepEqual(config.provider['opencode-go'].models[model].options, {});
});

test('OpenCode v2 emits its current MCP, agent, provider, and permissions config shape', () => {
  const config = createOpenCodeSlimRouterConfig({
    ...options,
    configVersion: 'v2',
    providerId: 'opencode',
    model: 'minimax-m3.1-flash-free'
  });
  assert.equal(config.$schema, 'https://opencode.ai/config.json');
  assert.equal(config.model, 'opencode/minimax-m3.1-flash-free');
  assert.equal(config.default_agent, 'slim-router');
  assert.equal(config.update, 'disable');
  assert.equal(config.snapshots, false);
  assert.equal(config.providers, undefined);
  assert.equal(config.provider, undefined);
  assert.equal(config.enabled_providers, undefined);
  assert.equal(config.small_model, undefined);
  assert.equal(config.permission, undefined);
  assert.equal(config.agent, undefined);
  assert.equal(config.agents.title.model, config.model);
  assert.equal(config.agents['slim-router'].mode, 'primary');
  assert.equal(config.agents[SLIM_ROUTER_AGENT_ID].steps, SLIM_ROUTER_AGENT_STEPS);
  assert.match(config.agents['slim-router'].system, /ROUTED_TOOL_ARGUMENT_SCHEMA_INVALID_NOT_DISPATCHED/);
  assert.match(config.agents['slim-router'].system, /bitwig-slim_bitwig_catalog_call/);
  assert.match(config.agents['slim-router'].system, /never retry an unknown result/i);
  assert.match(config.agents['slim-router'].system, /preserve the original JSON types exactly/i);
  assert.match(config.agents['slim-router'].system, /bitwig_catalog_call is the only router tool that dispatches/i);
  assert.match(config.agents['slim-router'].system, /Do not use catalog_search as a substitute/i);
  assert.match(config.agents['slim-router'].system, /bitwig_catalog_groups accepts exactly \{\}; do not add a category field/i);
  assert.match(config.agents['slim-router'].system, /bitwig_catalog_describe requires a names array/i);
  assert.match(config.agents['slim-router'].system, /its property is names, not tool/i);
  assert.match(config.agents['slim-router'].system, /Never shorten an original name to a method suffix/i);
  assert.match(config.agents['slim-router'].system, /Do not call any tool outside these four router tools/i);
  assert.match(config.agents['slim-router'].system, /Break multi-step requests into separate action-and-object intents/i);
  assert.match(config.agents['slim-router'].system, /continue from nextOffset/i);
  assert.equal(config.mcp[SLIM_ROUTER_MCP_ID], undefined);
  assert.deepEqual(config.mcp.servers[SLIM_ROUTER_MCP_ID], {
    type: 'remote',
    url: options.endpoint,
    oauth: false,
    codemode: false,
    timeout: 60000
  });
  assert.deepEqual(config.permissions[0], { action: '*', resource: '*', effect: 'deny' });
  const allowed = config.permissions.filter(rule => rule.effect === 'allow').map(rule => rule.action);
  assert.deepEqual(allowed, OPENCODE_ROUTER_TOOLS.map(tool => `bitwig-slim_${tool.name}`));
  assert.ok(allowed.every(action => config.permissions.some(rule => rule.action === action && rule.resource === '*' && rule.effect === 'allow')));
});

test('OpenCode v2 local providers use the v2 OpenAI-compatible package and model fields', () => {
  const config = createOpenCodeSlimRouterConfig({
    ...options,
    configVersion: 'v2',
    providerId: 'llama.cpp',
    providerName: 'llama.cpp (local)',
    providerBaseURL: 'http://127.0.0.1:8080/v1',
    model: 'qwen/qwen3-4b',
    outputLimit: 2048,
    modelOptions: { reasoningEffort: 'medium' }
  });
  const provider = config.providers['llama.cpp'];
  assert.equal(config.model, 'llama.cpp/qwen/qwen3-4b');
  assert.equal(provider.package, '@opencode/ai/providers/openai-compatible');
  assert.equal(provider.settings.baseURL, 'http://127.0.0.1:8080/v1');
  assert.equal(provider.models['qwen/qwen3-4b'].modelID, 'qwen/qwen3-4b');
  assert.deepEqual(provider.models['qwen/qwen3-4b'].capabilities, { tools: true, input: ['text'], output: ['text'] });
  assert.equal(provider.models['qwen/qwen3-4b'].settings.reasoningEffort, 'medium');
  assert.deepEqual(provider.models['qwen/qwen3-4b'].limit, { context: 16384, output: 2048 });
});

test('OpenCode v2 rejects unknown config formats rather than emitting a mixed schema', () => {
  assert.throws(() => createOpenCodeSlimRouterConfig({ ...options, configVersion: 'v3' }), /OPENCODE_CONFIG_VERSION_UNSUPPORTED/);
});

test('OpenCode built-in free models can use the catalogued one-million context and 512k output limits', () => {
  const config = createOpenCodeSlimRouterConfig({
    ...options,
    providerId: 'opencode',
    model: 'minimax-m3.1-flash-free',
    contextLimit: 1_000_000,
    outputLimit: 512_000
  });
  assert.equal(config.model, 'opencode/minimax-m3.1-flash-free');
  assert.deepEqual(config.provider.opencode.models['minimax-m3.1-flash-free'].options, {});
  assert.equal(config.provider.opencode.models['minimax-m3.1-flash-free'].limit, undefined);
});

test('local OpenAI-compatible providers can configure the catalogued 200k context and 32k Flash output limits', () => {
  const config = createOpenCodeSlimRouterConfig({
    ...options,
    providerId: 'llama.cpp',
    providerBaseURL: 'http://127.0.0.1:8080/v1',
    model: 'mimo-v2.6-flash-free',
    contextLimit: 200_000,
    outputLimit: 32_000
  });
  assert.deepEqual(config.provider['llama.cpp'].models['mimo-v2.6-flash-free'].limit, { context: 200_000, output: 32_000 });
});

test('the endpoint must be an explicit loopback MCP URL without credentials or suffixes', () => {
  for (const endpoint of [
    'https://127.0.0.1:34871/mcp',
    'http://localhost:34871/mcp',
    'http://192.168.1.9:34871/mcp',
    'http://user:pass@127.0.0.1:34871/mcp',
    'http://127.0.0.1:34871/mcp?token=x',
    'http://127.0.0.1:34871/other'
  ]) assert.throws(() => createOpenCodeSlimRouterConfig({ ...options, endpoint }));
});

test('the model provider must also remain on a loopback OpenAI-compatible endpoint', () => {
  for (const providerBaseURL of [
    'https://127.0.0.1:34872/v1',
    'http://localhost:34872/v1',
    'http://192.168.1.9:34872/v1',
    'http://user:pass@127.0.0.1:34872/v1',
    'http://127.0.0.1:34872/v1?token=x',
    'http://127.0.0.1:34872/other'
  ]) assert.throws(() => createOpenCodeSlimRouterConfig({ ...options, providerId: 'lmstudio', providerBaseURL }));
});

test('a router configuration requires an explicit provider instead of selecting Ollama by default', () => {
  const { providerId: _providerId, ...withoutProvider } = options;
  assert.throws(() => createOpenCodeSlimRouterConfig(withoutProvider), /MODEL_PROVIDER_ID_INVALID/);
});

test('model names and context/output limits are bounded', () => {
  for (const model of ['', '../outside', 'provider/../outside', 'bad model']) assert.throws(() => createOpenCodeSlimRouterConfig({ ...options, model }));
  for (const contextLimit of [8191, 1_048_577, 16384.5]) assert.throws(() => createOpenCodeSlimRouterConfig({ ...options, contextLimit }));
  for (const outputLimit of [127, 512_001, 1.5, 16384]) assert.throws(() => createOpenCodeSlimRouterConfig({ ...options, outputLimit }));
});

test('V1 merge adds the local router and agent while preserving user defaults and unrelated MCP entries', () => {
  const existing = {
    model: 'openrouter/existing-model',
    small_model: 'openrouter/small-model',
    permission: { '*': 'ask', 'bitwig-mcp_*': 'deny' },
    enabled_providers: ['openrouter', 'opencode'],
    mcp: {
      'bitwig-mcp': { type: 'remote', url: 'http://127.0.0.1:8875/mcp', enabled: true },
      'unrelated-test-server': { type: 'local', command: ['node', 'other.mjs'], enabled: false }
    },
    agent: { review: { mode: 'subagent', description: 'existing agent' } },
    provider: {
      openrouter: {
        options: { baseURL: 'https://openrouter.ai/api/v1' },
        models: { 'existing-model': { options: { temperature: 0.1 } } }
      }
    },
    share: 'disabled'
  };
  const before = structuredClone(existing);
  const generated = createOpenCodeSlimStdioRouterConfig({
    command: [process.execPath, 'scripts/run-opencode-slim-router-stdio.mjs', '--binding', 'checks/opencode-slim-stdio-fixture.mjs'],
    cwd: 'C:/workspace/bitwig-api-mcp',
    providerId: 'openrouter',
    model: 'minimax/minimax-m3.1-flash:free',
    contextLimit: 16384,
    modelOptions: { provider: { allow_fallbacks: false } }
  });

  const merged = mergeOpenCodeSlimV1StdioConfig(existing, generated);

  assert.deepEqual(existing, before, 'merge must not mutate the existing config');
  assert.equal(merged.model, existing.model);
  assert.equal(merged.small_model, existing.small_model);
  assert.deepEqual(merged.permission, existing.permission);
  assert.equal(merged.share, existing.share);
  assert.deepEqual(merged.mcp['bitwig-mcp'], existing.mcp['bitwig-mcp']);
  assert.deepEqual(merged.mcp['unrelated-test-server'], existing.mcp['unrelated-test-server']);
  assert.deepEqual(merged.mcp[SLIM_ROUTER_MCP_ID], generated.mcp[SLIM_ROUTER_MCP_ID]);
  assert.deepEqual(merged.agent.review, existing.agent.review);
  assert.deepEqual(merged.agent['slim-router'], generated.agent['slim-router']);
  assert.deepEqual(merged.provider.openrouter.options, existing.provider.openrouter.options);
  assert.deepEqual(merged.provider.openrouter.models['existing-model'], existing.provider.openrouter.models['existing-model']);
  assert.deepEqual(merged.provider.openrouter.models['minimax/minimax-m3.1-flash:free'], generated.provider.openrouter.models['minimax/minimax-m3.1-flash:free']);
  assert.deepEqual(merged.enabled_providers, ['openrouter', 'opencode']);
  assert.equal(merged.default_agent, undefined);
});

test('V1 merge refuses conflicting router, agent, model and V2 config entries', () => {
  const generated = createOpenCodeSlimStdioRouterConfig({
    command: [process.execPath, 'scripts/run-opencode-slim-router-stdio.mjs', '--binding', 'checks/opencode-slim-stdio-fixture.mjs'],
    cwd: 'C:/workspace/bitwig-api-mcp',
    providerId: 'openrouter',
    model: 'minimax/minimax-m3.1-flash:free',
    contextLimit: 16384
  });

  assert.throws(() => mergeOpenCodeSlimV1StdioConfig({
    mcp: { [SLIM_ROUTER_MCP_ID]: { type: 'local', command: ['node', 'old-router.mjs'] } }
  }, generated), /OPENCODE_MCP_ENTRY_CONFLICT/);
  assert.throws(() => mergeOpenCodeSlimV1StdioConfig({
    agent: { 'slim-router': { mode: 'primary', description: 'different existing agent' } }
  }, generated), /OPENCODE_AGENT_CONFIG_CONFLICT/);
  assert.throws(() => mergeOpenCodeSlimV1StdioConfig({
    provider: { openrouter: { models: { 'minimax/minimax-m3.1-flash:free': { options: { temperature: 0 } } } } }
  }, generated), /OPENCODE_MODEL_CONFIG_CONFLICT/);
  assert.throws(() => mergeOpenCodeSlimV1StdioConfig({ agents: {}, providers: {}, mcp: {} }, generated), /OPENCODE_V2_MERGE_UNSUPPORTED/);
});

test('live session projection injects one manifest into the installed router and excludes unrelated MCP servers', () => {
  const routerPermission = {
    '*': 'deny',
    ...Object.fromEntries(OPENCODE_ROUTER_TOOLS.map(tool => [`${SLIM_ROUTER_MCP_ID}_${tool.name}`, 'allow']))
  };
  const installedRouter = {
    type: 'local',
    command: [
      'C:/Program Files/nodejs/node.exe',
      'C:/workspace/bitwig-api-mcp/scripts/run-opencode-slim-router-stdio.mjs',
      '--binding',
      'C:/workspace/bitwig-api-mcp/src/opencode-slim-router-binding.mjs'
    ],
    cwd: 'C:/workspace/bitwig-api-mcp',
    enabled: true,
    timeout: 60000
  };
  const installedAgent = { mode: 'primary', prompt: 'Installed router prompt', permission: routerPermission };
  const existing = {
    model: 'kilo/cohere/north-mini-code:free',
    permission: { '*': 'ask' },
    mcp: {
      'unrelated-test-server': { type: 'local', command: ['node', 'other.mjs'], enabled: true },
      [SLIM_ROUTER_MCP_ID]: installedRouter
    },
    agent: { review: { mode: 'subagent' }, [SLIM_ROUTER_AGENT_ID]: installedAgent },
    provider: { kilo: { models: { 'cohere/north-mini-code:free': { options: {} } } } }
  };
  const before = structuredClone(existing);
  const manifest = 'C:/workspace/bitwig-api-mcp/logs/native-sessions/fresh/g0/manifest.json';

  const catalogProjection = createOpenCodeSlimCatalogProjection(existing);
  const projection = createOpenCodeSlimLiveSessionProjection(existing, manifest);

  assert.deepEqual(existing, before, 'projection must not mutate the installed profile');
  assert.deepEqual(Object.keys(catalogProjection.mcp), [SLIM_ROUTER_MCP_ID]);
  assert.equal(catalogProjection.mcp[SLIM_ROUTER_MCP_ID].environment, undefined, 'catalog projection must not carry a live manifest');
  assert.deepEqual(catalogProjection.agent, { [SLIM_ROUTER_AGENT_ID]: installedAgent });
  assert.deepEqual(Object.keys(projection.mcp), [SLIM_ROUTER_MCP_ID]);
  assert.deepEqual(projection.mcp[SLIM_ROUTER_MCP_ID], {
    ...installedRouter,
    environment: { OPENCODE_SLIM_SESSION_MANIFEST: manifest }
  });
  assert.deepEqual(projection.agent, { [SLIM_ROUTER_AGENT_ID]: installedAgent });
  assert.deepEqual(projection.permission, existing.permission);
  assert.equal(projection.model, undefined, 'model selection remains explicit per OpenCode run');
  assert.equal(projection.provider, undefined, 'provider credentials/config are not copied by this helper');
  assert.equal(projection.share, 'disabled');
});

test('live session projection fails closed on invalid, stale or permissive bindings', () => {
  const permission = {
    '*': 'deny',
    ...Object.fromEntries(OPENCODE_ROUTER_TOOLS.map(tool => [`${SLIM_ROUTER_MCP_ID}_${tool.name}`, 'allow']))
  };
  const profile = {
    mcp: { [SLIM_ROUTER_MCP_ID]: { type: 'local', enabled: true, command: ['node', 'router.mjs'] } },
    agent: { [SLIM_ROUTER_AGENT_ID]: { permission } }
  };
  const manifest = 'C:/scope/g0/manifest.json';

  assert.throws(() => createOpenCodeSlimLiveSessionProjection(profile, 'relative/manifest.json'), /LIVE_SESSION_MANIFEST_PATH_MUST_BE_ABSOLUTE/);
  assert.throws(() => createOpenCodeSlimLiveSessionProjection({ ...profile, providers: {} }, manifest), /OPENCODE_V2_SESSION_PROJECTION_UNSUPPORTED/);
  assert.throws(() => createOpenCodeSlimLiveSessionProjection({
    ...profile,
    mcp: { [SLIM_ROUTER_MCP_ID]: { ...profile.mcp[SLIM_ROUTER_MCP_ID], environment: { OPENCODE_SLIM_SESSION_MANIFEST: 'stale.json' } } }
  }, manifest), /OPENCODE_SLIM_PROFILE_ALREADY_HAS_SESSION_MANIFEST/);
  assert.throws(() => createOpenCodeSlimLiveSessionProjection({
    ...profile,
    mcp: { [SLIM_ROUTER_MCP_ID]: { ...profile.mcp[SLIM_ROUTER_MCP_ID], environment: { OTHER: 'value' } } }
  }, manifest), /OPENCODE_SLIM_PROFILE_HAS_UNEXPECTED_ENVIRONMENT/);
  assert.throws(() => createOpenCodeSlimLiveSessionProjection({
    ...profile,
    agent: { [SLIM_ROUTER_AGENT_ID]: { permission: { ...permission, '*': 'allow' } } }
  }, manifest), /OPENCODE_SLIM_AGENT_MUST_DENY_UNLISTED_TOOLS/);
  assert.throws(() => createOpenCodeSlimLiveSessionProjection({
    ...profile,
    agent: { [SLIM_ROUTER_AGENT_ID]: { permission: { ...permission, arbitrary_tool: 'allow' } } }
  }, manifest), /OPENCODE_SLIM_AGENT_PERMISSION_MISMATCH/);
});
