import assert from'node:assert/strict';import{readFile,writeFile,access}from'node:fs/promises';import{resolve}from'node:path';
const root=resolve(import.meta.dirname,'..');
const adapt=s=>s.replaceAll('drafts/opencode-gap-dispatch-20261020/native-harness','drafts/bounded-observation-queue-review-20261020/native-harness').replaceAll('MCP TEST Gap Dispatch 20261020','MCP TEST Bounded Queue 20261020').replaceAll('GAP_CANDIDATE_','BOUNDED_QUEUE_').replaceAll('opencode-gap-candidate-production-20261020','opencode-bounded-queue-production-20261020').replaceAll('./gap-candidate-owned-session.mjs','./bounded-candidate-owned-session.mjs');
for(const [from,to]of [
 ['scripts/gap-candidate-owned-session.mjs','scripts/bounded-candidate-owned-session.mjs'],
 ['scripts/verify-gap-candidate-baseline.mjs','scripts/verify-bounded-candidate-baseline.mjs'],
 ['scripts/run-gap-candidate-opencode-production.mjs','scripts/run-bounded-candidate-opencode-production.mjs']]){
 const old=await readFile(resolve(root,from),'utf8'),next=adapt(old);assert.notEqual(old,next);await writeFile(resolve(root,to),next,{flag:'wx'});
}
const admission=(await readFile(resolve(root,'scripts/admit-gap2-music.mjs'),'utf8')).replaceAll('drafts/opencode-gap-dispatch-20261020/native-harness','drafts/bounded-observation-queue-review-20261020/native-harness').replaceAll('NATIVE2_PLAN.json','NATIVE_PLAN.json').replaceAll('G02_ACCEPTANCE.json','G0_ACCEPTANCE.json').replaceAll('G03_NATIVE_PROVENANCE_AUDIT.json','G0_NATIVE_PROVENANCE_AUDIT.json').replaceAll('ADMIT2_MUSIC.json','ADMIT_MUSIC.json');
await writeFile(resolve(root,'scripts/admit-bounded-music.mjs'),admission,{flag:'wx'});
for(const p of ['docs/BOUNDED_QUEUE_BASELINE_VERIFIED_20261020.json','docs/BOUNDED_QUEUE_OPENCODE_PRODUCTION_RESULT_20261020.json','logs/opencode-bounded-queue-production-20261020'])await access(resolve(root,p)).then(()=>{throw Error('NEW_TEST_ALREADY_USED');},e=>assert.equal(e.code,'ENOENT'));
console.log('NEW_APPROVED_BUILD_MUSIC_DRIVERS_READY_NOT_EXECUTED');
