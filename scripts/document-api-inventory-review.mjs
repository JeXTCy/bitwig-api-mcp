import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import {join,resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {inventoryCounts,renderCapabilityMatrix,matrixColumns} from './api-inventory-contract.mjs';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex'),json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const release=await json(join(root,'docs/CURRENT_RELEASE.json')),proof=await json(join(root,'docs/CURRENT_API_DISCOVERY_NATIVE_READBACK.json')),inventoryBytes=await readFile(proof.inventory.path),inventory=JSON.parse(inventoryBytes),counts=inventoryCounts(inventory);
assert.equal(proof.status,'CURRENT_PUBLIC_API_DISCOVERY_NATIVE_READONLY_SCOPE_PASS');assert.equal(proof.buildId,release.buildId);assert.equal(proof.inventory.sha256,sha(inventoryBytes));assert.equal(proof.driverSha256,sha(await readFile(join(root,'scripts/runtime-api-discovery-readback.mjs'))));assert.equal(proof.dawMutations,0);assert.equal(proof.genericMethodsExecuted,0);assert.equal(proof.allPublicMethodsVerified,false);assert.equal(proof.fullGoalComplete,false);assert.equal(proof.sessionLifecycle.ownSessionTerminated,true);assert.equal(proof.sessionLifecycle.unresolvedRequests,0);assert.deepEqual(proof.baseline,proof.afterValues);
assert.equal(counts.constructorRows,proof.inventory.constructorRows.length);assert.equal(counts.reflectedMethodDeclarationRows,proof.inventory.documentedNonConstructorRows);assert.equal(counts.uniqueReflectedMethodSignatures,proof.inventory.uniqueReflectedMethodSignatures);
assert.equal(proof.transportHandles.length,86);assert.equal(new Set(proof.transportHandles).size,86);assert.equal(proof.inspections.length,4);assert.equal(proof.unmatchedPublicSignatures.length,0);assert.equal(proof.inventory.pages.reduce((n,p)=>n+p.returned,0),inventory.methods.length);
assert.ok(proof.inventory.pages.every((p,i)=>p.offset===i*200&&p.methodsSha256===sha(JSON.stringify(inventory.methods.slice(p.offset,p.offset+200)))));
for(const e of proof.inventory.localDocSources)assert.equal(sha(await readFile(e.path)),e.sha256);assert.equal(sha(await readFile(proof.matrix.path)),proof.matrix.sha256);assert.equal(proof.matrix.requestedMatrixColumnsExact,false);
const declared=new Set(inventory.methods.flatMap(m=>(m.reflectedMethods??[]).map(r=>r.signature)));for(const bound of proof.bindings)for(const method of bound.methods){assert.ok(declared.has(method.signature));assert.equal(method.executed,false);assert.equal(method.targetStateVerified,false);}
for(const manifest of [[],['docs/BROWSER_BUDGET_STAGED_RELEASE.json']])assert.equal(JSON.parse(execFileSync(process.execPath,[join(root,'scripts/check-current-release.mjs'),...manifest],{cwd:root,encoding:'utf8'})).status,'PINNED_RELEASE_SOURCE_ARCHIVE_DOCS_PASS');
const healthResponse=await fetch(new URL('/health',release.endpoint),{headers:process.env.BITWIG_MCP_TOKEN?{Authorization:'Bearer '+process.env.BITWIG_MCP_TOKEN}:{},signal:AbortSignal.timeout(5000)});assert.equal(healthResponse.status,200);const health=await healthResponse.json();assert.equal(health.bitwigConnected,true);assert.equal(health.buildMatches,true);assert.equal(health.state.buildId,release.buildId);assert.equal(health.state.extensionInstanceId,proof.extensionInstanceId);
const logPath=join(root,'logs/api-inventory-contract-tests.log'),testLog=await readFile(logPath,'utf8');for(const x of [/tests 5/,/pass 5/,/fail 0/])assert.match(testLog,x);
const timestamp=new Date().toISOString(),previewDirectory=join(root,'docs/api-inventory-review',randomUUID());await mkdir(previewDirectory,{recursive:true});const matrixPath=join(previewDirectory,'BITWIG_API_CAPABILITY_MATRIX.md'),matrix=renderCapabilityMatrix(inventory,{sourceBuildId:release.buildId,sourceSha256:sha(inventoryBytes)});await writeFile(matrixPath,matrix,{flag:'wx'});assert.equal((await readFile(matrixPath,'utf8')).split('\n').find(l=>l.startsWith('| Bereich |')),matrixColumns);assert.equal(matrix.split('\n').filter(l=>l.startsWith('| ')&&!l.startsWith('| Bereich |')).length,inventory.methods.length);
const handoverPath=join(root,'docs/API_INVENTORY_NATIVE_REVIEW_HANDOVER.md'),vaultPath='C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub/06_Musik/Bitwig API MCP API Inventory Native Review.md';
const note=`# Project
Bitwig API MCP – aktuelle native API-Entdeckung und Inventurkorrektur.

# Date
${timestamp}; Europe/Berlin.

# Goal
Verbindlicher vollständiger Neubauauftrag, 51 Abschnitte und 729 erfasste Punkte. Abschnitte2/30/37/38 verlangen offizielle API-Inventur, echte Bindungsentdeckung und ehrliche Capabilities. Vollständige Abnahme bleibt offen.

# Starting State
Aktiver Build ${release.buildId}; eigener HTTP-Server PID55220 und Bitwig6.1/API25. Browser-/Audit-Kandidat79be29 unverändert vorbereitet, Installationsfreigabe weiterhin ausstehend. Während der lesenden Arbeit verschwand die native Verbindung kurzfristig und kehrte mit neuer Instanz ${proof.extensionInstanceId} zurück. Bitwig/HTTP-Prozesse wurden inventarisiert, nicht beendet oder neu gestartet. Die alten c616-Instanzbelege sind datiert; diese neue Instanz ist keine Wiederholung der früheren Snapshot-/Musikabnahme.

# Work Performed
Nur lesender nativer SDK-Client. Vollständige lokale Inventur über MCP-Resource bitwig://capabilities, HTTP /capabilities und acht200er-Toolseiten byte-/objektgleich verglichen. Unabhängige native Handleliste für Transportprefix gelesen und alle86 Bindungen in16er-Seiten verglichen; vier Roots application/project/transport/popupBrowser zusätzlich per inspect geprüft. Jede gelesene öffentliche Methodensignatur mit installierter reflektierter API-Inventur verglichen; kein unbekannter Treffer. Policy-Gründe werden von ausgeführten/verifizierten Methoden unterschieden. Originale Projekt-/Root-/Transport-/Bank-/Browser-/primäre Auswahlwerte separat unverändert gelesen. Eigene bestätigte SDK-Sitzung per DELETE beendet. ${proof.inventory.localDocSources.length} lokale API-Javadoc-Quelldateien hashgeprüft. Kein Setter, Factory-Aufruf, Cursor-Binden oder Paging.

# Changed Files
scripts/runtime-api-discovery-readback.mjs; scripts/api-inventory-contract.mjs; test/api-inventory-contract.test.mjs; scripts/document-api-inventory-review.mjs; docs/CURRENT_API_DISCOVERY_NATIVE_READBACK.json; separate Inventur-Reviewbelege und diese Übergabe. Vollständiger korrigierter Tabellenvorschlag unter ${matrixPath}. Aktive/vorbereitete Quellen, Archive, Manifeste, Kandidaten-Pflichtdokumente und aktuelle Übergabe unverändert.

# Tools Used
PowerShell, Node, offizielles MCP SDK1.32, eigene bestehende HTTP-/Java-Extension, tatsächlich installierte lokale API25-Javadoc/Reflexionsinventur. Separater Inventurvalidator; keine Native- oder UI-Simulation für den neuen Discovery-Beleg.

# Commands
    node --test test/api-inventory-contract.test.mjs
    node scripts/runtime-api-discovery-readback.mjs

Der Native-Fahrer schützt seinen bestehenden Beleg mit exklusivem Schreiben; nicht blind erneut ausführen. Für eine spätere neue Instanz eigenen Ausgabepfad/Beleg vorsehen. Bestehende Release-/Kandidatenmatrix erst in einem neu geplanten Release ändern, damit der zur Freigabe geprüfte Kandidat erhalten bleibt.

# Tests Performed
Fünf lokale Tests: Deklarationen/Konstruktoren/Overloads getrennt; falsche Constructoridentität und inkonsistente Counts abgewiesen; unklassifizierte Metadaten bleiben offen; alle verlangten Spalten und sämtliche Tabellenzeilen erhalten; historische Belege samt Build nur datiert; HTML/Pipes/Zeilenumbrüche im Tabelleninhalt escaped. Echte native Discovery: ${proof.reads} tatsächliche Toolreads,86 Transport-Bindungen, vier unabhängige Root-Inspektionen, gleiche Inventur auf drei Zugangspfaden, unveränderte Baseline und eigener Sessionabschluss. Quelle/Inventur/Beleg/Matrix/185 lokale Dokumentquellen und beide Release-Sätze unabhängig rückgelesen.

# Verified Working
Native Registry enthält ${proof.registryHandleCount} Handles; das ist eine Registryzahl, keine globale Entitäten-/Routinginventur. Vollständige vorhandene Dokumentation enthält ${counts.documentedDeclarationRows} Deklarationen in${counts.documentedTypes} Typen: ${counts.reflectedMethodDeclarationRows} Methodendeklarationen und${counts.constructorRows} Konstruktoren; ${counts.uniqueReflectedMethodSignatures} unterschiedliche reflektierte Methodensignaturen. Native API25 passt zur dokumentierten Version. Transportprefix vollständig in diesem Registryumfang gelesen; vier Roots separat inspiziert. Keine erfolgreiche Ausführung aller Methoden behauptet.

# Not Verified
Keine vollständige Implementierung oder Ausführungsabnahme aller öffentlichen Methoden, dynamischer Startup-Toolaktivierung, Hardware/MIDI-/Routinginventur, Performance oder Akustik. Snapshot-/EQ-/Clip-/elf-Smoke-Werte der alten Instanz sind keine neue Abnahme der aktuellen Instanz. Korrigierte Tabelle ist separat vorbereitet, nicht in79be29 oder aktiven Pflichtdokumenten installiert.

# Problems
Die bestehende Inventur nennt1583 methodCount/reflectedMethodRows, zählt aber18 Konstruktoren mit. Der tatsächliche Inhalt bleibt verwendbar; die Bezeichnung ist zu breit. Die bestehende Tabelle enthält MCP-Zugang / Voraussetzung und Live verifiziert statt der ausdrücklich verlangten MCP Tool/Verifiziert-Spalten. Neuer Vorschlag berichtigt dies. Kurzer Verbindungsausfall/Instanzwechsel nicht durch Agentenrestart verursacht; Ursache unbekannt.

# Failed Attempts
Erste Discoveryläufe scheiterten an einem nicht gebundenen cursorTrack.channelId (TARGET_NOT_FOUND), Konstruktorzeilen ohne reflectedMethods, striktem Spaltenvergleich und ungeklärter Sitzung nach einem nicht bestätigten Read. Kein PASS geschrieben und keine fremden Sitzungen geschlossen. Native-Fahrer prüft nun die tatsächlichen bestätigten Baselinepfade, zählt Konstruktoren separat und meldet Spaltenabweichung explizit statt sie zu verschweigen. Erfolgreicher neuer Lauf hat keine ungeklärten Requests. Frühe kurze Fehlerläufe wurden nicht durch Setter oder Cursorwahl repariert.

# Technical Discoveries
Die Java-Klassifikation ApiInventory zählt als reflectedMethodRows auch dokumentierte Konstruktoren mit matchingOverloads=0. Eine Javadoc-Zeile kann mehrere gleichnamige/gleichstellige Overloads enthalten, daher unterscheidet uniqueReflectedMethodSignatures den Signaturumfang. Registry-Policy-Zulässigkeit ist keine Ausführung; alle Discoverymethoden melden executed=false und targetStateVerified=false. Generische Policy-Sperre oder fehlende Serverbindung beweist keine API-Limitierung.

# Limitations
Transport-Bindungen werden zeitlich paginiert gelesen; kein atomarer Projektstate. Nicht verfügbare interne Cursor werden nicht künstlich gebunden, um ein grünes Baseline-Ergebnis zu erzeugen. Laufzeitbeleg deckt86 Transporthandles und vier Roots ab, nicht sämtliche31440 Handles. Der vorbereitete vollständige Matrixtext markiert historische Methodenbelege ausdrücklich, selbst wenn deren Dateien weiter vorhanden sind.

# TODO
Korrigierte Inventurcounts/Tabellenerzeugung im nächsten gesonderten Kandidaten integrieren, ohne freigegebenen79be29 nachträglich umzubauen. Aktuelle native Discovery im Vollauftrag-Audit als begrenzte Evidenz aufnehmen; keine breiten UNPROVEN-Anforderungen allein wegen diesem Report auf VERIFIED setzen. Ausstehende Installationsfreigabe abwarten; nach Wechsel echte neue Native-Proben ausführen. Restlichen Gesamtauftrag anhand konkreter fehlender Implementierung/API-Grenze/fehlender nativer Belege fortsetzen.

# Recommended Next Steps
Kandidat79be29 erst nach ausdrücklicher Wechselbestätigung installieren. Unabhängig davon den aktuellen API-Abdeckungsumfang von den korrekten Inventurcounts aus prüfen; keine permanente Cursor-/Track-ID oder vollständige Projektinventur aus Registryzahlen ableiten.
`;
for(const path of [handoverPath,vaultPath])await writeFile(path,note,{flag:'wx'});
const sources=['scripts/runtime-api-discovery-readback.mjs','scripts/api-inventory-contract.mjs','test/api-inventory-contract.test.mjs','scripts/document-api-inventory-review.mjs'];const sourceEvidence=await Promise.all(sources.map(async p=>({path:join(root,p),sha256:sha(await readFile(join(root,p)))})));
const report={timestamp,status:'API_INVENTORY_NATIVE_SCOPE_AND_CORRECTED_MATRIX_REVIEW_PASS',buildId:release.buildId,extensionInstanceId:proof.extensionInstanceId,counts,nativeProof:{path:join(root,'docs/CURRENT_API_DISCOVERY_NATIVE_READBACK.json'),sha256:sha(await readFile(join(root,'docs/CURRENT_API_DISCOVERY_NATIVE_READBACK.json')))},sourceEvidence,localTests:5,testLog:{path:logPath,sha256:sha(await readFile(logPath))},preparedMatrix:{path:matrixPath,sha256:sha(await readFile(matrixPath)),exactRequestedColumns:true,rows:inventory.methods.length,activeRequiredMatrixUnchanged:true,candidateRequiredMatrixUnchanged:true},documents:await Promise.all([handoverPath,vaultPath].map(async path=>({path,sha256:sha(await readFile(path))}))),dawMutations:0,candidateInstalled:false,fullGoalComplete:false};await writeFile(join(root,'docs/API_INVENTORY_NATIVE_REVIEW.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify({status:report.status,counts,transportBindings:86,localTests:5,preparedMatrixRows:inventory.methods.length,fullGoalComplete:false}));
