import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir,cp} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {EventEmitter} from 'node:events';
import {createServer} from 'node:net';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex'),json=async p=>JSON.parse(await readFile(p,'utf8'));
const base=await json(join(root,'docs/BROWSER_BUDGET_STAGED_RELEASE.json')),current=await json(join(root,'docs/CURRENT_RELEASE.json'));
for(const args of [[],['docs/BROWSER_BUDGET_STAGED_RELEASE.json']])execFileSync(process.execPath,['scripts/check-current-release.mjs',...args],{cwd:root,stdio:'pipe'});
const preview=await json(join(root,'docs/DEBUG_STATE_SOURCE_PREVIEW_VERIFICATION.json'));
assert.equal(preview.baseBuildId,base.buildId);assert.equal(preview.nodeTests,11);assert.equal(preview.nativeVerified,false);
// SPEC evolved after the historical preview; preserve its original byte hash.
for(const e of preview.sources.filter(e=>e.path!=='SPEC.md'))assert.equal(sha(await readFile(join(root,e.path))),e.sha256);
assert.equal(sha(await readFile(current.extensionDestination)),current.archiveSha256);
const directory=join(root,'release-candidates','debug-state-'+randomUUID());await mkdir(directory);
for(const dir of ['src','test','extension','scripts','docs'])await cp(join(base.releaseDirectory,dir),join(directory,dir),{recursive:true,errorOnExist:true});
for(const file of ['README.md','package.json','package-lock.json','.gitignore','build.ps1','install.ps1','start-test.ps1','test-bitwig-mcp.ps1'])await cp(join(base.releaseDirectory,file),join(directory,file),{errorOnExist:true});
await mkdir(join(directory,'build'));await mkdir(join(directory,'logs'));await cp(join(base.releaseDirectory,'build/gson-2.13.2.jar'),join(directory,'build/gson-2.13.2.jar'));
await cp(join(root,'drafts/debug-state/debug-state.mjs'),join(directory,'src/debug-state.mjs'));
let server=await readFile(join(directory,'src/server.mjs'),'utf8');const replace=(from,to)=>{assert.equal(server.split(from).length,2);server=server.replace(from,to);};
replace("import {createSemanticFeed} from './semantic-events/feed.mjs';","import {createSemanticFeed} from './semantic-events/feed.mjs';\nimport {createDebugDiagnostics} from './debug-state.mjs';");
replace("  app.get('/debug/state', (_req, res) => res.json({ connected: bridge.connected, state: bridge.state, lastEvent: bridge.lastEvent, pendingCommands: service.serial.pending }));","  app.get('/debug/state', (_req, res) => {res.set('Cache-Control','no-store');res.json(debugDiagnostics.snapshot());});");
replace("  const semanticFeed=createSemanticFeed({bridge,service,stream:semanticEvents});","  const semanticFeed=createSemanticFeed({bridge,service,stream:semanticEvents});\n  const debugDiagnostics=createDebugDiagnostics({bridge,service,cache:semanticEvents,feed:semanticFeed,port,buildInfo,latestProtocolVersion:LATEST_PROTOCOL_VERSION,supportedProtocolVersions:SUPPORTED_PROTOCOL_VERSIONS});");
replace("close: async () => { bridge.close?.();","close: async () => { debugDiagnostics.close(); bridge.close?.();");
assert.ok(!server.includes('SOURCE_PREVIEW_REQUIRES_INJECTED_BRIDGE'));await writeFile(join(directory,'src/server.mjs'),server);
const unit=(await readFile(join(root,'test/debug-state-draft.test.mjs'),'utf8')).replace("../drafts/debug-state/debug-state.mjs","../src/debug-state.mjs");await writeFile(join(directory,'test/debug-state.test.mjs'),unit,{flag:'wx'});
// Obtain a reference contract through the actual unchanged base HTTP server,
// with an offline injected EventEmitter. It cannot contact native TCP8876.
const {startServer}=await import(pathToFileURL(base.serverEntrypoint)),{ownedSession}=await import(pathToFileURL(join(base.releaseDirectory,'scripts/owned-session.mjs')));
const port=await new Promise((done,fail)=>{const s=createServer();s.once('error',fail);s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(e=>e?fail(e):done(p));});});assert.ok(![8875,8876].includes(port));
const bridge=Object.assign(new EventEmitter(),{connected:false,compatible:false,state:null,pending:new Map(),call:()=>{throw Error('REFERENCE_NATIVE_CALL_FORBIDDEN');}});
const runtime=await startServer({port,bridge,token:undefined}),client=new Client({name:'debug-candidate-reference-contract',version:'1'}),transport=new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`)),owned=ownedSession(client,transport);let baseline,lifecycle;
try{await client.connect(transport);const tools=(await client.listTools()).tools,resources=(await client.listResources()).resources,inventory=JSON.parse((await client.readResource({uri:'bitwig://capabilities'})).contents[0].text);assert.equal(tools.length,72);baseline={baseBuildId:base.buildId,tools:72,resources:2,toolsSha256:sha(JSON.stringify(tools)),resourcesSha256:sha(JSON.stringify(resources)),inventorySha256:sha(JSON.stringify(inventory)),nativeCalls:0};}
finally{try{lifecycle=await owned.close();assert.equal(lifecycle.ownSessionTerminated,true);assert.equal(lifecycle.unresolvedRequests,0);}finally{await runtime.close();}}
await writeFile(join(directory,'docs/debug-state-base-contract.json'),JSON.stringify(baseline,null,2)+'\n',{flag:'wx'});
let http=await readFile(join(root,'test/debug-state-http-preview.test.mjs'),'utf8');
http=http.replace("import {readFile} from 'node:fs/promises';","import {readFile} from 'node:fs/promises';\nimport {createHash} from 'node:crypto';\nconst sha=bytes=>createHash('sha256').update(bytes).digest('hex');");
const from="const selection=await load(join(root,'docs/DEBUG_STATE_SOURCE_PREVIEW_SELECTION.json'));\nconst staged=await load(join(root,'docs/BROWSER_BUDGET_STAGED_RELEASE.json'));\nconst preview=await import(pathToFileURL(join(selection.directory,'src/server.mjs')));\nconst base=await import(pathToFileURL(staged.serverEntrypoint));\nconst {Bridge}=await import(pathToFileURL(join(selection.directory,'src/bridge.mjs')));\nconst {ownedSession}=await import(pathToFileURL(join(staged.releaseDirectory,'scripts/owned-session.mjs')));";
assert.ok(http.includes(from));http=http.replace(from,"const selection={previewBuildId:(await load(join(root,'build-info.json'))).buildId};\nconst baseline=await load(join(root,'docs/debug-state-base-contract.json'));\nconst preview=await import(pathToFileURL(join(root,'src/server.mjs')));\nconst {Bridge}=await import(pathToFileURL(join(root,'src/bridge.mjs')));\nconst {ownedSession}=await import(pathToFileURL(join(root,'scripts/owned-session.mjs')));");
http=http.replace("const old=await discover(base,fixture(false)),current=await discover(preview,fixture(false));assert.equal(current.tools.length,72);assert.equal(current.resources.length,2);assert.deepEqual(current,old);","const current=await discover(preview,fixture(false));assert.equal(current.tools.length,72);assert.equal(current.resources.length,2);assert.equal(sha(JSON.stringify(current.tools)),baseline.toolsSha256);assert.equal(sha(JSON.stringify(current.resources)),baseline.resourcesSha256);assert.equal(sha(JSON.stringify(current.capabilities)),baseline.inventorySha256);");
const guard=http.indexOf("test('source preview refuses a real native Bridge");assert.ok(guard>0);http=http.slice(0,guard)+`test('production candidate sets native expected build with a real Bridge isolated at destination port0',async()=>{\n const bridge=new Bridge(0),p=await port();assert.ok(![8875,8876].includes(p));const runtime=await preview.startServer({port:p,bridge,token:undefined});\n try{assert.equal(bridge.expectedBuildId,selection.previewBuildId);const {r,data}=await get({url:'http://127.0.0.1:'+p});assert.equal(r.status,200);assert.equal(data.serverBuildId,selection.previewBuildId);assert.equal(data.connected,false);assert.equal(data.stateCache.scopeAvailable,false);assert.equal(data.selectedDevice,null);assert.equal(data.mcp.negotiatedProtocolVersion,null);}\n finally{await runtime.close();}await rebind(p);\n});\n`;
await writeFile(join(directory,'test/debug-state-http.test.mjs'),http,{flag:'wx'});
const record={timestamp:new Date().toISOString(),status:'DEBUG_STATE_CUMULATIVE_CANDIDATE_PREPARED',directory,baseDirectory:base.releaseDirectory,baseBuildId:base.buildId,baseManifestSha256:sha(await readFile(join(root,'docs/BROWSER_BUDGET_STAGED_RELEASE.json'))),currentManifestSha256:sha(await readFile(join(root,'docs/CURRENT_RELEASE.json'))),installedBeforeSha256:current.archiveSha256,referenceContract:baseline,referenceSessionLifecycle:lifecycle,sourcePreviewProofSha256:sha(await readFile(join(root,'docs/DEBUG_STATE_SOURCE_PREVIEW_VERIFICATION.json'))),candidateInstalled:false,nativeVerified:false,fullGoalComplete:false};
await writeFile(join(root,'docs/DEBUG_STATE_CANDIDATE_PREPARATION.json'),JSON.stringify(record,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify({status:record.status,directory,baseBuildId:base.buildId,nativeVerified:false}));
