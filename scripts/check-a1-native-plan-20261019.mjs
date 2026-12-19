// Default is file verification only. Explicit readiness mode performs no IO effects.
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {checkA1PreparedFiles} from './a1-native-file-checks-20261019.mjs';
import {assertA1NativeReady} from './a1-native-readiness-20261019.mjs';
const root=resolve(import.meta.dirname,'..'),p=JSON.parse(await readFile(resolve(root,'docs/A1_NATIVE_G0_G7_PREPARED_PLAN_20261019.json'),'utf8'));
if(process.argv.length===3&&process.argv[2]==='--require-native-ready')assertA1NativeReady(p,JSON.parse(await readFile(resolve(root,'docs/STATUS_WIRE_CLUSTER_CURRENT_CHECKPOINT_20261016.json'),'utf8')));
else if(process.argv.length!==2)throw Error('A1_CHECK_MODE_INVALID');
console.log(JSON.stringify(await checkA1PreparedFiles(p)));
