import {readFile,writeFile,readdir} from 'node:fs/promises';import {createHash} from 'node:crypto';import {resolve,join} from 'node:path';import assert from 'node:assert/strict';
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,'')),sha=b=>createHash('sha256').update(b).digest('hex');
const previous=await json('docs/G5_PERSISTED_MULTITRACK_CURRENT_CHECKPOINT_20261015.json'),stop=await json('docs/G5_NATIVE_SEND_ENABLED_UNKNOWN_STOP_20261015.json'),matrixPath='docs/G5_NEW_BUILD_NATIVE_SEND_STOP_WAVE_MATRIX_20261015.json',matrix=await json(matrixPath);
assert.equal(matrix.unknowns,1);assert.equal(matrix.nativeToolActions,944);assert.equal(matrix.semanticWriteRequests,26);assert.equal(matrix.counts.PASS_PARTIAL,39);assert.equal(matrix.counts.NOT_TESTED,150);
for(const d of previous.documents)assert.equal(sha(await readFile(d.path)),d.sha256,d.path);
assert.equal(sha(await readFile(previous.project.path)),previous.project.sha256);assert.equal(sha(await readFile(previous.project.postCopy)),previous.project.sha256);
for(const p of stop.protectedFiles)assert.equal(sha(await readFile(p.path)),p.sha256,p.path);
assert.equal(sha(await readFile(stop.installedExtension.path)),stop.installedExtension.sha256);
for(const path of ['docs/G5_SEND_ENABLED_GUARD_PRECHANGE_20261015.json','docs/G5_SEND_ENABLED_CONTRACT_PRECHANGE_20261015.json','docs/G5_SEND_ENABLED_BUILD_HOOK_PRECHANGE_20261015.json']){
 const backup=await json(path);for(const f of backup.files??[backup])assert.equal(sha(await readFile(f.backup)),f.sha256,f.backup);
}
const dev='release-candidates/note-preflight-evidence-20261010/',changedFiles=[];
for(const path of ['extension/src/main/java/de/jextcy/bitwigmcp/SendValueState.java','extension/src/test/java/de/jextcy/bitwigmcp/SendValueStateTest.java','extension/src/test/java/de/jextcy/bitwigmcp/SendEnabledGuardTest.java','src/server.mjs','test/track-bank-window-foundation.test.mjs','test/send-enabled-contract-compatibility.mjs','test/send-enabled-contract-compatibility.test.mjs','build.ps1'])changedFiles.push({path:dev+path,sha256:sha(await readFile(dev+path))});
const root=resolve(dev),sourceHash=createHash('sha256');let sourceFileCount=0;
async function walk(dir){for(const e of (await readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const p=join(dir,e.name);if(e.isDirectory())await walk(p);else if(/\.(java|mjs|json)$/.test(e.name)){sourceHash.update(p.slice(root.length));sourceHash.update(await readFile(p));sourceFileCount++;}}}
await walk(join(root,'src'));await walk(join(root,'extension'));sourceHash.update(await readFile(join(root,'package-lock.json')));
const candidateSourceDigest=sourceHash.digest('hex');assert.notEqual(candidateSourceDigest,previous.buildId);
const compile=await json('builds/g5-java-targeted-send-enabled-guard-20261015/compile-result.json');
const offline={timestamp:new Date().toISOString(),status:'SEND_ENABLED_SAFETY_GUARD_OFFLINE_TARGETED_PASS_NOT_PACKAGED_NOT_NATIVE',loadedBuildId:previous.buildId,candidateSourceDigest,sourceDigestIsReleasedBuildId:false,sourceFileCount,changedFiles,backups:['docs/G5_SEND_ENABLED_GUARD_PRECHANGE_20261015.json','docs/G5_SEND_ENABLED_CONTRACT_PRECHANGE_20261015.json','docs/G5_SEND_ENABLED_BUILD_HOOK_PRECHANGE_20261015.json'],red:{log:'logs/g5-send-enabled-red-20261015.log',sha256:sha(await readFile('logs/g5-send-enabled-red-20261015.log')),javaExitCode:1,expectedFailure:'Disabled-send preflight entered level setter',compiledAgainst:'builds/g5-java-targeted-final-20261015'},compile,javaTargeted:{terminalChunk:'dfb038',exitCode:0,classes:[{name:'SendEnabledGuardTest',reportedChecks:12},{name:'SendValueStateTest',reportedChecks:193,fixtures:29},{name:'SendBankStateTest',reportedChecks:106},{name:'SendControlsStateTest',reportedChecks:25}],nativeClaim:false},nodeTargeted:{execSessionId:37380,terminalChunk:'3fe886',exitCode:0,tests:32,passed:32,failed:0,cancelled:0,skipped:0,durationMs:11140.3695,command:'node --test --test-concurrency=1 test/send-enabled-contract-compatibility.test.mjs test/send-value-http.test.mjs test/send-controls.test.mjs test/send-controls-http.test.mjs test/send-bank-http.test.mjs test/track-bank-window-foundation.test.mjs',receiptOrigin:'Actual tool terminal results; HTTP tests replay existing audited Java fixtures, new guard itself verified by fresh Java production execute tests.'},syntax:{serverMjsNodeCheck:true,buildPs1Parser:true},guardContract:'Reject disabled sends before level setter, including dryRun. Require the same existing public isEnabled receiver and true state before setter and during later getter verification. Enable only through a separate explicit configure_send request. No extra setters, retry or rollback.',historicalCompatibility:'Only exact audited safety-description text normalized; historical schema/annotations and unrelated text remain strictly checked.',rootCause:'Missing enabled preflight and neighbor verification confirmed in source. Specific native false->true transition observed once; automatic activation causality remains a hypothesis, not a documented API guarantee.',fullBuildStarted:false,archiveRepacked:false,installed:false,nativeVerified:false,fullSuitePassedForCandidate:false,nativeSurveyBlocked:true,fullGoalComplete:false,secondBrainSynced:false};
await writeFile('docs/G5_SEND_ENABLED_GUARD_OFFLINE_READBACK_20261015.json',JSON.stringify(offline,null,2)+'\n',{flag:'wx'});
const report=`# Bitwig API MCP — Send-Aktivierung: native Stop-Grenze und Offline-Schutz

Datum: 2026-10-15. Gesamtziel Original20 / Ergänzungen 0–7 / Native8 / Reset8 bleibt aktiv.

## Ausgangszustand und Ziel

Ein geladener DEV-Build 5dc0999e… mit Instanz ${previous.extensionInstanceId}, eigener HTTP-/Bridgehost in execSession3620. Nach verifiziertem Mehrspur-Save/Reopen sollten Send-/Parameterfunktionen gemeinsam in derselben Sitzung geprüft werden.

## Tatsächlich ausgeführte native Gruppe

Die erste neue Treiberversion hielt nach einem Getter an: falsche Annahme executed=true bedeute Setter. Das Receipt belegt ausschließlich StringValue.get; Erratum separat erhalten. Korrigierte Lesegruppe: 121 Aufrufe, 0 Writes, 0 UNKNOWN. Ranged-Getter, Parameter-reset/state, Track-Crossfade, beide Send-Fenster, Send-Control/read und MIDI/state bestanden jeweils nur im dokumentierten Teilscope.

Auf beiden eigenen Spuren: Send0 mit Name FX 1, Pegel0, AUTO, enabled=false, keine Send-Automation. destinationId=null; keine bestätigte Zielroute oder Audioübertragung.

Schreibgruppe: 43 Aufrufe, 2 Schreibaufträge. Eigene neue Spur explizit disarmed und zweimal gelesen. Ein Levelsetter setzte Send0 auf0.125; Setter genau einmal eingetreten/zurückgekehrt, zwei spätere Getter bestätigten den Level. Die erste unabhängige Send-Bank-Rücklesung zeigte aber enabled=true statt false. Damit sofort UNKNOWN_PARTIAL_EFFECT. Geplante Rückkehr, Modus-/Enable-Tests und zweite Nachbar-Rücklesung nicht ausgeführt.

## Aktuelle Sicherheitsgrenze

Keine weiteren nativen RPCs nach dem unerwarteten Nachbarwert. Kein Retry, Rollback, Save, Reopen, Installation oder Session-DELETE. Clienttransport geschlossen; die eigene unbekannte HTTP-Sitzung wurde nicht terminiert. Host3620 bleibt laufen. Passives /health zeigte pending0, serverseitig quarantined=false. Diese Serveranzeige hebt den durch den Treiber belegten Scope-HOLD ausdrücklich nicht auf.

Letzter beobachteter Zustand der neuen Spur ${stop.trackId}: Send0 Pegel0.125, Display -54.2 dB, AUTO, enabled=true; vorher mute=true und Transport gestoppt. Aktuelles isModified wurde nach der Stop-Grenze nicht erneut abgefragt. Zustand im Speicher entspricht nicht dem bestätigten Save. Gespeicherte Main-Datei bleibt SHA ${previous.project.sha256}, 54474 Bytes; unveränderbare post-g5-multitrack-pattern-saved-20261015.bwproject ebenfalls identisch. Geschützte Releases und Fremdextensions erneut hashgeprüft. Keine Audioaussage.

## Diagnose und Reparatur

Bestätigter Produktmangel: SendValueState prüfte ausschließlich Level-/Scopebedingungen und nicht den enabled-Nachbarzustand. Ob Bitwig selbst automatisch aktiviert hat, ist aus einem Versuch und der öffentlichen API-Dokumentation nicht abschließend bewiesen; keinen bekannten allgemeinen API-Vertrag erfinden. Send.isEnabled ist ein öffentlicher SettableBooleanValue, seit API18, lokale Javadocs der Installation als Quelle.

Konservative Offline-Korrektur: Disabled-Sends vor jedem Levelsetter mit SEND_DISABLED_REQUIRES_EXPLICIT_ENABLE ablehnen. Aktuelle öffentliche isEnabled-Bindung und enabled=true vor dem Setter sowie während späterer Verifikation prüfen. Aktivierung bleibt ein eigener ausdrücklicher configure_send-Auftrag. Kein zusätzlicher Setter, keine implizite Aktivierung, kein Retry/Rollback. Receiver-/Enabled-Wechsel nach einem Setter verhindern Erfolg. Das ist ein Schutz für den dedizierten Send-Level-Pfad, keine Gesamtabnahme aller generischen Value-Aliases.

Geändert: SendValueState.java, SendValueStateTest.java, neuer SendEnabledGuardTest.java, src/server.mjs (Vertragstext), historischer Foundation-Vergleich mit eng begrenztem Send-Vertragshilfstest, build.ps1 (neuen Java-Test im künftigen Vollbuild registriert). Alle acht Dateien und Backups stehen mit Hash in G5_SEND_ENABLED_GUARD_OFFLINE_READBACK_20261015.json. Ein Zwischenfehler des Patchgenerators stoppte nach Servertext/Hilfsdatei vor der Foundation-Änderung; exakter verschachtelter Ausdruck anschließend korrigiert, keine native Wirkung.

## Tests und Grenzen

Red-Test gegen alte Klassen: exit1 mit Disabled-send preflight entered level setter. Neuer Quellstand: gezielte Java-Kompilation113 Produkt-/152 Testquellen erfolgreich; 4 Java-Testklassen bestanden (12 /193 /106 /25 gemeldete lokale Checks). 32 Node-/SDK-/HTTP-/Vertrags- und Nachbarregressionen bestanden, 0 Fail/Cancel. Java-Schutzfälle laufen über echten Extension.execute mit API-Proxies; HTTP-Regressionen nutzen vorhandene auditierte Java-Fixtures. Syntaxprüfung für Server und PowerShell-Buildskript bestanden.

Kein neuer Vollbuild, kein Packaging, keine Installation und keine native Regression des Schutzes. Aktueller Quellstand hat einen neuen berechneten Digest ${candidateSourceDigest}; build-info, laufender Host und geladene Extension bleiben auf5dc0999e…. Frühere3459Node/146Java-Vollvalidierung gilt für den geladenen alten Stand, nicht für diesen neuen Entwurf.

## Matrix und Ablauf

191 Tools /1224 Varianten; 944 Toolaufrufe (943 mit Bitwig-Bezug,1 lokale MIDI-Inspektion),26 semantische Schreibaufträge,1 lokaler Dateiexport,14 Bindungsnavigationen. 39 Teil-PASS /1 Monitoring-FAIL /1 UNKNOWN_PARTIAL_EFFECT /150 NOT_TESTED /0 PASS_FULL. Der Send-Levelsetter bleibt trotz eigenem grünen Teilreceipt UNKNOWN aufgrund unabhängiger Nachbarverifikation. Aktuelle Matrix: G5_NEW_BUILD_NATIVE_SEND_STOP_WAVE_MATRIX_20261015.json. Historische Matrizen/Receipts unverändert.

Dieser Abschnitt:0 zusätzliche Vollbuilds/Extensionwechsel/Bitwigstarts/GUI-/Browser-Aktionen. Nur gezielte Java-Kompilation/Regressionsprüfung. Bisheriger G5-Zyklus weiterhin2 Vollbuildversuche +1 vollständige Node/Syntax/Source-Validierung,1 Extensionwechsel,1 Bitwigstart,38 Computer-Use-Toolaufrufe/66 sky-API-Aufrufe. Keine erfundenen Einsparungszeiten.

## Fehlercluster und Fortsetzung

1. SEND_ENABLED_NEIGHBOR_EFFECT: native Hold-Grenze aktiv, Offline-Schutz vorbereitet; nativ ungeprüft. Mensch muss den betroffenen eigenen TEST-Zustand ausdrücklich sichern/verwerfen und sauber beenden, oder eine nachweislich getrennte unbelastete TEST-Isolation schaffen. Bis dahin nur statisch/offline weiterarbeiten; Hostnichtblindneustarten.
2. MONITOR_CURSOR_ENUM: Callbackauto/GetterAUTO; weiterhin FAIL_CONFIRMED. Trackbank-Enum-Nachweis ist kein Cursor-Nachweis. Keine erfundene Case-/Aliasgleichsetzung.
3. DEVICE_BANK_ENUM: historische API-Grenze audio_to_audio/audio-effect bleibt BLOCKED_API; bekannten Risikopfad nicht wiederholen.
4. MIDI_FIXTURE_EXIT: ursprünglicher Offline-Prozessfehler bleibt ursächlich ungeklärt; frühere erfolgreiche volle Nachvalidierung separat erhalten.

Vor einer nächsten gebündelten Extensionwelle Offline-Schutz und weitere belegte Cluster zusammenführen, vollständige Validierung einmal durchführen, erst nach gelöstem TEST-Hold kontrolliert tauschen und mit neuer Build-/Instanzbindung regressionstesten. Alte native Pässe nicht übertragen.

Second Brain: Vault bleibt wegen dokumentierter Policy unbeschrieben. Vier lokale Pending-Markdowns aktualisiert, secondBrainSynced=false. Keine Codex-Memory-Dateien verändert.
`;
const detailed='docs/G5_SEND_ENABLED_GUARD_HANDOVER_20261015.md';await writeFile(detailed,report,{flag:'wx'});
const marker='g5-send-enabled-unknown-current-20261015';
const block=`<!-- ${marker}:start -->
## Aktuell: Send-Schreibkette gesperrt, konservativer Schutz offline geprüft

**2026-10-15.** In derselben geladenen Bitwig-Sitzung bestanden 121 weitere Send-/Parameter-/MIDI-Leseaufrufe. Danach: eigene neue TEST-Spur disarmed; Send-Pegel genau einmal auf **0.125** gesetzt und als Level bestätigt. Unabhängige Rücklesung zeigte zugleich unerwartet **enabled=false → true**. Sofort **UNKNOWN_PARTIAL_EFFECT**: keine geplante Rückkehr, weiteren nativen RPCs, Session-DELETE, Save oder Reopen. Letzter Sendzustand0.125/AUTO/enabledtrue; aktuelles isModified nach Stop nicht abgefragt. Ursache der Aktivierung nicht abschließend bewiesen.

**Native HOLD-Grenze ist verbindlich.** Host **execSession3620** läuft weiter; passives Health pending0/quarantinedfalse ist **keine Entsperrung** des Treiber-HOLD. Instanz **${previous.extensionInstanceId}**, installierter/geladener Build **${previous.buildId}**, Archiv **${previous.archiveSha256}**. Eigene gespeicherte Main-Datei und Backup bleiben **82f04227… /54474Bytes**; Speicherzustand nicht als identisch behandeln. Geschützte Releases/Fremdextensions hashgeprüft.

**Offline vorbereitet:** deaktivierte Sends vor dem Levelsetter abweisen; dieselbe öffentliche isEnabled-Bindung und enabled=true während Verifikation prüfen. Aktivierung separat ausdrücklich über configure_send. Red-Test gegen alten Code bestätigt; 4 Java-Klassen und32 Node-/SDK-/HTTP-/Vertragsprüfungen bestanden. Quellstand geändert, **nicht vollständig gebaut, nicht gepackt/installiert, nicht nativ bestätigt**. Frühere3459Node/146Java-Vollvalidierung gilt nur für5dc0999e…. Keine zusätzlichen Vollbuilds, Swaps, Bitwigstarts oder GUI-/Browseraktionen in dieser Fortsetzung.

**Neue Matrix:**191Tools/1224Varianten, **944Toolaufrufe /26Schreibaufträge /1lokalerExport**, **39Teil-PASS /1Monitoring-FAIL /1UNKNOWN /150NOT_TESTED /0PASS_FULL**. Eigener grün gemeldeter Send-Level-Teilbeleg wird durch die unabhängige Nachbarabweichung ausdrücklich zu UNKNOWN herabgestuft. Ein früher Lesetreiber-Assert war ein separat dokumentierter Testfehler, kein Produkt-FAIL.

**Belege und exakte Fortsetzung:** [Sicherheits-HOLD](docs/G5_NATIVE_SEND_ENABLED_UNKNOWN_STOP_20261015.json), [aktuelle Matrix](${matrixPath}), [Offline-Schutz](docs/G5_SEND_ENABLED_GUARD_OFFLINE_READBACK_20261015.json), [ausführliche Übergabe](${detailed}). Betroffenen TEST-Zustand durch menschliche Sicherung/Verwerfen/sauberes Beenden klären oder belegte unabhängige Isolation schaffen. Bis dahin nur statisch/offline weiterarbeiten. Keine alten wx-Treiber oder gespeicherten Baselines blind wiederverwenden. Weitere Fixwelle bündeln; Monitoring-/Device-Enum-Grenzen erhalten.

Gesamtziel aktiv und unvollständig. Vault nicht synchronisiert; vier lokale Second-Brain-Pendingdateien aktualisiert, **secondBrainSynced=false**.
<!-- ${marker}:end -->

`;
const documents=[];for(const d of previous.documents){const old=await readFile(d.path,'utf8');assert.ok(!old.includes(marker));await writeFile(d.path,block+old);documents.push({path:d.path,sha256:sha(await readFile(d.path))});}
await writeFile('docs/G5_SEND_STOP_CURRENT_CHECKPOINT_20261015.json',JSON.stringify({timestamp:new Date().toISOString(),status:'NATIVE_UNKNOWN_HOLD_AND_OFFLINE_SEND_GUARD_CURRENT_HANDOVER_SEALED',loadedBuildId:previous.buildId,extensionInstanceId:previous.extensionInstanceId,candidateSourceDigest,installedArchiveSha256:previous.archiveSha256,nativeSurveyBlocked:true,serverQuarantineIsNotHoldAuthority:true,hostExecSessionId:3620,hostStillRunning:true,incident:'docs/G5_NATIVE_SEND_ENABLED_UNKNOWN_STOP_20261015.json',incidentSha256:sha(await readFile('docs/G5_NATIVE_SEND_ENABLED_UNKNOWN_STOP_20261015.json')),matrix:matrixPath,matrixSha256:sha(await readFile(matrixPath)),counts:matrix.counts,nativeToolActions:944,semanticWriteRequests:26,unknowns:1,passFull:0,offlineReadback:'docs/G5_SEND_ENABLED_GUARD_OFFLINE_READBACK_20261015.json',offlineReadbackSha256:sha(await readFile('docs/G5_SEND_ENABLED_GUARD_OFFLINE_READBACK_20261015.json')),detailedHandover:detailed,detailedHandoverSha256:sha(await readFile(detailed)),project:previous.project,documents,nativeFollowupAllowed:false,fullGoalComplete:false,secondBrainSynced:false},null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:'SEND_STOP_AND_OFFLINE_GUARD_HANDOVER_SEALED',documents:documents.length,nativeSurveyBlocked:true,candidateSourceDigest,sourceFileCount,counts:matrix.counts}));
