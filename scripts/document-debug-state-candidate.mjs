import assert from 'node:assert/strict';import {readFile,writeFile,mkdir,cp} from 'node:fs/promises';import {createHash,randomUUID} from 'node:crypto';import {resolve,join,basename} from 'node:path';import {execFileSync} from 'node:child_process';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex'),json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const proof=await json(join(root,'docs/DEBUG_STATE_CANDIDATE_VERIFICATION.json')),archive=await json(join(root,'docs/DEBUG_STATE_ARCHIVE_VERIFICATION.json')),preview=await json(join(root,'docs/DEBUG_STATE_REAL_HTTP_PREVIEW.json')),prep=await json(join(root,'docs/DEBUG_STATE_CANDIDATE_PREPARATION.json')),current=await json(join(root,'docs/CURRENT_RELEASE.json')),base=await json(join(root,'docs/BROWSER_BUDGET_STAGED_RELEASE.json'));
assert.equal(proof.nodeTests,367);assert.equal(archive.buildId,proof.buildId);assert.equal(archive.compiledClassesCompared,272);assert.equal(preview.buildId,proof.buildId);assert.equal(preview.previewClosed,true);assert.equal(preview.debugNativeCalls,0);assert.equal(proof.nativeVerified,false);assert.equal(sha(await readFile(proof.archive)),proof.archiveSha256);
assert.equal(sha(await readFile(join(root,'docs/CURRENT_RELEASE.json'))),prep.currentManifestSha256);assert.equal(sha(await readFile(join(root,'docs/BROWSER_BUDGET_STAGED_RELEASE.json'))),prep.baseManifestSha256);assert.equal(sha(await readFile(current.extensionDestination)),current.archiveSha256);
const now=new Date().toISOString(),backup=join(root,'docs','debug-state-candidate-document-backups',randomUUID());await mkdir(backup,{recursive:true});
const backups=[],requiredDocuments=[];
const status=`> Lokaler kumulativer Debug-Kandidat ${proof.buildId}, ${now}:367Node-Tests/27Java-Testklassen/108Syntaxmodule bestanden;272gepackte Klassen byteverglichen,107Snapshotchecks gegenArchiv.72MCP-Verträge und90Beispiele erhalten. Noch nicht installiert oder nativ abgenommen. Aktiver4a-Release und geprüfter79be29-Kandidat unverändert; ältere Standangaben unten sind datierte Referenzen. Maßgeblich: docs/DEBUG_STATE_CANDIDATE_HANDOVER.md.\n\n`;
const detail=`## Debug-Diagnose dieses Kandidaten\n\nGET /debug/state liest vorhandene State-/Cache-/Feedmetadaten und sendet Cache-Control:no-store. Serienqueue, ausstehendeBridge-Responses undnativeControllerqueue werden getrennt gemeldet; Überschneidungen verhindern eine erfundene Gesamtsumme. Ereignisse enthalten ausschließlich erlaubten Typ, Empfangszeit und Instanzbezug. KeinePayloads/Header/Session-IDs/freien Fehlermeldungen. Diagnose löst keinen nativenGetter/Refresh oder Projektwrite aus. Neuinstanz/Disconnect verwerfen vorige Ereignismetadata.\n\nselectedDevice=null bedeutet unbekannte native UI-Auswahl. numberOfTracks bleibt ALL_CHANNELS-bankItemCount und kannMaster enthalten. lastInventoryAttemptOrSuccessAt ist keine bestätigte erfolgreicheInventurzeit; lastSuccessfulInventoryAt=null. cacheFreshnessVerified/freshnessVerified=false. SDK-Protokollversionen sind unterstützteVersionen, keine Aushandlung einer Debug-GET-Sitzung. Isolierte echteHTTP-Tests mit simuliertem nativenState; zusätzliche echteBridge-Port0-Vorschau offline. Das beweist keinen nativen Debug-/Cache-/vollständigen Projektzustand.\n\n`;
for(const old of base.requiredDocuments){
 const rel=old.path.slice(base.releaseDirectory.length+1),path=join(proof.directory,rel),bytes=await readFile(path),copy=join(backup,basename(path));await writeFile(copy,bytes,{flag:'wx'});assert.equal(sha(await readFile(copy)),sha(bytes));backups.push({original:path,path:copy,sha256:sha(bytes)});
 const text=status+detail+'## Vorhandene Architektur und datierte Teilbelege\n\n'+bytes.toString('utf8');await writeFile(path,text);const saved=await readFile(path);assert.equal(saved.toString('utf8'),text);requiredDocuments.push({path,sha256:sha(saved),bytes:saved.length});
}
const extensionBackup=join(backup,'installed-4a1265.bwextension');await cp(current.extensionDestination,extensionBackup,{errorOnExist:true});assert.equal(sha(await readFile(extensionBackup)),current.archiveSha256);backups.push({original:current.extensionDestination,path:extensionBackup,sha256:current.archiveSha256});
const note=`# Project
Bitwig API MCP – kumulativer Debug-Kandidat f16f32.

# Date
${now}; Europe/Berlin.

# Goal
Vollständiger angenommener Neubauauftrag:51Abschnitte/729Punkte. Debug-/Cache-/Queue-/Versionierung als konkrete kumulative Implementierung voranbringen, ohne Teiltests zum Gesamtabschluss umzudeuten.

# Starting State
Aktiv/installiert4a1265, eigener HTTPPID55220/StartUTC2026-10-05T23:07:08.8947680Z und nativeInstanz${proof.activeExtensionInstanceId}. Geprüfter79be29-Kandidat wartet weiterhin auf seine ausdrückliche Wechsel-/Schließen-Freigabe. Diese lokale Integration ersetzt weder jene Freigabe noch die Auswahl des aktiven Releases.

# Work Performed
Neuer separater Kandidat ${proof.directory} auf unverändertem79be29. src/debug-state.mjs, strukturierte no-store-Route und Listenerclose integriert. Vorschau-TCP-Sperre nicht in Produktion übernommen; tatsächlicheBridge erwartet echten neuen Build ${proof.buildId}. SPEC vor Implementierung aktualisiert; damalige Vorschau-SPEC bytehashgleich unter docs/debug-state-preview-spec.md erhalten. Kandidaten-Buildmetadaten und gepackteExtension frisch erzeugt.

# Changed Files
Kandidat:src/server.mjs geändert;src/debug-state.mjs und test/debug-state.test.mjs/test/debug-state-http.test.mjs ergänzt. Alle übrigen Src-/Java-/Test-/Scriptsdateien gegen79 unverändert,DependencyLock unverändert. Acht Kandidatendokumente mit lokalen Ergebnissen/Diagnosesemantik und klar datierten Vorbelegen aktualisiert;Vorwerte unter ${backup}. Root:SPEC/Prepare-/Inventurvergleich-/Verify-/Archive-/Preview-/Docskripte und getrennteBelege. Keine Produktions-/79Quelle geändert.

# Tools Used
Build-MCP-Apps-Skill, Node26.7/SDK1.32, vorhandenesJDK21, öffentliche installierteBitwig6.1/API25-Javadoc/Interfaces, PowerShell, echteslokalesHTTP/StreamableHTTP, SHA256. Keine neuen Abhängigkeiten, Sicherheits-/Audio-/Treiberänderungen oder öffentlicheServices.

# Commands
    node scripts/check-current-release.mjs docs/DEBUG_STATE_STAGED_RELEASE.json
    Set-Location '${proof.directory}'
    .\\build.ps1
Ein Rebuild erzeugt neueErzeugungs-/Archivdaten; niemals gepinntesArchiv imRelease überschreiben. Rootbuild unterstützt separate Builds. Vorbereitung/Belegskripte verwenden Einmallauf-Ausgaben; historischeBelege sichern.

# Tests Performed
VollständigerWindowsbuild367NodeTests (356vorher+11Debug),27JavaTestklassen,108Syntaxmodule und122Source-/Java-/Lockdateien hashbestätigt.72Verträge inklusiveSchemas/Beschreibungen/Annotations sowie90JSON-Beispiele exakt erhalten undSchemas validiert. Alle272gepackten Klassen mitfrischemKompilat verglichen;39JavaTestquelldateien unabhängig gegenArchiv kompiliert,107Snapshotchecks/6Dispatcherreceipts mitöffentlichenInterfacesMocks. Zusätzliche echteHTTP-/SDK-/Bridge-Port0-Vorschau bestätigtDebug/version/resources/72Tools/ungültigenBereichvorDispatch,0Nativecalls; eigeneSessionDELETE undPortrebind erfolgt.

# Verified Working
Lokaler kumulativer Code-/Build-/Archiv-/HTTP-Umfang. Build${proof.buildId}, ArchivSHA${proof.archiveSha256}, ${proof.archiveBytes}Byte. Aktiver und79Stand per vollständigerQuell-/Archiv-/Dokumentprüfung erhalten; installierter4aVorwert gesichert. Previewhealth vor/nachher identischeaktiveBuild-/Instanz-/Projektangaben. KeinDAW-Write.

# Not Verified
f16f32nichtinstalliert/nichtinBitwiggeladen. NativeDebug-/Cachefrische-/ausgewähltesDevice-/Audio-/volleProjekt-/Routing-/APIAbnahmeoffen. Datierte Musik-/Snapshot-/elfSmoke-Belege frühererInstanz werden nicht alsaktuellerNativeState übernommen. fullGoalComplete=false.

# Problems
LetzteerfolgreicheInventurzeit undCachebindungankonkreteInstanz aktuellnichtnachgewiesen. ALL_CHANNELS kannMasterenthalten;internerDeviceCursor istkeineUIAuswahl. Ausstehende79Wechselfreigabeändert sichnichtdurch neuenlokalenKandidaten;keinautomatischer55220Restart.

# Failed Attempts
ErsterVollbuild366/367? Maßgeblich tatsächlichesFirstFailedLog, keine erfundeneCount: neueInventurprüfung scheiterte. Zeitstempeländert sichbeimRebuild; Class.getMethods garantiert zudemkeineReihenfolge. Erst einfacherZeitvergleich abgewiesen; endgültigerVergleich entferntnur generatedAt undsortiertausschließlich reflectedMethods, erhältalleSignaturen/Policyfelder/Duplikate undprüft übrigenInhaltgleich. ErsterFehllauf erhaltenunter logs/debug-state-build-first-failed.log; neuer vollständigerBuild367PASS.

# Technical Discoveries
OffiziellePrimärquelle:https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Class.html#getMethods(). ReflektierteOverloadreihenfolgeistkeinsemantischerAPIUnterschied; Signaturen/Metadatenbleibenstreng. Source-/Lock-/JavaBuildID schließtScripts/NodeTests nichtmit ein, deshalb separatSHAgeprüft. MehrereKompilatordner nachBuildwiederholungwerden durch exaktesBuildDate+BuildIDeindeutig zugeordnet.

# Limitations
VerbundeneDebugtests nutzenNativeFixtures; tatsächlichePort0Bridge beweist nurOfflinepfad undBuildbindung. GetterdiagnoseistkeinevollständigeProjektsynchronisation. BestehenderRawSSEListener bleibtnachFixtureclose erhalten, Debug/FeedListener entfernt. Alte79-nativeVerifikationsskripte sind ausdrücklich79gebunden unddürfennichtfürf16umgangenwerden.

# TODO
RestlicheAPI-/Cache-/NativeAnforderungenfortführen. Einspäterer f16WechselverlangteigenereviewbarePromotion/Backup-/Identitäts-/Quiet-/closedBitwigGuards und expliziteFreigabe; dannfrischeIDs undechtennativeDebug-/Browser-/Snapshot-/CleanupReadback. Aktuelle79-Freigabe nichtals f16Freigabe interpretieren.

# Recommended Next Steps
Aktiv4aundgeprüft79erhalten. Unabhängig nächstensynchronisierteCachebindung anExtensioninstanz untersuchen; keineCachefrische ausHTTP200 ableiten. FürnächstenNativewechsel menschlicheArbeitssicherung/selbstSchließen/Freigabe beachten.
`;
const paths=[join(root,'docs/DEBUG_STATE_CANDIDATE_HANDOVER.md'),join(proof.directory,'docs/DEBUG_STATE_CANDIDATE_HANDOVER.md'),'C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub/06_Musik/Bitwig API MCP Debug State Candidate.md'];const artifacts=[];for(const path of paths){await writeFile(path,note,{flag:'wx'});const b=await readFile(path);assert.equal(b.toString('utf8'),note);artifacts.push({path,sha256:sha(b),bytes:b.length});}
const staged={...base,preparedAt:now,buildId:proof.buildId,releaseDirectory:proof.directory,archive:proof.archive,archiveSha256:proof.archiveSha256,archiveBytes:proof.archiveBytes,serverEntrypoint:join(proof.directory,'src/server.mjs'),serverEntrypointSha256:sha(await readFile(join(proof.directory,'src/server.mjs'))),sourceFilesPlusLock:122,nodeTests:367,syntaxModules:108,previousBuildId:current.buildId,baseBuildId:base.buildId,requiredDocuments,expectedInstalledBeforeSha256:current.archiveSha256,localBuildEvidence:'docs/DEBUG_STATE_CANDIDATE_VERIFICATION.json',cliLifecycleVerificationEvidence:'docs/DEBUG_STATE_CANDIDATE_VERIFICATION.json',nativeVerificationEvidence:'docs/DEBUG_STATE_NATIVE_READBACK.json',installationEvidence:'docs/DEBUG_STATE_INSTALLATION.json',httpEvidence:'docs/DEBUG_STATE_HTTP_START.json',promotionBackup:backup,loadedInBitwigAtPreparation:false,documentMetadataUpdatedAt:now,requiredDocumentBackup:backup};
const manifestPath=join(root,'docs/DEBUG_STATE_STAGED_RELEASE.json');await writeFile(manifestPath,JSON.stringify(staged,null,2)+'\n',{flag:'wx'});execFileSync(process.execPath,['scripts/check-current-release.mjs',manifestPath],{cwd:root,stdio:'pipe'});
assert.equal(sha(await readFile(join(root,'docs/CURRENT_RELEASE.json'))),prep.currentManifestSha256);assert.equal(sha(await readFile(join(root,'docs/BROWSER_BUDGET_STAGED_RELEASE.json'))),prep.baseManifestSha256);assert.equal(sha(await readFile(current.extensionDestination)),current.archiveSha256);
const record={timestamp:now,status:'DEBUG_STATE_REVIEWABLE_CANDIDATE_DOCUMENTATION_AND_VAULT_READBACK_PASS',buildId:proof.buildId,stagedManifestPath:manifestPath,stagedManifestSha256:sha(await readFile(manifestPath)),requiredDocuments,artifacts,backups,currentManifestUnchanged:true,reviewed79ManifestUnchanged:true,installedExtensionUnchanged:true,candidateInstalled:false,nativeVerified:false,fullGoalComplete:false};await writeFile(join(root,'docs/DEBUG_STATE_CANDIDATE_DOCUMENTATION.json'),JSON.stringify(record,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify({status:record.status,buildId:proof.buildId,documents:8,handoversAndVault:3,backups:backups.length,nativeVerified:false}));
