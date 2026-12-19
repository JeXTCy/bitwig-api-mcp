import {readFile,readdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash,randomUUID} from 'node:crypto';
import net from 'node:net';
import assert from 'node:assert/strict';

const root=resolve(import.meta.dirname,'..'),dev=join(root,'release-candidates/note-preflight-evidence-20261010');
const sha=b=>createHash('sha256').update(b).digest('hex');
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const local=p=>json(join(root,p)),load=p=>import(pathToFileURL(join(dev,p)));
const old=await local('docs/NOTE_SOURCE_ROUTING_DEVELOPMENT_SNAPSHOT_20261014.json');
const baseline=await local('docs/TRACK_CHAIN_BROWSER_BASELINE_20261014.json');
const archiveEntries=await local('docs/TRACK_CHAIN_BROWSER_STATE_ARCHIVE_ENTRIES_20261014.json');
const build=await json(join(dev,'build-info.json')),archive=join(dev,'dist/Bitwig-API-MCP.bwextension');
assert.equal(baseline.sourceBuildId,old.buildId);for(const f of baseline.files)assert.equal(sha(await readFile(f.backup)),f.sha256);
assert.equal(archiveEntries.original.build.buildId,old.buildId);assert.equal(archiveEntries.rebuilt.build.buildId,build.buildId);
const sourceFiles=[],h=createHash('sha256');
async function walk(dir){for(const f of(await readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const path=join(dir,f.name);if(f.isDirectory())await walk(path);else if(/\.(java|mjs|json)$/.test(f.name)){const bytes=await readFile(path);h.update(path.slice(dev.length));h.update(bytes);sourceFiles.push({path,sha256:sha(bytes),bytes:bytes.length});}}}
await walk(join(dev,'src'));await walk(join(dev,'extension'));h.update(await readFile(join(dev,'package-lock.json')));
assert.equal(h.digest('hex'),build.buildId);assert.equal(sourceFiles.length+1,362);
const allowedChanged=new Set(['extension/src/main/java/de/jextcy/bitwigmcp/Graph.java','extension/src/main/java/de/jextcy/bitwigmcp/Extension.java'].map(p=>join(dev,p)));
const changed=old.sourceFiles.filter(f=>sourceFiles.find(n=>n.path===f.path)?.sha256!==f.sha256);
assert.deepEqual(changed.map(f=>f.path).sort(),[...allowedChanged].sort());
const added=sourceFiles.filter(f=>!old.sourceFiles.some(p=>p.path===f.path));assert.equal(added.length,2);
assert.ok(added.every(f=>/TrackChainBrowserState(?:Test)?\.java$/.test(f.path)));
assert.equal(archiveEntries.removed.length,0);assert.deepEqual([...archiveEntries.added].sort(),['de/jextcy/bitwigmcp/TrackChainBrowserState.class','de/jextcy/bitwigmcp/TrackChainBrowserState$Binding.class'].sort());
assert.ok(archiveEntries.changed.every(n=>n==='build-info.json'||n==='api-inventory.json'||/^de\/jextcy\/bitwigmcp\/(Graph|Extension)(?:\$[^/]+)?\.class$/.test(n)));
const previousInventory=await json(join(baseline.destination,'docs/api-inventory.json')),currentInventory=await json(join(dev,'docs/api-inventory.json'));delete previousInventory.generatedAt;delete currentInventory.generatedAt;assert.deepEqual(currentInventory,previousInventory);
let identical=0;for(const [name,e]of Object.entries(archiveEntries.original.entries))if(!archiveEntries.changed.includes(name)){assert.deepEqual(archiveEntries.rebuilt.entries[name],e);identical++;}
for(const f of archiveEntries.runtimeClasses){assert.equal(sha(await readFile(f.path)),f.sha256);assert.equal(f.sha256,archiveEntries.rebuilt.entries[f.entry].sha256);}
const logPath=join(dev,'logs/track-chain-browser-state-build-final-20261014.log'),log=await readFile(logPath,'utf8');
assert.ok(log.includes('TrackChainBrowserStateTest: 224 checks, 31 dispatcher receipts, nativeVerified=false'));
assert.ok(/(?:#|ℹ) pass 2956\r?\n/.test(log)&&/(?:#|ℹ) fail 0\r?\n/.test(log));assert.ok(log.includes('SOURCE_HASH_PASS'));
const buildScript=await readFile(join(dev,'build.ps1'),'utf8');
const javaTestClassNames=[...new Set([...log.matchAll(/^(\w+Test):? PASS/gm)].map(m=>m[1]).concat('TrackChainBrowserStateTest'))].sort();assert.equal(javaTestClassNames.length,126);assert.deepEqual(javaTestClassNames,[...old.javaTestClassNames,'TrackChainBrowserStateTest'].sort());assert.ok(buildScript.includes('de.jextcy.bitwigmcp.TrackChainBrowserStateTest'));
const fixture=await json(join(dev,'docs/track-chain-browser-state-fixtures.json'));assert.equal(fixture.checks,224);assert.equal(fixture.receipts.length,31);assert.equal(fixture.nativeVerified,false);
for(const row of fixture.receipts){assert.equal(row.result.executed,false);assert.equal(row.result.browserOpened,false);assert.equal(row.result.insertionVerified,false);assert.equal(row.result.writeContractImplemented,false);}
const unknown=fixture.receipts.find(r=>r.label==='unknown-getter'),blocked=fixture.receipts.find(r=>r.label==='read-after-unknown');assert.equal(unknown.result.guardExecutionUnknown,true);assert.equal(blocked.result.guardCallEvidence.entered,0);
const reference=await local('docs/REFERENCE_FINAL_INVENTORY_REVIEW_20261014.json');assert.equal(reference.fullyReviewedFiles,369);for(const f of reference.files)assert.equal(sha(await readFile(join(root,'research/beat-twin',f.path))),f.sha256);
const selected=await local('docs/CURRENT_RELEASE.json');assert.equal(sha(await readFile(join(root,'docs/CURRENT_RELEASE.json'))),'7a9ccfce522ae0ffaeeec8eb71fe21ebe0e3df8b1b9b4b4f15cc26fe2e57a322');for(const p of[selected.archive,selected.extensionDestination])assert.equal(sha(await readFile(p)),selected.archiveSha256);
assert.equal(sha(await readFile(join(root,'release-candidates/track-bank-context-20261012-cecab52189f6/dist/Bitwig-API-MCP.bwextension'))),'708dbdd7a241bf238f58229a71c28d2a03a66673e3cfa4b5c79eacb37e484fa8');
assert.equal(sha(await readFile('C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub/99_System/Agent_Status/AGENT_STATUS.md')),old.vaultStatusReadOnlySha256);
for(const f of(await local('docs/EXTENSION_INSTALL_INVENTORY_20261013.json')).files)assert.equal(sha(await readFile(f.path)),f.sha256);
const {startServer}=await load('src/server.mjs'),{Bridge}=await load('src/bridge.mjs'),{Client}=await load('node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js'),{StreamableHTTPClientTransport}=await load('node_modules/@modelcontextprotocol/sdk/dist/esm/client/streamableHttp.js'),{ownedSession}=await load('scripts/owned-session.mjs');
const reservation=net.createServer();await new Promise(r=>reservation.listen(0,'127.0.0.1',r));const port=reservation.address().port;await new Promise(r=>reservation.close(r));assert.ok(![8875,8876,61169].includes(port));
const token=randomUUID(),headers={Authorization:'Bearer '+token},bridge=new Bridge(0);bridge.closed=true;let runtime,client,owned;
const report={status:'TRACK_CHAIN_BROWSER_STATE_READBACK_STARTED',timestamp:new Date().toISOString(),buildId:build.buildId,archive,archiveSha256:sha(await readFile(archive)),archiveBytes:(await readFile(archive)).length,tools:189,examples:240,resources:2,nodeTests:2956,javaTestClasses:126,javaTestClassNames,sourceFilesPlusLock:362,sourceFiles,archiveEntries:Object.keys(archiveEntries.rebuilt.entries).length,identicalArchiveEntries:identical,runtimeClassEvidence:archiveEntries.runtimeClasses,trackChainBrowserState:{javaChecks:224,dispatcherReceipts:31,writeContractImplemented:false,mcpToolExposed:false,nativeVerified:false},fullBuildScriptPassed:true,compilerAndPackagingPassed:true,baselineBackupFiles:baseline.files.length,fallbackBuildId:old.buildId,installed:false,nativeVerified:false,developmentFrozen:false,computerUseResumed:false,secondBrainSynced:false,fullGoalComplete:false,vaultStatusReadOnlySha256:old.vaultStatusReadOnlySha256,offlineReceipts:[],previousFullBuildEvidence:'docs/NOTE_SOURCE_ROUTING_DEVELOPMENT_SNAPSHOT_20261014.json'};
try{
  runtime=await startServer({port,bridge,token});client=new Client({name:'track-chain-read-foundation-offline',version:'1'});const transport=new StreamableHTTPClientTransport(new URL('http://127.0.0.1:'+port+'/mcp'),{requestInit:{headers}});owned=ownedSession(client,transport);await client.connect(transport);
  const tools=(await client.listTools()).tools;assert.deepEqual(tools,old.toolContracts);assert.equal(tools.length,189);report.toolContracts=tools;report.all189SdkContractsPreserved=true;
  const resources=(await client.listResources()).resources;assert.equal(resources.length,2);for(const r of resources){const got=await client.readResource({uri:r.uri});assert.ok(got.contents.length);if(r.uri==='bitwig://capabilities')assert.deepEqual(JSON.parse(got.contents[0].text),await json(join(dev,'docs/api-inventory.json')));}
  assert.equal((await fetch('http://127.0.0.1:'+port+'/version',{headers}).then(r=>r.json())).buildId,build.buildId);
  for(const request of old.offlineReceipts.map(r=>r.request)){const result=(await owned.client.callTool(request)).structuredContent;assert.equal(result.error.code,'EXTENSION_NOT_CONNECTED');assert.equal(result.executed,false);assert.equal(result.verified,false);report.offlineReceipts.push({request,result});}
  assert.equal(bridge.socket,null);assert.equal(bridge.pending.size,0);report.nativeNetworkConnectionPrevented=true;report.status='TRACK_CHAIN_BROWSER_STATE_SOURCE_ARCHIVE_SDK_OFFLINE_READBACK_PASS';
}catch(e){report.status='TRACK_CHAIN_BROWSER_STATE_READBACK_STOPPED';report.error=String(e.message).replaceAll(token,'[redacted]');process.exitCode=1;}
finally{if(owned)report.session=await owned.close();else if(client)await client.close();if(runtime)await runtime.close();report.ownTemporaryHttpServerClosed=runtime?!runtime.server.listening:true;await writeFile(join(root,'docs/TRACK_CHAIN_BROWSER_STATE_DEVELOPMENT_SNAPSHOT_20261014.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,buildId:report.buildId,tools:189,nodeTests:2956,javaTestClasses:126,offlineRejections:report.offlineReceipts.length,nativeVerified:false,...(report.error?{error:report.error}:{})}));}
