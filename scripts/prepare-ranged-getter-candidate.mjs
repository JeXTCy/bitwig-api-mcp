import {cp,mkdir,readFile,writeFile,access} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..'),bytes=await readFile(join(root,'docs/CURRENT_RELEASE.json')),release=JSON.parse(bytes),directory=join(root,'release-candidates/ranged-getter-20261010');
const sha=b=>createHash('sha256').update(b).digest('hex');
assert.equal(release.buildId,'85add6d1408a16b885e4e9d2ea5b52758ad473b87a2cc670820b770a3e7872d5');assert.equal(sha(await readFile(release.archive)),release.archiveSha256);assert.equal(sha(await readFile(release.extensionDestination)),release.archiveSha256);
try{await access(directory);throw Error('Candidate already exists');}catch(e){if(e.code!=='ENOENT')throw e;}
await mkdir(directory);for(const name of ['src','test','extension','scripts','docs','README.md','package.json','package-lock.json','.gitignore','build.ps1'])await cp(join(release.releaseDirectory,name),join(directory,name),{recursive:true,errorOnExist:true,force:false});
await mkdir(join(directory,'build'));await mkdir(join(directory,'logs'));await cp(join(release.releaseDirectory,'build/gson-2.13.2.jar'),join(directory,'build/gson-2.13.2.jar'),{errorOnExist:true,force:false});
assert.equal(sha(await readFile(join(root,'docs/CURRENT_RELEASE.json'))),sha(bytes));
const receipt={timestamp:new Date().toISOString(),status:'ISOLATED_CURRENT_RELEASE_SOURCE_COPY',directory,predecessorBuildId:release.buildId,productionManifestSha256:sha(bytes),installedArchiveSha256:release.archiveSha256,installed:false,started:false};
await writeFile(join(directory,'docs/RANGED_GETTER_PREDECESSOR.json'),JSON.stringify(receipt,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify(receipt));
