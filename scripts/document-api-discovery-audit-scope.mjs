import {readFile,writeFile,readdir} from 'node:fs/promises';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';import {resolve,join} from 'node:path';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex'),json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const audit=await json(join(root,'docs/FULL_GOAL_AUDIT.json')),review=await json(join(root,'docs/API_INVENTORY_NATIVE_REVIEW.json'));
assert.equal(audit.totalSections,51);assert.equal(audit.totalExtractedItems,729);assert.equal(audit.status,'FULL_GOAL_COMPLETION_NOT_PROVEN');assert.equal(audit.currentElevenStageSmokeVerified,false);assert.equal(audit.currentMusicAcceptance,null);assert.equal(audit.currentSessionSnapshotNative,null);assert.equal(audit.currentMusicAcceptanceScope.proofIsHistorical,true);assert.equal(audit.currentSessionSnapshotNativeScope.proofIsHistorical,true);assert.equal(audit.publicApiDiscovery.nativeEvidenceScope.currentNativeInstance,true);
assert.ok(audit.sections.find(s=>s.number===41).items.filter(i=>/^\d+\. /.test(i.text)).every(i=>i.completion==='VERIFIED_HISTORICAL_NATIVE_SMOKE_STAGE'));
const evidence=new Map(audit.sections.flatMap(s=>s.evidence).map(e=>[e.path,e]));for(const e of evidence.values()){assert.equal(e.exists,true);assert.equal(sha(await readFile(join(root,e.path),'utf8')),e.contentHash);}
const backupDirectory=join(root,'docs/api-discovery-audit-backup-44252b4f-7c6c-4274-8b2d-86a9a6469979'),backups=[];for(const name of await readdir(backupDirectory))backups.push({path:join(backupDirectory,name),sha256:sha(await readFile(join(backupDirectory,name)))});assert.equal(backups.length,3);
const oldPreparation=await json(join(root,'docs/BROWSER_BUDGET_NATIVE_PREPARATION.json')),oldAudit=oldPreparation.sourceEvidence.find(e=>e.path.endsWith('audit-full-goal.mjs'));assert.ok(oldAudit);assert.equal(sha(await readFile(join(backupDirectory,'audit-full-goal.mjs'))),oldAudit.sha256,'Vorheriger Audit-Sourcehash muss in Sicherung nachvollziehbar bleiben');
const logPath=join(root,'logs/api-discovery-and-native-scope-tests.log'),log=await readFile(logPath,'utf8');for(const expression of [/tests 8/,/pass 8/,/fail 0/])assert.match(log,expression);
const timestamp=new Date().toISOString(),handoverPath=join(root,'docs/API_DISCOVERY_AUDIT_SCOPE_HANDOVER.md'),vaultPath='C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub/06_Musik/Bitwig API MCP API Discovery Audit Scope.md';
const note=`# Project
Bitwig API MCP – API-Entdeckung und Laufzeitumfang des Vollauftrag-Audits.

# Date
${timestamp}; Europe/Berlin.

# Goal
Gesamter angenommener Neubauauftrag mit51 Abschnitten und729 Punkten. Aktuelle Evidenz muss Build und native Instanz unterscheiden. Abschluss weiter nicht bewiesen.

# Starting State
Aktiver Build ${audit.activeSourceBuildId}; neue native Instanz ${audit.publicApiDiscovery.extensionInstanceId}. Frühere Musik-/Smoke-/Snapshotbelege desselben Builds stammen aus vorheriger c616-Instanz. Der alte Audit prüfte dafür ausschließlich Build-ID. Vor dieser Korrektur Skript und beide Auditberichte bytegesichert unter ${backupDirectory}.

# Work Performed
nativeEvidenceScope verlangt passende Build-ID, Extension-Instanz, live connected und Build-Match. Offline, unbekannter Native-Scope oder neue Instanz bewahren den datierten Beleg, bestätigen ihn aber nicht als aktuellen Zielzustand. Audit trennt datierte Snapshot-/Musikbelege von aktuellen Feldern und gibt currentElevenStageSmokeVerified=false für den neuen Instanzzustand. Abschnitt41 markiert alle11 damaligen nativen Stufen historisch. Native API-Discovery samt korrekter Inventurcounts, Matrixvorschlag und Quelle in Abschnitten2/30/37/38/40/43/49/50 ergänzt; keine breite Anforderung daraus aufVERIFIED umgestellt. Gesamt51/729 und FULL_GOAL_COMPLETION_NOT_PROVEN erhalten.

# Changed Files
scripts/audit-full-goal.mjs; scripts/native-evidence-scope.mjs; test/native-evidence-scope.test.mjs; neue Auditberichte und diese separate Übergabe. Keine Kandidaten-/Produktionsquelle, Extension, Manifest-/Installationsdatei oder aktuelle Releaseübergabe verändert. Vorheriger Native-Preparation-Sourcehash des Audit-Skripts ist im gesicherten alten Skript bestätigt; der frühere Vorbereitungsbeleg bleibt datiert und wird nicht umgeschrieben.

# Tools Used
PowerShell, Node, tatsächliche HTTP-Health, nativer API-Discovery-Beleg, SHA256 und vorhandener vollständiger Spezifikationsaudit. Keine DAW-Mutation, keine fremden Prozess-/Sitzungsänderungen.

# Commands
    node --test test/native-evidence-scope.test.mjs test/api-inventory-contract.test.mjs
    node scripts/audit-full-goal.mjs

# Tests Performed
Acht lokale Tests bestanden:5Inventur-/Tabellenprüfungen plus3 Instanz-/Runtimeumfangprüfungen. Tatsächlicher Vollaudit ausgeführt:51Abschnitte/729Punkte, ${evidence.size} vorhandene Quellen unabhängig inhaltshashgeprüft, keine fehlende Datei. Aktuelle API-Discovery gehört zur neuen passenden nativen Instanz. Frühere Musik-/Snapshotbelege historisch, aktuelle Felder null und aktueller elfSmoke=false. Keine Zielabnahme durch bloße PASS-Labels konstruiert. Alter Audit-Skript-Hash gegen vorherigen Vorbereitungsbeleg und Backup unabhängig bestätigt.

# Verified Working
Neue API-Entdeckung: ${review.counts.documentedDeclarationRows} Deklarationen/${review.counts.reflectedMethodDeclarationRows} Methodendeklarationen/${review.counts.constructorRows} Konstruktoren in${review.counts.documentedTypes} Typen;86Transportbindings/vierRoots und echte eigene Sessionbeendigung. Diese Discovery bestätigt Bindung/Policy, nicht erfolgreiche Ausführung aller Methoden. Instanzgrenzen im tatsächlichen Audit wirksam. Korrigierte vollständige Matrix bleibt separater Vorschlag für spätere Integration.

# Not Verified
Keine frische Musik-, Snapshot- oder elfSmoke-Abnahme der neuen Instanz. Frühere positive CURRENT_RELEASE_FINAL_VERIFICATION-Datei bleibt ein datierter Schlussreadback der vorigen Instanz; keine Behauptung über jetzigen Projektstate. Kandidat79be29 weiterhin nicht installiert/nativ abgenommen; Gesamtauftrag offen.

# Problems
Ausstehende Freigabe für Arbeit sichern/Bitwig selbst schließen/eigenenHTTP PID55220 umstellen bleibt. Warum die native Verbindung zwischenzeitlich ausfiel und mit neuer Instanz zurückkam, ist unbekannt. Kein Agentenrestart oder Sicherheitssetting als Ursache erfunden.

# Failed Attempts
Vorherige Discoveryversuche mit ungebundenem Cursor/Constructor-Metadaten/Matrixheader scheiterten ohne nativen PASS; Details API_INVENTORY_NATIVE_REVIEW_HANDOVER.md. Korrektur dient evidenzgerechter Scope-Zuordnung, nicht dem Erzwingen eines positiven Musik-/Gesamtergebnisses.

# Technical Discoveries
Gleicher Build bedeutet nicht gleiche Bitwig-Laufzeitinstanz oder gleiche Entitäten/Zustände. Datierte Tests bleiben gültige historische Nachweise ihres damaligen Umfangs; ein neuer connected Health-Eintrag führt nicht automatisch deren alte Werte fort. Aktuelle API-Discovery darf als passende neue Bindungsevidenz erscheinen, während alter Musikstate historisch bleibt.

# Limitations
Auch ein Beleg derselben Instanz ist zeitlich und bestätigt nicht jede spätere manuelle Projektänderung. Vollauftrag-Audit verlangt passende Einzelbelege je Umfang; Datei-/Quellhash und Discovery allein beweisen keine vollständige API-Funktion. Der Matrixvorschlag ist noch kein aktives Kandidatendokument.

# TODO
Ausstehende Installationsfreigabe abwarten und geplanten gebundenen Wechsel durchführen. Danach New1 wieder öffnen lassen, frische native Instanz/IDs lesen, Snapshot-/Protokoll-/Browserstufen samt Bereinigung ausführen und aktuelles Dokumentations-/Audit-/Schlussreadback erneuern. Restlichen Auftrag weiter implementieren und echte API-Grenzen getrennt von fehlender Evidenz ausweisen.

# Recommended Next Steps
Keine alten Track-IDs oder geschlossenen Testjournale übernehmen. Vor jeder Zielmutation frische native Identität/Root/Projekt prüfen. Installationswechsel wartet weiterhin auf ausdrückliche Benutzerbestätigung.
`;
for(const path of [handoverPath,vaultPath])await writeFile(path,note,{flag:'wx'});
const sources=['scripts/audit-full-goal.mjs','scripts/native-evidence-scope.mjs','test/native-evidence-scope.test.mjs','scripts/document-api-discovery-audit-scope.mjs'];const report={timestamp,status:'FULL_GOAL_AUDIT_NATIVE_INSTANCE_SCOPE_READBACK_PASS',activeBuildId:audit.activeSourceBuildId,extensionInstanceId:audit.publicApiDiscovery.extensionInstanceId,totalSections:51,totalItems:729,evidenceFiles:evidence.size,currentElevenStageSmokeVerified:false,datedMusicAndSnapshotPreserved:true,currentNativeApiDiscoveryVerified:true,localTests:8,backups,sourceEvidence:await Promise.all(sources.map(async p=>({path:join(root,p),sha256:sha(await readFile(join(root,p)))}))),artifacts:await Promise.all(['docs/FULL_GOAL_AUDIT.json','docs/FULL_GOAL_AUDIT.md','logs/api-discovery-and-native-scope-tests.log',handoverPath,vaultPath].map(async p=>({path:resolve(root,p),sha256:sha(await readFile(resolve(root,p)))}))),dawMutations:0,fullGoalComplete:false};await writeFile(join(root,'docs/API_DISCOVERY_AUDIT_SCOPE_READBACK.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify({status:report.status,sections:51,items:729,evidenceFiles:evidence.size,currentElevenStageSmokeVerified:false,currentNativeApiDiscoveryVerified:true,fullGoalComplete:false}));
