import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join,resolve} from 'node:path';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex'),json=async p=>JSON.parse((await readFile(join(root,p),'utf8')).replace(/^\uFEFF/,''));
const assert=(v,m)=>{if(!v)throw Error(m);};
const b=await json('docs/SET_PREFLIGHT_CANDIDATE_BUILD_VERIFICATION.json'),p=await json('docs/SET_PREFLIGHT_CANDIDATE_PARITY_VERIFICATION.json'),manifest=await json('docs/SCENE_NAME_PACKAGE_MANIFEST.json');
assert(b.status==='SET_PREFLIGHT_CANDIDATE_BUILD_PASS'&&p.status==='SET_PREFLIGHT_CANDIDATE_PARITY_PASS'&&p.buildId===b.buildId,'Geprüfter Kandidat fehlt');
for(const [path,hash]of [[b.archive,b.archiveSha256],[b.testLog,b.testLogSha256],[b.javaFixtureFile,b.javaFixtureSha256]])assert(sha(await readFile(path))===hash,'Geprüfter Beleg geändert');
for(const e of manifest.entries)assert(sha(await readFile(e.source))===e.expectedSourceSha256,'Eingefrorene Quelle verändert');
const final=await json('docs/SET_PREFLIGHT_CANDIDATE_FINAL_STATE_VERIFICATION.json');
assert(final.status==='SET_PREFLIGHT_CANDIDATE_STAGED_FINAL_PASS'&&final.candidateBuildId===b.buildId&&final.mutatingRequestsIssued===0,'Unabhängige Schlusslesung fehlt');
const now=new Date().toISOString();
const text=`# Bitwig API MCP – Setter-Vorprüfung und Transaktionsreadback

## Projekt / Datum / Ziel

${now}. Eigenständiges Projekt C:/Users/JeXTCy-Razer/source/bitwig-api-mcp. Vollständiger adoptierter Auftrag: 51 Abschnitte/729 Punkte; ACTIVE und unvollständig. Diese Übergabe ergänzt das unveränderte ältere HANDOVER.md und den eingefrorenen manuellen Kopierauftrag. Kein Commit/Push, kein Eingriff ins ursprüngliche Documents/ChatGPT/Bitwig-MCP-Server.

## Ausgangszustand

Tatsächliche alte HTTP-/Bitwig-Runtime91e6 meldete für drei ungültige generische Setter-DryRuns success=true/state=DRY_RUN: normalisierte Volume -0.01, Boolean als JSON-String 'true' und schreibgeschützter Projektname. Trotzdem executed=false/verified=false; die beobachtete unmittelbare Baseline blieb gleich. Der ursprüngliche volle Audit brach zusätzlich an einer gültigen unstrukturierten SDK-Fehlermeldung ab; nur die Schema-Teilprüfung separat erneut bestätigt. Historische Gesamtabnahme bleibt 8/11 INCOMPLETE. Originale Belege erhalten: RUNTIME_DRY_RUN_GUARD_AUDIT.json, RUNTIME_DRY_RUN_GUARD_AUDIT_SUMMARY.json, RUNTIME_MCP_SCHEMA_ERROR_PROBE.json.

Daneben reproduzierte der frühere lokale Transaktionsentwurf einen falschen COMMITTED/verified=true bei ausdrücklich unverifiziertem erneuten Readback. Scene-Namenbasis3c36 bereits lokal geprüft, noch nicht installiert. Die vier manuellen Paketquellen und bisherigen Ziele bleiben genau unverändert; dieses neue Archiv ist kein heimlicher Ersatz dafür.

## Arbeit / geänderte Dateien / technische Entscheidungen

Neuer gemeinsamer Kandidat: ${b.directory}. Build ${b.buildId}; Basis ${b.baseBuildId}. src/core.mjs verlangt bei Commit strikt success===true, verified===true und einen ausdrücklich enthaltenen value, bevor die bisherigen Wert-/Kontext-/Displayvergleiche stattfinden. Der früher geprüfte Ein-Guard-Draft bleibt unverändert; Kandidaten-Guard unterscheidet sich nur durch ein Leerzeichen nach dem hasOwn-Komma. Test/core.test.mjs ergänzt drei Read-Mocks um verified=true, damit die bisherigen Kontext-/Wertschutztests weiter genau diese Fehler prüfen.

SetValuePreflight.java prüft den tatsächlich registrierten öffentlichen SettableValue-Typ. Graph.set und Extension.set verwenden denselben Validator; Extension prüft vor DryRun, No-op und Setter. Bestehende Vorwert-, Kontext-, Compare-and-set-, Toleranz- und Readinessguards bleiben davor bzw. erhalten. Keine neue Factory, Observerregistrierung oder Methodenfreigabe. Der bestehende SceneNameScope wird ebenfalls vor den DryRun gebracht und bleibt danach Bestandteil des späteren Readbacks.

Verträge: RangedValue als echte endliche JSON-Zahl, normalisiert0..1; raw nur endlich, kein erfundener physikalischer Universalbereich. Boolean als JSON-Boolean; Integer ganzzahlig innerhalb Int32; Double endlich; String/TimeSignature als JSON-String. Enum-ID wird anhand der öffentlichen enumDefinition/valueDefinitionFor/getId geprüft, sofern die Definition verfügbar ist; fehlende Definition wird nicht als bestätigte Domain ausgegeben. Color genau vier endliche numerische Komponenten0..1. Nicht schreibbare Values auch bei gleichem Vorwert abweisen. Arranger-Cursor-Identitätsbeschränkung bleibt erhalten. Signaturen aus installierter öffentlicher API25; erster javap-Versuch im falschen Paket com.bitwig.extension.api schlug fehl, korrekt ist com.bitwig.extension.controller.api. Keine Time-Signature-Grammatik oder gerätespezifische Raw-Skala erfunden.

Gültige DryRuns liefern validationScope=public_setter_json_type_and_exposed_bounds, enumDomainChecked nur bei geprüftem öffentlichem Katalog und semanticDomainGuaranteed=false. success im DryRun bedeutet ausschließlich zulässige Planung innerhalb dieses belegten Vertrags; ausgeführt/verifiziert bleibt false. Gerätebezogene semantische Grenzen und spätere API-Fehler bleiben möglich. Echte Writes behalten zwei verschiedene spätere Controller-Beobachtungen mit Root-/Target-/Revisionsschutz; Setter-Rückkehr allein bestätigt keinen Zielzustand.

Angepasst: src/core.mjs, test/core.test.mjs, extension/.../Graph.java, Extension.java, build.ps1. Neu: SetValuePreflight.java, SetValuePreflightTest.java, test/set-value-preflight-http.test.mjs, test/transaction-readback.test.mjs. Reproduzierbare Projekt-Skripte: prepare-set-preflight-candidate.mjs, verify-set-preflight-candidate.ps1, verify-set-preflight-parity.mjs, document-set-preflight-candidate.mjs. Vorbereitung erzeugt einen neuen UUID-Kandidaten, keine vorhandene Version überschreiben. Vollständige Paritätsliste in SET_PREFLIGHT_CANDIDATE_PARITY_VERIFICATION.json:123 identische und9gezielt angepasste/neue Dateien,8 ältere Kandidatenarchive unverändert.

## Werkzeuge / Befehle / Tests

PowerShell, Node26.7, vorhandener MCP-SDK1.32/Hono2.1.3/Zod, JDK21, öffentliche installierte Bitwig6.1/API25, bestehende projektlokale Gson2.13.2. Keine neue Abhängigkeit, keine Systeminstallation oder Sicherheitsänderung. Vollständiger Build tatsächlich ausgeführt:

\`\`\`powershell
& '${b.directory}\\build.ps1'
& 'C:\\Users\\JeXTCy-Razer\\source\\bitwig-api-mcp\\scripts\\verify-set-preflight-candidate.ps1'
node 'C:\\Users\\JeXTCy-Razer\\source\\bitwig-api-mcp\\scripts\\verify-set-preflight-parity.mjs'
\`\`\`

238 Node-Tests PASS,15 Java-Testklassen PASS. Neue93 Java-Checks an tatsächlicher Extension.execute/Graph.set und deren Pending-Callbacks mit öffentlichen API-Mocks: ungültige Typen/Bereiche/readonly einschließlich No-op, Enum-ID, TimeSignature-Typ, Farbe, rohe Werte ohne erfundene Skala,8 gültige Settertypen, CAS/Readiness/Arrangeridentität, NaN/Infinity und Scene-Indexschutz im DryRun. Vorfehler mit0Setter/0Pending und executed=false; gültige Writes mit späterem Readback. SceneName39/LaterReadback27/CommandEvidence25 und alle bisherigen Regressionen erhalten.

Sechs tatsächlich von Java erzeugte Negativ-Receipts (drei reproduzierte Lücken jeweils DryRun und realer Request mit Mockziel) über offiziellen MCP-SDK und echte Loopback-HTTP-Server in stateful und stateless Modus:12 Fixture-Calls, separater synthetischer Vorwert-Read vor der Native-Antwort. isError, false/false/false, Native-Fehlerdetails und zusätzliches MCP-Ziel-/Vorwert-/Sollwert-/known-Envelope geprüft. Das ist HTTP-Vertragsprüfung mit Service-Mock, kein TCP- oder Bitwig-Roundtrip. Fünf neue Commit-Tests importieren die tatsächliche Kandidatenklasse; kein Import einer alten Basis oder Test-Hook als Erfolgsschein.

Erster vollständiger Build scheiterte ausschließlich an zwei neuen HTTP-Assert-Erwartungen: MCP ergänzt die native Fehlerstruktur um target/candidates/previous/actual/requested/known. Test korrigiert, alle nativen Fehlerfelder und alle ergänzten Felder separat exakt geprüft; Produktions-Fehlervertrag nicht abgeschwächt. Diagnose erhalten in logs/set-preflight-candidate-build-first-failed.log. Danach vollständiger erneuter Build mit Exit0 und238/238PASS, keine weiteren Wiederholungen ohne Anlass.

## Verifiziert

SourceHash93 Dateien einschließlich Lock stimmt mit Build-ID und Archivinbettung überein;77 Syntaxmodule,66 Tools und71 Beispiele weiterhin schema-gültig und identisch zur Basis. Archiv565990Byte SHA256 ${b.archiveSha256}; korrekte Extension-Service-Registration, neue Produktionsklasse vorhanden, keine Bitwig-Implementierungs-/Testklassen enthalten. Buildlog SHA256 ${b.testLogSha256}; echte Java-Fixture SHA256 ${b.javaFixtureSha256}. Überprüfer liest alle Dateien erneut. Parent-Source54/Archiv91e6,8 ältere Archive, voller Originalanhang und vier eingefrorene Paketquellen/-ziele unverändert. Archivpfad: ${b.archive}.

${b.timestamp}: tatsächlicher GET health/version bestätigt HTTP=Native ${b.nativeBuildId}, verbunden/New 1/playing=false/Pending0. Dieser Nachweis gehört zur alten Runtime, nicht zu ${b.buildId}. Own-Server zuletzt unter Exec90423/PID36876 gestartet; vor jeglichem späteren Lifecycle neu prüfen, keine alten PID-Skripte blind verwenden. Langfristige Persistenz/Beendigungsursache älterer Handles bleibt UNKNOWN.

Unabhängige Schlusslesung ${final.timestamp}:11 tatsächlich verifizierte SDK-Value-Reads einschließlich wiederholtem Projektroot ${final.verifiedReadValues['project.getRootTrackGroup.channelId']},New1/gestoppt,8Scenes/Viewport0/Trackbank4. Frischer CIM-Prozessnachweis PID${final.ownHttpPid}/UTC-Start${final.ownHttpProcessCreationUtc}, exakterNodepfad/-Command und alleinigerLoopbackListener, Exec90423 zusätzlich noch lebend; keineLifecycle-/DAW-Mutation. Dateien SET_PREFLIGHT_OWN_HTTP_PROCESS_READBACK.json und SET_PREFLIGHT_CANDIDATE_FINAL_STATE_VERIFICATION.json. Der erste ad-hoc Prozessvergleich scheiterte an einer eigenen Datumsumwandlung: ConvertFrom-Json erzeugte bereits DateTime, DateTime.Parse interpretierte dessen lokalisierten String als anderes Datum. Tatsächlicher Prozess/Startzeit/Listener waren unverändert; Diagnose getrennt gelesen. Neuer reproduzierbarer verify-set-preflight-owned-process.ps1 vergleicht UTC-Ticks, behält DateTime typisiert bzw. parst reine Strings kulturunabhängig; danach PASS. Kein Neustart oder angeblicher Serverfehler daraus abgeleitet.

## Nicht verifiziert / Probleme / Grenzen

Neuer Kandidat weder installiert noch in Bitwig geladen; keine aktuelle DAW-Gegenprüfung der drei DryRun-Korrekturen oder des Commit-Guards. Kein globaler Methoden-/API-Vollabdeckungsbeleg. Scene-Identity/Content weiterhin false; alte eigeneViewportfixture vollständig aufgeräumt, Auswahländerung[]→[7] noch offen, historische Baseline nicht als restauriert ausgeben. Vollständige EQ-/Compressor-/Clip-Abnahme und sämtliche übrigen Anhangpunkte weiter gesondert prüfen. Metadata/HTTP200/Build/Test-Mocks nicht mit Bitwig-Effekt verwechseln.

Vault-Zugriff aus Agentenkontext zuvor EBADF, ACL der Agentengruppe nur Lesen/Ausführen. Keine Rechte-/Defenderänderung oder erneuter alternativer Writer. Diese neue Ergänzung ausschließlich lokal als docs/second-brain-export-set-preflight/Bitwig API MCP Setter-Vorprüfung.md mit Hash-Readback vorbereitet; Obsidian nicht tatsächlich aktualisiert. Unverändertes ausstehendes Vier-Dateien-Paket3c36 ist getrennt. Keine weitere Kopierfrage gestellt.

## TODO / empfohlene nächste Schritte

Bereits angefragte normale Benutzerkopie der vier festen Dateien rücklesen, ohne dieses Paket zu verändern. Danach Build-/Projektroot-/Listenerabgleich und passende eigene Serverversion prüfen, vor Tests unabhängigen aktuellen Projektzustand aufnehmen. Den neuen9689-Kandidaten erst über einen eigenen eindeutig dokumentierten Installationsschritt übernehmen; nie unbemerkt statt3c36 kopieren. Nach Laden dieses Kandidaten ausschließlich die bereits genehmigten temporären Testobjekte/New1 verwenden; korrigierte DryRuns und Commit-Roundtrip unabhängig gegen tatsächliche Bitwig-Werte prüfen. Anschließend fehlende API-/init-/Spezialpfade weiter implementieren und jeweils passend testen; Gesamtziel bleibt ACTIVE.
`;
await writeFile(join(root,'docs/SET_PREFLIGHT_CANDIDATE_HANDOVER.md'),text);await writeFile(join(b.directory,'docs/SET_PREFLIGHT_CANDIDATE_HANDOVER.md'),text);
const staged=join(root,'docs/second-brain-export-set-preflight');await mkdir(staged,{recursive:true});const target=join(staged,'Bitwig API MCP Setter-Vorprüfung.md');await writeFile(target,text);assert(sha(await readFile(target))===sha(text),'Lokale Wissenskopie abweichend');
const marker='<!-- set-preflight-candidate:start -->',end='<!-- set-preflight-candidate:end -->',note=`${marker}\nNeuester lokal geprüfter gemeinsamer Kandidat ${b.buildId}:238NodeTests/15JavaKlassen/93neuePreflightchecks,66Tools/71Beispiele. Generischer DryRun/No-op/Setter prüft öffentlichen Typ/Schreibbarkeit/belegte Grenzen; Commit verlangt ausdrücklich verifizierten erneuten Value. Zwei spätere Readbacks bleiben erhalten. Nicht installiert/live geprüft; alte91e6-DryRun-Abnahme8/11 bleibt INCOMPLETE. Vier-Dateien-Paket3c36 unverändert, Obsidianergänzung nur lokal vorbereitet. Details docs/SET_PREFLIGHT_CANDIDATE_HANDOVER.md; voller Auftrag ACTIVE.\n${end}`;
for(const path of ['SPEC.md','docs/CURRENT_STATUS.md']){let s=await readFile(join(root,path),'utf8');if(s.includes(marker)){const a=s.indexOf(marker),z=s.indexOf(end,a);assert(z>=0,'Dokumentmarker offen');s=s.slice(0,a)+note+s.slice(z+end.length);}else s+='\n\n'+note+'\n';await writeFile(join(root,path),s);}
const report={timestamp:now,status:'SET_PREFLIGHT_CANDIDATE_DOCUMENTATION_STAGED_PASS',buildId:b.buildId,projectHandover:'docs/SET_PREFLIGHT_CANDIDATE_HANDOVER.md',stagedSecondBrain:target,stagedSha256:sha(text),vaultWriteVerified:false,frozenPackageChanged:false,candidateInstalled:false,liveCandidateVerified:false,goalComplete:false};await writeFile(join(root,'docs/SET_PREFLIGHT_CANDIDATE_DOCUMENTATION_VERIFICATION.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
