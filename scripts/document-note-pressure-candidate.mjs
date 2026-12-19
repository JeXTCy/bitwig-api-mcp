import assert from 'node:assert/strict';
import {readFile,writeFile,cp,mkdir} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import {resolve,join} from 'node:path';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex');
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const release=await json(join(root,'docs/CURRENT_RELEASE.json'));
const candidate=await json(join(root,'docs/NOTE_PRESSURE_CANDIDATE_VERIFICATION.json'));
const diagnosis=await json(join(root,'docs/NOTE_EXPRESSIONS_A844_DIAGNOSIS_CORRECTED.json'));
assert.equal(release.buildId,candidate.predecessorBuildId);assert.equal(diagnosis.independentFinalBaselineVerified,true);
assert.equal(diagnosis.steps.length,13);assert.equal(diagnosis.unknownExecution,false);
assert.ok(diagnosis.sessions.every(s=>s.ownSessionTerminated&&s.unresolvedRequests===0));
const auditPath=join(root,'docs/FULL_GOAL_AUDIT.json'),audit=await json(auditPath);
const scope=sha(Buffer.from(JSON.stringify({preamble:audit.preamble,sections:audit.sections})));
assert.equal(audit.totalSections,51);assert.equal(audit.totalExtractedItems,729);assert.equal(audit.fullGoalComplete,false);
const history=join(root,'docs/current-status-document-history/note-pressure-candidate-'+randomUUID());await mkdir(history,{recursive:true});
for(const file of ['HANDOVER.md','README.md','SPEC.md','docs/CURRENT_STATUS.md','docs/FULL_GOAL_AUDIT.md','docs/FULL_GOAL_AUDIT.json'])await cp(join(root,file),join(history,file.replaceAll('/','_')),{errorOnExist:true,force:false});
const timestamp=new Date().toISOString();
const handover=`# Bitwig API MCP – Gain-/Pressure-Diagnose und Korrekturkandidat

## Project / Date / Goal

Bitwig API MCP, ${timestamp}. Abschnitt 20 des unveränderten Originalauftrags: Notenausdrücke zuverlässig ändern und unabhängig zurücklesen. Alle 51 Abschnitte und 729 Punkte bleiben offen; diese Etappe schließt den Gesamtauftrag nicht ab.

## Starting State

Installiert und nativ geladen bleibt Build ${release.buildId}. Bitwig 6.1/API25, eigener HTTP-Server 127.0.0.1:8875/mcp, PID105900, Start UTC2026-10-10T08:20:18.9095860Z, Extensioninstanz d1c22c26-62b6-4670-8587-de9da8a91cfb. Vor jeder Prozessverwaltung Identität frisch prüfen. Projekt New 1, Root60b8eb28-cc11-4d1a-90c1-339ada202ab6, ursprüngliche drei Tracks und gestoppter Transport0. Anfangs isModified=false. Ein zusätzlicher neuer New 1*-Tab ist weiterhin unbekannt und unberührt; vor einem Installationswechsel separat untersuchen und sichern.

## Work Performed / Technical Discoveries

Auf einem eigenen stummen, nicht aufnahmebereiten Bass mit eigenem Clip und einer eigenen Note wurden 13 fest geplante Einzeländerungen geprüft. Vorwerte und Ergebnisse las ein separater SDK-Client, jeder Notenread zusätzlich über zwei spätere native Getter-Ticks. Acht Gain-Aufrufe: fünf bestätigte Zielwerte, drei READBACK_MISMATCH. 0.25→0.5 blieb0.25/native0.5; 0.3→0.6 blieb0.3/native0.6; 0.4→0.8 blieb0.4/native0.8. Der neue normalisierte Sollwert entsprach in allen drei Fehlerfällen exakt dem bisherigen Rohwert. Das passt zu einem Rohwert-/Sollwert-Vergleichsproblem, beweist aber keine interne Implementierungsursache. Keine internen Bitwig-Klassen verwendet. Die öffentliche installierte Javadoc beschreibt gain() als0..1, die tatsächlichen Getter liefern in diesen Proben setter*2. Die bestehende explizite Normalisierung samt gainNative bleibt erhalten.

Drei Pressure-Einzeländerungen bestanden. Anschließende Pan- und Timbre-Änderungen bestanden hinsichtlich ihres angeforderten Feldes, setzten aber jeweils Pressure von0.6 beziehungsweise0.4 auf0 zurück. Damit ist der bisherige verified=true-Nachweis auf angeforderte Fields beschränkt; er bewies keinen Erhalt fremder Expressions. Alle bekannten Mismatch-Antworten erhalten, kein automatisches Wiederholen oder Rollback.

Eigene Fixture gelöscht, ursprüngliche Arm-/Auswahlwerte wiederhergestellt. Baseline einschließlich IDs/Mixer/Master, Originalclips/Szenen, Auswahl, Layout, Root und Transport unabhängig erneut bestätigt. Die gespeicherte Datei blieb hashgleich. Die eigene Undo-/Dirty-Historie bleibt sichtbar: isModified=true. Kein Save, Neustart, Audioenginewechsel oder Eingriff in den zusätzlichen Tab in dieser Etappe. Keine Gleichheit der vollständigen serialisierten Projekte oder Undo-Historie behauptet.

Isolierter Kandidat ${candidate.buildId} unter ${candidate.directory}. Notes.withPreservedPressure kopiert die validierte Anfrage und ergänzt nicht explizit angeforderten, unmittelbar vor Dispatch gelesenen Pressure>0 als letzte Property. Ein expliziter neuer Pressure gewinnt. Originalanfrage bleibt unverändert; effectiveChanges zeigt den vollständigen Plan auch im dryRun. Der kumulative spätere Getter-Readback und die Mismatch-Liste prüfen auch den erhaltenen Pressure. Kein zusätzlicher Setter bei Pressure0. Kontextverlust, Deadline und unknown bleiben Abbruchgründe. Frühere Stufen können Pressure zwischenzeitlich auf0 setzen: keine atomare Änderung. Keine Gain-Zwischenwert-Umgehung implementiert.

## Changed Files / Tools Used

Kandidatenquellen: extension/src/main/java/de/jextcy/bitwigmcp/{Notes,Extension}.java, extension/src/test/java/de/jextcy/bitwigmcp/NotesTest.java, src/server.mjs und test/debug-state-http.test.mjs. Kandidaten-README, Architektur-, Readback-, Installations-, Troubleshooting-, Limitations- und generierte MCP-Tool-Dokumentation aktualisiert. Neue Root-Prüftreiber scripts/diagnose-note-expressions-a844{,-first-attempt}.mjs, scripts/verify-note-pressure-{archive.ps1,candidate.mjs}, scripts/document-note-pressure-candidate.mjs. PowerShell, Node/MCP-SDK1.32.0, JDK21, öffentliche installierte Bitwig-Javadocs/API25, Skill Bitwig Control Surface API und Build MCP Apps. Keine neue Dependency, kein Codex-Memory-Update.

## Tests Performed / Verified Working

Vollständiger Kandidatenbuild:433 Node-Tests,36 geforderte Java-Testklassen,128 Syntaxmodule,139 Source-/Lock-Dateien. Neue NotesTest-Fälle bilden den nativ beobachteten Pressure-Reset nach, prüfen Pan→Timbre→Pressure, unveränderte Originalanfrage, explizite Pressure-Priorität, Nullwert ohne Zusatzsetter, ungültige Vorwerte und Abbruch vor Wiederherstellung nach Kontextverlust. Archiv656137Byte/SHA256${candidate.archiveSha256}. Alle285 gepackten Klassen und vier Ressourcen mit dem tatsächlichen Kompilat verglichen. Alle48 Java-Testquellen separat gegen das Archiv kompiliert; gepackter NotesTest und bestehender Snapshot-Dispatcher-Test bestanden. Archivdeltas ausschließlich Extension/Notes samt beiden inneren Notes-Klassen sowie Buildinfo/Inventurtimestamp. javap -c -p der inneren Klassen stimmt exakt überein; nur deren Klassenbytes änderten sich nach Verschiebung der Quellzeilen.

Tatsächliche isolierte SDK-HTTP-Discovery verglich beide Releasequellen:74 Eingabeschemas und zwei Resources unverändert; ausschließlich edit_notes-Beschreibung erweitert. API-Inventur1583 Deklarationen/185 Typen semantisch gleich, lediglich generatedAt und Reihenfolge reflectedMethods normalisiert; Duplikate erhalten. Bindingplan, Lock, Graph und bisherige Snapshot-/Getter-Guards unverändert. Produktiver Manifest-/Installationshash unverändert.

## Not Verified / Problems / Limitations

Der Pressure-Kandidat ist weder installiert noch nativ geladen. Kein Erfolg der Korrektur in Bitwig behauptet. Gain-Kollisionen, vollständiger21-Field-Batch, Pressure-Persistenz über Save/Neustart, akustische Wirkung, absolute Notenkoordinaten und übriger Vollauftrag bleiben offen. Native neue Diagnose ist an a844 gebunden; lokale Kandidatentests übertragen diese Belege nicht auf1a4d. Restaurationsstufen sind nicht atomar und können wegen Deadline/Scopeverlust abbrechen. Original-baseline wiederhergestellt bedeutet keine Wiederherstellung von Undo-/Dirty-Historie.

## Failed Attempts

Erster Diagnosetreiber übernahm requestedCell als expectedCurrent; SDK-Schema lehnte INVALID_ARGUMENTS vor dem Expression-Setter ab. Eigene vorher erzeugte Fixture entfernt, Baseline bestätigt, erster Bericht/Originaltreiber erhalten. Korrigierter Treiber verwendet ausschließlich tatsächlich vorhandene Notes.read-Felder und einen eigenen wx-Bericht; keine verlorenen oder unbekannten Requests. Alle sieben Sessions beider Läufe regulär beendet, unresolved0.

Erste Archivprüfung lehnte unerwartete Notes$EditSequence-Bytes ab. Innere Klassen anschließend separat disassembliert und exakt verglichen; beide ausführbaren Bodies gleich. Nur diese zwei konkret geprüften Begleitklassen wurden als erwartete Deltas ergänzt, keine pauschale Freigabe.

## Commands / Evidence

Historische Einmalläufe nicht wiederholen: node scripts/diagnose-note-expressions-a844.mjs preflight / run / final; bestehende wx-Journale sind verbraucht. Build: im Kandidaten & ./build.ps1. Archivcheck: & scripts/verify-note-pressure-archive.ps1. Kandidatencheck: node scripts/verify-note-pressure-candidate.mjs; dessen wx-Bericht ist ebenfalls vorhanden. Aktuelle installierte Quellen prüfen: node scripts/check-current-release.mjs.

Belege: docs/NOTE_EXPRESSIONS_A844_DIAGNOSIS{,_CORRECTED}.json, docs/NOTE_PRESSURE_ARCHIVE_VERIFICATION.json, docs/NOTE_PRESSURE_CANDIDATE_VERIFICATION.json. Buildlog: release-candidates/note-pressure-preservation-20261010/logs/pressure-preservation-build.log. Zentrale Dokumente vor dieser Etappe: ${history}.

## TODO / Recommended Next Steps

Vor Installation aktuellen New1 samt unbekanntem zusätzlichem Tab separat nativ inventarisieren, speichern, unabhängige Dateihashes und Backups bestätigen. Regulär schließen und alle Bitwig-Prozesse als beendet verifizieren. Kandidat über gehashtes Stagingmanifest installieren und ausschließlich frisch identifizierten eigenen HTTP-Server umstellen. Danach gezielt Pressure0.6→Pan0.2 und Pressure0.4→Timbre-0.2 auf eigenem stummen Bass durchführen; angefordertes Feld UND Pressure über separate SDK-Reads bestätigen. Expliziten Pressure-Wechsel, dryRun ohne Wirkung, Kontextschutz und Cleanup prüfen. Gain-Kollisionen nicht als repariert ausgeben; möglichen geplanten Zwischenwert nur gesondert implementieren und nativ prüfen. Gesamten Originalumfang erhalten.
`;
const handoverPath=join(root,'docs/NOTE_PRESSURE_CANDIDATE_HANDOVER.md');await writeFile(handoverPath,handover,{flag:'wx'});
const brief=`Aktueller Ergänzungsstand ${timestamp}: Gain-/Pressure-Fehler auf installiertem a844 gezielt nativ reproduziert. Drei Gain-Kollisionen und Pressure-Reset durch Pan/Timbre bestätigt. Eigene Fixture entfernt und Baseline unabhängig bestätigt; gespeicherte Datei unverändert, isModified=true wegen eigener Testhistorie. Separater Pressure-Korrekturkandidat1a4d4968 besteht433 Node-/36 Java-Tests sowie Archiv-/Schema-/Inventurchecks, ist NICHT installiert/nativ verifiziert. Gain bleibt offen. Übergabe docs/NOTE_PRESSURE_CANDIDATE_HANDOVER.md. Laufender Release unverändert a844;51/729 unverändert offen. Folgende ältere Angaben sind historisch.\n\n`;
for(const file of ['HANDOVER.md','README.md','docs/CURRENT_STATUS.md','docs/FULL_GOAL_AUDIT.md'])await writeFile(join(root,file),brief+await readFile(join(root,file),'utf8'));
await writeFile(join(root,'SPEC.md'),await readFile(join(root,'SPEC.md'),'utf8')+'\n<!-- note-pressure-preservation-plan:start -->\n## Abschnitt20: nächste abgegrenzte Korrektur\n\nNative a844-Diagnose bestätigt Gain-Sollwert/Rohwert-Kollisionen und Pressure-Reset nach Pan/Timbre. Isolierter1a4d-Kandidat erhält nicht angeforderten Pressure über letzte Schreibstufe plus Getter-Readback; lokale Tests/Archiv bestanden, Installation/native Abnahme noch offen. Kein Originalpunkt entfällt. Details docs/NOTE_PRESSURE_CANDIDATE_HANDOVER.md.\n<!-- note-pressure-preservation-plan:end -->\n');
audit.preparedNotePressureCandidate={buildId:candidate.buildId,evidence:'docs/NOTE_PRESSURE_CANDIDATE_VERIFICATION.json',handover:'docs/NOTE_PRESSURE_CANDIDATE_HANDOVER.md',installed:false,nativeVerified:false,gainCollisionFixed:false};
audit.currentNoteExpressionDiagnosis={buildId:release.buildId,evidence:'docs/NOTE_EXPRESSIONS_A844_DIAGNOSIS_CORRECTED.json',steps:13,gainMismatches:3,pressureCollateralResets:2,baselineRestored:true,independentBaselineVerified:true,isModified:true};
for(const path of ['docs/NOTE_EXPRESSIONS_A844_DIAGNOSIS.json','docs/NOTE_EXPRESSIONS_A844_DIAGNOSIS_CORRECTED.json','docs/NOTE_PRESSURE_ARCHIVE_VERIFICATION.json','docs/NOTE_PRESSURE_CANDIDATE_VERIFICATION.json','docs/NOTE_PRESSURE_CANDIDATE_HANDOVER.md']){
 assert.ok(!audit.currentEvidence.some(e=>e.path===path));audit.currentEvidence.push({path,sha256:sha(await readFile(join(root,path))),filePresenceProvesCompletion:false});
}
assert.equal(sha(Buffer.from(JSON.stringify({preamble:audit.preamble,sections:audit.sections}))),scope);
await writeFile(auditPath,JSON.stringify(audit,null,2)+'\n');
const brain='C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub/06_Musik/Bitwig API MCP - Gain-Pressure Diagnose und Kandidat 2026-10-10.md';
await cp(handoverPath,brain,{force:false,errorOnExist:true});assert.equal(sha(await readFile(brain)),sha(await readFile(handoverPath)));
const receipt={timestamp,status:'NOTE_PRESSURE_CANDIDATE_DOCUMENTED_AND_SECOND_BRAIN_HASH_VERIFIED',history,handover:handoverPath,handoverSha256:sha(await readFile(handoverPath)),secondBrain:brain,secondBrainSha256:sha(await readFile(brain)),scopeSectionsSha256:scope,sections:51,items:729,sectionsAndItemsUnchanged:true,originalAttachmentSha256:audit.attachmentSha256,productionManifestSha256:sha(await readFile(join(root,'docs/CURRENT_RELEASE.json'))),installedBuildId:release.buildId,candidateBuildId:candidate.buildId,candidateInstalled:false,nativeCandidateVerified:false,fullGoalComplete:false};
await writeFile(join(root,'docs/NOTE_PRESSURE_DOCUMENTATION.json'),JSON.stringify(receipt,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify(receipt));
