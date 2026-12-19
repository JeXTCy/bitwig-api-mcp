import test from 'node:test';import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';import {resolve,join} from 'node:path';
import {sendGetterLineage} from '../scripts/release-lineage.mjs';
const root=resolve(import.meta.dirname,'..'),json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
test('promotion lineage follows actual staged browser build through snapshot and getter backups to historical acceptance build',async()=>{
 const staged=await json(join(root,'docs/BROWSER_BUDGET_STAGED_RELEASE.json'));const result=await sendGetterLineage(staged,async r=>json(join(r.promotionBackup,'CURRENT_RELEASE-before.json')));
 assert.equal(result.chain.length,4);assert.equal(result.chain[0].buildId,staged.buildId);assert.equal(result.chain[1].localBuildEvidence,'docs/SESSION_SNAPSHOT_CANDIDATE_VERIFICATION.json');assert.equal(result.sendGetterRelease.localBuildEvidence,'docs/SEND_GETTER_CANDIDATE_VERIFICATION.json');assert.equal(result.priorRelease.buildId,result.sendGetterRelease.previousBuildId);assert.notEqual(result.priorRelease.buildId,staged.buildId);
});
test('latest declared installed snapshot follows its staged lineage without treating the older CURRENT_RELEASE record as current',async()=>{
 const staged=await json(join(root,'docs/SESSION_SNAPSHOT_STAGED_RELEASE.json'));const installed=await json(join(root,'docs/CURRENT_RELEASE_DEPLOYMENT_FINAL.json'));assert.equal(installed.buildId,staged.buildId);
 const result=await sendGetterLineage(staged,async r=>json(join(r.promotionBackup,'CURRENT_RELEASE-before.json')));assert.equal(result.chain.length,3);assert.equal(result.chain[0].buildId,installed.buildId);assert.equal(result.sendGetterRelease.localBuildEvidence,'docs/SEND_GETTER_CANDIDATE_VERIFICATION.json');assert.equal(result.priorRelease.buildId,result.sendGetterRelease.previousBuildId);assert.notEqual(result.sendGetterRelease.buildId,installed.buildId);
});
test('mismatched backup, missing backup, cyclic metadata and depth exhaustion fail closed',async()=>{
 const a={buildId:'a'.repeat(64),previousBuildId:'b'.repeat(64),promotionBackup:'own'},b={buildId:'b'.repeat(64),previousBuildId:a.buildId,promotionBackup:'own'};
 await assert.rejects(sendGetterLineage(a,async()=>({...b,buildId:'c'.repeat(64)})));
 await assert.rejects(sendGetterLineage({...a,promotionBackup:undefined},async()=>b));
 await assert.rejects(sendGetterLineage(a,async r=>r.buildId===a.buildId?b:a));
 await assert.rejects(sendGetterLineage(a,async()=>b,{maxDepth:1}));
});
