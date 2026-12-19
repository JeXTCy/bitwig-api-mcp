import {readFile,writeFile} from 'node:fs/promises';
const rename=s=>s.replaceAll('LAUNCHER_FILE','NOTE_WINDOW_EXPORT');
await writeFile('scripts/checkpoint-note-window-export-20261011.ps1',rename(await readFile('scripts/checkpoint-launcher-file-20261011.ps1','utf8')).replaceAll('launcher-file-bundled-build','note-window-export-bundled-build').replaceAll('681','697'),{flag:'wx'});
await writeFile('scripts/prepare-note-window-export-release-20261011.mjs',rename(await readFile('scripts/prepare-launcher-file-release-20261011.mjs','utf8')).replaceAll('681','697').replace('sourceFilesPlusLock:165','sourceFilesPlusLock:166').replace('tools:83','tools:84').replace('examples:113','examples:114').replace('releasePurpose:',"endpoint:'http://127.0.0.1:8875/mcp',releasePurpose:"),{flag:'wx'});
await writeFile('scripts/checkpoint-note-window-export-offline-source-20261011.ps1',rename(await readFile('scripts/checkpoint-launcher-file-offline-source-20261011.ps1','utf8')),{flag:'wx'});
await writeFile('scripts/verify-note-window-export-offline-runtime-20261011.mjs',rename(await readFile('scripts/verify-launcher-file-offline-runtime-20261011.mjs','utf8')).replaceAll('listed.tools.length,83','listed.tools.length,84').replaceAll(')).size,83',' )).size,84'),{flag:'wx'});
console.log('NEW_EXPORT_CHECKPOINT_UTILITIES_PREPARED_NO_INSTALLATION');
