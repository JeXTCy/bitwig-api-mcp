import assert from 'node:assert/strict';
import test from 'node:test';
import { selectFreeToolCallingModel } from '../src/opencode-free-model-selection.mjs';

function candidate(providerId, id, overrides = {}) {
  return {
    id,
    name: id,
    toolCall: true,
    cost: { input: 0, output: 0 },
    context: 64_000,
    output: 8_000,
    ...overrides,
  };
}

function catalog(...providers) {
  return { providers: providers.map(([providerId, ...models]) => ({ providerId, freeToolCallingModels: models })) };
}

test('selects only the exact provider and model listed in the current free catalog', () => {
  const model = candidate('openrouter', 'cohere/north-mini-code:free');
  assert.equal(selectFreeToolCallingModel(catalog(['openrouter', model]), {
    providerId: 'openrouter',
    modelId: 'cohere/north-mini-code:free',
  }).providerId, 'openrouter');
});

test('does not substitute a different provider when the requested route is missing', () => {
  const model = candidate('kilo', 'cohere/north-mini-code:free');
  assert.throws(() => selectFreeToolCallingModel(catalog(['kilo', model]), {
    providerId: 'openrouter',
    modelId: 'cohere/north-mini-code:free',
  }), /REQUESTED_MODEL_NOT_IN_CURRENT_FREE_TOOLCALLING_CATALOG/);
});

test('requires provider and model to be selected together', () => {
  const model = candidate('openrouter', 'cohere/north-mini-code:free');
  assert.throws(() => selectFreeToolCallingModel(catalog(['openrouter', model]), {
    providerId: 'openrouter',
  }), /EXACT_PROVIDER_AND_MODEL_ID_REQUIRED_TO_SELECT_MODEL/);
});

test('rejects nonzero input pricing', () => {
  const model = candidate('openrouter', 'cohere/north-mini-code:free', { cost: { input: 0.01, output: 0 } });
  assert.throws(() => selectFreeToolCallingModel(catalog(['openrouter', model]), {
    providerId: 'openrouter',
    modelId: model.id,
  }), /MODEL_INPUT_COST_NOT_ZERO/);
});

test('rejects nonzero output pricing', () => {
  const model = candidate('openrouter', 'cohere/north-mini-code:free', { cost: { input: 0, output: 0.01 } });
  assert.throws(() => selectFreeToolCallingModel(catalog(['openrouter', model]), {
    providerId: 'openrouter',
    modelId: model.id,
  }), /MODEL_OUTPUT_COST_NOT_ZERO/);
});

test('rejects models without catalogued tool calling', () => {
  const model = candidate('openrouter', 'cohere/north-mini-code:free', { toolCall: false });
  assert.throws(() => selectFreeToolCallingModel(catalog(['openrouter', model]), {
    providerId: 'openrouter',
    modelId: model.id,
  }), /MODEL_TOOLCALL_NOT_CATALOGUED/);
});

test('prefers an available MiniMax Flash free route across providers', () => {
  const glm = candidate('opencode', 'glm-5.3-flash-free');
  const miniMax = candidate('kilo', 'minimax/minimax-m3.1-flash:free');
  const selected = selectFreeToolCallingModel(catalog(['opencode', glm], ['kilo', miniMax]));
  assert.equal(selected.providerId, 'kilo');
  assert.equal(selected.id, 'minimax/minimax-m3.1-flash:free');
});

test('falls back to a catalogued OpenCode Flash model when MiniMax is absent', () => {
  const glm = candidate('opencode', 'glm-5.3-flash-free');
  const other = candidate('openrouter', 'cohere/north-mini-code:free');
  const selected = selectFreeToolCallingModel(catalog(['openrouter', other], ['opencode', glm]));
  assert.equal(selected.providerId, 'opencode');
  assert.equal(selected.id, 'glm-5.3-flash-free');
});

test('can fall back to a free Flash model from another provider', () => {
  const other = candidate('openrouter', 'sample/flash-model:free');
  const selected = selectFreeToolCallingModel(catalog(['openrouter', other]));
  assert.equal(selected.providerId, 'openrouter');
  assert.equal(selected.id, 'sample/flash-model:free');
});

test('fails closed when no free tool-calling Flash route is listed', () => {
  const other = candidate('openrouter', 'cohere/north-mini-code:free');
  assert.throws(() => selectFreeToolCallingModel(catalog(['openrouter', other])), /NO_CURRENT_FREE_TOOLCALLING_FLASH_MODEL/);
});
