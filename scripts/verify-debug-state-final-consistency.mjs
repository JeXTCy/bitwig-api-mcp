import assert from 'node:assert/strict';
import {readFile,writeFile,cp} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {resolve,join} from 'node:path';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex'),json=async p=>JSON.parse(await readFile(p,'utf8'));
const finalPath=join(root,'docs/DEBUG_STATE_SOURCE_PREVIEW_FINAL_READBACK.json'),record=await json(finalPath),backup=finalPath+'.before-'+randomUUID()+'.json';await cp(finalPath,backup,{errorOnExist:true});
execFileSync(process.execPath,['scripts/audit-full-goal.mjs'],{cwd:root,stdio:'pipe'});
const audit=await json(join(root,'docs/FULL_GOAL_AUDIT.json')),proof=await json(join(root,'docs/DEBUG_STATE_SOURCE_PREVIEW_VERIFICATION.json')),docs=await json(join(root,'docs/DEBUG_STATE_SOURCE_PREVIEW_DOCUMENTATION.json'));
const evidence=new Map(audit.sections.flatMap(s=>s.evidence).map(e=>[e.path,e]));assert.equal(evidence.size,402);assert.equal(audit.status,'FULL_GOAL_COMPLETION_NOT_PROVEN');assert.equal(audit.totalSections,51);assert.equal(audit.totalExtractedItems,729);
for(const e of evidence.values()){assert.equal(e.exists,true);assert.equal(sha(await readFile(join(root,e.path),'utf8')),e.contentHash);}
for(const e of proof.sources)assert.equal(sha(await readFile(join(root,e.path))),e.sha256);
for(const e of proof.protectedFiles)assert.equal(sha(await readFile(e.path)),e.sha256);
for(const e of docs.artifacts)assert.equal(sha(await readFile(e.path)),e.sha256);
for(const e of record.finalArtifacts)e.sha256=sha(await readFile(join(root,e.path)));
record.consistencyReadbackAt=new Date().toISOString();record.originalFinalReadbackBackup={path:backup,sha256:sha(await readFile(backup))};record.finalizerOrderFixed=true;record.consistencyVerifierSha256=sha(await readFile(join(root,'scripts/verify-debug-state-final-consistency.mjs')));
await writeFile(finalPath,JSON.stringify(record,null,2)+'\n');
assert.deepEqual(await json(finalPath),record);
console.log(JSON.stringify({status:'DEBUG_STATE_FINAL_DOCUMENTATION_AUDIT_CONSISTENCY_PASS',evidenceFiles:402,protectedFiles:proof.protectedFiles.length,documents:docs.artifacts.length,nativeVerified:false,fullGoalComplete:false}));
