import {readFile,writeFile} from 'node:fs/promises';
const file='scripts/audit-full-goal.mjs',once=(t,a,b)=>{if(t.split(a).length!==2)throw Error('Anker nicht eindeutig: '+a);return t.replace(a,b);};let t=await readFile(file,'utf8');
if(t.includes('const safeSmoke='))throw Error('Safe-Smoke bereits integriert');
const block=`const safeSmoke=JSON.parse((await readFile('docs/SAFE_SMOKE_CANDIDATE_BUILD_VERIFICATION.json','utf8')).replace(/^\\uFEFF/,''));
if(safeSmoke.status!=='SAFE_SMOKE_CANDIDATE_BUILD_PASS'||safeSmoke.candidateInstalled!==false||safeSmoke.liveCandidateVerified!==false)throw Error('Smoke-Beweisumfang unerwartet');
for(const number of [3,32,40,41,42,43,44,49,50,51]){
 mapping[number][0].push('docs/SAFE_SMOKE_CANDIDATE_BUILD_VERIFICATION.json','docs/SAFE_SMOKE_CANDIDATE_PARITY_VERIFICATION.json','docs/SAFE_SMOKE_CANDIDATE_HANDOVER.md','docs/SAFE_SMOKE_DOCUMENTATION_VERIFICATION.json','docs/SAFE_SMOKE_RUNTIME_INVENTORY.json','logs/safe-smoke-offline-cli.log');
 mapping[number][1]+=' Kandidat '+safeSmoke.buildId.slice(0,12)+': elf einzeln ausgewiesene Smoke-Stufen; fehlende Parameter bleiben INCOMPLETE. Schreib-/Restore-Sicherungen mit Extension-Instanz, Root-ID/Revision, gestopptem Transport, Vorwert/Context/Revision vor nativem Setter. Unbekannte Schreibausführung nicht wiederholt oder blind wiederhergestellt; Originalwert gesondert lesen. 284 Node-Tests/22 Java-Klassen, davon 20 SDK-HTTP-Service-Mocktests und 18 Java-Guardprüfungen. Echter Offline-CLI-Abbruch korrekt INCOMPLETE. Kein neuer Bitwig-Live-Nachweis; Kandidat nicht installiert, Second Brain nur lokal vorbereitet. Gesamtabschnitt und Gesamtauftrag nicht vollständig abgenommen.';
}
`;
t=once(t,"const health=await fetch('http://127.0.0.1:8875/health'",block+"const health=await fetch('http://127.0.0.1:8875/health'");
t=once(t,'report.apiDeclarationGapAudit=',`report.safeSmokeCandidate={buildId:safeSmoke.buildId,nodeTests:safeSmoke.nodeTests,javaClasses:safeSmoke.javaTestClasses.length,newHttpTests:20,newJavaChecks:18,archiveSha256:safeSmoke.archiveSha256,candidateInstalled:false,liveCandidateVerified:false,proofTimestamp:safeSmoke.timestamp};
report.currentRuntimeInventory=JSON.parse((await readFile('docs/SAFE_SMOKE_RUNTIME_INVENTORY.json','utf8')).replace(/^\\uFEFF/,''));
report.apiDeclarationGapAudit=`);
t=once(t,'console.log(JSON.stringify({status:report.status',`await writeFile('docs/FULL_GOAL_AUDIT.md',(await readFile('docs/FULL_GOAL_AUDIT.md','utf8'))+'\\nAktuellster kumulativer Kandidat '+safeSmoke.buildId+': 284 Node-Tests und 22 Java-Klassen. Abschnitt 41: elf getrennte Smoke-Stufen und guarded Restore; fehlende Parameter oder unbekannte Ausführung bleiben unvollständig. 20 neue HTTP-Tests verwenden Service-Mocks, 18 neue Java-Prüfungen öffentliche Interface-Mocks. Kein neuer Live-Nachweis. Bitwig/eigener HTTP abwesend, eingefrorenes älteres Paket unverändert, Second Brain nur lokal vorbereitet. Details SAFE_SMOKE_CANDIDATE_HANDOVER.md. Alle 51 Abschnitte und 729 Punkte erhalten, Gesamtziel ACTIVE und Abschluss nicht bewiesen.\\n');
console.log(JSON.stringify({status:report.status`);
t=once(t,'candidateBuild:normalizedInvocations.buildId','candidateBuild:safeSmoke.buildId');await writeFile(file,t);console.log('Vollständiger Audit um den begrenzten Smoke-Fortschritt ergänzt.');
