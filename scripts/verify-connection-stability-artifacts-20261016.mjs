import assert from 'node:assert/strict';
import {readFile,writeFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
import {once} from 'node:events';
import {Client} from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import {createService,createMcp} from '../release-candidates/note-preflight-evidence-20261010/src/server.mjs';
import {createContractApp,mountProtocolErrorHandler} from '../release-candidates/note-preflight-evidence-20261010/src/error-contract-protocol.mjs';
import {mountMcpSessions} from '../release-candidates/note-preflight-evidence-20261010/src/error-contract-sessions.mjs';
import {ownedTransport,ownedSession} from '../release-candidates/note-preflight-evidence-20261010/scripts/owned-session.mjs';

const root=resolve('release-candidates/note-preflight-evidence-20261010'),json=async p=>JSON.parse(await readFile(p,'utf8')),sha=b=>createHash('sha256').update(b).digest('hex');
const prior=await json('docs/STATUS_WIRE_CLUSTER_SOURCE_REGISTRY_READBACK_20261016.json'),baseline=await json('docs/CONNECTION_STABILITY_BASELINE_20261016.json'),build=await json(join(root,'build-info.json'));
const sourceHash=createHash('sha256'),sources=[];
async function walk(dir){for(const e of (await readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const path=join(dir,e.name);if(e.isDirectory())await walk(path);else if(/\.(java|mjs|json)$/.test(e.name)){const bytes=await readFile(path);sourceHash.update(path.slice(root.length));sourceHash.update(bytes);sources.push({path,sha256:sha(bytes),bytes:bytes.length});}}}
await walk(join(root,'src'));await walk(join(root,'extension'));
const lock=await readFile(join(root,'package-lock.json'));sourceHash.update(lock);assert.equal(sourceHash.digest('hex'),build.buildId);assert.equal(sha(lock),prior.lockSha256);
const protectedFiles=[];
for(const f of baseline.files){const bytes=await readFile(f.path);assert.equal(sha(bytes),f.sha256,f.path);assert.equal(bytes.length,f.bytes);protectedFiles.push({path:f.path,sha256:sha(bytes)});}
const olderSeal=await json('docs/STATUS_WIRE_NATIVE_DISCONNECT_HOLD_20261016.json');assert.equal(sha(await readFile(olderSeal.bridgePath)),olderSeal.bridgeSha256);
let nativeCalls=0;const bridge={connected:false,compatible:false,state:null,call(){nativeCalls++;throw Error('No native bridge permitted in metadata verification');}};
const service=createService(bridge),app=createContractApp({port:0}),sessions=mountMcpSessions(app,()=>createMcp(service));mountProtocolErrorHandler(app);
const http=app.listen(0,'127.0.0.1');await once(http,'listening');
const client=new Client({name:'offline-stability-registry-verifier',version:'1'}),transport=ownedTransport(new URL('http://127.0.0.1:'+http.address().port+'/mcp')),owned=ownedSession(client,transport);
let tools=[],resources=[],closed;
try{
  await client.connect(transport);let cursor;
  do{const page=await client.listTools(cursor?{cursor}:{});tools.push(...page.tools);cursor=page.nextCursor;}while(cursor);
  do{const page=await client.listResources(cursor?{cursor}:{});resources.push(...page.resources);cursor=page.nextCursor;}while(cursor);
  assert.deepEqual(tools,prior.toolContracts);assert.deepEqual(resources,prior.resources);assert.equal(tools.length,191);assert.equal(resources.length,2);
  assert.equal(new Set(tools.map(x=>x.name)).size,191);assert.equal(nativeCalls,0);
  closed=await owned.close();assert.equal(closed.unresolvedRequests,0);assert.equal(closed.ownSessionTerminated,true);
}finally{await client.close();await sessions.close();await new Promise(resolve=>http.close(resolve));}
const archive=await readFile(join(root,'dist/Bitwig-API-MCP.bwextension'));
const result={timestamp:new Date().toISOString(),status:'SOURCE_LOCK_PROTECTED_FILES_AND_ACTUAL_SDK_REGISTRY_VERIFIED',candidateBuildId:build.buildId,sourceFilesPlusLock:sources.length+1,sourceFiles:sources,lockSha256:sha(lock),changedSources:sources.filter(x=>{const p=baseline.sourceFiles.find(y=>resolve(y.path)===x.path);return !p||p.actual!==x.sha256;}),archiveSha256:sha(archive),archiveBytes:archive.length,toolCount:tools.length,toolContractsSha256:sha(JSON.stringify(tools)),toolContractsUnchanged:true,resourcesUnchanged:true,resourceCount:resources.length,protectedFiles,metadataSession:closed,temporaryHttpServerClosed:true,nativeBridgeCalls:nativeCalls,candidateInstalled:false,nativeCandidateVerified:false,fullGoalComplete:false,secondBrainSynced:false};
await writeFile(process.argv[2]??'docs/CONNECTION_STABILITY_ARTIFACTS_VERIFIED_20261016.json',JSON.stringify(result,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({...result,sourceFiles:undefined,changedSources:result.changedSources.map(x=>x.path)}));
