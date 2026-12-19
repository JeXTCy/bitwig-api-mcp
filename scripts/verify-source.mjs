import {readFile,readdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
const root=resolve(import.meta.dirname,'..'),hash=createHash('sha256');let files=0;
async function walk(dir){for(const entry of (await readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const path=join(dir,entry.name);if(entry.isDirectory())await walk(path);else if(/\.(java|mjs|json)$/.test(entry.name)){hash.update(path.slice(root.length));hash.update(await readFile(path));files++;}}}
await walk(join(root,'src'));await walk(join(root,'extension'));hash.update(await readFile(join(root,'package-lock.json')));
const build=JSON.parse(await readFile(join(root,'build-info.json'),'utf8')),actual=hash.digest('hex');
const report={timestamp:new Date().toISOString(),status:actual===build.buildId?'SOURCE_HASH_PASS':'SOURCE_HASH_MISMATCH',sourceHash:actual,buildId:build.buildId,filesPlusDependencyLock:files+1,note:'Source/Java-Test-/Binding-Dateien und Dependency-Lock unabhängig erneut gelesen; build-info nicht verändert. Allein kein Host-Nachweis.'};
await writeFile(join(root,'docs/SOURCE_VERIFICATION.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));if(actual!==build.buildId)process.exitCode=1;
