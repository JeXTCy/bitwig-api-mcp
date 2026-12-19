import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const sha=async p=>createHash('sha256').update(await readFile(p)).digest('hex');
const receipt=await json('docs/SNAPSHOT_ALIAS_SECOND_BRAIN_EXPORT.json');
assert.equal(receipt.verified,true);assert.equal(receipt.oldNoteUnchanged,true);
assert.equal(await sha(receipt.target),receipt.sourceSha256);assert.equal(await sha(receipt.source),receipt.sourceSha256);
const native=await json('docs/SNAPSHOT_ALIAS_NATIVE_READBACK.json');assert.equal(native.nativeReadbackVerified,true);
const launch=await json('docs/SNAPSHOT_ALIAS_BITWIG_LAUNCH.json');
Object.assign(launch,{status:'BITWIG_LAUNCH_NATIVE_BUILD_AND_BASELINE_VERIFIED',loadedVerified:true,buildId:native.buildId,extensionInstanceId:native.extensionInstanceId,projectRootId:native.projectRootId,verifiedBy:'docs/SNAPSHOT_ALIAS_NATIVE_READBACK.json'});
await writeFile('docs/SNAPSHOT_ALIAS_BITWIG_LAUNCH.json',JSON.stringify(launch,null,2)+'\n');
const audit=await json('docs/FULL_GOAL_AUDIT.json');
const scope=a=>({preamble:a.preamble,sections:a.sections.map(s=>({number:s.number,title:s.title,sourceLineStart:s.sourceLineStart,sourceLineEnd:s.sourceLineEnd,specification:s.specification,items:s.items.map(i=>({line:i.line,text:i.text}))}))});
const preserved=structuredClone(scope(audit));
for(const path of ['docs/SNAPSHOT_ALIAS_SECOND_BRAIN_EXPORT.json','docs/SNAPSHOT_ALIAS_BITWIG_LAUNCH.json']){
 const entry=audit.currentEvidence.find(e=>e.path===path);if(entry)entry.sha256=await sha(path);else audit.currentEvidence.push({path,sha256:await sha(path),filePresenceProvesCompletion:false});
}
audit.currentSecondBrainExport={verified:true,path:receipt.target,sha256:receipt.sourceSha256,oldNoteUnchanged:true};
assert.deepEqual(scope(audit),preserved);assert.equal(audit.sections.length,51);assert.equal(audit.sections.reduce((n,s)=>n+s.items.length,0),729);
await writeFile('docs/FULL_GOAL_AUDIT.json',JSON.stringify(audit,null,2)+'\n');
const marker='## Second-Brain-Transfer unabhängig bestätigt';
const text='\n'+marker+'\n\n'+receipt.completedAt+': Neue Notiz `'+receipt.target+'` per normalem Explorer kopiert; SHA256 `'+receipt.sourceSha256+'` stimmt mit der vorbereiteten Übergabe überein. Alte bed8-Notiz hashgeprüft unverändert. Beleg: docs/SNAPSHOT_ALIAS_SECOND_BRAIN_EXPORT.json. Sicherheitsregeln unverändert. Gesamtauftrag bleibt offen.\n';
for(const path of ['HANDOVER.md','README.md','docs/CURRENT_STATUS.md','docs/FULL_GOAL_AUDIT.md']){const old=await readFile(path,'utf8');if(!old.includes(marker))await writeFile(path,old+text);}
for(const entry of audit.currentEvidence)assert.equal(await sha(entry.path),entry.sha256,entry.path);
console.log(JSON.stringify({status:'SECOND_BRAIN_HASH_AND_ALL_CURRENT_EVIDENCE_PASS',sections:51,requirements:729,secondBrainVerified:true,fullGoalComplete:false}));
