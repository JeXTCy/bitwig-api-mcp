import {cp,mkdir,readFile,writeFile,access} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..'),bytes=await readFile(join(root,'docs/CURRENT_RELEASE.json')),release=JSON.parse(bytes),directory=join(root,'release-candidates/snapshot-clip-content-20261009');
const sha=b=>createHash('sha256').update(b).digest('hex');
assert.equal(release.buildId,'222ff46bdabffa64456d55fde852bfad78f229037b7ba684b44c0d4b0660db89');assert.equal(sha(await readFile(release.archive)),release.archiveSha256);assert.equal(sha(await readFile(release.extensionDestination)),release.archiveSha256);
try{await access(directory);throw Error('Candidate already exists');}catch(e){if(e.code!=='ENOENT')throw e;}
await mkdir(directory);for(const name of ['src','test','extension','scripts','docs','README.md','package.json','package-lock.json','.gitignore','build.ps1'])await cp(join(release.releaseDirectory,name),join(directory,name),{recursive:true,errorOnExist:true,force:false});
await mkdir(join(directory,'build'));await mkdir(join(directory,'logs'));await cp(join(release.releaseDirectory,'build/gson-2.13.2.jar'),join(directory,'build/gson-2.13.2.jar'),{errorOnExist:true,force:false});
assert.equal(sha(await readFile(join(root,'docs/CURRENT_RELEASE.json'))),sha(bytes));
const receipt={timestamp:new Date().toISOString(),status:'ISOLATED_CURRENT_RELEASE_SOURCE_COPY',directory,predecessorBuildId:release.buildId,productionManifestSha256:sha(bytes),installedArchiveSha256:release.archiveSha256,installed:false,started:false};
await writeFile(join(directory,'docs/SNAPSHOT_CLIP_CONTENT_PREDECESSOR.json'),JSON.stringify(receipt,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify(receipt));
