import {cp,mkdir,readFile,writeFile,access} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
import {execFileSync} from 'node:child_process';
const root=resolve(import.meta.dirname,'..'),manifestPath=join(root,'docs/CURRENT_RELEASE.json');
const manifestBytes=await readFile(manifestPath),base=JSON.parse(manifestBytes);
if(base.buildId!=='95354bf1b799b47ca73999f1552d7daab9ecf541a44d2d13505920a25f3addb6')throw Error('Unexpected predecessor');
execFileSync(process.execPath,[join(root,'scripts/check-current-release.mjs')],{cwd:root,stdio:'inherit'});
const directory=join(root,'release-candidates/note-cell-readback-20261009');
try{await access(directory);throw Error('Candidate already exists');}catch(e){if(e.code!=='ENOENT')throw e;}
await mkdir(directory);
for(const name of ['src','test','extension','scripts','docs','README.md','package.json','package-lock.json','.gitignore','build.ps1'])await cp(join(base.releaseDirectory,name),join(directory,name),{recursive:true,errorOnExist:true,force:false});
await mkdir(join(directory,'build'));await mkdir(join(directory,'logs'));
await cp(join(base.releaseDirectory,'build/gson-2.13.2.jar'),join(directory,'build/gson-2.13.2.jar'),{errorOnExist:true,force:false});
const hash=b=>createHash('sha256').update(b).digest('hex');
const report={timestamp:new Date().toISOString(),status:'ISOLATED_SOURCE_COPY',directory,predecessorBuildId:base.buildId,manifestSha256:hash(manifestBytes),productionManifestUnchanged:hash(await readFile(manifestPath))===hash(manifestBytes),installed:false,started:false};
await writeFile(join(directory,'docs/NOTE_CELL_PREDECESSOR.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify(report));
