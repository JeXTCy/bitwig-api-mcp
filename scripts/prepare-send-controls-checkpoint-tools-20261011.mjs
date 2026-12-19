import {readFile,writeFile} from 'node:fs/promises';
const names=['checkpoint-direct-parameter-increment-20261011.ps1','prepare-direct-parameter-increment-release-20261011.mjs','checkpoint-direct-parameter-increment-offline-source-20261011.ps1','restore-direct-parameter-increment-offline-source-20261011.ps1','verify-direct-parameter-increment-offline-runtime-20261011.mjs'];
for(const name of names){
 let text=(await readFile(new URL(name,import.meta.url),'utf8')).replaceAll('DIRECT_PARAMETER_INCREMENT','SEND_CONTROLS').replaceAll('direct-parameter-increment','send-controls');
 text=text.replaceAll('736','751').replaceAll('javaNames.length,51','javaNames.length,52').replaceAll('$taskNames.Count -ne 51','$taskNames.Count -ne 52').replaceAll('zwölf weitere','dreizehn weitere').replaceAll('sourceFilesPlusLock:171','sourceFilesPlusLock:174').replaceAll('tools:86','tools:87').replaceAll('examples:117','examples:119').replaceAll('javaTestClasses:51','javaTestClasses:52').replaceAll('listed.tools.length,86','listed.tools.length,87').replaceAll('size,86','size,87');
 await writeFile(new URL(name.replaceAll('direct-parameter-increment','send-controls'),import.meta.url),text,{flag:'wx'});
}
console.log('SEND_CONTROLS_CHECKPOINT_UTILITIES_PREPARED_NO_INSTALLATION');
