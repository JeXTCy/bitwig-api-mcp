import {readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..');
const prepared=JSON.parse(await readFile(join(root,'docs/REMOTE_PAGES_ARRAY_CAS_RELEASE_PREPARED_20261011.json'),'utf8'));
function replaceOnce(text,before,after){assert.equal(text.split(before).length,2,'Unbekannte Treiberquelle: '+before);return text.replace(before,after);}
let runtime=await readFile(join(root,'scripts/verify-remote-pages-runtime.mjs'),'utf8');
runtime=replaceOnce(runtime,'docs/REMOTE_PAGES_RUNTIME_20261011.json','docs/REMOTE_PAGES_ARRAY_CAS_RUNTIME_20261011.json');
runtime=replaceOnce(runtime,"const importRelease=p=>",`assert.equal(release.buildId,'${prepared.buildId}','Korrigierter Kandidat noch nicht als aktueller Release ausgewählt');\nconst importRelease=p=>`);
await writeFile(join(root,'scripts/verify-remote-pages-array-cas-runtime.mjs'),runtime,{flag:'wx'});
let native=await readFile(join(root,'scripts/test-remote-pages-native.mjs'),'utf8');
native=replaceOnce(native,'docs/REMOTE_PAGES_RUNTIME_20261011.json','docs/REMOTE_PAGES_ARRAY_CAS_RUNTIME_20261011.json');
native=replaceOnce(native,'docs/REMOTE_PAGES_NATIVE_20261011.json','docs/REMOTE_PAGES_ARRAY_CAS_NATIVE_20261011.json');
native=replaceOnce(native,'const load=p=>',`assert.equal(release.buildId,'${prepared.buildId}','Korrigierter Kandidat noch nicht ausgewählt');\nassert.equal(runtime.buildId,release.buildId,'Runtimebeleg gehört zu anderem Build');\nassert.equal(runtime.status,'NATIVE_BUILD_AND_HTTP_DISCOVERY_READBACK_VERIFIED');\nconst load=p=>`);
assert.ok(native.includes('ownedRoot:ownRoot'));assert.ok(native.includes('preconditions:[{path:parameterPath,value:paramBack.value,context:paramBefore.context,observedRevision:paramBefore.observedRevision}]'));
await writeFile(join(root,'scripts/test-remote-pages-array-cas-native.mjs'),native,{flag:'wx'});
console.log(JSON.stringify({status:'GUARDED_NATIVE_RETEST_DRIVERS_PREPARED_NOT_EXECUTED',expectedBuildId:prepared.buildId,nativeTestsExecuted:false,computerUseResumed:false}));
