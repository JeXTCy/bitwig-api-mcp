import {readFile,writeFile} from 'node:fs/promises';
const sourceNames=['checkpoint-track-groups-construction-20261011.ps1','prepare-track-groups-construction-release-20261011.mjs','checkpoint-track-groups-construction-offline-source-20261011.ps1','restore-track-groups-construction-offline-source-20261011.ps1','verify-track-groups-construction-offline-runtime-20261011.mjs'];
for(const name of sourceNames){
 let text=(await readFile(new URL(name,import.meta.url),'utf8')).replaceAll('TRACK_GROUPS_CONSTRUCTION','DIRECT_PARAMETER_INCREMENT').replaceAll('track-groups-construction','direct-parameter-increment');
 text=text.replaceAll('track-groups-navigation-evidence-bundled-build-20261011.log','direct-parameter-increment-build-final-20261011.log')
  .replaceAll('723','736').replaceAll('javaNames.length,50','javaNames.length,51').replaceAll('$taskNames.Count -ne 50','$taskNames.Count -ne 51')
  .replaceAll('elf weitere','zwölf weitere').replaceAll('sourceFilesPlusLock:169','sourceFilesPlusLock:171')
  .replaceAll('tools:85','tools:86').replaceAll('examples:116','examples:117').replaceAll('javaTestClasses:50','javaTestClasses:51')
  .replaceAll('listed.tools.length,85','listed.tools.length,86').replaceAll('size,85','size,86')
  .replaceAll('BUNDLED_DEVICE_DISCOVERY_PATTERNS_CLIP_PLAY_RANGE_TRACK_GROUPS_CONSTRUCTION_IMPORT','BUNDLED_GROUP_CONSTRUCTION_AND_DIRECT_PARAMETER_INCREMENT');
 await writeFile(new URL(name.replaceAll('track-groups-construction','direct-parameter-increment'),import.meta.url),text,{flag:'wx'});
}
console.log('DIRECT_INCREMENT_CHECKPOINT_UTILITIES_PREPARED_NO_INSTALLATION');
