import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const hash=async p=>createHash('sha256').update(await readFile(p)).digest('hex');
const proof=await json('docs/SNAPSHOT_CLIP_CONTENT_CANDIDATE_VERIFICATION.json'),diagnosis=await json('docs/OBSERVER_READINESS_NATIVE_DIAGNOSIS.json'),release=await json('docs/CURRENT_RELEASE.json');
assert.equal(proof.status,'SNAPSHOT_CLIP_CONTENT_CANDIDATE_BUILD_ARCHIVE_AND_UNCHANGED_PRODUCTION_PASS');
assert.equal(release.buildId,proof.productionBuildId);assert.equal(await hash(proof.archive),proof.archiveSha256);
assert.equal(diagnosis.status,'NATIVE_OBSERVER_READINESS_DIAGNOSIS_COMPLETE');assert.equal(diagnosis.ownSessionTerminated,true);assert.equal(diagnosis.unresolvedRequests,0);
const stamp=new Date().toISOString(),history=resolve('docs/current-status-document-history','snapshot-clip-content-'+stamp.replace(/[:.]/g,'-'));await mkdir(history,{recursive:true});
for(const p of ['HANDOVER.md','README.md','docs/CURRENT_STATUS.md','docs/FULL_GOAL_AUDIT.json','docs/FULL_GOAL_AUDIT.md'])await writeFile(join(history,p.split('/').at(-1)),await readFile(p),{flag:'wx'});
const note=`# Bitwig API MCP – Snapshot und leere Clip-Slots

Datum ${stamp}. Vollauftrag51 Abschnitte /729 Originalanforderungen bleibt offen.

## Ausgangsstand und native Diagnose

Produktiv ${release.buildId}; eigener HTTP-Server und installierte Extension unverändert. New1, gestoppt, Position0; aktuelle Sitzung und originale Tracks/Auswahl bei der Diagnose bestätigt. Vorherige native Notenzellen-Abnahme und unabhängige vollständige enge Baseline bleiben belegt in docs/NOTE_CELLS_NATIVE_HANDOVER.md. Die dortigen Grenzen bleiben bestehen.

Nur die72 zuvor fehlgeschlagenen registrierten Pfade zweimal erneut gelesen:68 weiterhin OBSERVATION_NOT_READY, vier nun beobachtete Farben [0,0,0,1] mit echter Revision2. Kein neuer Vollregistry-Audit. Unter68 verbleiben46 Farben leerer Clip-Slots, sechs Groove-Parameter und16 Send-Aliase. listClips meldet für leere Slots bereits color=null/colorState=NO_CLIP_CONTENT; echte sendBank-Getter liefern Werte mit normalizedObserverReady=false. Keine DAW-Mutation; eigene SDK-Session regulär beendet/unresolved0. Beleg docs/OBSERVER_READINESS_NATIVE_DIAGNOSIS.json.

## Änderung und öffentliche API

Neuer isolierter Kandidat ${proof.candidateBuildId}, release-candidates/snapshot-clip-content-20261009. SessionSnapshot klassifiziert Clip-Slot-Farben ohne Clip-Inhalt als CLIP_CONTENT_NOT_PRESENT. Dafür müssen derselbe registrierte öffentliche ClipLauncherSlot, sein tatsächlicher hasContent()-BooleanValue und exists()-BooleanValue, beide echte Observerrevisionen, und der tatsächliche color()-Receiver über Objektidentität passen. exists.get() muss true und hasContent.get() false liefern. Alle benutzten Nachweise werden am Seitenende erneut geprüft; Bindungs-, Revisions-, Projektwechsel und Getterfehler verwerfen die Seite mit STALE_TARGET. Keine neuen Handles/Observer/Defaultfarben und keine Lockerung von Graph.read. Eintrag verified=false, unavailableTargets statt failedTargets; echte Callbacklücken bleiben unverifiziert.

API25-Javadoc beschreibt color() als Slotfarbe; es verbietet keine Farbe leerer Slots. Diese Änderung kennzeichnet die fehlende Clip-Inhaltsfarbe gemäß vorhandener listClips-Semantik, nicht eine angeblich fehlende öffentliche API. Scene-Farben werden weiterhin regulär gelesen. Lokale offizielle Dokumente und Hashes: docs/SNAPSHOT_CLIP_CONTENT_API_EVIDENCE.json. Groove und Send-Callbackbereitschaft bleiben separate offene Punkte.

## Tests und Verifikation

Vollbuild erster Versuch bestanden:418 Node-Tests,32 explizit verlangte Java-Testklassen,90 neue Checks und sechs neue tatsächliche Java-Dispatch-Fixtures;18 gesamte Snapshot-Fixtures über stateful/stateless SDK-HTTP.123 Syntaxmodule und131 Source-/Lock-Einträge bestätigt. Geprüft: leer/unbeobachtet, leer/beobachtete Defaultfarbe, fehlende hasContent-/exists-Beobachtung, existierender Clip, während Read erscheinender Clip, Rebind/ungleiche Referenzen, Getterfehler und Sanitizing, Scene-Farbe, alte echte Slot-Abwesenheit und unveränderte direkte Observer-Grenzen.

Archiv ${proof.archiveBytes} Byte/SHA256 ${proof.archiveSha256}.277 Einträge byteidentisch, sechs explizite Deltas. ObservedExistence.class enthält ausschließlich veränderte LineNumberTable-Zeilen durch neue Imports; unabhängiger javap-Vergleich bestätigt unveränderte restliche Klassensemantik. Nodequellen und binding-plan byteidentisch. Anfangs zu enge Archiv-Delta-Allowlist wies diesen Debugzeilenunterschied zurück; nach Diagnose um strikten javap-Semantikvergleich ergänzt. Kein Buildfehler. Belege docs/SNAPSHOT_CLIP_CONTENT_CANDIDATE_VERIFICATION.json und checks/clip-content-class-parity.

## Geänderte Dateien / Werkzeuge / Befehle

Kandidat: SessionSnapshot.java, neue SessionSnapshotClipContentTest.java, test/session-snapshot-http.test.mjs, build.ps1; erzeugte Metadaten/Fixtures. Root: scripts/prepare-snapshot-clip-content-candidate.mjs, verify-snapshot-clip-content-candidate.ps1, diagnose-observer-readiness-native.mjs, document-snapshot-clip-content.mjs; Dokumentation. PowerShell, Node, Java21, lokale offizielle API25/Javadoc/javap, tatsächliches MCP-SDK. Keine Dependency- oder Sicherheitsänderung.

Kandidatenbuild bereits bestanden; nicht grundlos wiederholen. Rootprüfung: node scripts/check-current-release.mjs. Der Kandidatenverifier schützt sein bestehendes Journal vor Wiederholung. Alte Mutations-/Notenzellen-Journale nicht blind wiederholen.

## Nicht verifiziert / nächste Schritte

Kandidat nicht installiert/gestartet; native Wirkung nicht bestätigt. Vor weiterem Wechsel tatsächliche New1-Datei vor und nach normalem Save separat sichern, UI-Speicherzustand prüfen, kontrolliert schließen, nur eigenen exakt identifizierten Server bei Pending0 umstellen. Danach denselben Registrybereich und Baseline unabhängig nativ prüfen. Erwartete Änderung der50 leeren Clipfarben ist bis dahin eine Hypothese. Volle aktuelle EQ-/Compressor-/Clip-Abnahme, absolute Notenzeiten, selected=true, Audioauswirkung und restliche51/729 bleiben offen. Frühere Save-Dialog-/Prozessende-Ursache und vollständige Erhaltung damaliger Unsaved-Inhalte weiterhin unbekannt; docs/NEW1_PRESERVATION_REOBSERVED.json.

## Second Brain

Vorherige native Notenzellen- und Installationsnotizen wurden tatsächlich übertragen und hashgeprüft. Diese neue Notiz ist zunächst nur als Export im Projekt vorbereitet. Vault erst nach unabhängiger Zielhashprüfung als aktualisiert behandeln. Kein Codex-Memory-Update.
`;
await writeFile('docs/SNAPSHOT_CLIP_CONTENT_HANDOVER.md',note,{flag:'wx'});
await writeFile('docs/second-brain-export-note-cells/Bitwig API MCP - Snapshot Clip-Inhalt 2026-10-09.md',note,{flag:'wx'});
await writeFile('HANDOVER.md',note+'\nVorherige Übergabe gesichert: '+history+'\n');
const update=`\n## Snapshot-Clip-Inhalt: geprüfter Kandidat, produktiv unverändert\n\n${stamp}: ${proof.candidateBuildId},418 Node-/32 Java-Testklassen,90 neue Checks, sechs neue Dispatch-Fixtures bestanden. CLIP_CONTENT_NOT_PRESENT anhand tatsächlicher beobachteter hasContent-/exists-/Objektidentität, ohne Defaultfarben oder gelockerte direkte Reads. Native Diagnose der früheren72 Fehlerpfade:68 bleiben unverifiziert/vier Farben jetzt beobachtet; keine neue Vollinventur. Produktiv222ff46 unverändert. Kandidat nicht installiert/nativ geprüft. docs/SNAPSHOT_CLIP_CONTENT_HANDOVER.md / docs/SNAPSHOT_CLIP_CONTENT_CANDIDATE_VERIFICATION.json.\n`;
for(const p of ['README.md','docs/CURRENT_STATUS.md','docs/FULL_GOAL_AUDIT.md'])await writeFile(p,(await readFile(p,'utf8'))+update);
const audit=await json('docs/FULL_GOAL_AUDIT.json'),scope=a=>({preamble:a.preamble,sections:a.sections.map(s=>({number:s.number,title:s.title,sourceLineStart:s.sourceLineStart,sourceLineEnd:s.sourceLineEnd,specification:s.specification,items:s.items.map(i=>({line:i.line,text:i.text}))}))}),before=structuredClone(scope(audit));
for(const p of ['docs/OBSERVER_READINESS_NATIVE_DIAGNOSIS.json','docs/SNAPSHOT_CLIP_CONTENT_API_EVIDENCE.json','docs/SNAPSHOT_CLIP_CONTENT_CANDIDATE_VERIFICATION.json','docs/SNAPSHOT_CLIP_CONTENT_HANDOVER.md'])audit.currentEvidence.push({path:p,sha256:await hash(p),filePresenceProvesCompletion:false});
audit.preparedSnapshotClipContentCandidate={buildId:proof.candidateBuildId,installed:false,nativeVerified:false,nodeTests:418,javaTestClasses:32,newJavaChecks:90,evidence:'docs/SNAPSHOT_CLIP_CONTENT_CANDIDATE_VERIFICATION.json'};
audit.currentObserverDiagnosis={scope:'previous72failedPathsOnly',passes:diagnosis.summary,dawMutations:0,ownSessionClosed:true};audit.timestamp=stamp;audit.generator='native observer diagnosis and prepared clip content snapshot candidate';audit.fullGoalComplete=false;
assert.deepEqual(scope(audit),before);assert.equal(audit.sections.length,51);assert.equal(audit.sections.reduce((n,s)=>n+s.items.length,0),729);
for(const e of audit.currentEvidence)assert.equal(await hash(e.path),e.sha256,e.path);
await writeFile('docs/FULL_GOAL_AUDIT.json',JSON.stringify(audit,null,2)+'\n');
console.log(JSON.stringify({status:'CLIP_CONTENT_CANDIDATE_DOCUMENTATION_SCOPE_PRESERVED',history,sections:51,requirements:729,nativeVerified:false,secondBrainVerified:false}));
