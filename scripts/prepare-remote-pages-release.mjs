import {readFile,readdir,writeFile,cp,mkdir,stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..'),dev=join(root,'release-candidates/note-preflight-evidence-20261010'),sha=b=>createHash('sha256').update(b).digest('hex');
const previous=JSON.parse(await readFile(join(root,'docs/CURRENT_RELEASE.json'),'utf8')),build=JSON.parse(await readFile(join(dev,'build-info.json'),'utf8'));
const log=await readFile(join(dev,'logs/remote-pages-build-20261011.log'),'utf8');assert.match(log,/tests 819/);assert.match(log,/pass 819/);assert.match(log,/fail 0/);assert.match(log,/NoteEditGuardsTest: PASS/);assert.ok(log.includes(build.buildId));
const dir=join(root,'release-candidates','remote-pages-20261011-'+build.buildId.slice(0,12));await mkdir(dir,{recursive:false});
for(const folder of ['src','extension','test','scripts','docs','node_modules'])await cp(join(dev,folder),join(dir,folder),{recursive:true,errorOnExist:true,force:false});
for(const file of ['package.json','package-lock.json','build-info.json','README.md','.gitignore','build.ps1'])await cp(join(dev,file),join(dir,file),{errorOnExist:true,force:false});
await mkdir(join(dir,'dist'));await cp(join(dev,'dist/Bitwig-API-MCP.bwextension'),join(dir,'dist/Bitwig-API-MCP.bwextension'));
await mkdir(join(dir,'build'));await cp(join(dev,'build/gson-2.13.2.jar'),join(dir,'build/gson-2.13.2.jar'));
await mkdir(join(dir,'logs'));await cp(join(dev,'logs/remote-pages-build-20261011.log'),join(dir,'logs/remote-pages-build-20261011.log'));
for(const file of ['CAPABILITY_MATRIX.md','MCP_TOOL_INVENTORY.md','ROADMAP.md','BITWIG_API_LIMITATIONS.md'])await cp(join(root,file),join(dir,file));
let files=0;const hash=createHash('sha256');async function walk(path){for(const e of(await readdir(path,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const p=join(path,e.name);if(e.isDirectory())await walk(p);else if(/\.(java|mjs|json)$/.test(e.name)){const bytes=await readFile(p);assert.equal(sha(bytes),sha(await readFile(join(dev,p.slice(dir.length+1)))));hash.update(p.slice(dir.length));hash.update(bytes);files++;}}}
await walk(join(dir,'src'));await walk(join(dir,'extension'));hash.update(await readFile(join(dir,'package-lock.json')));assert.equal(hash.digest('hex'),build.buildId);
const archive=join(dir,'dist/Bitwig-API-MCP.bwextension'),archiveBytes=await readFile(archive),required=[];
for(const r of previous.requiredDocuments){const p=join(dir,r.path.slice(previous.releaseDirectory.length+1));const b=await readFile(p);required.push({path:p,sha256:sha(b),bytes:b.length});}
const manifest={schemaVersion:1,status:'CURRENT_RELEASE_LOCALLY_VERIFIED',preparedAt:new Date().toISOString(),endpoint:previous.endpoint,releasePurpose:'UNIVERSAL_INFRASTRUCTURE_REMOTE_CONTROL_PAGES',previousBuildId:previous.buildId,buildId:build.buildId,releaseDirectory:dir,archive,archiveSha256:sha(archiveBytes),archiveBytes:archiveBytes.length,immutableCheckpoint:archive,serverEntrypoint:join(dir,'src/server.mjs'),serverEntrypointSha256:sha(await readFile(join(dir,'src/server.mjs'))),dependencyLockSha256:sha(await readFile(join(dir,'package-lock.json'))),sourceFilesPlusLock:files+1,sdkVersion:build.sdkVersion,tools:93,resources:2,examples:127,nodeTests:819,javaTestClasses:54,javaTestClassNames:[...previous.javaTestClassNames,'RemoteControlScopesTest'],requiredDocuments:required,extensionDestination:previous.extensionDestination,expectedInstalledBeforeSha256:previous.archiveSha256,fallbackArchive:previous.archive,fallbackArchiveSha256:previous.archiveSha256,installed:false,nativeVerified:false,loadedInBitwig:false,fullGoalComplete:false,installationScope:'NOT_INSTALLED',candidateEvidence:'docs/REMOTE_PAGES_RELEASE_PREPARED_20261011.json',cliLifecycleVerificationEvidence:null};
await writeFile(join(root,'docs/REMOTE_PAGES_RELEASE_PREPARED_20261011.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({buildId:build.buildId,directory:dir,sourceFilesVerified:files,archiveSha256:manifest.archiveSha256,bytes:archiveBytes.length,installed:false}));
