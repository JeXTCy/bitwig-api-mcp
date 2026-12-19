import {cp,mkdir,readFile,writeFile,access,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..'),parent=join(root,'release-candidates/value-read-evidence-20261009'),directory=join(root,'release-candidates/snapshot-alias-absence-20261009');
const sha=b=>createHash('sha256').update(b).digest('hex');
const proof=JSON.parse(await readFile(join(root,'docs/VALUE_READ_CANDIDATE_VERIFICATION.json')));
assert.equal(proof.status,'VALUE_READ_CANDIDATE_BUILD_ARCHIVE_AND_UNCHANGED_PRODUCTION_PASS');
assert.equal(sha(await readFile(proof.archive)),proof.archiveSha256);
const hash=createHash('sha256');let files=0;
async function walk(dir){for(const e of (await readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const p=join(dir,e.name);if(e.isDirectory())await walk(p);else if(/\.(java|mjs|json)$/.test(e.name)){hash.update(p.slice(parent.length));hash.update(await readFile(p));files++;}}}
await walk(join(parent,'src'));await walk(join(parent,'extension'));hash.update(await readFile(join(parent,'package-lock.json')));assert.equal(hash.digest('hex'),proof.candidateBuildId);assert.equal(files+1,129);
try{await access(directory);throw Error('Candidate already exists');}catch(e){if(e.code!=='ENOENT')throw e;}
const manifestBytes=await readFile(join(root,'docs/CURRENT_RELEASE.json'));
await mkdir(directory);
for(const name of ['src','test','extension','scripts','docs','README.md','package.json','package-lock.json','.gitignore','build.ps1'])await cp(join(parent,name),join(directory,name),{recursive:true,errorOnExist:true,force:false});
await mkdir(join(directory,'build'));await mkdir(join(directory,'logs'));
await cp(join(parent,'build/gson-2.13.2.jar'),join(directory,'build/gson-2.13.2.jar'),{errorOnExist:true,force:false});
assert.equal(sha(await readFile(join(root,'docs/CURRENT_RELEASE.json'))),sha(manifestBytes));
const report={timestamp:new Date().toISOString(),status:'ISOLATED_VERIFIED_PREDECESSOR_SOURCE_COPY',directory,predecessorBuildId:proof.candidateBuildId,sourceFilesPlusLock:129,productionManifestSha256:sha(manifestBytes),installed:false,started:false};
await writeFile(join(directory,'docs/SNAPSHOT_ALIAS_PREDECESSOR.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify(report));
