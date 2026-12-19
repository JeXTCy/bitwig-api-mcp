import assert from 'node:assert/strict';
import {readFile,writeFile,copyFile,mkdir} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import {resolve,join,basename} from 'node:path';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex');
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const proof=await json(join(root,'docs/CURRENT_INSTANCE_SNAPSHOT_NATIVE_READBACK.json')),plan=await json(join(root,'docs/CUMULATIVE_PROMOTION_PLAN.json')),old=await json(join(root,'docs/SESSION_SNAPSHOT_NATIVE_READBACK.json'));
assert.equal(proof.status,'CURRENT_INSTANCE_SNAPSHOT_NATIVE_READONLY_SCOPE_PASS');assert.equal(proof.actualMcpReads,30);assert.equal(proof.dawMutations,0);assert.equal(proof.ownSessionTerminated,true);assert.notEqual(proof.extensionInstanceId,old.extensionInstanceId);
const backupDir=join(root,'docs/current-instance-snapshot-backups',randomUUID());await mkdir(backupDir,{recursive:true});
const backups=[];for(const p of ['HANDOVER.md','scripts/audit-full-goal.mjs','docs/FULL_GOAL_AUDIT.json','docs/FULL_GOAL_AUDIT.md']){const from=join(root,p),to=join(backupDir,basename(p));await copyFile(from,to);assert.equal(sha(await readFile(from)),sha(await readFile(to)));backups.push({path:to,sha256:sha(await readFile(to)),original:from});}
const note=`# Project
Bitwig API MCP – aktueller nativer Snapshot-Teilnachweis

# Date
${proof.timestamp}

# Goal
Die vom Benutzer geöffnete New1-Instanz tatsächlich lesend prüfen. Vollständiger51Abschnitt-Auftrag bleibt offen; weder unverifizierte Values noch lokaler Kandidat gelten als DAW-Erfolg.

# Starting State
Aktiv4a1265, eigeneHTTP-PID55220. Frühere Snapshotabnahme gehörte Instanz ${old.extensionInstanceId} und Root ${old.projectIdentity.projectRootId}. Jetzt Instanz ${proof.extensionInstanceId}, Root ${proof.projectIdentity.projectRootId}, ProjektNew1. Menschliche bed8/55220-Installationsfreigabe weiterhin ausstehend. Native4a ist Quelle dieses Belegs.

# Work Performed
Neue rein lesende SDK-HTTP-Abnahme mit hartem4a-/Archivguard, vor jedem Read identischer Build-/Instanz-/Projekt-/Trackauswahlbindung und gestopptemTransport. Vorherige Belege nicht überschrieben. Eigene Sitzung nach Abnahme per öffentlichem terminateSession beendet, keine fremde Sitzung gelöscht. AlleSnapshotdaten bleiben explizit nichtatomar und nichtvollständigerProjektstate.

# Changed Files
scripts/verify-current-instance-snapshot-native.mjs; document-current-instance-snapshot.mjs; docs/CURRENT_INSTANCE_SNAPSHOT_NATIVE_READBACK.json; CURRENT_INSTANCE_SNAPSHOT_HANDOVER.md; zugehörige Dokumentations-/Schlussnachweise; SPEC.md und vollständigeAuditverweise. Produktionsquellen, eingefroreneArchive, Aktivmanifest und installierteExtension unverändert.

# Tools Used
Offizieller MCP-SDK1.32.0 StreamableHTTPClientTransport, Node26.72Toolschemas aus tatsächlichem Server. Nur bitwig_get_session_snapshot, bitwig_api_read und bitwig_list_tracks. Direkte /health-Statusreads und SHA256. Kein Setter, Browser, Cursorrebind, eigenerServerrestart oder Bitwigstop.

# Commands
~~~powershell
node --check scripts/verify-current-instance-snapshot-native.mjs
node scripts/verify-current-instance-snapshot-native.mjs
~~~
Ausgeführt undPASS. Bericht wird exklusiv mit wx angelegt; diesen abgeschlossenen konkreten Lauf nichtblind wiederholen. Für spätere Instanz einen eigenen Prüfbericht mit frischer Scopebindung erstellen, keine historischen IDs wiederverwenden.

# Tests Performed
Acht Prüfbereiche mit30tatsächlichen MCP-Reads: aktuellesSchema limit≤256/offset≥0; Application-Projektname; elfTransportseiten mit je≤7Einträgen und insgesamt74Registrypfaden ohneDuplikate/Lücken; drei unabhängigeGetter; Prefix-only-Default limit128; leereEndseite; falscherPrefix/HANDLE_NOT_FOUND; OffsetjenseitsEnde/SNAPSHOT_OFFSET_OUT_OF_RANGE; SendWrapperFehler; unabhängigeTrack-/Root-/Position-/Playingbaseline. Scopebindung vor jedemCall, Ende/Archivhash/Pending0/0 und eigeneSessionlöschung separat bestätigt.

# Verified Working
Aktuelle native begrenzte Snapshotseiten im tatsächlich geöffneten New1 der Instanz ${proof.extensionInstanceId}. DreiSendpfade tracks.0.sends.0, tracks.0.sends.0.modulatedValue und tracks.0.sends.0.value sind OBSERVATION_NOT_READY/VALUE_NOT_VERIFIED; Sendprefix deshalb SNAPSHOT_INCOMPLETE/success=false. Generischer separater Getter bestätigt denselben Wrapperfehler. FehlendeBeobachtung wird nicht alsWert oderSuccess ausgegeben. Transport-/Track-/Root-/Auswahlbaseline erhalten,0DAW-Mutationen, eigeneSession beendet.

# Not Verified
SendWerte selbst nicht verfügbar/verifiziert. Kein kompletterProjektstate, keineCrosspageAtomicity, keineAudio-/Routing-/allerAPI-/EQ-/Compressor-/Clip-/elfSmoke-Abnahme diesesScopes. Neuerbed8 nichtinstalliert odergeladen. Historischer c616-Musiknachweis bleibt historisch. fullGoalComplete=false.

# Problems
KumulativerWechsel bleibt bis menschlicherFreigabe und gespeichertem/geschlossenemBitwig gesperrt. DreiSendValues dürfen nicht in generischen aktuellenErfolgslisten auftauchen. Getterfehler belegt nichtfehlendeöffentlicheAPI, sondern konkreteBeobachtungsbereitschaft imjetzigenTargetscope.

# Failed Attempts
KeineFehlversuche dieserNativeAbnahme. VorangehenderRootMatrix-Schlusscheck scheitert seitabsichtlicherRootinstalleränderung an seinemaltenRootHash; alterPASS bleibt datiert. VorangehendeVorbereitung erwartete kurz einen nicht vorhandenen DeploymentRecord; nach tatsächlicherDateiinventur korrigiert,keinRuntimewechsel. Der alteSnapshotverifier schloss nurClient und schrieb denselbenBelegpfad; neuerLauf nutzt eigeneSessionlöschung und exklusiven neuenPfad.

# Technical Discoveries
Snapshot-Entries unterscheiden beobachtetenValue von nichtbereitemValue. success/verified=false und konkreteEntryfehler sind erwartetes korrektesVerhalten beiTeilabdeckung. TransportRegistry-Abdeckung umfasst74Values, nicht dasgesamteProjekt. Seitenreads bleibenzeitlichgetrennt; stabileGetter-/Identitätsreads stärken diesenbegrenztenBeleg, machen ihn aber nichtatomar.

# Limitations
AlleWerte werden ausregistrierten öffentlichenValues gelesen, kein vollständigesbwprojectserialisiert. HealthBuild-/Instanznachweise sindseparateMetadaten; Snapshot selbst behauptetkeineunabhängigeNativeEventHerkunftsauthentifizierung. ParameterWrapperfehler nicht durch erfundeneNullwerte ersetzen. KeineauditiveAbnahme.

# TODO
Nach ausdrücklich bestätigterbed8/55220-Freigabe Plan ${join(root,'docs/CUMULATIVE_PROMOTION_PLAN.json')} frisch prüfen und genau diesenKandidaten ${plan.candidateDirectory} installieren. Danach neueNativeAbnahme desspezifischenBuilds/Instanz/Roots,Snapshot/Event-/Cache-/Musik-/APIscopes undOriginalbaseline getrennt nachweisen. Bereits freigegebene eigeneKick/BassFixtures nurfrischjornalgebunden verwenden und gezieltaufräumen.

# Recommended Next Steps
Die bereitsgestellte aktualisierteWechselanfrage beantworten. Bis dahin nurunabhängige lesende/lokaleArbeit. DieserTurn istkonkreterNativeReadbackfortschritt; Gesamtabnahme unbewiesen.
`;
const artifacts=[];for(const p of [join(root,'docs/CURRENT_INSTANCE_SNAPSHOT_HANDOVER.md'),join(root,'HANDOVER.md'),'C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub/06_Musik/Bitwig API MCP Current Instance Snapshot.md']){await writeFile(p,note);assert.equal(sha(await readFile(p)),sha(note));artifacts.push({path:p,sha256:sha(note)});}
await writeFile(join(root,'docs/CURRENT_INSTANCE_SNAPSHOT_DOCUMENTATION.json'),JSON.stringify({timestamp:new Date().toISOString(),status:'CURRENT_INSTANCE_SNAPSHOT_HANDOVER_VAULT_HASH_VERIFIED',artifacts,backups,proofPath:join(root,'docs/CURRENT_INSTANCE_SNAPSHOT_NATIVE_READBACK.json'),proofSha256:sha(await readFile(join(root,'docs/CURRENT_INSTANCE_SNAPSHOT_NATIVE_READBACK.json'))),previousProofPath:join(root,'docs/SESSION_SNAPSHOT_NATIVE_READBACK.json'),previousProofSha256:sha(await readFile(join(root,'docs/SESSION_SNAPSHOT_NATIVE_READBACK.json'))),nativeScope:'current 4a bounded public Value pages only',candidateBed8Verified:false,fullGoalComplete:false},null,2)+'\n');
console.log(JSON.stringify({status:'CURRENT_INSTANCE_SNAPSHOT_HANDOVER_VAULT_HASH_VERIFIED',copies:3,backups:backups.length}));
