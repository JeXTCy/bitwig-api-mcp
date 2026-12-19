import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { ownedSession } from '../release-candidates/note-preflight-evidence-20261010/scripts/owned-session.mjs';
import { longToolTransport } from '../release-candidates/note-preflight-evidence-20261010/scripts/long-tool-transport.mjs';
const json = async p => JSON.parse((await readFile(p, 'utf8')).replace(/^\uFEFF/, ''));
const release = await json('docs/CURRENT_RELEASE.json'); const sha = b => createHash('sha256').update(b).digest('hex');
const j = { timestamp: new Date().toISOString(), status: 'INSTALLED_HTTP_VERIFICATION_STARTED', buildId: release.buildId, nativeMutationsSubmitted: 0, resourceReads: [], fullGoalComplete: false };
const file = 'docs/TRANSPORT_CANCELLATION_INSTALLED_HTTP_20261011.json'; const save = () => writeFile(file, JSON.stringify(j, null, 2) + '\n');
await writeFile(file, JSON.stringify(j, null, 2) + '\n', { flag: 'wx' });
const connection = longToolTransport(release.endpoint); const client = new Client({ name: 'installed-production-sends-http', version: '1' }); const owned = ownedSession(client, connection.transport);
try {
  j.installedSha256 = sha(await readFile(release.extensionDestination)); assert.equal(j.installedSha256, release.archiveSha256);
  j.version = await fetch('http://127.0.0.1:8875/version').then(r => r.json()); assert.equal(j.version.buildId, release.buildId);
  await client.connect(connection.transport); const discovered = await client.listTools(); j.tools = discovered.tools.length; assert.equal(j.tools, 87);
  const send = discovered.tools.find(t => t.name === 'bitwig_get_send_bank'); assert.ok(send); assert.ok(JSON.stringify(send.inputSchema).includes('expectedChannelId')); assert.ok(JSON.stringify(send.inputSchema).includes('track'));
  const production = discovered.tools.find(t => t.name === 'bitwig_build_production'); assert.ok(JSON.stringify(production.inputSchema).includes('sends'));
  j.schemaHashes = { sendBank: sha(JSON.stringify(send.inputSchema)), production: sha(JSON.stringify(production.inputSchema)) };
  for(const [name,fields] of [['bitwig_export_note_window',['expectedScope','context','stepSizeBeats','acknowledgeRelativeGrid','render']],['bitwig_find_device_files',['query','match','offset','limit']],['bitwig_clip_play_range',['expectedScope','expectedCurrent','loopLength','context']],['bitwig_import_launcher_file',['expectedScope','expectedTrackName','sha256','expectedClipName']]]){const tool=discovered.tools.find(t=>t.name===name);assert.ok(tool,name);const schema=JSON.stringify(tool.inputSchema);for(const field of fields)assert.ok(schema.includes(field),name+':'+field);j.schemaHashes[name]=sha(schema);}
  assert.ok(JSON.stringify(production.inputSchema).includes('pattern'));
  const request=async(name,args)=>(await client.callTool({name,arguments:args})).structuredContent;
  j.discovery=await request('bitwig_find_device_files',{query:'FM-4',match:'exact',offset:0,limit:8});assert.equal(j.discovery.success,true);assert.equal(j.discovery.dawCallsIssued,0);assert.equal(j.discovery.files.length,1);assert.equal(sha(await readFile(j.discovery.files[0].path)),j.discovery.files[0].sha256);
  const expectedScope={project:'OFFLINE_SCHEMA_PLAN',projectRootId:'OWN_LOCAL_PLAN',buildId:release.buildId,extensionInstanceId:'00000000-0000-4000-8000-000000000001'};
  j.productionPlan=await request('bitwig_build_production',{expectedScope,expectedSceneCount:0,sections:[{key:'patterns',name:'Offline Patterns',lengthBeats:8}],tracks:[{name:'Offline Pattern',clips:[{section:'patterns',pattern:{kind:'rhythm',periodSteps:16,repetitions:2,lanes:[{pitch:36,steps:[0,4,8,12],velocity:100,duration:.25},{pitch:42,steps:[2,6,10,14],velocity:80,duration:.25}]}}]}],confirm:true,dryRun:true});assert.equal(j.productionPlan.success,true);assert.equal(j.productionPlan.executed,false);assert.equal(j.productionPlan.noteCount,16);assert.equal(j.productionPlan.patternCount,1);assert.equal(j.productionPlan.nativePreflightPerformed,false);
  const resources = await client.listResources(); j.resources = resources.resources.length; assert.equal(j.resources, 2);
  for (const resource of resources.resources) { const result = await client.readResource({ uri: resource.uri }); const b = JSON.stringify(result); assert.ok(result.contents.length > 0); j.resourceReads.push({ uri: resource.uri, bytes: Buffer.byteLength(b), sha256: sha(b) }); }
  const health = await fetch('http://127.0.0.1:8875/health').then(r => r.json()); j.nativeObservation = { connected: health.bitwigConnected, buildMatches: health.buildMatches, projectName: health.state?.projectName ?? null, buildId: health.state?.buildId ?? null, extensionInstanceId: health.state?.extensionInstanceId ?? null };
  j.status = 'INSTALLED_FILE_VERSION_SDK_87_TOOLS_2_RESOURCES_NEW_CORE_SCHEMAS_DISCOVERY_PATTERN_PLAN_VERIFIED'; j.httpVerified = true;
  console.log(JSON.stringify({ status: j.status, buildId: j.buildId, tools: j.tools, resources: j.resources, nativeObservation: j.nativeObservation }));
} catch (e) { j.status = 'INSTALLED_HTTP_VERIFICATION_FAILED'; j.failure = { message: e.message, code: e.code }; process.exitCode = 1; console.log(JSON.stringify({ status: j.status, failure: j.failure })); }
finally { j.session = await owned.close(); await connection.closeFetch(); await save(); }
