// Exact local Qwen3 BPE counts for synthetic provider JSON. All prompt and
// transcript text stays in memory and is sent only to a local tokenizer pipe.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv';
import { OPENCODE_ROUTER_TOOLS, listToolGroups, searchToolCatalog } from '../src/opencode-slim-tool-router.mjs';
import { boundedWireClone } from '../src/opencode-context-codec.mjs';
import { groupIdForToolName } from '../src/opencode-tool-groups.mjs';
import { readCandidateCatalog } from '../checks/opencode-slim-router-fixture.mjs';
import { createNormalModelConfiguration, normalModelPrompt, normalToolOrder } from '../drafts/opencode-normal-client-runtime-20261021/execution/normal-model.mjs';

const MODEL_BLOB = 'C:/Users/JeXTCy-Razer/.lmstudio/models/blobs/sha256-3e4cb14174460404e7a233e531675303b2fbf7749c02f91864fe311ab6344e4f';
const MODEL_HASH = '3e4cb14174460404e7a233e531675303b2fbf7749c02f91864fe311ab6344e4f';
const PYTHON = 'C:/Users/JeXTCy-Razer/AppData/Local/Programs/Python/Python314/python.exe';
const root = resolve(import.meta.dirname, '../drafts/opencode-dynamic-tool-router-20261021');
const runId = `${new Date().toISOString().replace(/[:.]/g, '-')}-${createHash('sha256').update(String(process.pid) + String(Date.now())).digest('hex').slice(0, 8)}`;
const runDirectory = resolve(root, 'runs', runId);
const catalog = await readCandidateCatalog();
assert.equal(catalog.length, 191);

function openAiFunction(server, tool) {
  const parameters = boundedWireClone(tool.inputSchema);
  // The actual installed OpenCode adapter adds this root boundary when the
  // original schema omits it. Preserve that observed provider-side behavior.
  if (parameters?.type === 'object' && !Object.hasOwn(parameters, 'additionalProperties')) parameters.additionalProperties = false;
  return { type: 'function', function: { name: `${server}_${tool.name}`, description: tool.description, parameters } };
}

const originalTools = catalog.map(tool => openAiFunction('bitwig-mcp', tool));
const slimTools = OPENCODE_ROUTER_TOOLS.map(tool => openAiFunction('bitwig-slim', tool));
const schemaNames = [...new Set(normalToolOrder)];
assert.deepEqual(schemaNames, ['bitwig_create_note_clip', 'bitwig_get_notes', 'bitwig_set_notes', 'bitwig_edit_notes']);
const found = new Map(catalog.map(tool => [tool.name, tool]));
const selectedContracts = schemaNames.map(name => {
  const tool = found.get(name);
  assert.ok(tool, `TARGET_CONTRACT_MISSING:${name}`);
  return { group: groupIdForToolName(name), tool: boundedWireClone(tool) };
});
const validator = new AjvJsonSchemaValidator();
for (const item of selectedContracts) assert.equal(typeof validator.getValidator(item.tool.inputSchema), 'function');

// Reuse the already reviewed eight-call system/user text only in process memory.
// Nothing in the prompt, messages, schemas, arguments, or selected contracts is
// written to the run directory or console.
const config = createNormalModelConfiguration({
  catalog,
  endpoint: 'http://127.0.0.1:1/mcp',
  model: 'LOCAL-MEASUREMENT-ONLY',
  contextLimit: 262144
});
const messages = [
  { role: 'system', content: config.agent['normal-four-note'].prompt },
  { role: 'user', content: normalModelPrompt() }
];
const request = tools => ({ model: 'LOCAL-MEASUREMENT-ONLY', stream: true, messages, tools, tool_choice: 'auto' });
const fullCatalogRequest = request(originalTools);
const compactInitialRequest = request(slimTools);

