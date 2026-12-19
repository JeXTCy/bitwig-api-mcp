import {readFile,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..');let script=await readFile(join(root,'scripts/promote-session-snapshot-release.ps1'),'utf8');
assert.ok(script.includes('58992'));assert.ok(script.includes('2026-10-05T22:22:23.3504130Z'));
script=script.replaceAll('SESSION_SNAPSHOT','BROWSER_BUDGET').replaceAll('58992','55220').replaceAll('2026-10-05T22:22:23.3504130Z','2026-10-05T23:07:08.8947680Z');
await writeFile(join(root,'scripts/promote-browser-budget-release.ps1'),script,{flag:'wx'});
console.log(JSON.stringify({status:'BROWSER_BUDGET_EXACT_OWN_PROCESS_PROMOTION_PREPARED',pid:55220,creationUtc:'2026-10-05T23:07:08.8947680Z',executed:false,approvalRequired:true}));
