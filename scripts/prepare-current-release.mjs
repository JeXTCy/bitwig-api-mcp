import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex');
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const build=await json(join(root,'docs/RESET_CANDIDATE_BUILD_VERIFICATION.json'));
const selected=await json(join(root,'docs/CURRENT_RELEASE.json')).catch(e=>{if(e.code==='ENOENT')return null;throw e;});
assert.ok(!selected||selected.buildId===build.buildId,'Historischer Reset-Selektor darf einen neueren aktiven Release nicht ersetzen. Neuen Kandidaten separat mit Vorwerthash prüfen.');
const final=await json(join(root,'docs/RESET_FINAL_VERIFICATION.json'));
assert.equal(final.status,'RESET_FINAL_LOCAL_READBACK_PASS');assert.equal(final.buildId,build.buildId);
assert.equal(sha(await readFile(build.archive)),build.archiveSha256);
const requiredDocuments=[];
for(const e of final.requiredDocuments){const path=join(build.directory,e.path);assert.equal(sha(await readFile(path)),e.sha256);requiredDocuments.push({...e,path});}
const manifest={schemaVersion:1,status:'CURRENT_RELEASE_LOCALLY_VERIFIED',preparedAt:new Date().toISOString(),buildId:build.buildId,releaseDirectory:build.directory,archive:build.archive,archiveSha256:build.archiveSha256,archiveBytes:build.archiveBytes,serverEntrypoint:join(build.directory,'src/server.mjs'),serverEntrypointSha256:sha(await readFile(join(build.directory,'src/server.mjs'))),dependencyLockSha256:sha(await readFile(join(build.directory,'package-lock.json'))),sourceFilesPlusLock:115,sdkVersion:'1.32.0',tools:71,examples:86,nodeTests:329,javaTestClasses:25,requiredDocuments,expectedInstalledBeforeSha256:'aedcbf6811def2018bce600b07a0636bd1c4263b79c5ecd8814379494ed1f630',extensionDestination:'C:/Users/JeXTCy-Razer/Documents/Bitwig Studio/Extensions/Bitwig-API-MCP.bwextension',endpoint:'http://127.0.0.1:8875/mcp',installationEvidence:'docs/CURRENT_RELEASE_INSTALLATION.json',httpEvidence:'docs/CURRENT_RELEASE_HTTP_START.json',loadedInBitwigAtPreparation:false,fullGoalComplete:false,oldPackage:'docs/SCENE_NAME_PACKAGE_MANIFEST.json',oldPackagePolicy:'Preserve old manifest and source files. A later intentional installation changes its expected target; the old installer must then fail its existing target hash guard.'};
await writeFile(join(root,'docs/CURRENT_RELEASE.json'),JSON.stringify(manifest,null,2)+'\n');console.log(JSON.stringify({status:manifest.status,buildId:manifest.buildId,tools:manifest.tools,installationEvidence:manifest.installationEvidence}));