// Create the transcript expected after the model has selected four exact
// original contracts through groups/search/describe. Search and describe data
// is computed from the same public 191-tool catalog in memory.
const history = [...messages];
const syntheticCalls = [];
function addLocalExchange(name, args, result) {
  const id = `offline-${syntheticCalls.length + 1}`;
  const wireName = `bitwig-slim_${name}`;
  syntheticCalls.push({ id, name, wireName, args, result });
  history.push({
    role: 'assistant',
    content: null,
    tool_calls: [{ id, type: 'function', function: { name: wireName, arguments: JSON.stringify(args) } }]
  });
  history.push({ role: 'tool', tool_call_id: id, name: wireName, content: JSON.stringify(result) });
}

addLocalExchange('bitwig_catalog_groups', {}, {
  catalogToolCount: 191,
  groups: listToolGroups(catalog),
  authorizationGranted: false
});
for (const name of schemaNames) {
  const group = groupIdForToolName(name);
  addLocalExchange('bitwig_catalog_search', { query: name, group, limit: 1 }, searchToolCatalog(catalog, { query: name, group, limit: 1 }));
}
addLocalExchange('bitwig_catalog_describe', { names: schemaNames }, {
  tools: selectedContracts,
  authorizationGranted: false
});
const dynamicSelectedRequest = {
  model: 'LOCAL-MEASUREMENT-ONLY',
  stream: true,
  messages: history,
  tools: slimTools,
  tool_choice: 'auto'
};
const fullCatalogSelectedCounterfactual = { ...dynamicSelectedRequest, tools: originalTools };

const texts = {
  original191ToolsJson: JSON.stringify(originalTools),
  compact4ToolsJson: JSON.stringify(slimTools),
  exactSelectedContractsJson: JSON.stringify(selectedContracts),
  original191InitialRequestJson: JSON.stringify(fullCatalogRequest),
  compact4InitialRequestJson: JSON.stringify(compactInitialRequest),
  dynamicAfterSelectionRequestJson: JSON.stringify(dynamicSelectedRequest),
  full191SameHistoryCounterfactualJson: JSON.stringify(fullCatalogSelectedCounterfactual),
  dynamicMessagesAfterSelectionJson: JSON.stringify(history)
};
const input = JSON.stringify({ blobPath: MODEL_BLOB, expectedBlobSha256: MODEL_HASH, texts });
assert.ok(Buffer.byteLength(input) <= 2 * 1024 * 1024, 'TOKENIZER_PIPE_INPUT_BOUND');

await mkdir(runDirectory, { recursive: true });
const pythonScript = resolve(root, 'count-qwen3-texts.py');
const child = spawn(PYTHON, [pythonScript], {
  windowsHide: true,
  stdio: ['pipe', 'pipe', 'pipe'],
  env: { ...process.env, HF_HUB_OFFLINE: '1', TRANSFORMERS_OFFLINE: '1', TOKENIZERS_PARALLELISM: 'false' }
});
let stdout = '';
let stdoutBytes = 0;
let stderrBytes = 0;
let timedOut = false;
child.stdout.on('data', bytes => {
  stdoutBytes += bytes.length;
  if (stdoutBytes > 65536) child.kill();
  else stdout += bytes.toString('utf8');
});
child.stderr.on('data', bytes => { stderrBytes += bytes.length; });
child.stdin.on('error', () => {});
child.stdin.end(input);
const timer = setTimeout(() => { timedOut = true; child.kill(); }, 120000);
let exitCode;
try {
  exitCode = await new Promise((resolveExit, reject) => {
    child.once('error', reject);
    child.once('close', resolveExit);
  });
} finally {
  clearTimeout(timer);
}
assert.equal(exitCode, 0, 'LOCAL_QWEN3_TOKENIZER_PROCESS_FAILED');
assert.equal(timedOut, false, 'LOCAL_QWEN3_TOKENIZER_TIMEOUT');
assert.ok(stdoutBytes <= 65536);
const measured = JSON.parse(stdout);
assert.equal(measured.status, 'LOCAL_QWEN3_GGUF_TEXT_ONLY_MEASURED');
assert.equal(measured.blobSha256, MODEL_HASH);
assert.equal(measured.fullBlobHashVerified, true);
assert.equal(measured.tensorObjectsCreated, 0);
assert.equal(measured.chatTemplateApplied, false);
assert.equal(measured.inferenceRequests, 0);
assert.equal(measured.nativeRequests, 0);
for (const [name, text] of Object.entries(texts)) {
  assert.equal(measured.measurements[name].sha256, createHash('sha256').update(text).digest('hex'));
  assert.equal(measured.measurements[name].utf8Bytes, Buffer.byteLength(text));
  assert.equal(measured.measurements[name].roundtripExact, true);
}

