import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..');
const read=p=>readFile(join(root,p));
const json=async p=>JSON.parse((await read(p)).toString().replace(/^\uFEFF/,''));
const sha=b=>createHash('sha256').update(b).digest('hex');
const verification=await json('docs/VALUE_READ_CANDIDATE_VERIFICATION.json');
assert.equal(verification.status,'VALUE_READ_CANDIDATE_BUILD_ARCHIVE_AND_UNCHANGED_PRODUCTION_PASS');
assert.equal(sha(await readFile(verification.archive)),verification.archiveSha256);
const candidate='release-candidates/value-read-evidence-20261009';
const build=await json(candidate+'/build-info.json');
assert.equal(build.buildId,verification.candidateBuildId);
assert.equal(sha(await read(candidate+'/logs/value-read-build-final.log')),verification.fullBuildLogSha256);
const native=await json('docs/NATIVE_VALUE_REGISTRY_AUDIT.json');
assert.equal(native.everyRegisteredPathReadTwice,true);
assert.equal(native.passes.length,2);
for(const p of native.passes){assert.equal(p.pages.length,103);assert.equal(p.entries.length,26162);assert.equal(p.failed.length,116);}
const probe=await json('docs/NATIVE_SNAPSHOT_ABSENCE_PROBE.json');
assert.equal(probe.ownSessionTerminated,false);
assert.equal(probe.unresolvedRequests,2);
const vault=await json('docs/VALUE_READ_SECOND_BRAIN_EXPORT.json');
assert.equal(vault.verified,false);
const stamp=new Date().toISOString();
const names=['HANDOVER.md','README.md','docs/CURRENT_STATUS.md','docs/FULL_GOAL_AUDIT.json','docs/FULL_GOAL_AUDIT.md'];
const before=new Map();for(const name of names)before.set(name,await read(name));
const history=join(root,'docs/current-status-document-history','value-read-'+stamp.replace(/[:.]/g,'-'));
await mkdir(history,{recursive:true});
for(const [name,bytes] of before)await writeFile(join(history,name.split('/').at(-1)),bytes,{flag:'wx'});
const text=`# Bitwig API MCP – Value-Read-Kandidat und native Registry-Prüfung

Stand ${stamp}. Gesamtauftrag mit 51 Abschnitten und 729 extrahierten Anforderungen bleibt offen.

## Ziel und Ausgangsstand

Produktiv bleibt Build ${verification.productionBuildId} unter localhost:8875/mcp. Eigene API-Leseprüfung ohne DAW-Mutation, Navigation oder Bankwechsel. Nicht alle öffentlichen API-Objekte oder sämtliche Projektseiten sind damit erfasst. Der kumulative Kandidat ${build.buildId} basiert auf dem vorbereiteten Notenzellen-Kandidaten 87ca56d; weder installiert noch produktiv gestartet.

## Native Ergebnisse

Zwei vollständige Durchgänge der aktuell initialisierten Registry, je 103 Seiten und 26.162 eindeutige Valuepfade: jeweils 6.047 beobachtet und verifiziert, 19.999 mit beobachtetem fehlendem Ziel, 116 unverifiziert. Keine atomare Gesamtsicht. Gleiche Fehlermengen in beiden Durchgängen. Eigene Audit-Sitzung regulär beendet, keine ungeklärten Requests. Beleg: docs/NATIVE_VALUE_REGISTRY_AUDIT.json.

116 Lücken: 58 OBSERVATION_NOT_READY (6 Groove-Werte, 12 Send-Aliase, 40 Clipfarben) und 58 TARGET_NOT_FOUND bei SendBank-Aliasen. Vorhandene sends-Aliase haben einen beobachteten exists-Getter, die flach registrierten sendBank-Aliase nicht. Ein leerer Clip-Slot kann exists=true und hasContent=false sein; dies belegt keine Bereitschaft des Farb-Observers. Kein erfundener Defaultwert, keine Freigabe unbeobachteter Getter. Registrygrenze 32.000 Handles, zuletzt 31.440; zusätzliche pauschale Bindings wären ungeeignet. Diese 116 Lücken sind durch den neuen Kandidaten noch nicht behoben.

Gezielte native Zweipass-Diagnose bestätigte tracks.0.sends.1.exists=false und Clip-Slot exists=true/hasContent=false. Der fehlende tracks.0.sendBank.1.exists-Handle lieferte auf 95354b executed=null. Die Schutzlogik verweigerte deshalb das Löschen der eigenen Diagnose-Sitzung: zwei ungeklärte reine Lese-Requests, ownSessionTerminated=false. ABSENCE_PROBE_FAILED bezeichnet den abschließenden Cleanup-Assert, nicht fehlende Getter-Ergebnisse. Kein erzwungenes Session-DELETE. Beleg: docs/NATIVE_SNAPSHOT_ABSENCE_PROBE.json.

## Änderung

CommandEvidence erfasst direkte Value-Leseaufträge. Graph zählt ausschließlich tatsächlich betretene Getter des angeforderten Valuepfads; Kontext-/Metadatengetter werden nicht zu einem umfassenden API-Nachweis umgedeutet. Vor dem Getter verworfene fehlende oder unbeobachtete Ziele erhalten executed=false. Ein geworfener Getter bleibt unbekannt; teilweise zurückgekehrte Getter bleiben im Receipt sichtbar. Erfolgreiche Reads erhalten native Ausführungsbelege. PlayingNoteArrayValue.get nutzt denselben begrenzten Getter-Nachweis. Deadlines vor einem instrumentierten Aufruf bleiben ausgeführt=false.

Das öffentliche bitwig_api_read gibt den nativen Read-Receipt direkt zurück. Der bisherige ok-Wrapper verlor Fehlerbelege in einer zusätzlichen Verschachtelung. Interne Reads und zusammengesetzte Schreibaktionen bleiben unverändert; daraus wird keine allgemeine Retry-Freigabe abgeleitet. Die zuvor geprüfte Notenzellen-Erweiterung ist kumulativ enthalten. Keine neue Dependency, SDK 1.32.0 / API25.

## Tests und Archiv

Vollbuild: 418 Node-Tests, 30 explizit vom Build verlangte Java-Testklassen, 60 neue Java-Checks, acht native Dispatch-Fixtures, 123 Syntaxmodule und 129 Source-/Lock-Einträge bestanden. Gezielt 16 HTTP-/PlayingNotes-/Dispatch-Prüfungen bestanden. Tests führen tatsächlichen Java-Extension-Dispatch und den SDK-HTTP-Weg mit Fixtures aus; dies ist kein nativer Bitwig-Nachweis des neuen Builds.

Archiv ${verification.archiveBytes} Byte, SHA256 ${verification.archiveSha256}. Gegen 87ca56d 273 identische Einträge und genau sieben erwartete Deltas: build-info.json, api-inventory.json, CommandEvidence.class, CommandEvidence$Frame.class, Extension.class, Graph.class, PlayingNotes.class. Unabhängiger Bericht docs/VALUE_READ_CANDIDATE_VERIFICATION.json. Installiertes Archiv und produktive Build-Pins unverändert.

Erster Vollbuild: Java bestanden, 415/418 Node bestanden. HTTP-Fehlerwrapper verhinderte den nativen Receipt; öffentlicher Readhandler korrigiert. Danach 14/16 gezielte Tests bestanden; zwei bisherige Tests erwarteten die alte Verschachtelung und pauschal unbekannte Ausführung. Assertions auf die vollständigen tatsächlichen nativen Fehlerfelder und den dreistufigen Ausführungszustand korrigiert. Letzte gezielte 16/16 und vollständige 418/418 bestanden; Erstlogs erhalten.

## Geänderte Dateien und Werkzeuge

Kandidat: extension/src/main/java/de/jextcy/bitwigmcp/{CommandEvidence,Graph,Extension,PlayingNotes}.java, src/server.mjs, extension/src/test/java/de/jextcy/bitwigmcp/ValueReadEvidenceTest.java, test/{value-read-evidence-http,playing-notes-http}.test.mjs, build.ps1 und generierte Metadaten/Fixtures. Root: scripts/audit-native-value-registry.mjs, probe-native-snapshot-absence.mjs, verify-value-read-candidate.ps1, document-value-read-candidate.mjs, export-value-read-via-obsidian.ps1 und Dokumentation. PowerShell, Node, Java/API25, echtes HTTP-MCP SDK, Obsidian-Skill/URI. Keine Sicherheitsänderung, kein Server-/Bitwig-Stop, kein Computer Use in diesem Entwicklungsschritt.

## Speicherzustand und Grenzen

Eigener Save-As-Zielpfad weiterhin nicht als Datei bestätigt. Alternative historische Projektdatei ist kein Beleg der aktuellen Sitzung. UI in diesem Schritt nicht erneut beobachtet. Bitwig bis unabhängiger Sicherung geöffnet lassen. Neue Getter-Receipts und Notenzellen-Kandidat nicht live geprüft; absolute Notenzeiten, aktuelle vollständige EQ-/Compressor-/Clip-Abnahme und Audioauswirkungen weiterhin offen. HTTP-Roundtripzeiten beweisen keine Controller-Thread- oder Audio-Performance.

## Second Brain

Direkte frühere Schreibversuche scheiterten. Ein einzelner normaler Obsidian-URI-Aufruf nach offizieller Dokumentation https://help.obsidian.md/Extending+Obsidian/Obsidian+URI mit absolutem neuem Ziel, content und silent wurde ausgeführt; nach bounded 25 Sekunden war die Zieldatei nicht beobachtet. Keine Wiederholung/Überschreibung, bestehende bed8-Notiz hashgleich. Status ${vault.status}; Second-Brain-Schreibung nicht bestätigt. Lokale Exportnotiz docs/second-brain-export-note-cells/Bitwig API MCP - Native Value Audit und Read-Fix 2026-10-09.md und Journal docs/VALUE_READ_SECOND_BRAIN_EXPORT.json erhalten.

## Nächste Schritte

Beobachtete Existenznachweise für identische API-Objekte zwischen Aliasen teilen, ohne pauschale neue Bindings, unbeobachtete Defaults oder Lockerung der Revisiongrenze. Eigenen Save-As-Effekt unabhängig klären; erst nach Sicherung kumulativen Kandidaten kontrolliert installieren und native Read-/Cleanup-/Notenzellen-Tests durchführen. Gesamtauftrag anhand unveränderter Originalanforderungen fortführen; keine lokale Fixture als Live-Abnahme übertragen.
`;
await writeFile(join(root,'docs/VALUE_READ_CANDIDATE_HANDOVER.md'),text,{flag:'wx'});
await writeFile(join(root,candidate,'docs/VALUE_READ_CANDIDATE_HANDOVER.md'),text,{flag:'wx'});
const update=`\n## Native Value-Prüfung und vorbereiteter Read-Fix\n\n${stamp}: 26.162 registrierte Pfade zweimal nativ geprüft, je 6.047 verifiziert/19.999 beobachtet abwesend/116 unverifiziert. Keine DAW-Mutation. Audit-Sitzung regulär beendet; separate Send-Alias-Diagnosesitzung blieb wegen zwei alten executed=null-Lesefehlern ungeklärt, kein erzwungenes DELETE. Neuer kumulativer Kandidat b01611c: 418 Node-/30 Java-Testklassen, 60 neue Checks, 16 gezielte HTTP-Prüfungen bestanden. Direkte Value-Lesequittungen und öffentlicher Read-Fehlerpfad korrigiert; 116 Snapshot-Lücken weiterhin offen. Produktiv95354b unverändert; Kandidat nicht installiert/live nativ geprüft. Details docs/VALUE_READ_CANDIDATE_HANDOVER.md und zugehörige JSON-Belege. Save-As-Ziel weiterhin unbestätigt, UI in diesem Schritt nicht neu beobachtet. Ein normaler Obsidian-URI-Export bestätigte keine Zieldatei; Second Brain unverifiziert.\n`;
for(const name of ['HANDOVER.md','README.md','docs/CURRENT_STATUS.md']){
 assert.equal(sha(await read(name)),sha(before.get(name)));
 const bytes=before.get(name).toString();
 await writeFile(join(root,name),name==='HANDOVER.md'?bytes.replace(/^Stand [^\n]+/m,`Stand ${stamp}. **Gesamtauftrag51 Abschnitte/729 Anforderungen offen.**`)+update:bytes+update);
}
const audit=JSON.parse(before.get('docs/FULL_GOAL_AUDIT.json'));
const scope=a=>({preamble:a.preamble,sections:a.sections.map(s=>({number:s.number,title:s.title,sourceLineStart:s.sourceLineStart,sourceLineEnd:s.sourceLineEnd,specification:s.specification,items:s.items.map(i=>({line:i.line,text:i.text}))}))});
const preserved=structuredClone(scope(audit));
const evidence=['docs/NATIVE_VALUE_REGISTRY_AUDIT.json','docs/NATIVE_SNAPSHOT_ABSENCE_PROBE.json','docs/VALUE_READ_CANDIDATE_VERIFICATION.json','docs/VALUE_READ_SECOND_BRAIN_EXPORT.json'];
for(const path of evidence)if(!audit.currentEvidence.some(e=>e.path===path))audit.currentEvidence.push({path,sha256:sha(await read(path)),filePresenceProvesCompletion:false});
for(const e of audit.currentEvidence)e.sha256=sha(await read(e.path));
for(const s of audit.sections)for(const e of s.currentEvidence??[])e.sha256=sha(await read(e.path));
audit.timestamp=stamp;
audit.generator='scoped native Value-registry and prepared read-receipt evidence refresh';
audit.preparedValueReadCandidate={buildId:build.buildId,nodeTests:418,javaTestClasses:30,targetedHttpTests:16,nativeVerified:false,installed:false,started:false,remainingNativeSnapshotFailures:116,evidence:'docs/VALUE_READ_CANDIDATE_VERIFICATION.json'};
audit.nativeRegisteredValueAudit={passes:2,pagesPerPass:103,pathsPerPass:26162,verifiedPerPass:6047,absentPerPass:19999,unverifiedPerPass:116,fullProjectOrApiCoverage:false,crossPageAtomic:false};
audit.knownCurrentFailure='Save-As-Zieldatei und aktuelle Sitzungssicherung unbestätigt; UI nicht neu beobachtet. 116 native Value-Felder unverifiziert. Alte Read-Fehler verhinderten Cleanup einer eigenen Diagnosesitzung mit zwei ungeklärten Reads. Neuer Fix nur lokal geprüft; Second-Brain-Zieldatei nicht bestätigt.';
audit.fullGoalComplete=false;
assert.equal(audit.sections.length,51);assert.equal(audit.sections.reduce((n,s)=>n+s.items.length,0),729);assert.deepEqual(scope(audit),preserved);
await writeFile(join(root,'docs/FULL_GOAL_AUDIT.json'),JSON.stringify(audit,null,2)+'\n');
await writeFile(join(root,'docs/FULL_GOAL_AUDIT.md'),before.get('docs/FULL_GOAL_AUDIT.md').toString()+update+'\nAlle 51 Originalabschnitte und 729 Originalanforderungstexte sind unverändert erhalten; Gesamtabschluss nicht bewiesen.\n');
console.log(JSON.stringify({status:'VALUE_READ_DOCUMENTATION_AND_ORIGINAL_SCOPE_PRESERVED',candidateBuildId:build.buildId,sections:51,items:729,history,secondBrainWriteVerified:false}));
