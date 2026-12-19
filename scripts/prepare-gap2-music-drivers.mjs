import assert from 'node:assert/strict';
import {readFile,writeFile,access} from 'node:fs/promises';
import {resolve} from 'node:path';
const root=resolve(import.meta.dirname,'..');
for(const p of ['docs/GAP_CANDIDATE_BASELINE_VERIFIED_20261020.json','docs/GAP_CANDIDATE_OPENCODE_PRODUCTION_RESULT_20261020.json','logs/opencode-gap-candidate-production-20261020'])
 await access(resolve(root,p)).then(()=>{throw Error('PRIOR_ATTEMPT_EXISTS');},e=>assert.equal(e.code,'ENOENT'));
for(const [from,to]of [
 ['gap-candidate-owned-session.mjs','gap2-candidate-owned-session.mjs'],
 ['verify-gap-candidate-baseline.mjs','verify-gap2-candidate-baseline.mjs'],
 ['run-gap-candidate-opencode-production.mjs','run-gap2-candidate-opencode-production.mjs']]){
 const source=await readFile(resolve(root,'scripts',from),'utf8');
 const next=source.replaceAll('native-harness/G0_ACCEPTANCE.json','native-harness/G02_ACCEPTANCE.json')
 .replaceAll('./gap-candidate-owned-session.mjs','./gap2-candidate-owned-session.mjs')
 .replaceAll('native-harness/NATIVE_PLAN.json','native-harness/NATIVE2_PLAN.json')
 .replaceAll('GAP_CANDIDATE_NATIVE_BRIDGE_20261020.ndjson','GAP_CANDIDATE_NATIVE2_BRIDGE_20261020.ndjson');
 assert.notEqual(next,source);await writeFile(resolve(root,'scripts',to),next,{flag:'wx'});
}
console.log('CURRENT_G02_AND_NATIVE2_DRIVERS_PREPARED');