function reduction(before, after) {
  return Number(((1 - after.tokens / before.tokens) * 100).toFixed(2));
}
const m = measured.measurements;
const result = {
  timestamp: new Date().toISOString(),
  status: 'LOCAL_QWEN3_PROVIDER_JSON_CONTEXT_COMPARISON_MEASURED',
  tokenizer: {
    architecture: measured.architecture,
    converter: measured.converter,
    pretokenizer: measured.pretokenizer,
    tokenizersVersion: measured.tokenizersVersion,
    transformersVersion: measured.transformersVersion,
    localBlobSha256: measured.blobSha256,
    fullBlobHashVerified: measured.fullBlobHashVerified,
    tensorObjectsCreated: 0,
    chatTemplateApplied: false,
    inferenceRequests: 0,
    nativeRequests: 0
  },
  sourceCatalogContracts: catalog.length,
  dynamicRouterTools: OPENCODE_ROUTER_TOOLS.length,
  exactSelectedWorkflowContracts: schemaNames,
  syntheticCatalogExchangeCount: syntheticCalls.length,
  outputTokenBudgetConfiguredPerTurn: config.provider['ollama-local'].models['LOCAL-MEASUREMENT-ONLY'].limit.output,
  measurements: m,
  reductionsPercent: {
    toolDefinitionsOnly: reduction(m.original191ToolsJson, m.compact4ToolsJson),
    initialRequestSameSystemAndUserText: reduction(m.original191InitialRequestJson, m.compact4InitialRequestJson),
    dynamicSelectedRequestVsFullCatalogSameHistory: reduction(m.full191SameHistoryCounterfactualJson, m.dynamicAfterSelectionRequestJson)
  },
  method: 'synthetic provider JSON serialized with JSON.stringify and encoded with the exact local Qwen3 GGUF BPE tokenizer; system/user text and search/describe transcript were used in memory only',
  limitations: [
    'No OpenCode model request was sent for this context measurement.',
    'Counts are serialized JSON token counts, not Ollama prompt_eval_count or a rendered chat-template count.',
    'The dynamic selected-contract case includes four exact original schemas in MCP describe history plus the stable four-tool router catalog.',
    'Future native tool results and later conversation growth were not available in this offline measurement.'
  ],
  rawPromptsOrMessagesPersisted: false,
  rawToolSchemasPersisted: false,
  tokenizerProcessExit: exitCode,
  tokenizerStderrBytes: stderrBytes
};
await writeFile(resolve(runDirectory, 'QWEN3_CONTEXT_COUNTS.json'), JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
process.stdout.write(JSON.stringify({
  status: result.status,
  sourceCatalogContracts: result.sourceCatalogContracts,
  dynamicRouterTools: result.dynamicRouterTools,
  toolTokens191: m.original191ToolsJson.tokens,
  toolTokens4: m.compact4ToolsJson.tokens,
  fullRequestTokens191: m.original191InitialRequestJson.tokens,
  initialRouterRequestTokens: m.compact4InitialRequestJson.tokens,
  selectedDynamicRequestTokens: m.dynamicAfterSelectionRequestJson.tokens,
  fullCatalogSameHistoryTokens: m.full191SameHistoryCounterfactualJson.tokens,
  toolReductionPercent: result.reductionsPercent.toolDefinitionsOnly,
  selectedRequestReductionPercent: result.reductionsPercent.dynamicSelectedRequestVsFullCatalogSameHistory,
  chatTemplateApplied: false,
  rawPromptPersisted: false,
  runDirectory
}) + '\n');
