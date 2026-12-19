import assert from 'node:assert/strict';
import {readFile,writeFile,cp,mkdir} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import {resolve,join} from 'node:path';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex');
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const manifestPath=join(root,'docs/CURRENT_RELEASE.json'),manifest=await json(manifestPath);
const native=await json(join(root,'docs/NOTE_PRESSURE_NATIVE_ACCEPTANCE.json'));
const recovery=await json(join(root,'docs/NOTE_PRESSURE_NATIVE_CLEANUP_DIAGNOSIS_CORRECTED.json'));
const final=await json(join(root,'docs/NOTE_PRESSURE_SAVED_FINAL_READBACK.json'));
const preservation=await json(join(root,'docs/NOTE_PRESSURE_SWITCH_PRESERVATION.json'));
const start=await json(join(root,'docs/CURRENT_RELEASE_HTTP_START.json'));
const candidate=await json(join(root,'docs/NOTE_PRESSURE_CANDIDATE_VERIFICATION.json'));
assert.equal(manifest.buildId,candidate.buildId);assert.equal(manifest.buildId,native.buildId);
assert.equal(native.steps.length,9);assert.ok(native.steps.every(s=>s.result.success&&s.result.verified&&s.result.matchingReadTicks>=2&&s.independent.data.matchingReadPasses>=2&&s.unrequestedChangedFields.length===0));
assert.equal(native.dryRun.success,true);assert.equal(native.dryRun.executed,false);
assert.equal(native.staleContext.error.code,'STALE_TARGET');assert.equal(native.staleContext.executed,null);assert.equal(native.unknownExecution,true);
assert.ok(native.sessions.some(s=>!s.ownSessionTerminated&&s.unresolvedRequests===1));
assert.equal(recovery.independentCurrentNoteUnchanged,true);assert.equal(recovery.independentNoteReads.length,2);
assert.equal(recovery.originalUnknownExecutionRetained,true);assert.equal(recovery.baselineRestored,true);assert.equal(recovery.independentFinalBaselineVerified,true);
assert.equal(final.independentFinalBaselineVerified,true);assert.equal(final.final.modified,false);
assert.equal(sha(await readFile(final.savedProjectBackup)),final.projectFileSha256);
assert.equal(sha(await readFile(preservation.mainProject.file)),final.projectFileSha256);
assert.equal(sha(await readFile(preservation.additionalProject.file)),preservation.additionalProject.sha256);
assert.equal(sha(await readFile(preservation.additionalProject.backup)),preservation.additionalProject.sha256);
assert.equal(sha(await readFile(manifest.extensionDestination)),manifest.archiveSha256);
const history=join(root,'docs/current-status-document-history/note-pressure-installed-'+randomUUID());await mkdir(history,{recursive:true});
for(const file of ['HANDOVER.md','README.md','SPEC.md','docs/CURRENT_STATUS.md','docs/FULL_GOAL_AUDIT.md','docs/FULL_GOAL_AUDIT.json','docs/CURRENT_RELEASE.json'])await cp(join(root,file),join(history,file.replaceAll('/','_')),{force:false,errorOnExist:true});
await mkdir(join(history,'candidate-documents'));
for(const d of manifest.requiredDocuments)await cp(d.path,join(history,'candidate-documents',d.path.replaceAll('\\','/').split('/').at(-1)),{force:false,errorOnExist:true});
const timestamp=new Date().toISOString();
const summary={timestamp,status:'NATIVE_PRESSURE_PRESERVATION_SCOPED_PASS_WITH_UNKNOWN_STALE_REPLY_RETAINED',buildId:manifest.buildId,extensionInstanceId:native.instanceId,projectRootId:final.final.root,
 verifiedExpressionWrites:9,independentNoteReads:9,requestedAndPressureFieldsVerified:true,noUnrequestedFieldChangesInTheseSamples:true,dryRunVerified:true,staleContextCodeObserved:true,staleContextExecutionVerified:false,
 originalUnknownReplyRetained:true,originalSessionUnresolvedRequests:1,originalSessionDeleteAttempted:false,independentRecoveryReads:2,ownedTrackRemoved:true,baselineRestored:true,independentFinalBaselineVerified:true,projectModified:false,
 projectFile:preservation.mainProject.file,projectFileSha256:final.projectFileSha256,savedBackup:final.savedProjectBackup,archiveSha256:manifest.archiveSha256,archiveBytes:manifest.archiveBytes,httpPid:start.pid,httpCreation:start.processCreation,
 gainCollisionFixed:false,allTwentyOneFieldsVerified:false,pressurePersistenceAcrossSaveRestartVerified:false,acousticEvaluation:false,fullGoalComplete:false};
