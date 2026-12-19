import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {join,resolve,relative} from 'node:path';
import {createHash} from 'node:crypto';
const root=resolve(import.meta.dirname,'..'),json=async p=>JSON.parse((await readFile(join(root,p),'utf8')).replace(/^\uFEFF/,'')),sha=b=>createHash('sha256').update(b).digest('hex');
const current=await json('docs/CURRENT_RELEASE.json'),prepared=await json('docs/LAUNCHER_FILE_RELEASE_20261011.json'),runtime=await json('docs/LAUNCHER_FILE_OFFLINE_RUNTIME_20261011.json'),start=await json('docs/CURRENT_RELEASE_HTTP_START.json');
assert.equal(current.buildId,prepared.previousBuildId);assert.equal(start.buildId,current.buildId);assert.equal(start.pid,197268);assert.equal(runtime.buildId,prepared.buildId);assert.equal(runtime.offlineStartupVerified,true);assert.equal(sha(await readFile(join(root,'docs/CURRENT_RELEASE.json'))),prepared.baseManifestSha256);
await writeFile(join(root,'docs/LAUNCHER_FILE_BEFORE_CURRENT_RELEASE_20261011.json'),await readFile(join(root,'docs/CURRENT_RELEASE.json')),{flag:'wx'});
await writeFile(join(root,'docs/LAUNCHER_FILE_BEFORE_PREPARED_RELEASE_20261011.json'),await readFile(join(root,'docs/LAUNCHER_FILE_RELEASE_20261011.json')),{flag:'wx'});
const pinned={...prepared,releaseDirectory:runtime.restoredDirectory,archive:join(runtime.restoredDirectory,'dist/Bitwig-API-MCP.bwextension'),serverEntrypoint:join(runtime.restoredDirectory,'src/server.mjs'),endpoint:'http://127.0.0.1:8875/mcp',originalDevelopmentDirectory:prepared.releaseDirectory,offlineRuntimeRestorationEvidence:'docs/LAUNCHER_FILE_OFFLINE_RUNTIME_20261011.json',restoredFromReleaseDirectory:prepared.releaseDirectory,runtimeSelectionReason:'BYTE_VERIFIED_ARCHIVE_RESTORED_OFFLINE_SOURCE_AND_SDK_START',requiredDocuments:prepared.requiredDocuments.map(e=>({...e,path:join(runtime.restoredDirectory,relative(prepared.releaseDirectory,e.path))}))};
for(const e of pinned.requiredDocuments)assert.equal(sha(await readFile(e.path)),e.sha256);
assert.equal(sha(await readFile(pinned.archive)),pinned.archiveSha256);await writeFile(join(root,'docs/LAUNCHER_FILE_RELEASE_20261011.json'),JSON.stringify(pinned,null,2)+'\n');
for(const [from,to]of [
 ['stop-owned-production-http-for-playback-20261011.ps1','stop-owned-http-for-launcher-file-20261011.ps1'],
 ['install-playback-readback-offline-20261011.ps1','install-launcher-file-offline-20261011.ps1'],
 ['verify-playback-readback-installed-http-20261011.mjs','verify-launcher-file-installed-http-20261011.mjs']
]){
 let source=await readFile(join(root,'scripts',from),'utf8');
 source=source.replaceAll('PLAYBACK_READBACK_RELEASE_', 'LAUNCHER_FILE_RELEASE_').replaceAll('PLAYBACK_READBACK_INSTALLED_HTTP','LAUNCHER_FILE_INSTALLED_HTTP').replaceAll('PRODUCTION_OWN_HTTP_STOP_PLAYBACK','LAUNCHER_FILE_OWN_HTTP_STOP');
 if(from.startsWith('stop-'))source=source.replace('177424','197268').replaceAll('f9ba6e5a8ad5421e3f22550a8f0cb8667cbfe736686dea7f8b744283514af3c2',current.buildId);
 if(from.startsWith('verify-'))source=source.replace('j.tools, 80','j.tools, 83').replace('SDK_80_TOOLS','SDK_83_TOOLS');
 await writeFile(join(root,'scripts',to),source,{flag:'wx'});
}
console.log(JSON.stringify({status:'BUNDLED_RESTORED_RELEASE_SWITCH_PREPARED',buildId:pinned.buildId,previousBuildId:current.buildId,oldHttpPid:197268,installed:false}));
