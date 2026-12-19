import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,'')),sha=async p=>createHash('sha256').update(await readFile(p)).digest('hex');
const receipt=await json('docs/NOTE_CELLS_SECOND_BRAIN_EXPORT.json');assert.equal(receipt.verified,true);assert.equal(receipt.previousInstalledNoteUnchanged,true);
assert.equal(await sha(receipt.source),receipt.sourceSha256);assert.equal(await sha(receipt.target),receipt.sourceSha256);assert.equal(await sha(receipt.previousInstalledNote),receipt.previousInstalledNoteSha256);
const audit=await json('docs/FULL_GOAL_AUDIT.json'),old=await json('docs/current-status-document-history/note-cells-native-2026-10-09T18-04-48-589Z/FULL_GOAL_AUDIT.json');
const scope=a=>({preamble:a.preamble,sections:a.sections.map(s=>({number:s.number,title:s.title,sourceLineStart:s.sourceLineStart,sourceLineEnd:s.sourceLineEnd,specification:s.specification,items:s.items.map(i=>({line:i.line,text:i.text}))}))});
assert.deepEqual(scope(audit),scope(old));assert.equal(audit.sections.length,51);assert.equal(audit.sections.reduce((n,s)=>n+s.items.length,0),729);assert.equal(audit.fullGoalComplete,false);
const path='docs/NOTE_CELLS_SECOND_BRAIN_EXPORT.json';if(!audit.currentEvidence.some(e=>e.path===path))audit.currentEvidence.push({path,sha256:await sha(path),filePresenceProvesCompletion:false});
audit.currentNoteCellsSecondBrainExport={verified:true,path:receipt.target,sha256:receipt.sourceSha256,previousInstalledNoteUnchanged:true};
for(const e of audit.currentEvidence)assert.equal(await sha(e.path),e.sha256,e.path);
await writeFile('docs/FULL_GOAL_AUDIT.json',JSON.stringify(audit,null,2)+'\n');
const marker='## Second Brain: native Notenzellen-Abnahme hashgeprüft';
const update='\n'+marker+'\n\n'+receipt.completedAt+': Neue Abnahmenotiz `'+receipt.target+'` übertragen, Quell-/Ziel-SHA256 `'+receipt.sourceSha256+'` identisch. Vorherige Installationsnotiz unverändert. Beleg docs/NOTE_CELLS_SECOND_BRAIN_EXPORT.json. Vollständiger Auftrag bleibt offen.\n';
for(const p of ['HANDOVER.md','README.md','docs/CURRENT_STATUS.md','docs/FULL_GOAL_AUDIT.md']){const text=await readFile(p,'utf8');if(!text.includes(marker))await writeFile(p,text+update);}
console.log(JSON.stringify({status:'NOTE_CELLS_DOCUMENTATION_EVIDENCE_SCOPE_AND_VAULT_PASS',sections:51,requirements:729,secondBrainVerified:true,fullGoalComplete:false}));