await writeFile(join(root,'docs/NOTE_PRESSURE_NATIVE_SUMMARY.json'),JSON.stringify(summary,null,2)+'\n',{flag:'wx'});
const text=`# Bitwig API MCP – installierter Pressure-Erhalt

## Project / Date / Goal

Bitwig API MCP, ${timestamp}. Gezielte Korrektur für Abschnitt20 des Originalauftrags: Bei einer Notenausdrucksänderung zuvor vorhandenen Pressure erhalten und den tatsächlichen Endzustand zurücklesen. Alle51 Abschnitte und729 Anforderungen unverändert erhalten; der Gesamtauftrag ist offen.

## Starting State

Native Diagnose auf a844dc57:13 Einzeländerungen auf eigener stummer Bass-Fixture. Drei Gain-Kollisionen blieben bei den Vorwerten; Pan/Timbre setzten zuvor Pressure auf0. Details und ursprüngliche Fehler bleiben in docs/NOTE_EXPRESSIONS_A844_DIAGNOSIS{,_CORRECTED}.json sowie docs/NOTE_PRESSURE_CANDIDATE_HANDOVER.md erhalten. Kandidatenphase und damaliger Second-Brain-Eintrag sind historische Vorstufen, keine aktuellen Installationsangaben.

## Work Performed

Notes.withPreservedPressure ergänzt im kopierten validierten Schreibplan den unmittelbar vor Dispatch gelesenen Pressure>0, wenn der Nutzer keinen neuen Pressure vorgibt. Die vorhandene Property-Sequenz setzt ihn zuletzt und prüft ihn zusammen mit angeforderten Feldern über mindestens zwei spätere öffentliche Getter-Ticks. effectiveChanges macht diese zusätzliche Stufe auch im dryRun sichtbar. Expliziter Pressure gewinnt;0 erzeugt keinen unnötigen Zusatzsetter. Bei Kontextverlust/Deadline/unklarer Wirkung keine automatische Fortsetzung oder Rücksetzung. Zwischen früheren Stufen kann Pressure vorübergehend0 sein: keine Atomizität oder musikalisch unterbrechungsfreie Bearbeitung zugesichert. Gain-Umrechnung und bekannte Gain-Kollision bleiben unverändert.

Beide offenen Projekte vor Installation separat untersucht, gespeichert und gehasht gesichert. Hauptprojekt Root${preservation.mainProject.root}; zusätzlicher Tab Root${preservation.additionalProject.root} nach Save As unter ${preservation.additionalProject.file}, SHA256${preservation.additionalProject.sha256}, zweite Datei unter ${preservation.additionalProject.backup}. Beide nativ isModified=false; ursprüngliche Track-/Mixer-/Auswahl-/Transportwerte vor/nach Save verglichen. Vollständigkeit sämtlicher nicht beobachteter Projektinhalte ist dadurch nicht bewiesen, die regulären Projektdateien und Backups sind erhalten.

Reguläres Ctrl+Q durch den Agenten; unabhängige vollständige CIM-Inventur bestätigt alle Bitwig-Haupt-/Wrapper-/verwandten Prozesse beendet. Kein erzwungenes Beenden. Extension per geschütztem PowerShell-Copy installiert, Zielhash bestätigt. Ausschließlich eigenen HTTP-Prozess105900 nach erneuter Startzeit-/Exe-/CommandLine-/Loopback-/Build-/Pending0-Prüfung beendet. Neuer eigener Server PID${start.pid}, UTC${start.processCreation}, C:\\Program Files\\nodejs\\node.exe, CommandLine \\"C:\\Program Files\\nodejs\\node.exe\\" src/server.mjs. Backup und Ablauf docs/note-pressure-transition/56de827e-0267-4ffa-b4d4-cf5dde61fbca. Bitwig regulär gestartet, Hauptdatei explizit geöffnet, Root und neuer Build nativ bestätigt.

## Current Runtime / Changed Files

Build ${manifest.buildId}; Quellen ${manifest.releaseDirectory}. Archiv${manifest.archiveBytes}Byte/SHA256${manifest.archiveSha256}; installierte Datei${manifest.extensionDestination}. Bitwig6.1/API25, Extensioninstanz${native.instanceId}, Endpoint${manifest.endpoint};74 Tools/zwei Resources/93 Beispiele. Vor jeder weiteren Prozessverwaltung Identität frisch prüfen.

Quellenänderungen: Notes.java, Extension.java, NotesTest.java, server.mjs und debug-state-http.test.mjs ausschließlich im neuen Kandidatenverzeichnis. Bisherige Java-Graph-/Snapshot-/Getter-Guards, Bindingplan und Dependencylock unverändert. Zentrale Status-/Audit-/Handover-/SPEC-Dateien und acht aktuelle Release-Dokumente aktualisiert; vorherige Dokumente unter ${history}. Root src/extension bleiben historische Basis. Keine neue Dependency, Sicherheitsregel, ACL, Treiber- oder Audioeinstellung geändert.

## Tools Used / Tests Performed

Node/MCP-SDK1.32.0 mit tatsächlichem Streamable HTTP, PowerShell/CIM, JDK21 und öffentliche installierte Bitwig-Javadocs/API25. Skills Build MCP Apps, Bitwig Control Surface API sowie Computer Use mit @oai/sky für reguläres Speichern/Schließen/Öffnen. Keine Codex-Memory-Dateien geändert.

Vollbuild433 Node-Tests/36 geforderte Java-Testklassen,128 Syntaxmodule,139 Source-/Lock-Dateien. Neue Java-Fälle reproduzieren Pressure-Reset mit öffentlichen Interface-Proxies, prüfen Wiederherstellungsreihenfolge, explizite Vorgaben, ungültige Vorwerte, Originalanfrage unverändert und Abbruch bei Kontextverlust. Alle285 gepackten Klassen und vier Ressourcen mit tatsächlichem Kompilat verglichen;48 Java-Testquellen gegen das Archiv kompiliert, NotesTest und bestehender Snapshot-Dispatcher-Test bestanden. Zwei innere Notes-Klassen haben nach Quellzeilenverschiebung neue Bytes, javap -c -p ist exakt gleich. SDK-HTTP-Discovery bestätigt alle74 Eingabeschemas/zwei Resources gleich; nur edit_notes-Beschreibung erweitert. API-Inventur1583 Deklarationen/185 Typen semantisch gleich; Duplikate erhalten. Keine native Abnahme aus diesen lokalen Tests abgeleitet.

## Verified Working

Neue eigene stumme Bass-Fixture c698e65f-a3f5-41a2-a926-954b06f16657 mit eigenem Clip und einer Note. Neun Expression-Schreibaufrufe nativ bestätigt, jeweils mindestens zwei spätere Getter-Ticks UND unabhängiger separater SDK-Read. Pressure0.6 bleibt nach Pan0.2; Pressure0.4 bleibt nach Timbre-0.2, Gain0.25, Velocity0.6 und Duration0.5 sowie kombiniertem Pan-0.1/Timbre0.3. Expliziter Pressure0.2 mit Pan0.1 gewinnt gegenüber altem0.4. Keine weiteren Änderungen an den jeweils übrigen gelesenen Ausdrucksfeldern in diesen Proben. Dry Run zeigt zusätzliche Pressure-Stufe, executed=false, unabhängige Note unverändert. Diese neun Fälle ersetzen keinen vollständigen21-Field-Batch.

Beim abschließenden absichtlich veralteten Kontext kam STALE_TARGET mit executed=null/executionUnknown=true. Treiber stoppte sämtliche weiteren Schreibaktionen und Cleanup. Ursprüngliche Antwort bleibt unverändert, ursprüngliche SDK-Session nicht gelöscht/unresolved1. Zwei neue SDK-Sessions bestätigen aktuelle Note samt Pressure0.2 unverändert gegenüber vorherigem Dry-Run-Read, exakten Root/Clip-Kontext/eigene ID, Mute=true, gestoppten Transport und ausgeschaltete Aufnahme/Automation; HTTP/nativePending0. Öffentliche Quelldiagnose zeigt Kontextprüfung vor Note-Settern, ist gesondert als Quellenbeleg geführt, kein rückwirkendes Umschreiben der Ausführungsantwort.

Erst nach dieser unabhängigen Diagnose eigenen Track entfernt, ursprüngliche Arm-/Auswahlwerte wiederhergestellt. Cleanup und weiterer separater Baseline-Read bestanden. Hauptprojekt regulär gespeichert; nochmals separate SDK-Session bestätigt vollständige enge Baseline einschließlich ursprünglicher IDs/Mixer/Master, Originalclips/Szenen, Auswahl/Layout/Root und Transport0/gestoppt, isModified=false. Datei${preservation.mainProject.file}, SHA256${final.projectFileSha256}; hashgleiche Nachherkopie${final.savedProjectBackup}. Kein vollständiger Undo-/Projektzustands-, Druckausdruck-Persistenz- oder Akustiknachweis.

## Failed Attempts / Problems / Not Verified

Erster alter Diagnosetreiber sendete requestedCell als expectedCurrent und scheiterte vor Expression-Eintritt an INVALID_ARGUMENTS; Fixture/Baseline danach bereinigt. Korrigierter neuer Bericht und Originaltreiber erhalten. Erste Archivprüfung lehnte neue innere Klassenbytes ab; erst separate exakte Disassemblierung begründete diese beiden konkret erlaubten Deltas.

Native neun Fälle bestanden, Gesamttreiber jedoch beim anschließenden Stale-Gate mit unbekannter Ausführungsantwort angehalten: docs/NOTE_PRESSURE_NATIVE_ACCEPTANCE.json hat bewusst STOPPED, kein pauschales PASS. Erster separater Cleanup-Vorcheck erwartete fälschlich Arm=false. Frischer Read zeigte eigenen Bass Arm=true/Mute=true; mögliche Auswirkung der Clipbindung, Ursache nicht eigenständig bewiesen. Dieser Vorcheck änderte nichts und beendete seine Sessions. Korrigierter Cleanup prüfte stattdessen tatsächliche Mute-/Transport-/Record-/Automation-Werte und bestätigte die Note durch zwei SDK-Sessions vor dem Entfernen. Keine Behauptung, die Fixture sei während aller späteren Tests unarmed gewesen. Ursprüngliche Inst1-Arm-Werte nach Cleanup wiederhergestellt.

Gain-Kollisionen bleiben offen und auf a844 reproduziert; keine allgemeine Gain-Reparatur auf1a4 behauptet. STALE_TARGET-Ausführungsmetadaten sind zu konservativ/unklar und benötigen eine gezielte Korrektur mit Beleg des Vorprüfungsstadiums; globale Unknown-Behandlung niemals lockern. Vollständiger21-Field-Batch, Pressure-Persistenz über Save/Neustart, absolute Notenzeiten, Akustik, breite aktuelle Vollregistry-/VollAPI-Abnahme und gesamter51/729-Auftrag weiter offen. Frühere Snapshot-Vollregistry-Belege bleiben an a844 gebunden.

Beim regulären Neustart erschien erneut ein neuer erster New1*-Tab. Dieser aktuelle neue Tab ist unbekannt und unberührt; nicht mit dem zuvor gesicherten ab409-Tab verwechseln. Vor nächstem Installationswechsel separat prüfen und sichern.

## Commands / Evidence

Einmaljournale sind verbraucht, nicht blind wiederholen: scripts/verify-note-pressure-native.mjs preflight/run; scripts/recover-note-pressure-native{,-corrected}.mjs cleanup/final; scripts/verify-note-pressure-saved-final.mjs final. Original unknown-Session niemals automatisch löschen. scripts/promote-note-pressure-release.ps1 ist durch unveränderte Basis-/Dateihashguards nach erfolgreicher Promotion absichtlich nicht erneut ausführbar. Lesend node scripts/check-current-release.mjs für aktuelle Quellen-/Archiv-/Dokumentpins.

Belege docs/NOTE_PRESSURE_{CANDIDATE_VERIFICATION,ARCHIVE_VERIFICATION,STAGED_RELEASE,SWITCH_PRESERVATION,INSTALLATION,HTTP_START,NATIVE_ACCEPTANCE,NATIVE_CLEANUP_DIAGNOSIS,NATIVE_CLEANUP_DIAGNOSIS_CORRECTED,SAVED_FINAL_READBACK,NATIVE_SUMMARY}.json, docs/NOTE_PRESSURE_TABS_PRESERVATION.json und docs/NOTE_EXPRESSIONS_A844_DIAGNOSIS{,_CORRECTED}.json. Buildlog im Releaseverzeichnis logs/pressure-preservation-build.log. Original51/729-Scope bleibt im FULL_GOAL_AUDIT.json erhalten.

## TODO / Recommended Next Steps

STALE_TARGET vor Notenmutation gesondert als nachweislich abgewiesene Vorprüfung melden; Fehler nach Eintritt weiterhin unknown. Dies zuerst am echten gepackten Dispatcher mit Interface-Proxies und stateful/stateless HTTP prüfen, anschließend nativ gezielt abnehmen. Gain-Kollisionen mit klar geplantem, separat sichtbarem Lösungsweg untersuchen; kein automatisches Wiederholen unbekannter Writes. Vor künftigem Wechsel neuen unbekannten Startup-Tab sichern. Alle Originalanforderungen weiterführen.
`;
const handover=join(root,'docs/NOTE_PRESSURE_INSTALLATION_HANDOVER.md');await writeFile(handover,text,{flag:'wx'});
const brief=`Aktueller Stand ${timestamp}: Build1a4d4968 installiert/nativ bestätigt. Pressure-Erhalt in neun Expression-Fällen plus Dry Run unabhängig verifiziert. Eigene Fixture entfernt, ursprüngliche Baseline wiederhergestellt und New1 gespeichert/isModified=false. Stale-Kontext-Antwort bleibt unknown/unresolved1; unabhängige Diagnose und neuer Cleanup dokumentiert, ursprüngliche Session nicht gelöscht. Gain-Kollisionen und Gesamtauftrag51/729 offen. Aktuelle Übergabe docs/NOTE_PRESSURE_INSTALLATION_HANDOVER.md. Ein beim Neustart neu erschienener New1*-Tab bleibt unbekannt/unberührt. Folgende ältere Standangaben sind historisch.\n\n`;
for(const file of ['HANDOVER.md','README.md','docs/CURRENT_STATUS.md','docs/FULL_GOAL_AUDIT.md'])await writeFile(join(root,file),brief+await readFile(join(root,file),'utf8'));
const releaseIntro=`## Aktueller installierter Stand: begrenzter Pressure-Erhalt\n\n${brief}Nicht angeforderter Pressure>0 wird als letzte Stufe wiederhergestellt und mitverifiziert; effectiveChanges zeigt den Plan. Keine Atomizität/Persistenzzusage. Native neun Fälle/Dry Run bestanden, Stale-Gate-Antwort mit unknown blieb erhalten und wurde durch unabhängige Zustandsdiagnose vor eigenem Cleanup behandelt. Keine Gain-Reparatur. Die folgende Kandidatenbeschreibung ist historisch.\n\n`;
for(const d of manifest.requiredDocuments){await writeFile(d.path,releaseIntro+await readFile(d.path,'utf8'));d.sha256=sha(await readFile(d.path));d.bytes=(await readFile(d.path)).length;}
manifest.nativeVerified=true;manifest.nativeVerificationScope='nine_expression_writes_preserve_pressure_and_dry_run_independent_saved_baseline; stale_execution_unknown_retained; not_full_api';manifest.nativeEvidence='docs/NOTE_PRESSURE_NATIVE_SUMMARY.json';manifest.nativeFinalEvidence='docs/NOTE_PRESSURE_SAVED_FINAL_READBACK.json';manifest.extensionInstanceId=native.instanceId;manifest.fullGoalComplete=false;
await writeFile(manifestPath,JSON.stringify(manifest,null,2)+'\n');
const auditPath=join(root,'docs/FULL_GOAL_AUDIT.json'),audit=await json(auditPath),scope=sha(Buffer.from(JSON.stringify({preamble:audit.preamble,sections:audit.sections})));
assert.equal(audit.totalSections,51);assert.equal(audit.totalExtractedItems,729);
for(const e of audit.currentEvidence){if(e.path==='docs/CURRENT_RELEASE.json'){
 const old='docs/note-pressure-transition/56de827e-0267-4ffa-b4d4-cf5dde61fbca/CURRENT_RELEASE.json';assert.equal(sha(await readFile(join(root,old))),e.sha256);e.path=old;e.historicalReason='Exact a844 manifest preserved before independently verified Pressure promotion';
}}
Object.assign(audit,{timestamp,generator:'scoped native Pressure acceptance; original51/729 preserved',activeSourceBuildId:manifest.buildId,httpBuildId:manifest.buildId,loadedBuildId:manifest.buildId,extensionInstanceId:native.instanceId,fullGoalComplete:false});
audit.currentNotePressureAcceptance={...summary,evidence:'docs/NOTE_PRESSURE_NATIVE_SUMMARY.json',handover:'docs/NOTE_PRESSURE_INSTALLATION_HANDOVER.md'};
audit.preparedNotePressureCandidate.installed=true;audit.preparedNotePressureCandidate.nativeVerified=true;audit.preparedNotePressureCandidate.nativeVerificationScope=manifest.nativeVerificationScope;
for(const path of ['docs/NOTE_PRESSURE_NATIVE_ACCEPTANCE.json','docs/NOTE_PRESSURE_NATIVE_CLEANUP_DIAGNOSIS.json','docs/NOTE_PRESSURE_NATIVE_CLEANUP_DIAGNOSIS_CORRECTED.json','docs/NOTE_PRESSURE_SAVED_FINAL_READBACK.json','docs/NOTE_PRESSURE_NATIVE_SUMMARY.json','docs/NOTE_PRESSURE_SWITCH_PRESERVATION.json','docs/NOTE_PRESSURE_TABS_PRESERVATION.json','docs/NOTE_PRESSURE_INSTALLATION.json','docs/NOTE_PRESSURE_HTTP_START.json','docs/NOTE_PRESSURE_INSTALLATION_HANDOVER.md','docs/CURRENT_RELEASE.json']){
 assert.ok(!audit.currentEvidence.some(e=>e.path===path));audit.currentEvidence.push({path,sha256:sha(await readFile(join(root,path))),filePresenceProvesCompletion:false});
}
assert.equal(sha(Buffer.from(JSON.stringify({preamble:audit.preamble,sections:audit.sections}))),scope);
await writeFile(auditPath,JSON.stringify(audit,null,2)+'\n');
await writeFile(join(root,'SPEC.md'),await readFile(join(root,'SPEC.md'),'utf8')+'\n## Pressure-Erhalt: begrenzte native Abnahme\n\n1a4d4968 installiert; neun Expression-Fälle und Dry Run unabhängig bestätigt, eigene Fixture entfernt und ursprüngliche Baseline gespeichert/isModified=false. Stale-Gate blieb unbekannte Ausführungsantwort; originaler Request/Sessionstatus erhalten, erst unabhängige Diagnose erlaubte eigenen Cleanup. Gain und51/729-Gesamtumfang bleiben offen. Details docs/NOTE_PRESSURE_INSTALLATION_HANDOVER.md.\n');
const brain='C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub/06_Musik/Bitwig API MCP - Pressure-Erhalt Live-Abnahme 2026-10-10.md';await cp(handover,brain,{errorOnExist:true,force:false});assert.equal(sha(await readFile(brain)),sha(await readFile(handover)));
const receipt={timestamp,status:'INSTALLED_PRESSURE_SCOPED_NATIVE_DOCS_SECOND_BRAIN_PASS_WITH_UNKNOWN_STALE_REPLY_PRESERVED',history,buildId:manifest.buildId,handover,handoverSha256:sha(await readFile(handover)),secondBrain:brain,secondBrainSha256:sha(await readFile(brain)),manifestSha256:sha(await readFile(manifestPath)),auditSha256:sha(await readFile(auditPath)),evidencePins:audit.currentEvidence.length,scopeSectionsSha256:scope,sections:51,items:729,sectionsAndItemsUnchanged:true,fullGoalComplete:false};
await writeFile(join(root,'docs/NOTE_PRESSURE_INSTALLATION_DOCUMENTATION.json'),JSON.stringify(receipt,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify(receipt));
