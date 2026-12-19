import {readFile,writeFile,access} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
import {spawnSync,execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex'),json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const release=await json(join(root,'docs/CURRENT_RELEASE.json')),candidate=await json(join(root,'docs/BROWSER_BUDGET_FINAL_CANDIDATE_VERIFICATION.json'));assert.notEqual(release.buildId,candidate.buildId);
const sources=['scripts/browser-budget-live-documentation-core.mjs','scripts/document-browser-budget-native-live.mjs','test/browser-budget-live-documentation.test.mjs','scripts/document-browser-budget-native-live-preparation.mjs'];for(const source of sources)execFileSync(process.execPath,['--check',join(root,source)],{stdio:'pipe'});
const logPath=join(root,'logs/browser-budget-live-documentation-tests.log'),log=await readFile(logPath,'utf8');for(const expression of [/tests 36/,/pass 36/,/fail 0/])assert.match(log,expression);
const vaultCurrent='C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub/06_Musik/Bitwig API MCP Current Release.md';
const protectedPaths=[join(root,'docs/CURRENT_RELEASE.json'),join(root,'docs/BROWSER_BUDGET_STAGED_RELEASE.json'),join(root,'docs/CURRENT_RELEASE_HANDOVER.md'),join(root,'docs/CURRENT_RELEASE_DOCUMENTATION_VERIFICATION.json'),join(root,'docs/CURRENT_RELEASE_VAULT_READBACK.json'),vaultCurrent,release.extensionDestination,...release.requiredDocuments.map(e=>e.path),...candidate.requiredDocuments??[]];
// Candidate required documents are pinned by the staged manifest.
const staged=await json(join(root,'docs/BROWSER_BUDGET_STAGED_RELEASE.json'));protectedPaths.push(...staged.requiredDocuments.map(e=>e.path));
const protectedEvidence=[];for(const path of new Set(protectedPaths))protectedEvidence.push({path,sha256:sha(await readFile(path))});
const probe=spawnSync(process.execPath,[join(root,'scripts/document-browser-budget-native-live.mjs')],{cwd:root,encoding:'utf8'});assert.equal(probe.status,1);assert.match(probe.stderr,/Nativer Dokumentationsabschluss abgewiesen oder unvollständig/);
for(const e of protectedEvidence)assert.equal(sha(await readFile(e.path)),e.sha256);
for(const p of ['docs/BROWSER_BUDGET_NATIVE_DOCUMENTATION.json','docs/BROWSER_BUDGET_NATIVE_DOCUMENTATION.json.lock','docs/BROWSER_BUDGET_NATIVE_HANDOVER.md'])assert.equal(await access(join(root,p)).then(()=>true,e=>{if(e.code==='ENOENT')return false;throw e;}),false);
for(const manifest of [[],['docs/BROWSER_BUDGET_STAGED_RELEASE.json']])assert.equal(JSON.parse(execFileSync(process.execPath,[join(root,'scripts/check-current-release.mjs'),...manifest],{cwd:root,encoding:'utf8'})).status,'PINNED_RELEASE_SOURCE_ARCHIVE_DOCS_PASS');
const previous=await json(join(root,'docs/BROWSER_BUDGET_NATIVE_DRIVER_PREPARATION.json'));for(const e of previous.sourceEvidence)assert.equal(sha(await readFile(e.path)),e.sha256);
const timestamp=new Date().toISOString(),handoverPath=join(root,'docs/BROWSER_BUDGET_NATIVE_LIVE_DOCUMENTATION_PREPARATION_HANDOVER.md'),vaultPath='C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub/06_Musik/Bitwig API MCP Browser Audit Live Documentation Preparation.md';
const note=`# Project
Bitwig API MCP – Abschlussdokumentation für den nativen Browser-/Audit-Release.

# Date
${timestamp}; Europe/Berlin.

# Goal
Vollständiger angenommener Neubauauftrag: 51 Abschnitte und 729 erfasste Punkte. Vorbereitung des bisher fehlenden aktuellen Dokumentationsabschlusses nach Wechsel und nativer Abnahme des Kandidaten 79be29. Gesamtziel weiter offen.

# Starting State
Aktiver Release ${release.buildId}; Kandidat ${candidate.buildId}, lokal356 Node-Tests und27 Java-Testklassen geprüft. Installation weiterhin nicht freigegeben. Eigener laufender HTTP-Prozess PID55220 gehört zum aktiven4a-Release. Kein Bitwig-Schluss und kein Serverwechsel durchgeführt.

# Work Performed
Neuer nativer Dokumentationsabschluss verlangt vor jedem Schreibbeginn passende Release-/Instanz-/Root-Bindung, Browser-Budget-Fortsetzung und unabhängige Namen, abgeschlossene eigene Trackbereinigung und SDK-Sitzungen, Snapshotseiten, zwei echte Protokoll-Dateiaudits sowie aktuelle HTTP-/Sicherheits-/Listenerbelege. Bindet vorhandene Native-Treiber, Journal, Auditwriter und Inputberichte an Hashes. Sichert alle Vorwerte der aktuellen Root-/Vault-Notizen und Dokumentationsmetadaten. Vergleicht Vorwerte vor Überschreiben und liest neue Artefakte separat zurück. Überprüft nach Notizschreiben erneut Health, Inputs, Zielarchiv, Manifest und Kandidatenhashes. Neue Dokumentationsauswahl wird erst nach bestätigten Zielnotizen und Report geschrieben. Keine DAW-Befehle durch den Dokumenter.

# Changed Files
scripts/browser-budget-live-documentation-core.mjs; scripts/document-browser-budget-native-live.mjs; test/browser-budget-live-documentation.test.mjs; scripts/document-browser-budget-native-live-preparation.mjs; lokaler Vorbereitungsbeleg und diese separate Übergabe. Aktive und vorbereitete Manifestdateien, acht Pflichtdokumente beider Releases, installierte Extension, aktuelle Übergabe und aktuelle Vault-Notiz bleiben unverändert. Vorbereiteter Dokumenter verändert später ebenfalls keine Kandidaten-Pflichtdokumente oder CURRENT_RELEASE.json.

# Tools Used
PowerShell, Node, öffentliche vorhandene MCP-Belege, bestehender Validierungskern, lokale Map-Fixtures und tatsächliches Windows-Dateisystem im separaten Tempverzeichnis. Native Identität/DAW sind in lokalen Fixtures simuliert, nicht frisch nativ geprüft.

# Commands
Lokale Regression:

    node --test test/browser-budget-live-documentation.test.mjs test/browser-budget-native-driver.test.mjs test/browser-budget-native-verification.test.mjs test/release-lineage.test.mjs

Erst nach ausdrücklicher Installationsfreigabe, geschlossenem Bitwig, passendem Wechsel, geöffnetem New1 und erfolgreichen nativen Snapshot-/Protokoll-/Browserproben sowie aktualisierten Deployment-/HTTP-/Sicherheitsbelegen:

    node scripts/document-browser-budget-native-live.mjs
    node scripts/audit-full-goal.mjs
    node scripts/verify-current-release-final.mjs

Der native Dokumenter ist einmalig geschützt. Bei einem teilweise fehlgeschlagenen Dokumentationslauf Sicherungen prüfen; nicht automatisch wiederholen oder Sperren entfernen. Metadata commit ersetzt keine nachfolgende unabhängige native Schlussprüfung.

# Tests Performed
36 separate Root-Tests bestanden:9 neue Dokumentationsprüfungen plus27 vorhandene Fahrer-/Abnahmekern-/Releaseabstammungsprüfungen. Veraltete Build-/Instanzbelege, fehlende Bereinigung, geänderte Namen, unbekannte Sessions, fehlende Budgetmessung, private Auditfelder und doppelte Anfragekorrelationen abgewiesen. Sicherungsausfall und manuelle Änderung während der Sicherung verhindern Überschreiben. Falsche Zielrücklesung erhält Vorwerte und liefert keinen bestätigten Artefaktbeleg. Tatsächliches lokales Dateisystem: UTF8-Original mit CRLF gesichert, ersetzte und neue Notiz nach Windows-kompatiblem Rename separat bytegleich gelesen. Tatsächlicher CLI-Start gegen aktiven4a-Release wird vor Health-/Native-Abnahme und Notizschreiben mit erwartetem Exit1 abgewiesen. Alle geschützten Dateien vor/nach Probe hashidentisch; kein nativer Dokumentations-PASS, keine Sperre und keine neue aktuelle native Übergabe erzeugt. Vier Syntaxprüfungen bestanden. Beide Release-Source-/Archiv-/Dokumentprüfungen PASS.

# Verified Working
Lokaler Dokumentationsabschluss und sichere Ablehnung des falschen aktiven Releases. Quelle/Log/Übergaben/Vault der Vorbereitung separat hashgeprüft. Voriger Fahrer und Kandidat unverändert. Neue Root-Tests sind keine zusätzliche Kandidaten- oder native Testzahl.

# Not Verified
79be29 weiterhin nicht installiert oder nativ abgenommen. Der neue native Dokumenter wurde nur im falschen aktiven Release erwartungsgemäß abgewiesen; sein erfolgreicher Livepfad benötigt echte neue Belege. Keine Akustik, vollständige API-Abnahme oder Projektpersistenz.

# Problems
Ausstehende Benutzerbestätigung zum Speichern, selbstständigen Bitwig-Schluss und Austausch ausschließlich des eigenen HTTP-Servers PID55220. Die aktuelle4a-Health war vor dieser Arbeit verbunden und passend. Kein Zeitablauf wird als Freigabe behandelt.

# Failed Attempts
Erster neuer Testlauf: eine Templateassertion erwartete EQ/Clip statt des tatsächlich vorhandenen EQ-/Clip-; Test korrigiert. Danach vollständige36/36PASS. Keine native Fehlfunktion daraus abgeleitet.

# Technical Discoveries
Die datierten Musik-/elf-Smoke-Belege des4a-Builds werden nach Wechsel historisch. Ein aktueller Dokumentationsabschluss darf weder deren Erfolg auf79be29 übertragen noch den zur Freigabe geprüften Kandidaten durch Notizpräfixe nachträglich verändern. Separate Root-/Vault-Abnahmeübergaben erfüllen die Fortsetzung, während Kandidaten-Pflichtdokumente und Manifest unverändert bleiben.

# Limitations
Dokumentationsvalidierung stützt sich auf native Belege und passende aktuelle Health; sie ersetzt nicht den danach notwendigen unabhängigen Zielreadback. Zeitlich gelesene Belege sind nicht atomar. Teilweise Dateischreibfehler können bereits neue Notizen hinterlassen; alle alten Notizen sind vorher gesichert, aktuelle Auswahl wird zuletzt committed. Kein vollständiger Sicherheits-, Echtzeit- oder Gesamtauftrag-Nachweis.

# TODO
Offene Freigabe abwarten. Nach gebundenem Wechsel und frischem New1 native Proben und den gestuften Browserfahrer ausführen, Belege erneuern, Dokumenter und Audit ausführen, anschließend unabhängigen Schlussreadback. Verbleibende Anforderungen des Gesamtauftrags weiter nach tatsächlicher Implementierung/API-Grenze/fehlender nativer Evidenz priorisieren.

# Recommended Next Steps
Die noch ausstehende Wechselbestätigung einholen bzw. abwarten. Bis dahin keine eigene Serverbeendigung oder neue DAW-Mutation. Noch offene Vollauftrag-Anforderungen aus dem vorhandenen Audit anhand aktueller Quellen prüfen.
`;
await writeFile(handoverPath,note,{flag:'wx'});await writeFile(vaultPath,note,{flag:'wx'});
const sourceEvidence=await Promise.all(sources.map(async p=>({path:join(root,p),sha256:sha(await readFile(join(root,p)))}))),documents=await Promise.all([handoverPath,vaultPath].map(async path=>({path,sha256:sha(await readFile(path))})));
const report={timestamp,status:'BROWSER_BUDGET_NATIVE_LIVE_DOCUMENTATION_LOCAL_PREPARATION_PASS',activeBuildId:release.buildId,candidateBuildId:candidate.buildId,rootTests:36,newDocumentationTests:9,candidateNodeTests:356,sourceEvidence,testLog:{path:logPath,sha256:sha(await readFile(logPath))},documents,protectedEvidence,wrongBuildCliProbe:{exitCode:probe.status,expectedGuardMatched:true,currentDocumentsUnchanged:true,nativeDocumentationPassWritten:false},priorDriverSourcesUnchanged:true,candidateInstalled:false,ownServerRestarted:false,nativeAcceptanceExecuted:false,fullGoalComplete:false};
await writeFile(join(root,'docs/BROWSER_BUDGET_NATIVE_LIVE_DOCUMENTATION_PREPARATION.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify({status:report.status,rootTests:36,protectedFiles:protectedEvidence.length,nativeAcceptanceExecuted:false,fullGoalComplete:false}));
