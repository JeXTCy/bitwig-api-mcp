// Inspect request metadata only; reject before inference. Never persist messages.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
const root = resolve(import.meta.dirname, '..');
const insert=process.argv.includes('--insert');
const musicRequired=process.argv.includes('--music-required');
const music = process.argv.includes('--music')||musicRequired;
const scratch = resolve(root, insert?'logs/opencode-stepwise-production-9b-20261020':music ? 'logs/opencode-four-note-production-20261020' : 'logs/opencode-local-read-20261020');
const config = JSON.parse(await readFile(resolve(scratch, 'config/opencode/opencode.json'), 'utf8'));
const noThinking = process.argv.includes('--reasoning-none');
assert.deepEqual(process.argv.slice(2), insert?['--insert']:music ? [musicRequired?'--music-required':'--music'] : noThinking ? ['--reasoning-none'] : []);
if (music||insert) config.mcp['bitwig-mcp'].url='http://127.0.0.1:8875/mcp';
if(musicRequired)config.provider['ollama-local'].models['qwen3-bitwig-test-16k:20261020'].options.tool_choice='required';
if (noThinking) {
  config.agent['bitwig-read-test'].reasoningEffort = 'none';
  config.provider['ollama-local'].models['qwen3:4b'].options = { reasoningEffort:'none' };
}
const rows = [];
const server = createServer(async (req, res) => {
  let data = ''; for await (const c of req) { data += c; if (data.length > 2e6) { req.destroy(); return; } }
  try {
    const b = JSON.parse(data);
    rows.push({ method: req.method, path: req.url, model: b.model, stream: b.stream,
      messageCount: b.messages?.length, max_tokens: b.max_tokens,
      reasoning_effort: b.reasoning_effort ?? null, tool_choice: b.tool_choice ?? null,
      tools: (b.tools || []).map(t => ({ type: t.type, name: t.function?.name,
        required: t.function?.parameters?.required, propertyNames: Object.keys(t.function?.parameters?.properties || {}),...(insert?{sourceSchema:t.function?.parameters?.properties?.source}:{}) })) });
  } catch { rows.push({ invalidJson: true }); }
  res.writeHead(400, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ error: { message: 'INTENTIONAL_METADATA_AUDIT_NO_INFERENCE', type: 'invalid_request_error' } }));
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
config.provider['ollama-local'].options.baseURL = `http://127.0.0.1:${server.address().port}/v1`;
const env = { ...process.env };
for (const k of Object.keys(env)) if (/OPENCODE_CONFIG|TOKEN|API.?KEY|SECRET|PASSWORD|CREDENTIAL/i.test(k)) delete env[k];
for (const [k, sub] of Object.entries({ XDG_CONFIG_HOME:'config', XDG_DATA_HOME:'data', XDG_CACHE_HOME:'cache', XDG_STATE_HOME:'state' })) env[k] = resolve(scratch, sub);
env.OPENCODE_CONFIG_CONTENT = JSON.stringify(config);
const child = spawn('C:/Users/JeXTCy-Razer/AppData/Roaming/npm/node_modules/opencode-ai/bin/opencode.exe',
  ['run','--pure','--format','json','--agent',insert?'bitwig-step-test':music?'bitwig-music-test':'bitwig-read-test','--model',insert?'ollama-local/qwen35-bitwig-test-16k:20261020':music?'ollama-local/qwen3-bitwig-test-16k:20261020':'ollama-local/qwen3:4b',insert?'Rufe bitwig-mcp_bitwig_insert_device auf.':music?'Rufe bitwig-mcp_bitwig_batch auf.':'Rufe bitwig-mcp_bitwig_api_read mit path application.projectName und mode normalized auf.'],
  { cwd: scratch, env, windowsHide:true, stdio:['ignore','ignore','ignore'] });
const timer = setTimeout(() => child.kill(), 30000);
const exitCode = await new Promise((done,reject) => { child.once('error',reject); child.once('close',done); });
clearTimeout(timer); await new Promise(done => server.close(done));
assert.ok(rows.length > 0 && rows.length <= 3);
const report = { observedAt:new Date().toISOString(), inferenceForwarded:false, nativeDispatchAuthorized:false, exitCode, requests:rows };
await writeFile(resolve(root,insert?'docs/OPENCODE_INSERT_REQUEST_METADATA_20261020.json':music ? musicRequired?'docs/OPENCODE_MUSIC_REQUIRED_REQUEST_METADATA_20261020.json':'docs/OPENCODE_MUSIC_MODEL_REQUEST_METADATA_20261020.json' : noThinking ? 'docs/OPENCODE_MODEL_REQUEST_NONE_METADATA_20261020.json' : 'docs/OPENCODE_MODEL_REQUEST_METADATA_20261020.json'), JSON.stringify(report,null,2)+'\n', {flag:'wx'});
console.log(JSON.stringify(report));
