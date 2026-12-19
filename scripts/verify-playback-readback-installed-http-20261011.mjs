import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { ownedSession } from '../release-candidates/note-preflight-evidence-20261010/scripts/owned-session.mjs';
import { longToolTransport } from '../release-candidates/note-preflight-evidence-20261010/scripts/long-tool-transport.mjs';
const json = async p => JSON.parse((await readFile(p, 'utf8')).replace(/^\uFEFF/, ''));
const release = await json('docs/CURRENT_RELEASE.json'); const sha = b => createHash('sha256').update(b).digest('hex');
const j = { timestamp: new Date().toISOString(), status: 'INSTALLED_HTTP_VERIFICATION_STARTED', buildId: release.buildId, nativeMutationsSubmitted: 0, resourceReads: [], fullGoalComplete: false };
const file = 'docs/PLAYBACK_READBACK_INSTALLED_HTTP_20261011.json'; const save = () => writeFile(file, JSON.stringify(j, null, 2) + '\n');
await writeFile(file, JSON.stringify(j, null, 2) + '\n', { flag: 'wx' });
const connection = longToolTransport(release.endpoint); const client = new Client({ name: 'installed-production-sends-http', version: '1' }); const owned = ownedSession(client, connection.transport);
try {
  j.installedSha256 = sha(await readFile(release.extensionDestination)); assert.equal(j.installedSha256, release.archiveSha256);
  j.version = await fetch('http://127.0.0.1:8875/version').then(r => r.json()); assert.equal(j.version.buildId, release.buildId);
  await client.connect(connection.transport); const discovered = await client.listTools(); j.tools = discovered.tools.length; assert.equal(j.tools, 80);
  const send = discovered.tools.find(t => t.name === 'bitwig_get_send_bank'); assert.ok(send); assert.ok(JSON.stringify(send.inputSchema).includes('expectedChannelId')); assert.ok(JSON.stringify(send.inputSchema).includes('track'));
  const production = discovered.tools.find(t => t.name === 'bitwig_build_production'); assert.ok(JSON.stringify(production.inputSchema).includes('sends'));
  j.schemaHashes = { sendBank: sha(JSON.stringify(send.inputSchema)), production: sha(JSON.stringify(production.inputSchema)) };
  const resources = await client.listResources(); j.resources = resources.resources.length; assert.equal(j.resources, 2);
  for (const resource of resources.resources) { const result = await client.readResource({ uri: resource.uri }); const b = JSON.stringify(result); assert.ok(result.contents.length > 0); j.resourceReads.push({ uri: resource.uri, bytes: Buffer.byteLength(b), sha256: sha(b) }); }
  const health = await fetch('http://127.0.0.1:8875/health').then(r => r.json()); j.nativeObservation = { connected: health.bitwigConnected, buildMatches: health.buildMatches, projectName: health.state?.projectName ?? null, buildId: health.state?.buildId ?? null, extensionInstanceId: health.state?.extensionInstanceId ?? null };
  j.status = 'INSTALLED_FILE_VERSION_SDK_80_TOOLS_2_RESOURCES_NEW_SEND_SCHEMAS_VERIFIED'; j.httpVerified = true;
  console.log(JSON.stringify({ status: j.status, buildId: j.buildId, tools: j.tools, resources: j.resources, nativeObservation: j.nativeObservation }));
} catch (e) { j.status = 'INSTALLED_HTTP_VERIFICATION_FAILED'; j.failure = { message: e.message, code: e.code }; process.exitCode = 1; console.log(JSON.stringify({ status: j.status, failure: j.failure })); }
finally { j.session = await owned.close(); await connection.closeFetch(); await save(); }
