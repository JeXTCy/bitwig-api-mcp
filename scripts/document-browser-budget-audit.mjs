import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex'),backup=join(root,'docs/browser-budget-audit-backups',randomUUID());await mkdir(backup,{recursive:true});
const evidence=[];
for(const n of ['scripts/audit-full-goal.mjs','docs/FULL_GOAL_AUDIT.json','docs/FULL_GOAL_AUDIT.md','docs/CURRENT_RELEASE_FINAL_VERIFICATION.json','docs/SESSION_SNAPSHOT_DEPLOYMENT_FINAL_VERIFICATION.json']){
 const bytes=await readFile(join(root,n)),p=join(backup,n);await mkdir(resolve(p,'..'),{recursive:true});await writeFile(p,bytes,{flag:'wx'});assert.equal(sha(await readFile(p)),sha(bytes));evidence.push({path:p,sha256:sha(bytes)});
}
const script=join(root,'scripts/audit-full-goal.mjs');let source=await readFile(script,'utf8');const anchor='async function evidence(path) {';assert.ok(source.includes(anchor));assert.ok(!source.includes('const browserBudgetCandidate='));
const addition=`const browserBudgetCandidate=JSON.parse(await readFile('docs/BROWSER_BUDGET_CANDIDATE_VERIFICATION.json','utf8'));
if(browserBudgetCandidate.status!=='BROWSER_BUDGET_CANDIDATE_LOCAL_BUILD_CONTRACT_PASS'||browserBudgetCandidate.candidateInstalled!==false||browserBudgetCandidate.nodeTests!==355)throw Error('Browser-/Audit-Kandidatenumfang unerwartet');
for(const number of [23,30,32,35,40,43,44,46,49,50,51]){
 mapping[number][0].push('docs/BROWSER_BUDGET_CANDIDATE_PREPARATION.json','docs/BROWSER_BUDGET_CANDIDATE_VERIFICATION.json','docs/BROWSER_BUDGET_ARCHIVE_VERIFICATION.json','docs/BROWSER_BUDGET_REAL_HTTP_PREVIEW.json','docs/BROWSER_BUDGET_CANDIDATE_DOCUMENTATION.json','docs/BROWSER_BUDGET_CANDIDATE_HANDOVER.md','docs/BROWSER_BUDGET_STAGED_RELEASE.json','docs/BROWSER_BUDGET_PROMOTION_EXECUTION.json','scripts/verify-browser-budget-candidate.mjs','scripts/verify-browser-budget-archive.ps1','scripts/verify-browser-budget-runtime-preview.mjs','scripts/document-browser-budget-candidate.mjs','scripts/promote-browser-budget-release.ps1');
 mapping[number][1]+=' Separater kumulativer Browser-/Audit-Kandidat79be29:355 Node-Tests/27 Java-Testklassen und272 gepackte Klassen lokal geprüft. Weiches15s-Budget liefert explizite Teilresultate und globalen nextOffset; Bankposition/Sitzungsrevision/Ergebniszahl geprüft. 18 SDK-HTTP-Fortsetzungen mit injizierter Zeit/Service lesen70Indices genau einmal. Drei echte Protokoll-Dateiauditpfade bestehen; zehn eigene Session-DELETEs entlasten maxSessions1. Java/Lock/72Eingabeschemas/90Beispiele unverändert. Reviewbare Übergabe und Second-Brain-Notiz sowie installierter Vorwert hashgeprüft. Noch nicht installiert/nativ abgenommen; aktive4a-Brücke erhalten. Kein harter Deadline-, atomarer Katalog-, Vollbrowser-/Logging-/Security- oder Abschnittsabschlussbeweis.';
}
`;
source=source.replace(anchor,addition+anchor);source=source.replace('report.currentMusicAcceptance=snapshotMusic;','report.currentMusicAcceptance=snapshotMusic;\nreport.browserBudgetCandidate=browserBudgetCandidate;');await writeFile(script,source);
await writeFile(join(root,'docs/BROWSER_BUDGET_AUDIT_DOCUMENTATION.json'),JSON.stringify({timestamp:new Date().toISOString(),status:'BROWSER_BUDGET_AUDIT_MAPPING_AND_PRIOR_REPORTS_BACKED_UP',backup,evidence,scriptSha256:sha(await readFile(script)),productionRuntimeChanged:false,fullGoalComplete:false},null,2)+'\n',{flag:'wx'});console.log(JSON.stringify({status:'BROWSER_BUDGET_AUDIT_MAPPING_PREPARED',backup,filesBackedUp:evidence.length}));
