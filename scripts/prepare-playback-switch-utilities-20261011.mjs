import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const old=await json('docs/PRODUCTION_BEFORE_PLAYBACK_CURRENT_RELEASE_20261011.json'),start=await json('docs/CURRENT_RELEASE_HTTP_START.json');assert.equal(start.buildId,old.buildId);assert.equal(start.pid,177424);
for(const [from,to] of [
 ['native-production-release-tab-preflight-20261011.mjs','native-playback-release-tab-preflight-20261011.mjs'],
 ['native-production-sends-release-quit-20261011.mjs','native-playback-release-quit-20261011.mjs'],
 ['stop-owned-production-http-for-sends-20261011.ps1','stop-owned-production-http-for-playback-20261011.ps1'],
 ['install-production-sends-offline-20261011.ps1','install-playback-readback-offline-20261011.ps1'],
 ['verify-production-sends-installed-http-20261011.mjs','verify-playback-readback-installed-http-20261011.mjs']
]){
 let source=await readFile('scripts/'+from,'utf8');source=source.replaceAll('PRODUCTION_SENDS_NATIVE_TAB_PREFLIGHT','PLAYBACK_READBACK_NATIVE_TAB_PREFLIGHT').replaceAll('PRODUCTION_SENDS_NATIVE_QUIT','PLAYBACK_READBACK_NATIVE_QUIT').replaceAll('PRODUCTION_FINAL_REOPEN_LAUNCH','PRODUCTION_SENDS_NATIVE_FINAL_SAVE_READBACK');
 source=source.replaceAll('PRODUCTION_OWN_HTTP_STOP_SENDS','PRODUCTION_OWN_HTTP_STOP_PLAYBACK').replaceAll('PRODUCTION_SENDS_RELEASE_','PLAYBACK_READBACK_RELEASE_').replaceAll('PRODUCTION_SENDS_RELEASE_SWITCH','PLAYBACK_READBACK_RELEASE_SWITCH').replaceAll('PRODUCTION_SENDS_INSTALLED_HTTP','PLAYBACK_READBACK_INSTALLED_HTTP');
 if(from==='stop-owned-production-http-for-sends-20261011.ps1'){assert.ok(source.includes('175664'));source=source.replace('175664',String(start.pid)).replaceAll('b3e59eb88cdce46f8c24faa9d1f479bb2dc995ad0a65f1541414279fdef120b0',old.buildId);}
 await writeFile('scripts/'+to,source,{flag:'wx'});
}
console.log('PLAYBACK_SWITCH_UTILITIES_PREPARED_WITH_CURRENT_F9BA_NATIVE_SCOPE');
