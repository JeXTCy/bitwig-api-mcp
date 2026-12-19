import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const CLI = resolve(process.env.APPDATA ?? 'C:/Users/Default/AppData/Roaming', 'npm/node_modules/opencode-ai/bin/opencode.exe');
const PROVIDERS = ['opencode', 'kilo', 'openrouter'];
const RUN_ID = `${new Date().toISOString().replace(/[-:.]/g, '')}-${randomUUID().slice(0, 8)}`;
const RUN_DIR = resolve(ROOT, 'drafts/opencode-free-model-catalog-20261022/runs', RUN_ID);
const ANSI = /\u001b\[[0-9;]*m/g;

function extractJsonObject(text, start) {
  const objectStart = text.indexOf('{', start);
  assert.notEqual(objectStart, -1, 'MODEL_CATALOG_OBJECT_MISSING');
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let index = objectStart; index < text.length; index++) {
    const character = text[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (character === '\\') escaped = true;
      else if (character === '"') inString = false;
      continue;
    }
    if (character === '"') inString = true;
    else if (character === '{') depth++;
    else if (character === '}' && --depth === 0) return { value: JSON.parse(text.slice(objectStart, index + 1)), end: index + 1 };
  }
  throw new Error('MODEL_CATALOG_OBJECT_INCOMPLETE');
}

function parseModelObjects(output, providerId) {
  const text = output.replace(ANSI, '');
  const models = [];
  let offset = 0;
  while (offset < text.length) {
    const lineEnd = text.indexOf('\n', offset);
    const nextLine = lineEnd === -1 ? text.length : lineEnd + 1;
    const label = text.slice(offset, lineEnd === -1 ? text.length : lineEnd).trim();
    offset = nextLine;
    if (!label.startsWith(`${providerId}/`)) continue;
    const parsed = extractJsonObject(text, offset);
    assert.equal(parsed.value.providerID, providerId, 'MODEL_CATALOG_PROVIDER_MISMATCH');
    models.push(parsed.value);
    offset = parsed.end;
  }
  return models;
}

function minimalWindowsEnvironment() {
  const selected = {};
  for (const key of ['PATH', 'Path', 'PATHEXT', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP', 'LOCALAPPDATA', 'APPDATA', 'USERPROFILE', 'ComSpec']) {
    if (process.env[key] !== undefined) selected[key] = process.env[key];
  }
  return selected;
}

async function readProviderModels(providerId) {
  const child = spawn(CLI, ['models', providerId, '--verbose', '--refresh', '--pure'], {
    cwd: ROOT,
    env: minimalWindowsEnvironment(),
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'ignore']
  });
  let output = '';
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; child.kill(); }, 30000);
  child.stdout.on('data', chunk => {
    if (output.length + chunk.length > 32 * 1024 * 1024) { child.kill(); return; }
    output += chunk.toString('utf8');
  });
  const exitCode = await new Promise((done, reject) => {
    child.once('error', reject);
    child.once('close', done);
  }).finally(() => clearTimeout(timer));
  assert.equal(timedOut, false, 'MODEL_CATALOG_QUERY_TIMEOUT');
  assert.equal(exitCode, 0, 'MODEL_CATALOG_QUERY_FAILED');
  return { models: parseModelObjects(output, providerId), outputSha256: createHash('sha256').update(output).digest('hex') };
}

async function readOpenCodeVersion() {
  const child = spawn(CLI, ['--version'], {
    cwd: ROOT,
    env: minimalWindowsEnvironment(),
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'ignore']
  });
  let output = '';
  child.stdout.on('data', chunk => { output += chunk.toString('utf8').slice(0, 1024); });
  const exitCode = await new Promise((done, reject) => {
    child.once('error', reject);
    child.once('close', done);
  });
  assert.equal(exitCode, 0, 'OPENCODE_VERSION_QUERY_FAILED');
  return output.trim();
}

await mkdir(resolve(ROOT, 'drafts/opencode-free-model-catalog-20261022/runs'), { recursive: true });
await mkdir(RUN_DIR, { recursive: false });
const summaries = [];
for (const providerId of PROVIDERS) {
  const { models, outputSha256 } = await readProviderModels(providerId);
  const freeToolModels = models.filter(model => model.status === 'active' && model.capabilities?.toolcall === true && model.cost?.input === 0 && model.cost?.output === 0)
    .map(model => ({
      id: model.id,
      providerId: model.providerID,
      name: model.name,
      context: model.limit?.context ?? null,
      output: model.limit?.output ?? null,
      toolCall: true,
      cost: { input: 0, output: 0 }
    }));
  summaries.push({
    providerId,
    modelCount: models.length,
    freeToolCallingModels: freeToolModels,
    miniMaxFlashFree: freeToolModels.find(model => /minimax/i.test(model.id) && /flash/i.test(model.id)) ?? null,
    catalogOutputSha256: outputSha256
  });
}

const report = {
  schemaVersion: 1,
  runId: RUN_ID,
  opencodeVersion: await readOpenCodeVersion(),
  command: 'opencode models <provider> --verbose --refresh --pure',
  inferenceRequests: 0,
  paidModelRequests: 0,
  rawCatalogPersisted: false,
  providers: summaries
};
const reportPath = resolve(RUN_DIR, 'FREE_MODEL_CATALOG_SUMMARY.json');
await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, { flag: 'wx' });
process.stdout.write(`${JSON.stringify({ reportPath, ...report })}\n`);
