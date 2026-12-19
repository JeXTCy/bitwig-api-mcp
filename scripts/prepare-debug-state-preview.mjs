import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir,cp,readdir} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import {resolve,join,relative} from 'node:path';

const root=resolve(import.meta.dirname,'..');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const json=async path=>JSON.parse((await readFile(path,'utf8')).replace(/^\uFEFF/,''));
const staged=await json(join(root,'docs/BROWSER_BUDGET_STAGED_RELEASE.json'));
const output=join(root,'docs/DEBUG_STATE_SOURCE_PREVIEW_SELECTION.json');
if(process.argv.includes('--refresh-prepared')){
 const previous=await json(output);assert.equal(previous.status,'DEBUG_STATE_ISOLATED_SOURCE_PREVIEW_PREPARED');
 await cp(output,join(root,'docs','DEBUG_STATE_SOURCE_PREVIEW_SELECTION_BEFORE_'+randomUUID()+'.json'),{errorOnExist:true});
}
assert.equal(staged.buildId,'79be290cfaefe9030058b556e37bc6634861fba14bfe5766bb08290433aa2e9e');
assert.equal(sha(await readFile(staged.serverEntrypoint)),staged.serverEntrypointSha256);
assert.equal(sha(await readFile(staged.archive)),staged.archiveSha256);
const directory=join(root,'drafts/debug-state','preview-'+randomUUID());
await mkdir(directory,{recursive:true});
await cp(join(staged.releaseDirectory,'src'),join(directory,'src'),{recursive:true,errorOnExist:true});
await mkdir(join(directory,'docs'));
for(const file of ['package.json','package-lock.json','docs/api-inventory.json'])await cp(join(staged.releaseDirectory,file),join(directory,file),{errorOnExist:true});
await cp(join(root,'drafts/debug-state/debug-state.mjs'),join(directory,'src/debug-state.mjs'),{errorOnExist:true});
let server=await readFile(join(directory,'src/server.mjs'),'utf8');
const replace=(from,to)=>{assert.equal(server.split(from).length,2,'Patch muss genau einen Anker treffen');server=server.replace(from,to);};
replace("import {createSemanticFeed} from './semantic-events/feed.mjs';","import {createSemanticFeed} from './semantic-events/feed.mjs';\nimport {createDebugDiagnostics} from './debug-state.mjs';");
replace("  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid port');","  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid port');\n  if(bridge instanceof Bridge)throw new Error('SOURCE_PREVIEW_REQUIRES_INJECTED_BRIDGE');");
replace("  app.get('/debug/state', (_req, res) => res.json({ connected: bridge.connected, state: bridge.state, lastEvent: bridge.lastEvent, pendingCommands: service.serial.pending }));","  app.get('/debug/state', (_req, res) => {res.set('Cache-Control','no-store');res.json(debugDiagnostics.snapshot());});");
replace("  const semanticFeed=createSemanticFeed({bridge,service,stream:semanticEvents});","  const semanticFeed=createSemanticFeed({bridge,service,stream:semanticEvents});\n  const debugDiagnostics=createDebugDiagnostics({bridge,service,cache:semanticEvents,feed:semanticFeed,port,buildInfo,latestProtocolVersion:LATEST_PROTOCOL_VERSION,supportedProtocolVersions:SUPPORTED_PROTOCOL_VERSIONS});");
replace("close: async () => { bridge.close?.();","close: async () => { debugDiagnostics.close(); bridge.close?.();");
await writeFile(join(directory,'src/server.mjs'),server);
async function files(dir){const result=[];for(const e of await readdir(dir,{withFileTypes:true})){const p=join(dir,e.name);if(e.isDirectory())result.push(...await files(p));else result.push(p);}return result;}
const source=[];for(const path of (await files(join(directory,'src'))).concat(join(directory,'package-lock.json')).sort())source.push({path:relative(directory,path).replaceAll('\\','/'),sha256:sha(await readFile(path))});
const previewBuildId=sha(JSON.stringify(source));
await writeFile(join(directory,'build-info.json'),JSON.stringify({version:'0.1.0',buildId:previewBuildId,preview:true,nativeVerified:false,baseBuildId:staged.buildId,sourceFiles:source.length,sdkVersion:staged.sdkVersion},null,2)+'\n');
const selection={schemaVersion:1,status:'DEBUG_STATE_ISOLATED_SOURCE_PREVIEW_PREPARED',preparedAt:new Date().toISOString(),directory,previewBuildId,baseBuildId:staged.buildId,source,previewEntrypointGuard:'SOURCE_PREVIEW_REQUIRES_INJECTED_BRIDGE',productionSourceChanged:false,candidateInstalled:false,nativeVerified:false};
await writeFile(output,JSON.stringify(selection,null,2)+'\n',{flag:process.argv.includes('--refresh-prepared')?'w':'wx'});
console.log(JSON.stringify({status:selection.status,directory,previewBuildId,sourceFiles:source.length}));
