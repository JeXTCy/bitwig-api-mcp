import {readFile,readdir,writeFile,cp,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..'),dev=join(root,'release-candidates/note-preflight-evidence-20261010'),sha=b=>createHash('sha256').update(b).digest('hex');
const previous=JSON.parse(await readFile(join(root,'docs/CURRENT_RELEASE.json'),'utf8')),build=JSON.parse(await readFile(join(dev,'build-info.json'),'utf8'));
const logName='browser-result-paging-build-20261011.log',log=await readFile(join(dev,'logs',logName),'utf8');
assert.match(log,/ℹ tests 864/);assert.match(log,/ℹ pass 864/);assert.match(log,/ℹ fail 0/);assert.match(log,/NoteInputConfigurationTest PASS checks=246 receipts=65/);assert.match(log,/MidiNoteLifecycleTest PASS checks=279 receipts=78/);assert.match(log,/TransportNavigationTest PASS checks=128 receipts=38/);assert.match(log,/DrumPadMixTest PASS checks=142 receipts=53/);assert.match(log,/"tools":126,"examples":164/);assert.match(log,/DrumPadControlTest PASS checks=183 receipts=53/);assert.match(log,/CursorDeviceControlsTest PASS checks=\d+ receipts=\d+/);assert.match(log,/BrowserResultsTest PASS \d+ checks, \d+ dispatcher receipts/);assert.match(log,/BrowserFiltersTest PASS 147 checks, 57 dispatcher receipts/);assert.match(log,/BrowserResultPagingTest PASS 187 checks, 33 dispatcher receipts/);assert.ok(log.includes(build.buildId));
const buildScript=await readFile(join(dev,'build.ps1'),'utf8'),graphTests=await readFile(join(dev,'extension/src/test/java/de/jextcy/bitwigmcp/GraphTest.java'),'utf8');
const top=[...new Set([...buildScript.matchAll(/de\.jextcy\.bitwigmcp\.(\w+Test)\b/g),...buildScript.matchAll(/\b(\w+Test)\s*=\s*'/g)].map(m=>m[1]))];
const reachable=new Set([...top,...[...graphTests.matchAll(/\b(\w+Test)\.run\(/g)].map(m=>m[1])]);
const javaTestClassNames=[...new Set([...log.matchAll(/^(\w+Test):? PASS\b/gm)].map(m=>m[1]))];
for(const name of javaTestClassNames)assert.ok(reachable.has(name),'Kein Build-Einstieg für '+name);
assert.equal(javaTestClassNames.length,65);assert.deepEqual([...javaTestClassNames].sort(),[...previous.javaTestClassNames,'NoteInputConfigurationTest','MidiNoteLifecycleTest','TransportNavigationTest','ProjectMixTest','GrooveProfileTest','DrumPadMixTest','DrumPadControlTest','CursorDeviceControlsTest','BrowserResultsTest','BrowserFiltersTest','BrowserResultPagingTest'].sort());
const dir=join(root,'release-candidates','browser-result-paging-20261011-'+build.buildId.slice(0,12));await mkdir(dir,{recursive:false});
for(const folder of ['src','extension','test','scripts','docs','node_modules'])await cp(join(dev,folder),join(dir,folder),{recursive:true,errorOnExist:true,force:false});
for(const file of ['package.json','package-lock.json','build-info.json','README.md','.gitignore','build.ps1'])await cp(join(dev,file),join(dir,file),{errorOnExist:true,force:false});
await mkdir(join(dir,'dist'));await cp(join(dev,'dist/Bitwig-API-MCP.bwextension'),join(dir,'dist/Bitwig-API-MCP.bwextension'));
await mkdir(join(dir,'build'));await cp(join(dev,'build/gson-2.13.2.jar'),join(dir,'build/gson-2.13.2.jar'));
await mkdir(join(dir,'logs'));await cp(join(dev,'logs',logName),join(dir,'logs',logName));
for(const file of ['CAPABILITY_MATRIX.md','MCP_TOOL_INVENTORY.md','ROADMAP.md','BITWIG_API_LIMITATIONS.md'])await cp(join(root,file),join(dir,file));
let files=0;const hash=createHash('sha256');
async function walk(path){for(const e of(await readdir(path,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const p=join(path,e.name);if(e.isDirectory())await walk(p);else if(/\.(java|mjs|json)$/.test(e.name)){const bytes=await readFile(p);assert.equal(sha(bytes),sha(await readFile(join(dev,p.slice(dir.length+1)))));hash.update(p.slice(dir.length));hash.update(bytes);files++;}}}
await walk(join(dir,'src'));await walk(join(dir,'extension'));hash.update(await readFile(join(dir,'package-lock.json')));assert.equal(hash.digest('hex'),build.buildId);
const archive=join(dir,'dist/Bitwig-API-MCP.bwextension'),bytes=await readFile(archive),required=[];
for(const r of previous.requiredDocuments){const p=join(dir,r.path.slice(previous.releaseDirectory.length+1)),b=await readFile(p);required.push({path:p,sha256:sha(b),bytes:b.length});}
const manifest={schemaVersion:1,status:'CURRENT_RELEASE_LOCALLY_VERIFIED',preparedAt:new Date().toISOString(),endpoint:previous.endpoint,releasePurpose:'UNIVERSAL_INFRASTRUCTURE_SEQUENTIAL_BROWSER_RESULT_PAGING',previousBuildId:previous.buildId,buildId:build.buildId,releaseDirectory:dir,archive,archiveSha256:sha(bytes),archiveBytes:bytes.length,immutableCheckpoint:archive,serverEntrypoint:join(dir,'src/server.mjs'),serverEntrypointSha256:sha(await readFile(join(dir,'src/server.mjs'))),dependencyLockSha256:sha(await readFile(join(dir,'package-lock.json'))),sourceFilesPlusLock:files+1,sdkVersion:build.sdkVersion,tools:126,resources:2,examples:164,nodeTests:864,javaTestClasses:65,javaTestClassNames,requiredDocuments:required,extensionDestination:previous.extensionDestination,expectedInstalledBeforeSha256:previous.archiveSha256,fallbackArchive:previous.archive,fallbackArchiveSha256:previous.archiveSha256,installed:false,nativeVerified:false,loadedInBitwig:false,fullGoalComplete:false,installationScope:'NOT_INSTALLED',candidateEvidence:'docs/BROWSER_RESULT_PAGING_RELEASE_PREPARED_20261011.json',cliLifecycleVerificationEvidence:null};
await writeFile(join(root,manifest.candidateEvidence),JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({buildId:build.buildId,directory:dir,sourceFilesVerified:files,archiveSha256:manifest.archiveSha256,bytes:bytes.length,nodeTests:864,javaTestClasses:65,installed:false}));
