import {readFile,writeFile,mkdir} from 'node:fs/promises';import {createHash} from 'node:crypto';import {resolve,join} from 'node:path';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex'),json=async p=>JSON.parse((await readFile(join(root,p),'utf8')).replace(/^\uFEFF/,'')),assert=(v,m)=>{if(!v)throw Error(m);};
const b=await json('docs/NORMALIZED_INVOCATIONS_CANDIDATE_BUILD_VERIFICATION.json'),p=await json('docs/NORMALIZED_INVOCATIONS_CANDIDATE_PARITY_VERIFICATION.json'),r=await json('docs/NORMALIZED_INVOCATIONS_RUNTIME_INVENTORY.json'),old=await json('docs/QUERY_RESULTS_CANDIDATE_FINAL_STATE_VERIFICATION.json'),baseline=await json('docs/NORMALIZED_INVOCATIONS_BASELINE_REPRODUCTION.json');
assert(b.status==='NORMALIZED_INVOCATIONS_CANDIDATE_BUILD_PASS'&&p.status==='NORMALIZED_INVOCATIONS_CANDIDATE_PARITY_PASS'&&p.buildId===b.buildId,'Nachweiszuordnung fehlt');assert(baseline.status==='LOCAL_NORMALIZED_METHOD_RANGE_AND_READBACK_GAP_REPRODUCED'&&r.status==='BITWIG_AND_OWN_HTTP_ABSENT_VERIFIED','Reproduktion/aktueller Runtime-Nachweis fehlt');
for(const[file,hash]of [[b.archive,b.archiveSha256],[b.testLog,b.testLogSha256],[b.javaFixtureFile,b.javaFixtureSha256]])assert(sha(await readFile(file))===hash,'Beleg verändert');
const api=await readFile(join(root,'docs/NORMALIZED_INVOCATIONS_API_SIGNATURES.txt'),'utf8');for(const s of ['void set(double)','void setImmediately(double)','void setRaw(double)','DoubleValue getOrigin()','void reset()'])assert(api.includes(s),'Öffentliche Signatur fehlt');
const now=new Date().toISOString(),text=`# Bitwig API MCP – normalisierte öffentliche Methodenaufrufe

## Projekt / Datum / Ziel

${now}. Neues Projekt C:/Users/JeXTCy-Razer/source/bitwig-api-mcp. Vollständiger übernommener Auftrag mit 51 Abschnitten / 729 extrahierten Punkten bleibt ACTIVE und unvollständig. Schwerpunkt dieser Ergänzung: öffentliche normalisierte Value-Setter, Vorprüfung im DryRun und konkrete Methodenwirkung mit späterem Readback; besonders Abschnitte 3/7/10/12/13/14/15/26/31/32/34/40/44/49.

Gemeinsamer Kandidat ${b.directory}; Build ${b.buildId}, Basis ${b.baseBuildId}. Originalprojekt Documents/ChatGPT/Bitwig-MCP-Server unverändert. Keine Installation, Bitwig-Mutation, Prozessbeendigung oder Sicherheitsänderung.

## Ausgangszustand / Reproduktion

Der bestehende MethodArguments-Konverter prüft öffentliche Java-Typen, aber SettableRangedValue.set(double)/setImmediately(double) besaßen dort keine dokumentierte normalisierte Domänenprüfung. Extension.invoke meldete deshalb einen formal gültigen DryRun für 1.01. Für einen gültigen normalisierten Methodenaufruf bestand zudem keine vertrauenswürdige Beziehung zum Readback genau desselben Value-Pfads: Setter kehrte zurück und Wert war im Mock geändert, Ergebnis blieb COMMAND_EXECUTED/unverified.

Tatsächliche alte Produktionsklassen aus2679 und öffentliche Interface-Mocks neu kompiliert; Extension.execute mit set(1.01)/dryRun=true akzeptiert, Settercounter0. Gültiges set(.75) mit verifyPath=ranged/expected=.75 einmal ausgeführt, tatsächlicher Mockwert .75, Antwort COMMAND_EXECUTED/verified=false. NORMALIZED_INVOCATIONS_BASELINE_REPRODUCTION.json, ${baseline.timestamp}. Das ist ein lokaler Produktionscode-Nachweis; keine Bitwig-Ausführung.

## Öffentliche API / Entscheidung

Installiertes Bitwig6.1/API25-JAR und lokales Javadoc gelesen. SettableRangedValue.set(double) und setImmediately(double) dokumentieren absolute normalisierte Werte 0..1. set(double) respektiert eine konfigurierte Takeover-Strategie; setImmediately(double) ignoriert diese ausdrücklich. Methoden werden deshalb unverändert nach dem Wunsch des Clients aufgerufen. Ein nicht übernommener Wert bleibt Mismatch, kein Wechsel der Methode und keine automatische Wiederholung.

RangedValue.getOrigin() beschreibt einen normierten Bezugspunkt, zum Beispiel0.5 für Pan,0 für Level. Parameter.reset() setzt einen Standardwert. Diese beiden öffentlichen Aussagen begründen keine Gleichsetzung origin=default. Reset-/Default-Sollwert nicht erfunden; generischer reset bleibt ausgeführt/unverifiziert ohne unabhängigen vertrauenswürdigen Zielwert. setRaw(double) hat keine garantierte physikalische Skala oder 0..1-Domäne. SettableDoubleValue.set(double) ist ebenfalls kein normalisierter Ranged-Setter. set(Number,Number) und inc(Number,Number) haben eigene Auflösungsverträge, hier keine unbewiesene Skalierungsformel ergänzt. discreteValueNames kann laut API kürzer sein als discreteValueCount, keine vollständige Namensliste daraus ableiten.

## Arbeit / geänderte Dateien

Neu NormalizedInvocations.java, NormalizedInvocationsTest.java, test/normalized-invocations-http.test.mjs. Angepasst MethodArguments.java, Extension.java, src/server.mjs und build.ps1.147Dateien der Basis identisch,4angepasst/3neu. Alle69Schemas und77Beispielbodies unverändert;68Beschreibungen gleich, eine Invoke-Beschreibung präzisiert. Dependencies/Lockdatei unverändert,14ältereKandidatenarchive und veröffentlichteParentquelle geprüft unverändert. KeinCommit/Push.

MethodArguments.prepare prüft normalisierte Domäne nur für tatsächlich öffentliche Methoden, deren declaringClass SettableRangedValue ist, exakte Signatur(double), Name set/setImmediately. Prüfung erfolgt vor DryRun und vor Graph.invokeRaw-API-Eintritt. Bool-/String-/Integer-/Enum-/Array-/Handle-Typvorprüfungen bleiben erhalten. Grenzen0/1 erlaubt, negative/>1/NaN/Infinity abgewiesen; keine Domain auf andere gleichnamige Setter übertragen.

Extension.invoke vertraut für diese beiden Methoden ausschließlich dem gleichen verifyPath wie Quellpfad, verifyMode=normalized und einem echten numerischen expected gleich dem Methodenargument. Vorwert/Root/Scope lesen, einmal Originalmethode ausführen, neue Observerrevision bei Änderung verlangen und in zwei späteren Controllerzyklen denselben Zielwert bestätigen. Bei bereits gleichem Wert wird die angeforderte öffentliche Methode trotzdem einmal ausgeführt und anschließend zweimal gelesen; kein erfundener No-op. API-Eintritt/Rückkehr bleiben durch CommandEvidence nachvollziehbar.

Zusätzliche Binding erfasst tatsächlichen Root-Value, Quellproxy, tatsächlichen Parameter.value-Empfänger und registrierte Ancestorreferenzen. Identischer Zahlenwert auf einem neuen Proxy/Parent/Value-Empfänger beweist keinen Erfolg. LaterReadback prüft zusätzlich Root-ID/-Epoch und beobachtete Zielankerdaten. Root-/Bank-/Parameterwechsel bleiben STALE_TARGET, keine Restaurierung/retry. Ergebnisumfang trusted_method_observed_value_and_bound_project_scope; kein physikalischerEinheiten-, stabilerParameterUUID- oder vollständigerClip-/Deviceidentitätsnachweis.

## Werkzeuge / Befehle

WindowsPowerShell, Node, offiziellerMCP-SDK, JDK21/Gson, lokaler Bitwig-JAR und Javadoc. Bereits angewandter Build-MCP-Apps-Workflow und ergänzend bitwig-control-surface-api-Skill: APIquellen/Beta-/Versions-/Laufzeitgrenzen getrennt. Keine zusätzlicheDependency/Systeminstallation/APIversionänderung.

\`\`\`powershell
& '${b.directory}\\build.ps1'
& 'C:\\Users\\JeXTCy-Razer\\source\\bitwig-api-mcp\\scripts\\check-normalized-runtime.ps1'
& 'C:\\Users\\JeXTCy-Razer\\source\\bitwig-api-mcp\\scripts\\verify-normalized-invocations-candidate.ps1'
node 'C:\\Users\\JeXTCy-Razer\\source\\bitwig-api-mcp\\scripts\\verify-normalized-invocations-parity.mjs'
\`\`\`

Befehle bauen/prüfen lokal, installieren nicht. Dieser aktuelle Buildprüfer verlangt bewusst frische bestätigte Offline-Runtime; bei später geöffneter Bitwig-Session separaten Runtime-Nachweis erstellen statt altenOfflineBeleg alsLivePASS zu verwenden. Vorbereitung erzeugt neuenOrdner und wurde bereits ausgeführt, nicht unkontrolliert wiederholen.

## Tests / verifiziert

Abschließender Vollbuild Exit0:264NodeTests/21JavaTestklassen,56neueNormalizedInvocationsChecks. Alle bisherigen261NodeTests und20JavaKlassen erhalten. BeideMethoden imDry/Real-Mock mit -.01/1.01 abgewiesen vorSetter, Grenzen0/1 bestätigt. GültigerDry ohneSetter, setImmediately genaueinmal statt set, zwei spätereTicks sowie gleicheTickwiederholung geprüft. SimulierterTakeover-NoEffect bleibt READBACK_MISMATCH/executed=true; spätere öffentlicheObserveränderung benötigt zwei neueTicks und keinenRetry. Observerrevision fehlt bei geändertemWert →unverified; zwischenzeitlicherMismatch setztPasszahl zurück. Unverwandter verifyPath/rawMode/SettableDouble-/setRaw-Aufruf bleibt bekannteAusführung ohne erfundenen normalizedReadback.

Rootwechsel, gleicheID/neueRootreferenz, Quellproxy-/Ancestor-/Parameter.value-Empfängerwechsel abgewiesen. Registrierter öffentlicherParameter.value-Setter funktioniert. Throw-afterEffect →executed=null/EXECUTION_UNKNOWN, einSetterCall; Getterexception nachRückkehr →executed=true/READBACK_FAILED. Exceptionnachrichten nicht imWire. NeunJavaReceipts über18echte lokaleSDKHTTPCalls mitService-/BridgeMocks, stateful/stateless. NativeOutcome-/Errorfelder bleiben erhalten. Das ist keine NativeTCP-/Bitwig-Abnahme.

Archiv${b.archiveBytes}Byte, SHA256${b.archiveSha256}; Service/Build-ID/AusschlussvonBitwig-/Testklassen unabhängig geprüft. SourceHash105 inklusiveLock/Syntax86 korrekt. BuildlogSHA${b.testLogSha256}; JavafixtureSHA${b.javaFixtureSha256}. SeparateParitätsprüfungPASS.

## Fehlversuche / technische Entdeckungen

Erster Vollbuild264Node/53JavaChecksPASS, Log vor weitererBindingreview erhalten unter logs/normalized-invocations-candidate-build-before-binding-review-pass.log. Danach Ancestor-/Value-Empfänger-Rebindtests ergänzt und Binding erweitert. ZweiterCompile scheiterte im Test an wildcard java.lang.reflect.*, das java.lang.reflect.Parameter gegen öffentlicheBitwigParameter mehrdeutig machte. ExaktenProxy-Import verwendet; Fehlerlog logs/normalized-invocations-candidate-build-binding-review-failed.log erhalten. AbschließendergesamterBuild264/21/56PASS, keineTestsübersprungen. Vorbereitungsskript kopiert jetzt korrigierteDrafts, kein zweiterKandidatenordner erzeugt.

## Aktuelle Runtime / nicht verifiziert

AktuelleInventur${r.timestamp}: bisherigePID36876 fehlt, kein BitwigStudio(App)-Prozess, kein möglicher src/server.mjs-Nodeprozess, keine8875/8876Listener; HTTPnichtverfügbar. Exec90423 und vorigerBuildExec24034 wurden alsfehlendeToolhandles beobachtet; danachCIM/Listener tatsächlich erneutgeprüft. UrsacheUNKNOWN. KeinRestart ausbloßemTimeout, keineProzessegestoppt/gestartet, keinBitwigreopen oderunbekannterProjektzustand angenommen. NORMALIZED_INVOCATIONS_RUNTIME_INVENTORY.json.

Letzte echte16SDKReads${old.timestamp} auf91e6 sindhistorisch: New1/stopped/8Tracks/8Scenes/140BPM/Root110d. Diese Werte werden nicht alsaktuellerZustand behauptet. Runtimeprüfungen imneuenBuildbericht null/offline. KeinneuerSDK-/MCP-/Native-/BitwigReadbackmöglich, Kandidatnichtinstalliert/liveabgenommen. FragezumTestprojekt fürnächsteLiveAbnahmeoffen; beiWiederöffnung neueRoot-/IDs/Baselineerheben,alteRootRecovery-/Mutationjournale niemalswiederholen.

Alle51Abschnitte/729Punkteweiteroffen. InsbesondereReset/Default, skalierteAuflösungsmethoden, nullableArgumente, Hardware/Routing, volleMIDI-/EQ-/Compressor-/Clip-/Audio-/Langzeitabnahme nicht mitdiesemTeilPASSverwechseln. Alte91e6DryRun8/11INCOMPLETE,PlayingNotesLücke undhistorischeScene-Auswahl[]→[7] erhalten.

## Dokumentation / Second Brain / Übergabe

SeparateÜbergabe, SPEC/CURRENT_STATUS/FULL_GOAL_AUDIT aktualisiert. RootHANDOVER.md undeingefrorenes3c36Vier-DateienPaketunangetastet; Quellen/Ziele erneutgehasht. AktuelleACL aufObsidian06_Musik gewährtAgentengruppeweiterhinReadAndExecute/Synchronize; frühereWriterEBADF. KeineRechte-/Defenderänderung/Schreibumgehung/erneuteKopierfrage. Wissenskopie nur lokal docs/second-brain-export-normalized-invocations/Bitwig API MCP Normalized Invocations.md, HashgleichzurProjektübergabe. TatsächlicheVaultübernahmenichtverifiziert.

## TODO / nächster sinnvoller Schritt

Ausstehendesexaktgefrorenes3c36Paket unabhängig rücklesen. NeuesterKandidatc008 benötigt eigeneeindeutigeInstallation, nichtstillanStelle3c36. BitwigTestprojekt klärenundöffnen,danachInstalled-/HTTP-/NativeBuilds/frischeRoot/IDs/Baselineabgleichen. ErstneueReadonlychecks, dannautorisierteeigeneKick/BassTesttracksundCleanup. BeideNormalizedMethoden inklusiveechtemTakeover/mismatch/Readbacktesten; nichtoriginalsDefaultverwenden. WeitereöffentlicheAuflösungs-/Reset-/Default-/nullable- undBindungslücken gezielt bearbeiten. GesamtgoalACTIVE.
`;
await writeFile(join(root,'docs/NORMALIZED_INVOCATIONS_CANDIDATE_HANDOVER.md'),text);await writeFile(join(b.directory,'docs/NORMALIZED_INVOCATIONS_CANDIDATE_HANDOVER.md'),text);await writeFile(join(b.directory,'docs/NORMALIZED_INVOCATIONS_API_SIGNATURES.txt'),api);const staged=join(root,'docs/second-brain-export-normalized-invocations');await mkdir(staged,{recursive:true});const target=join(staged,'Bitwig API MCP Normalized Invocations.md');await writeFile(target,text);assert(sha(await readFile(target))===sha(text),'Wissenskopie abweichend');
const marker='<!-- normalized-invocations-candidate:start -->',end='<!-- normalized-invocations-candidate:end -->',note=`${marker}\nStand ${now}: jüngster gemeinsamer Kandidat ${b.buildId};264NodeTests/21JavaKlassen/56neuePrüfungenPASS. Öffentliche SettableRangedValue.set(double)/setImmediately(double):normalisierte0..1DomänevorDryRun/APIentry, vertrauenswürdigerReadbacknurgleicherValue/normalized/expected=Argument. Zwei spätereTicks/neueRevision/Root-/Quell-/Ancestor-/Value-Empfängerguards;Takeoverbeibehalten, mismatchstattMethodeersetzen. Origin≠Defaultnichtvermutet;Reset/scaled/rawweiterseparat.69Schemas/77Beispieleunverändert,68Beschreibungenunverändert/1präzisiert;SourceHash105/Syntax86/Archiv/ParitätPASS. AktuelleBitwig-/HTTPprozesseund8875/8876abwesendbestätigt,keineaktuelleProjektbaseline;historische91e6Readsbleibendatiert. Kandidatnichtinstalliert/liveabgenommen;3c36Paketunverändert/SecondBrainnurlokalvorbereitet. NORMALIZED_INVOCATIONS_CANDIDATE_HANDOVER.md. VollerAuftrag51Abschnitte/729PunkteACTIVE.\n${end}`;
for(const file of ['SPEC.md','docs/CURRENT_STATUS.md']){let t=await readFile(join(root,file),'utf8');if(t.includes(marker)){const a=t.indexOf(marker),z=t.indexOf(end,a);assert(z>=0,'OffenerMarker');t=t.slice(0,a)+note+t.slice(z+end.length);}else t+='\n\n'+note+'\n';await writeFile(join(root,file),t);}
const report={timestamp:now,status:'NORMALIZED_INVOCATIONS_CANDIDATE_DOCUMENTATION_STAGED_PASS',buildId:b.buildId,projectHandover:'docs/NORMALIZED_INVOCATIONS_CANDIDATE_HANDOVER.md',stagedSecondBrain:target,stagedSha256:sha(text),publicSignatureSha256:sha(api),baselineReproductionSha256:sha(await readFile(join(root,'docs/NORMALIZED_INVOCATIONS_BASELINE_REPRODUCTION.json'))),runtimeInventorySha256:sha(await readFile(join(root,'docs/NORMALIZED_INVOCATIONS_RUNTIME_INVENTORY.json'))),vaultWriteVerified:false,frozenPackageChanged:false,candidateInstalled:false,liveCandidateVerified:false,goalComplete:false};await writeFile(join(root,'docs/NORMALIZED_INVOCATIONS_CANDIDATE_DOCUMENTATION_VERIFICATION.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
