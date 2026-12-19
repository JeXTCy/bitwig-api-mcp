import {readFile,writeFile,mkdir,cp,copyFile} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import {resolve,join} from 'node:path';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex');
const inventory=join(root,'docs/NORMALIZED_INVOCATIONS_RUNTIME_INVENTORY.json');
const raw=await readFile(inventory),fresh=raw.toString('utf8');
if(fresh.includes('2026-10-05T16:05:11.3914098Z')){
 await writeFile(join(root,'docs/RUNTIME_INVENTORY_2026-10-05T160511Z.json'),raw,{flag:'wx'});
 const restored=Buffer.from(fresh.replace('2026-10-05T16:05:11.3914098Z','2026-10-05T15:58:40.2823346Z'));
 if(sha(restored)!=='6b0297c40afb1954ebbe0923013c547b013590a45d487aaeacd707a137a42774')throw Error('Früherer Bericht lässt sich nicht bytegenau wiederherstellen');
 await writeFile(inventory,restored);
}
const base=JSON.parse((await readFile(join(root,'docs/NORMALIZED_INVOCATIONS_CANDIDATE_BUILD_VERIFICATION.json'),'utf8')).replace(/^\uFEFF/,''));
if(sha(await readFile(base.archive))!==base.archiveSha256)throw Error('Basisarchiv verändert');
const manifestPath=join(root,'docs/SCENE_NAME_PACKAGE_MANIFEST.json'),manifestBytes=await readFile(manifestPath),manifest=JSON.parse(manifestBytes.toString().replace(/^\uFEFF/,''));
for(const entry of manifest.entries)if(sha(await readFile(entry.source))!==entry.expectedSourceSha256)throw Error('Eingefrorene Quelle verändert');
const dir=join(root,'release-candidates','safe-smoke-'+randomUUID());await mkdir(dir,{recursive:true});
for(const name of ['src','test','extension','scripts','docs'])await cp(join(base.directory,name),join(dir,name),{recursive:true});
for(const name of ['package.json','package-lock.json','.gitignore','build.ps1','install.ps1','start-test.ps1','test-bitwig-mcp.ps1'])await copyFile(join(base.directory,name),join(dir,name));
for(const name of ['logs','build'])await mkdir(join(dir,name));await copyFile(join(base.directory,'build/gson-2.13.2.jar'),join(dir,'build/gson-2.13.2.jar'));
const report={timestamp:new Date().toISOString(),status:'SAFE_SMOKE_CANDIDATE_PREPARED',directory:dir,baseDirectory:base.directory,baseBuildId:base.buildId,baseArchive:base.archive,baseArchiveSha256:base.archiveSha256,frozenManifestSha256:sha(manifestBytes),candidateInstalled:false,liveVerified:false};
await writeFile(join(root,'docs/SAFE_SMOKE_CANDIDATE_PREPARATION.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
