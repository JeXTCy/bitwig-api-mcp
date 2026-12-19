import {readFile,writeFile} from 'node:fs/promises';
const names=['checkpoint-production-file-clips-final-20261011.ps1','prepare-production-file-clips-final-release-20261011.mjs','checkpoint-production-file-clips-final-offline-source-20261011.ps1','restore-production-file-clips-final-offline-source-20261011.ps1','verify-production-file-clips-final-offline-runtime-20261011.mjs'];
for(const name of names){
 const original=await readFile(new URL(name,import.meta.url),'utf8');
 const text=original.replaceAll('PRODUCTION_FILE_CLIPS_FINAL','TRANSPORT_CANCELLATION').replaceAll('production-file-clips-final','transport-cancellation').replaceAll('767','774').replace('BUNDLED_DEVICE_DISCOVERY_PATTERNS_CLIP_PLAY_RANGE_TRANSPORT_CANCELLATION_IMPORT','BUNDLED_PRODUCTION_AND_TRANSPORT_CANCELLATION');
 await writeFile(new URL(name.replaceAll('production-file-clips-final','transport-cancellation'),import.meta.url),text,{flag:'wx'});
}
console.log('TRANSPORT_CANCELLATION_CHECKPOINT_UTILITIES_CREATED_NO_INSTALLATION');
