import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
for(const [from,to] of [
 ['checkpoint-production-sends-20261011.ps1','checkpoint-playback-readback-20261011.ps1'],
 ['checkpoint-production-sends-offline-source-20261011.ps1','checkpoint-playback-readback-offline-source-20261011.ps1'],
 ['verify-production-sends-offline-runtime-20261011.mjs','verify-playback-readback-offline-runtime-20261011.mjs']
]){let text=await readFile('scripts/'+from,'utf8');assert.ok(text.includes('PRODUCTION_SENDS'));text=text.replaceAll('PRODUCTION_SENDS','PLAYBACK_READBACK').replaceAll('production-sends-final-build','playback-package-full-build');if(from==='checkpoint-production-sends-20261011.ps1')text=text.replaceAll('626','633');await writeFile('scripts/'+to,text,{flag:'wx'});}
console.log('PLAYBACK_RELEASE_UTILITIES_PREPARED');
