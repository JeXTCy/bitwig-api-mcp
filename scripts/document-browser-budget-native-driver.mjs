import {readFile,writeFile,access} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join,resolve} from 'node:path';
import {execFileSync,spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex'),json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const active=await json(join(root,'docs/CURRENT_RELEASE.json')),candidate=await json(join(root,'docs/BROWSER_BUDGET_FINAL_CANDIDATE_VERIFICATION.json'));
assert.notEqual(active.buildId,candidate.buildId,'Dieser lokale Vorbereitungsbeleg erwartet den noch ausstehenden Wechsel');
const logPath=join(root,'logs/browser-budget-native-driver-tests.log'),log=await readFile(logPath,'utf8');assert.match(log,/tests 27/);assert.match(log,/pass 27/);assert.match(log,/fail 0/);
for(const args of [[],['docs/BROWSER_BUDGET_STAGED_RELEASE.json']])assert.equal(JSON.parse(execFileSync(process.execPath,[join(root,'scripts/check-current-release.mjs'),...args],{cwd:root,encoding:'utf8'})).status,'PINNED_RELEASE_SOURCE_ARCHIVE_DOCS_PASS');
assert.equal(sha(await readFile(active.extensionDestination)),active.archiveSha256);
const previous=await json(join(root,'docs/BROWSER_BUDGET_NATIVE_PREPARATION.json'));for(const e of previous.sourceEvidence)assert.equal(sha(await readFile(e.path)),e.sha256,'Vorherige Vorbereitung nicht stillschweigend ändern');
const probe=spawnSync(process.execPath,[join(root,'scripts/acceptance-browser-budget-stage.mjs'),'init'],{cwd:root,encoding:'utf8'});assert.equal(probe.status,1);assert.match(probe.stderr,/Browserabnahme abgewiesen oder unvollständig/);
for(const p of ['logs/acceptance-browser-budget-79be29.json','logs/acceptance-browser-budget-79be29.json.lock','docs/BROWSER_BUDGET_NATIVE_READBACK.json'])assert.equal(await access(join(root,p)).then(()=>true,e=>{if(e.code==='ENOENT')return false;throw e;}),false,'Unerwartetes Live-Artefakt');
const sources=['scripts/browser-budget-native-driver.mjs','scripts/acceptance-browser-budget-stage.mjs','test/browser-budget-native-driver.test.mjs'];
for(const p of sources)if(p.endsWith('.mjs'))execFileSync(process.execPath,['--check',join(root,p)],{stdio:'pipe'});
const timestamp=new Date().toISOString(),docPath=join(root,'docs/BROWSER_BUDGET_NATIVE_DRIVER_HANDOVER.md'),vaultPath='C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub/06_Musik/Bitwig API MCP Browser Audit Native Driver.md';
const doc=`# Project
Bitwig API MCP – gestufter nativer Browser-Abnahmefahrer.

# Date
${timestamp}; Europe/Berlin.

# Goal
Neubauauftrag mit51 Abschnitten und729 erfassten Punkten bleibt aktiv. Dies ergänzt die native Browser-Budget-Abnahme des geprüften Kandidaten79be29.

# Starting State
Aktiver Release ${active.buildId}; Kandidat ${candidate.buildId} bleibt getrennt und nicht installiert. Für den Wechsel muss der Benutzer seine Arbeit speichern, Bitwig selbst schließen und ausdrücklich den Austausch des eigenen HTTP-Prozesses PID55220 (CreationUTC2026-10-05T23:07:08.8947680Z) freigeben. Diese offene Frage wurde nicht beantwortet. Kein automatischer Wechsel und keine Sicherheitsänderung.

# Work Performed
Einzelne Stufen initialisieren einen einmaligen Baseline-Beleg, erzeugen einen eigenen Audio-Track, schützen Kick mit mute=true/arm=false, öffnen den eigenen Browser, lesen je Aufruf einen fortsetzbaren Suchbereich und prüfen erste/letzte Namen getrennt. Danach eigenen Browser abbrechen, Inhalt prüfen, eigenen Track löschen und ursprüngliche Arm-/Auswahl-/Mixer-/Transportwerte unabhängig vergleichen. Jeder schreibende SDK-Aufruf erhält vorher einen synchronisierten Journalcheckpoint. PENDING, UNKNOWN, verlorene Antworten und frühere ungeklärte Sitzungen sperren neue Änderungen; diagnose liest nur. Prozesssperre mit exklusiver Datei, synchronisierter temporärer Journaldatei und Rename. Alte Sperren werden nicht automatisch entfernt. Nur bestätigte eigene SDK-Sitzungen werden beendet. Der PASS-Beleg wird erst nach nativer Schlussprüfung, vollständiger Bereinigung und bekanntem Sitzungsabschluss geschrieben.

# Changed Files
scripts/browser-budget-native-driver.mjs; scripts/acceptance-browser-budget-stage.mjs; test/browser-budget-native-driver.test.mjs; scripts/document-browser-budget-native-driver.mjs; docs/BROWSER_BUDGET_NATIVE_DRIVER_PREPARATION.json; diese Übergabe; separate gleichnamige Vault-Notiz. Kandidat, aktive Quelle, Archiv, Lockdatei, Installationsmanifest und vorheriger Validierungskern unverändert.

# Tools Used
PowerShell, Node, offizielles MCP SDK1.32 und bestehende Kandidaten-HTTP-/Sessionmiddleware in isoliertem Loopback-Test. DAW und native Identität sind in diesen Tests simuliert. Keine neue native Browserabnahme.

# Commands
Lokale Regression:

    node --test test/browser-budget-native-driver.test.mjs test/browser-budget-native-verification.test.mjs test/release-lineage.test.mjs

Erst nach freigegebenem Installationswechsel, wieder geöffnetem New1 und nativer Identitätsprüfung je eine Stufe:

    node scripts/acceptance-browser-budget-stage.mjs init
    node scripts/acceptance-browser-budget-stage.mjs create
    node scripts/acceptance-browser-budget-stage.mjs protect
    node scripts/acceptance-browser-budget-stage.mjs open
    node scripts/acceptance-browser-budget-stage.mjs search

search entsprechend tatsächlich bestätigtem nextOffset wiederholen, bis phase=SEARCHED. Kein fixes Seitenzählen. Danach names, cancel, delete, arms, selection, finish als einzelne explizite Aufrufe. Journal logs/acceptance-browser-budget-79be29.json, erwarteter echter Native-Beleg docs/BROWSER_BUDGET_NATIVE_READBACK.json. Bei unbekanntem Ausgang nur diagnose; nicht alte Journal-IDs wiederverwenden und nicht blind erneut create/delete ausführen. cancel kann auch einen bekannten eigenen Browser nach abgebrochener Suche schließen; die Bereinigung allein besteht keine Abnahme.

# Tests Performed
27 separate Root-Tests bestanden:12 neue Fahrerprüfungen plus15 vorherige Abnahmekern-/Releaseabstammungsprüfungen. Voller Fahrerablauf zusätzlich über echtes isoliertes SDK-HTTP mit simulierter DAW, einschließlich eigener Sitzungsbeendigung. Prüffälle für verlorenen Create-Aufruf, erhaltenes EXECUTION_UNKNOWN, persistierenden PENDING-Checkpoint, fehlgeschlagenes Journalschreiben, uneindeutige neue Track-IDs, fremden Clip-/Device-Inhalt, geänderte Browsergeneration/Cursor, Armrevision und Auswahl sowie unterbrochene Suche ohne falsches PASS. Tatsächlicher CLI-Aufruf gegen aktiven4a-Stand: erwarteter Exit1 vor SDK-Verbindung/Mutation; kein Live-Journal, keine Sperrdatei und kein nativer PASS-Beleg. Source/Archiv/Dokumenthashes beider Releases und installierter4a-Hash geprüft. Drei Syntaxprüfungen bestanden.

# Verified Working
Lokale Fahrerlogik, echte isolierte HTTP-Kommunikation mit DAW-Mock, fail-closed Schreibcheckpoint und korrekte Ablehnung des unpassenden aktiven Releases. Alle vorherigen9 Vorbereitungsquellen weiterhin hashidentisch. Kandidat weiterhin356 Node-Tests/27 Java-Testklassen; diese27 Root-Tests sind ein separater Satz und keine neue Kandidaten-Testzahl.

# Not Verified
79be29 nicht installiert oder nativ abgenommen. Keine akustische Prüfung, globale Browser-Katalogidentität, atomare Auswahl-/Projektserialisierung oder vollständige API-Abnahme. Eigener Native-Beleg und aktueller Live-Dokumentationsabschluss fehlen weiterhin.

# Problems
Die offene Installationsfreigabe bleibt erforderlich. Natives Verhalten der neuen Stufen, generische Auswahlrückstellung und tatsächliche Budgetunterbrechung sind erst am passenden Kandidaten prüfbar. UNKNOWN bleibt erhalten und verlangt Eingrenzung statt automatischer Wiederholung.

# Failed Attempts
Erste isolierte Tests scheiterten an fehlenden channelId-/exists-Werten und einem fehlenden Argumentdefault im Testmodell. Diese Fixturefehler wurden korrigiert; anschließender vollständiger Lauf27/27PASS. Keine Produktionsquelle, kein Sicherheitssetting und keine Bitwig-Arbeit dafür geändert.

# Technical Discoveries
SelectionScopes verwendet Callbackzustände statt erfundener isSelectedInEditor-Value-Pfade. Rückstellung ruft die tatsächlich inspizierten öffentlichen selectInMixer/selectInEditor-Methoden auf und bewacht im Controller die primäre Auswahl. Device-Inventur benutzt die gebundene globale devices-Bank plus cursorTrack.channelId; kein erfundener track.deviceChain.itemCount-Pfad. Native Löschvorbedingungen bewachen außerdem jeden hasContent-Value des aktuellen Launcherfensters.

# Limitations
Die generische Invoke-Schema-Grenze ist32 Vorbedingungen: dieser vorsichtige Testfahrer verweigert Trackbereinigung bei mehr als16 Launcher-Slots, statt einen atomaren Cross-Page-Nachweis vorzutäuschen. Das begrenzt diesen Fahrer, nicht die Serverinventur. Arrangerinhalt ist nicht vollständig aufzählbar; ausschließlich eigener neu erstellter Track ohne Arrangermutationen. Editor-/Mixer-Auswahl wird zeitlich geprüft; parallele Änderungen beider Callbackzustände sind nicht atomar ausgeschlossen. Suche prüft höchstens1024 tatsächliche Einträge, nicht automatisch den ganzen Katalog. Mindestens eine gemessene Budgetunterbrechung und zwei distincte unabhängige Namen sind für PASS erforderlich; ein zu kleiner/schneller Katalog besteht diese spezielle Budgetabnahme nicht automatisch.

# TODO
Offene Wechselbestätigung abwarten; geprüften gebundenen Promoter benutzen, New1 wieder öffnen lassen. Native Snapshot-/Protokollproben und neuen Browserfahrer stufenweise ausführen, aktuelle Runtime-/Sicherheits-/Dokumentations-/Vault-/Auditbelege erneuern. Erst danach aktuelle Schlussroute. Gesamtauftrag weiterhin nicht abgeschlossen.

# Recommended Next Steps
Installationsfreigabe und manuellen Bitwig-Schluss abwarten; bis dahin verbleibenden Live-Dokumentationsabschluss lokal vorbereiten. Keine aktuelle DAW-Mutation oder Serverbeendigung.
`;
for(const path of [docPath,vaultPath])await writeFile(path,doc,{flag:'wx'});
const sourceEvidence=[];for(const p of [...sources,'scripts/document-browser-budget-native-driver.mjs'])sourceEvidence.push({path:join(root,p),sha256:sha(await readFile(join(root,p)))});
const report={timestamp,status:'BROWSER_BUDGET_NATIVE_DRIVER_LOCAL_PREPARATION_PASS',activeBuildId:active.buildId,candidateBuildId:candidate.buildId,rootTests:27,newDriverTests:12,candidateNodeTests:356,nativeIdentityAndDawMockedInLocalTests:true,actualIsolatedSdkHttpDriver:true,wrongBuildCliProbe:{exitCode:probe.status,expectedGuardMatched:true,nativeAcceptanceExecuted:false,nativePassReportWritten:false,journalWritten:false},installedActiveHashVerified:true,priorPreparationSourcesUnchanged:previous.sourceEvidence.length,sourceEvidence,testLog:{path:logPath,sha256:sha(await readFile(logPath))},documents:await Promise.all([docPath,vaultPath].map(async path=>({path,sha256:sha(await readFile(path))}))),candidateInstalled:false,ownServerRestarted:false,fullGoalComplete:false};
await writeFile(join(root,'docs/BROWSER_BUDGET_NATIVE_DRIVER_PREPARATION.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify({status:report.status,rootTests:report.rootTests,wrongBuildGuard:true,nativeAcceptanceExecuted:false,fullGoalComplete:false}));
