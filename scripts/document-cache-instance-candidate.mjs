import assert from 'node:assert/strict';import {readFile,writeFile,mkdir,cp} from 'node:fs/promises';import {createHash,randomUUID} from 'node:crypto';import {execFileSync} from 'node:child_process';import {resolve,join,basename} from 'node:path';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex'),json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const proof=await json(join(root,'docs/CACHE_INSTANCE_CANDIDATE_VERIFICATION.json')),archive=await json(join(root,'docs/CACHE_INSTANCE_ARCHIVE_VERIFICATION.json')),preview=await json(join(root,'docs/CACHE_INSTANCE_REAL_HTTP_PREVIEW.json')),prep=await json(join(root,'docs/CACHE_INSTANCE_CANDIDATE_PREPARATION.json')),base=await json(join(root,'docs/DEBUG_STATE_STAGED_RELEASE.json')),current=await json(join(root,'docs/CURRENT_RELEASE.json'));
assert.equal(proof.nodeTests,377);assert.equal(proof.nativeVerified,false);assert.equal(archive.buildId,proof.buildId);assert.equal(archive.compiledClassesCompared,272);assert.equal(preview.buildId,proof.buildId);assert.equal(preview.previewClosed,true);assert.equal(preview.debugNativeCalls,0);assert.equal(sha(await readFile(proof.archive)),proof.archiveSha256);
for(const [file,digest]of [['docs/CURRENT_RELEASE.json',prep.currentManifestSha256],['docs/BROWSER_BUDGET_STAGED_RELEASE.json',prep.reviewed79ManifestSha256],['docs/DEBUG_STATE_STAGED_RELEASE.json',prep.baseManifestSha256]])assert.equal(sha(await readFile(join(root,file))),digest);assert.equal(sha(await readFile(current.extensionDestination)),current.archiveSha256);
const timestamp=new Date().toISOString(),backup=join(root,'docs/cache-instance-document-backups',randomUUID());await mkdir(backup,{recursive:true});const backups=[],requiredDocuments=[];
const description=`> Lokaler Cache-Kandidat ${proof.buildId}, ${timestamp}. Vollständiger Build: 377 Node-Tests, 27 Java-Testklassen, 110 Syntaxmodule, 122 Source-/Java-/Lockdateien. Alle 272 Archivklassen byteverglichen; 72 MCP-Verträge und 90 Beispiele erhalten. Nicht installiert oder nativ abgenommen. Aktiver 4a-Release sowie geprüfte Kandidaten 79be29 und f16f32 unverändert. Ältere Standangaben unten sind datierte Referenzen; maßgeblich ist docs/CACHE_INSTANCE_CANDIDATE_HANDOVER.md.\n\n## Cachebindung dieses Kandidaten\n\nDer Feed verlangt einen verbundenen kompatiblen Stateframe mit gültiger Build- und Extension-Instanz-ID. Änderung dieser Bindung oder Disconnect verwirft Werte, Inventur und Projektidentität. Eine laufende Inventur prüft vor und nach jedem Read ihre ursprüngliche Cachegeneration und kann nach Scopewechsel keinen Erfolg publizieren. Ein internes SSE-Gap EXTENSION_SCOPE_CHANGED verlangt eine neue Baseline; es ist kein erfundener Bitwig-API-Aufruf.\n\nDebugstatus meldet vorhandene Bindung, ihren Vergleich mit dem aktuellen Brückestate, getrennte Versuch-/Erfolgszeit und abgebrochene Inventuren. lastSuccessfulInventoryAt gehört nur zur passenden Build-/Instanz-/Cachegeneration. scopeAvailable ist eine Brückebindung, kein Beweis vollständiger Datenaktualität oder einer erfolgreichen aktuellen Inventur. nativeEventPayloadIdentityVerified und freshnessVerified bleiben false: native Ereignispayloads tragen aktuell keine eigene Instanz-ID. Explizit widersprechende vorhandene Event-IDs werden abgewiesen. Ein Debug-GET löst keine DAW-Abfrage oder Refresh aus.\n\n## Vorhandene Architektur und datierte Teilbelege\n\n`;
for(const e of base.requiredDocuments){const path=join(proof.directory,e.path.slice(base.releaseDirectory.length+1)),bytes=await readFile(path),saved=join(backup,basename(path));await writeFile(saved,bytes,{flag:'wx'});assert.equal(sha(await readFile(saved)),sha(bytes));backups.push({original:path,path:saved,sha256:sha(bytes)});await writeFile(path,description+bytes.toString('utf8'));const b=await readFile(path);assert.equal(b.toString('utf8'),description+bytes.toString('utf8'));requiredDocuments.push({path,sha256:sha(b),bytes:b.length});}
const installedBackup=join(backup,'installed-4a1265.bwextension');await cp(current.extensionDestination,installedBackup,{errorOnExist:true});assert.equal(sha(await readFile(installedBackup)),current.archiveSha256);backups.push({original:current.extensionDestination,path:installedBackup,sha256:current.archiveSha256});
const first=await readFile(join(proof.directory,'logs/cache-instance-build-first-failed.log'),'utf8');assert.match(first,/tests 377/);assert.match(first,/pass 375/);assert.match(first,/fail 2/);
const note=`# Project
Bitwig API MCP – Cachebindung an die Extension-Instanz.

# Date
${timestamp}; Europe/Berlin.

# Goal
Vollständiger Neubauauftrag: 51 Abschnitte und 729 Punkte. Konkrete Fehler der Cache- und Debug-Synchronisation beheben; Gesamtauftrag weiterhin offen.

# Starting State
Aktiv/installiert 4a1265, eigener PID55220, StartUTC2026-10-05T23:07:08.8947680Z; native Instanz ${proof.activeExtensionInstanceId}. Geprüfte Kandidaten 79be29 und f16f32 unverändert. Ausstehende 79be29-Wechselfreigabe ist keine Freigabe für neue Kandidaten. Originale f16-Module reproduzierten drei Fehler: alte Cachewerte und Inventur nach kontinuierlichem Instanzwechsel, bekannte Projektidentität nach Disconnect und falscher Inventurerfolg nach Instanzwechsel während eines Reads.

# Work Performed
Separater kumulativer Kandidat ${proof.directory}, Basis f16f32. Feedgeneration an gültige Build-/Instanz-ID gebunden, kompletter Projektorreset und Guard vor/nach jedem unabhängigen Inventurread. Scopewechsel verwirft alte laufende Inventur, statt deren Ergebnisse in den neuen Cache zu übernehmen. Versuch und Erfolg besitzen getrennte Timestamps. Debug vergleicht vorhandene Bindungen ohne Getter/Refresh; widersprechende vorhandene Event-IDs werden abgewiesen. SPEC vorher gesichert und aktualisiert.

# Changed Files
Kandidat: src/semantic-events/feed.mjs, src/semantic-events/projector.mjs und src/debug-state.mjs. Fünf vorhandene Tests angepasst: vier Fixtures um echte native Statefelder ergänzt; Debug-Assertion prüft jetzt die tatsächlich vorhandene Erfolgszeit. Zwei neue Testdateien. Alle übrigen Src-, Java-, Script- und Testdateien sowie Dependency-Lock und Buildskript gegen f16 erhalten. Acht Pflichtdokumente aktualisiert; alte Bytes unter ${backup} gesichert. Aktive und zuvor geprüfte Quellen/Archive/Manifeste unverändert.

# Tools Used
Build-MCP-Apps-Skill, Node/SDK1.32, vorhandenes JDK21, öffentliche Bitwig6.1/API25-Interfaces, PowerShell, SHA256, echtes lokales HTTP/Streamable HTTP/SSE. Keine neuen Abhängigkeiten, öffentlichen Dienste oder Sicherheits-/Audioänderungen.

# Commands
    node scripts/check-current-release.mjs docs/CACHE_INSTANCE_STAGED_RELEASE.json
    node --test test/cache-instance.test.mjs test/cache-instance-http.test.mjs
Root build.ps1 erstellt separate Builds; gepinnte Archive nicht im Releaseverzeichnis überschreiben. Vorbereitungs-/Belegskripte sind Einmalläufe mit geschützten historischen Ausgaben.

# Tests Performed
Reproduktion mit unveränderten f16-Modulen und realem Feed/Projektor, nativer Brücke als Fixture. Neun neue Unit-/Scopefälle und ein echter HTTP/SSE-Fall: kontinuierlicher Instanzwechsel, Disconnect, laufende Inventur, getrennte Zeitstempel, ungültige Identität, Buildwechsel, widersprechende Event-IDs, Heartbeat/Listenerabbau und ungültige Uhr. Tatsächliches Gap durch Streamfilter hindurch empfangen; Debug zeigt leeren Cache ohne zusätzliche DAW-Reads. Vollständiger Windowsbuild mit 377 Node-Tests, 27 Java-Testklassen und 110 Syntaxmodulen bestanden. 72 Verträge und 90 Beispiele unverändert. Alle 272 gepackten Klassen mit dem frischen Kompilat verglichen; 39 Java-Testdateien gegen Archiv kompiliert, 107 Snapshotchecks und sechs Dispatcher-Receipts mit öffentlichen API-Mocks bestanden. Zusätzliche echte Bridge-Port0-/HTTP-Vorschau beendet eigene Session und gibt Port frei.

# Verified Working
Lokaler kumulativer Code-/Build-/Archiv-/HTTP-/SSE-Umfang. Build ${proof.buildId}; Archiv ${proof.archiveBytes} Byte, SHA256 ${proof.archiveSha256}. Vorherige Releasequellprüfungen und installierter Vorwert unverändert; Vorwert zusätzlich gesichert. Native Reads/Writes durch diese Entwicklung: keine. Aktive Health vor/nach Preview identisch.

# Not Verified
Kandidat nicht installiert oder in Bitwig geladen. Native Cache-/SSE-Abnahme, Herkunft jedes unmarkierten Ereignispayloads, vollständige Cache-Aktualität sowie ganze API-/Projekt-/Routing-/Audio-Abnahme offen. Native Event-Identität und freshnessVerified bleiben ausdrücklich false; passende Brückegeneration ist kein vollständiger Frischenachweis.

# Problems
Native Ereignispayloads tragen keine eigene Build-/Instanz-ID. Unmarkierte verspätete Payloads lassen sich daher nicht allein durch diesen Fix unabhängig einer Instanz zuordnen. Die Inventur bleibt nicht atomar; gleiche Vor-/Nachwerte schließen zwischenzeitliche Änderungen nicht vollständig aus. lastSuccessfulInventoryScopeMatches bezeichnet Build/Instanz/Generation, keine vollständige Projektmomentaufnahme.

# Failed Attempts
Erster Vollbuild: 377 Tests, 375 bestanden, zwei ältere Noten-Fixtures gescheitert. Ihre künstlichen Bridges meldeten connected/compatible, aber weder Build noch Instanz-ID. Fehlende native Metadaten ergänzt, vorhandene Assertions einschließlich Hintergrundread beibehalten. Neuer vollständiger Build 377 PASS. Fehllog erhalten unter logs/cache-instance-build-first-failed.log. Ein Patchwerkzeug akzeptierte kein Delete/Add derselben Datei; kein Dateiverlust, anschließend Vorlage geschrieben und in den neuen Kandidaten kopiert.

# Technical Discoveries
Verbindung allein bindet keinen Cache. Jede Build-/Instanzänderung muss eine neue Generation erzeugen und vor/nach asynchronen Reads geprüft werden. Reset muss auch Projektidentität entfernen. Erfolgreiche Inventurzeit darf bei Fehlversuchen nicht fortgeschrieben werden. UUID/Build- und Generationvergleich sind Brückestate-Evidenz, keine unabhängig bestätigte Herkunft jedes Ereignisses.

# Limitations
Die verbundenen Tests verwenden native Fixtures; echte Bridge auf Port0 prüft nur Offlinepfad/Buildbindung. Ein interner Gap-Reason ist kein Controller-API-Methodennachweis. Cachegröße, Coalescing und nicht atomare Inventuren begrenzen Vollabdeckung. Kein aktueller Musik- oder alter elfSmoke-Nachweis aus diesen Tests abgeleitet.

# TODO
Später native Ereignisenvelopes mit tatsächlicher Instanz-/Build-ID untersuchen und unabhängig prüfen. Für Installation dieses Kandidaten eigene reviewbare Promotion/Identitäts-/Quiet-/closedBitwig-Guards und ausdrückliche Freigabe vorbereiten. Danach frische IDs und native Readbacks. Restlichen 51-Abschnitt-Auftrag fortführen.

# Recommended Next Steps
Aktive4a- und geprüfte79-/f16-Stände erhalten. Herkunft einzelner nativer Events als nächste unabhängige Lücke bearbeiten; nicht die ausstehende79-Freigabe auf diesen Kandidaten übertragen. Der vollständige Auftrag bleibt offen.
`;
const artifacts=[];for(const path of [join(root,'docs/CACHE_INSTANCE_CANDIDATE_HANDOVER.md'),join(proof.directory,'docs/CACHE_INSTANCE_CANDIDATE_HANDOVER.md'),'C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub/06_Musik/Bitwig API MCP Cache Instance Candidate.md']){await writeFile(path,note,{flag:'wx'});const b=await readFile(path);assert.equal(b.toString('utf8'),note);artifacts.push({path,sha256:sha(b),bytes:b.length});}
const staged={...base,preparedAt:timestamp,buildId:proof.buildId,releaseDirectory:proof.directory,archive:proof.archive,archiveSha256:proof.archiveSha256,archiveBytes:proof.archiveBytes,serverEntrypoint:join(proof.directory,'src/server.mjs'),serverEntrypointSha256:sha(await readFile(join(proof.directory,'src/server.mjs'))),nodeTests:377,syntaxModules:110,sourceFilesPlusLock:122,baseBuildId:base.buildId,previousBuildId:current.buildId,requiredDocuments,expectedInstalledBeforeSha256:current.archiveSha256,localBuildEvidence:'docs/CACHE_INSTANCE_CANDIDATE_VERIFICATION.json',cliLifecycleVerificationEvidence:'docs/CACHE_INSTANCE_CANDIDATE_VERIFICATION.json',nativeVerificationEvidence:'docs/CACHE_INSTANCE_NATIVE_READBACK.json',installationEvidence:'docs/CACHE_INSTANCE_INSTALLATION.json',httpEvidence:'docs/CACHE_INSTANCE_HTTP_START.json',promotionBackup:backup,requiredDocumentBackup:backup,documentMetadataUpdatedAt:timestamp,loadedInBitwigAtPreparation:false};const stagedPath=join(root,'docs/CACHE_INSTANCE_STAGED_RELEASE.json');await writeFile(stagedPath,JSON.stringify(staged,null,2)+'\n',{flag:'wx'});execFileSync(process.execPath,['scripts/check-current-release.mjs',stagedPath],{cwd:root,stdio:'pipe'});
const record={timestamp,status:'CACHE_INSTANCE_CANDIDATE_DOCUMENTATION_AND_VAULT_READBACK_PASS',buildId:proof.buildId,stagedManifestPath:stagedPath,stagedManifestSha256:sha(await readFile(stagedPath)),requiredDocuments,artifacts,backups,candidateInstalled:false,nativeVerified:false,fullGoalComplete:false};await writeFile(join(root,'docs/CACHE_INSTANCE_CANDIDATE_DOCUMENTATION.json'),JSON.stringify(record,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify({status:record.status,buildId:proof.buildId,requiredDocuments:8,handoversAndVault:3,backups:9,nativeVerified:false}));
