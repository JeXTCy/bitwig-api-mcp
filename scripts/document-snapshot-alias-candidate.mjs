import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..'),read=p=>readFile(join(root,p));
const json=async p=>JSON.parse((await read(p)).toString().replace(/^\uFEFF/,''));
const sha=b=>createHash('sha256').update(b).digest('hex');
const proof=await json('docs/SNAPSHOT_ALIAS_CANDIDATE_VERIFICATION.json');
assert.equal(proof.status,'SNAPSHOT_ALIAS_CANDIDATE_BUILD_ARCHIVE_AND_UNCHANGED_PRODUCTION_PASS');
assert.equal(sha(await readFile(proof.archive)),proof.archiveSha256);
const candidate='release-candidates/snapshot-alias-absence-20261009';
assert.equal(sha(await read(candidate+'/logs/snapshot-alias-build-final.log')),proof.fullBuildLogSha256);
assert.equal((await json(candidate+'/build-info.json')).buildId,proof.candidateBuildId);
const stamp=new Date().toISOString(),history=join(root,'docs/current-status-document-history','snapshot-alias-'+stamp.replace(/[:.]/g,'-'));
const before=new Map();for(const path of ['HANDOVER.md','README.md','docs/CURRENT_STATUS.md','docs/FULL_GOAL_AUDIT.json','docs/FULL_GOAL_AUDIT.md'])before.set(path,await read(path));
await mkdir(history,{recursive:true});for(const [path,bytes]of before)await writeFile(join(history,path.split('/').at(-1)),bytes,{flag:'wx'});
const note=`# Bitwig API MCP – Snapshot-Aliase und Existenznachweis

## Datum und Ziel

${stamp}. Vollauftrag 51 Abschnitte / 729 extrahierte Anforderungen bleibt offen. Die native Registry-Prüfung auf 95354b hatte 58 TARGET_NOT_FOUND-Fehler bei SendBank-Aliasen. Ziel ist eine korrekte Kennzeichnung beobachteter Abwesenheit unter Aliasen desselben öffentlichen API-Objekts, ohne neue Handles, Defaultwerte oder gelockerte Observer-Regeln.

## Ausgangsstand

Produktiv ${proof.productionBuildId}, New 1, Extension-Instanz ${proof.productionExtensionInstanceId}. Native vorangegangene Zweipass-Prüfung: 26.162 registrierte Valuepfade, je 6.047 verifiziert / 19.999 beobachtet abwesend / 116 unverifiziert. Das ist eine initialisierte Registry, keine vollständige Projekt-/API-Abdeckung. Save-As-Zieldatei weiterhin unbestätigt; Bitwig geöffnet lassen. Neuer kumulativer Kandidat aus b01611c; dessen Read-Receipt-Fix und 87ca56d-Notenzellen-Erweiterung bleiben enthalten. Keine erneute native Snapshot-Prüfung des neuen Kandidaten.

## Änderung und technische Erkenntnisse

SessionSnapshot bildet seitenweise einen rein internen IdentityHashMap-Index vorhandener ObjectProxy-Bindings mit registriertem BooleanValue unter .exists und echter Observerrevision >0. Die Indexbildung ruft keine öffentlichen Getter auf. Ein aliasierter Nachweis gilt nur bei Java-Objektidentität (==), identischer registrierter exists-Value-Referenz und identischem tatsächlichem ObjectProxy.exists()-Rückgabewert. Weder Namen, Pfadähnlichkeit noch equals() reichen aus. Beim tatsächlich benötigten Nachweis wird exists.get() erneut gelesen; Revision, Binding und Referenzen müssen danach weiterhin passen.

Alle verwendeten Nachweise werden am Ende der Seite nochmals per Getter bestätigt. Stale Revisionen, neue Bindings, existierendes Ziel oder Getterfehler verwerfen die gesamte Seite mit STALE_TARGET. Einträge mit bestätigter Abwesenheit tragen absenceEvidence mit kanonischem Binding, existsPath, beobachteter Revision und genauer Getterquelle. Fehlende/ungeprüfte Nachweise bleiben VALUE_NOT_VERIFIED. Keine zusätzlichen Observer oder API-Handles, keine Mutation/Navigation, keine Lockerung von Graph.require/read. Die Snapshot-Seiten bleiben ausdrücklich nicht atomar. Die Existenzmarkierung beweist weder Routingziel noch eine vollständige Routingmatrix.

Öffentliche Grundlage: installierte API25-Javadoc ObjectProxy.exists() und javap von Send/Parameter bestätigen den öffentlichen Existenzgetter; Parameter erbt ObjectProxy. Lokales Dokument C:/Program Files/Bitwig Studio/resources/doc/control-surface/api/com/bitwig/extension/controller/api/ObjectProxy.html, SHA256 ${proof.objectProxyJavadocSha256}. Die gleiche Java-Objektreferenz ist ein enger Implementierungsnachweis; unterschiedliche Proxyobjekte werden auch bei equals=true nicht gleichgesetzt. Ob die betreffenden nativen Send-Aliase tatsächlich dieselbe Referenz besitzen, bleibt bis zur Live-Prüfung offen.

## Tests und Verifikation

Kandidat ${proof.candidateBuildId}. Vollbuild bestanden: 418 Node-Tests, 31 explizit im Build verlangte Java-Testklassen, 118 neue Java-Checks und sechs native Dispatch-Fixtures. Vier gezielte Snapshot-HTTP-Tests bestanden; zwölf tatsächliche Java-Receipts (sechs bisherige plus sechs neue) über beide SDK-Modi stateful/stateless. 123 Syntaxmodule / 130 Source- und Lock-Einträge bestätigt. Geprüft: gleicher Proxy mit flachem Alias, nicht beobachtetes false, equals-gleiche verschiedene Objekte, Ersatz des kanonischen Bindings/Valueobjekts, Revisionwechsel während und nach Read, Getterfehler, später Wechsel auf exists=true, verschachtelter Alias und echtes Parameter-Wrapper-Fixture. Keine Setter/Bankwechsel, keine neuen Handles während Snapshot. Unbestätigte Daten bleiben ausgelassen. Fixtures sind kein Bitwig-Livenachweis.

Archiv ${proof.archiveBytes} Byte, SHA256 ${proof.archiveSha256}. Gegen b01611c 277 byteidentische Einträge und exakt vier Deltas: SessionSnapshot.class, neue SessionSnapshot$ObservedExistence.class sowie build-info.json / api-inventory.json. Alle Node-Quelldateien und binding-plan.json sind unverändert. Metadaten im Archiv stimmen mit erzeugten Dateien überein. Unabhängiger Bericht docs/SNAPSHOT_ALIAS_CANDIDATE_VERIFICATION.json. Produktionsarchiv und aktuell geladener Build bleiben 95354b.

## Fehlversuche

Erster Vollbuild stoppte am neuen Parameter-Wrapper-Test: das bisherige SendBank-Fixture liefert channelId() am Channel nicht, wodurch die reale Kontextprüfung vor dem Valuegetter scheiterte. Neue Testfixture um den echten öffentlichen channelId()-Getter ergänzt; produktive Kontextprüfung nicht geändert. Bei der Diagnose vorübergehend READBACK_FAILED im Testresultat gezeigt, keine privaten Gettermeldungen publiziert. Danach 118 Java-Checks und vier gezielte HTTP-Tests bestanden; abschließend vollständiger Build bestanden. logs/snapshot-alias-build-attempt-1.log bleibt erhalten. Indexbildung zusätzlich so begrenzt, dass unbenutzte exists-Accessor-Getter nicht aufgerufen werden.

## Geänderte Dateien und Werkzeuge

Kandidat: extension/src/main/java/de/jextcy/bitwigmcp/SessionSnapshot.java, neue extension/src/test/java/de/jextcy/bitwigmcp/SessionSnapshotAliasTest.java, test/session-snapshot-http.test.mjs und build.ps1; erzeugte Fixtures/Metadaten/Dokumente. Root: scripts/{prepare-snapshot-alias-candidate.mjs,verify-snapshot-alias-candidate.ps1,document-snapshot-alias-candidate.mjs}, Handover/Status/Originalaudit. Werkzeuge: PowerShell, Node, Java21, installierte API25/Javadoc/javap, echtes MCP-SDK mit ephemerem HTTP-Fixture. Keine Dependencies hinzugefügt, keine produktive Quelle geändert, kein Computer Use, Bitwig-/Serverstop oder Sicherheitswechsel.

## Nicht verifiziert und Probleme

Kandidat nicht installiert/gestartet, native Alias-Klassifizierung nicht geprüft. Die 116 nativen Lücken gelten weiter als offen; die 58 OBSERVATION_NOT_READY-Felder (Groove/Send/Farben) werden durch diese Änderung nicht gelöst. Zwei ungeklärte reine Reads aus vorheriger 95354b-Diagnose verhinderten reguläres eigenes Session-DELETE; kein erzwungenes Cleanup. Aktuelle Bitwig-Projektsicherung, absolute Notenzeiten, vollständige aktuelle EQ-/Compressor-/Clip-Abnahme und Audioauswirkung weiterhin unbestätigt. Ein aktueller Health-/Archivcheck zeigt weiterhin 95354b / New 1 und fehlendes eigenes Save-As-Ziel; kein neuer UI-Beleg.

## Second Brain

Vorheriger einmaliger Obsidian-URI-Export blieb ohne bestätigte Zieldatei. Keine blinde Wiederholung desselben Writes. Neue aktuelle Exportkopie nur im Projekt unter docs/second-brain-export-note-cells/Bitwig API MCP - Snapshot-Aliase 2026-10-09.md. Das ist keine bestätigte Vault-Schreibung; bestehende Notiz nicht überschrieben, keine Sicherheitsregel geändert. Vor einer weiteren Übertragung tatsächlichen Zielzustand prüfen. Kein Codex-Memory-Update.

## Befehle und nächste Schritte

Kandidat: PowerShell & .\\build.ps1 (bereits bestanden; bei neuem Code neuen Log verwenden). Rootprüfung scripts/verify-snapshot-alias-candidate.ps1 ist bereits ausgeführt und schützt den Bericht vor Überschreiben. Produktiven Stand read-only mit node scripts/check-current-release.mjs prüfen.

Zunächst Speicherwirkung ohne blindes Save-Retry klären. Erst nach nachgewiesener Sicherung kumulativen Kandidaten kontrolliert installieren. Danach SendBank- und sends-Prefixe sowie gesamte registrierte Values zweimal unabhängig aus Bitwig lesen; bestätigen, ob die 58 Aliasfehler zu beobachteter Abwesenheit werden, während echte Beobachtungslücken sichtbar bleiben. Direkte native Read-Fehler/Cleanup und eigene temporäre Notenzellen ebenfalls prüfen. Gegebenenfalls unterschiedliche native Proxyreferenzen ausdrücklich offen lassen. Danach verbleibenden vollständigen Originalauftrag fortführen.
`;
await writeFile(join(root,'docs/SNAPSHOT_ALIAS_CANDIDATE_HANDOVER.md'),note,{flag:'wx'});
await writeFile(join(root,candidate,'docs/SNAPSHOT_ALIAS_CANDIDATE_HANDOVER.md'),note,{flag:'wx'});
await writeFile(join(root,'docs/second-brain-export-note-cells/Bitwig API MCP - Snapshot-Aliase 2026-10-09.md'),note,{flag:'wx'});
const update=`\n## Vorbereiteter Snapshot-Alias-Kandidat\n\n${stamp}: ${proof.candidateBuildId}, release-candidates/snapshot-alias-absence-20261009. Existenznachweise zwischen Aliasen ausschließlich desselben API-Objekts; echte beobachtete Revision und späterer Gettercheck, keine neuen Handles. 418 Node-/31 Java-Testklassen, 118 neue Checks, sechs neue Dispatch-Fixtures und beide SDK-HTTP-Modi bestanden. Archiv ${proof.archiveBytes} Byte / SHA256 ${proof.archiveSha256}; 277 identische Einträge und vier erwartete Deltas. Produktiv95354b unverändert. Nicht installiert/live geprüft; 116 native Snapshot-Lücken bleiben offen. Details docs/SNAPSHOT_ALIAS_CANDIDATE_HANDOVER.md und docs/SNAPSHOT_ALIAS_CANDIDATE_VERIFICATION.json. Save-As-Ziel nicht bestätigt, kein Neustart. Aktueller Second-Brain-Export lokal vorbereitet, Vault-Schreibung unverifiziert.\n`;
for(const path of ['HANDOVER.md','README.md','docs/CURRENT_STATUS.md']){
 assert.equal(sha(await read(path)),sha(before.get(path)));
 let body=before.get(path).toString();if(path==='HANDOVER.md')body=body.replace(/^Stand [^\n]+/m,`Stand ${stamp}. **Gesamtauftrag51 Abschnitte/729 Anforderungen offen.**`);
 await writeFile(join(root,path),body+update);
}
const audit=JSON.parse(before.get('docs/FULL_GOAL_AUDIT.json'));
const scope=a=>({preamble:a.preamble,sections:a.sections.map(s=>({number:s.number,title:s.title,sourceLineStart:s.sourceLineStart,sourceLineEnd:s.sourceLineEnd,specification:s.specification,items:s.items.map(i=>({line:i.line,text:i.text}))}))});
const original=structuredClone(scope(audit));
audit.currentEvidence.push({path:'docs/SNAPSHOT_ALIAS_CANDIDATE_VERIFICATION.json',sha256:sha(await read('docs/SNAPSHOT_ALIAS_CANDIDATE_VERIFICATION.json')),filePresenceProvesCompletion:false});
for(const e of audit.currentEvidence)e.sha256=sha(await read(e.path));
for(const s of audit.sections)for(const e of s.currentEvidence??[])e.sha256=sha(await read(e.path));
audit.timestamp=stamp;audit.generator='scoped prepared same-object alias absence evidence refresh';
audit.preparedSnapshotAliasCandidate={buildId:proof.candidateBuildId,nodeTests:418,javaTestClasses:31,newJavaChecks:118,nativeVerified:false,installed:false,remainingNativeSnapshotFailures:116,evidence:'docs/SNAPSHOT_ALIAS_CANDIDATE_VERIFICATION.json'};
audit.fullGoalComplete=false;assert.deepEqual(scope(audit),original);assert.equal(audit.sections.length,51);assert.equal(audit.sections.reduce((n,s)=>n+s.items.length,0),729);
await writeFile(join(root,'docs/FULL_GOAL_AUDIT.json'),JSON.stringify(audit,null,2)+'\n');
await writeFile(join(root,'docs/FULL_GOAL_AUDIT.md'),before.get('docs/FULL_GOAL_AUDIT.md').toString()+update+'\nAlle 51 Originalabschnitte und 729 Originalanforderungstexte unverändert erhalten.\n');
console.log(JSON.stringify({status:'SNAPSHOT_ALIAS_DOCUMENTATION_AND_ORIGINAL_SCOPE_PRESERVED',buildId:proof.candidateBuildId,sections:51,items:729,history,secondBrainWriteVerified:false}));
