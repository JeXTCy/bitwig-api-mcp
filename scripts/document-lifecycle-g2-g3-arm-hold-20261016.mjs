import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';import {constants} from 'node:fs';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';
const j=async p=>JSON.parse(await readFile(p,'utf8')),sha=b=>createHash('sha256').update(b).digest('hex');
const hold=await j('docs/LIFECYCLE_G2_G3_ARM_GUARD_HOLD_20261016.json'),runPath='docs/NATIVE_LIFECYCLE_G2_G3_FOUR_WRITE_GROUP_CARDINALITY_CORRECTED_20261016.json',run=await j(runPath),prior=await j('docs/LIFECYCLE_STABILITY_NATIVE_MATRIX_20261016.json'),checkpointPath='docs/STATUS_WIRE_CLUSTER_CURRENT_CHECKPOINT_20261016.json',checkpoint=await j(checkpointPath);assert.equal(hold.actualSemanticWriteRequests,0);assert.equal(run.unknown,true);
const backup='builds/lifecycle-g2-g3-arm-hold-20261016/documentation-before';await mkdir(backup);await copyFile(checkpointPath,backup+'/checkpoint.json',constants.COPYFILE_EXCL);
const matrix=structuredClone(prior);matrix.timestamp=new Date().toISOString();matrix.status='NATIVE_G2_G3_PREWRITE_ARM_CONFLICT_SCOPE_HELD';matrix.nativeToolActions=hold.totalNativeToolActionsThisInstance;matrix.nativeBridgeReceipts=hold.bridgeSnapshot.receipts;matrix.semanticWriteRequests=0;matrix.navigationRequests=1;matrix.unknowns=1;matrix.currentScopeHeld=true;matrix.holdReceipt='docs/LIFECYCLE_G2_G3_ARM_GUARD_HOLD_20261016.json';matrix.previousMatrix='docs/LIFECYCLE_STABILITY_NATIVE_MATRIX_20261016.json';matrix.passFull=0;
const clip=matrix.entries.find(e=>e.tool==='bitwig_list_clips'),binding=matrix.entries.find(e=>e.tool==='bitwig_bind_note_clip');assert.ok(clip&&binding);clip.status='PASS_PARTIAL';clip.nativeEvidence.push({receipt:runPath,actionIndices:[14,15],arguments:run.actions.filter(a=>a.name==='bitwig_list_clips').map(a=>a.args),buildId:run.buildId,extensionInstanceId:run.extensionInstanceId,expectedScope:run.expectedScope,status:'PASS_PARTIAL',claimScope:'Exact complete eight-scene inventories for two own tracks, not a fixed sixteen-scene assertion; no clip content or setter claim.'});for(const v of clip.variants.filter(v=>Object.keys(v.selector).length===0)){v.feasibilityStatus='PASS_PARTIAL';v.lastNativeStatus='PASS_PARTIAL';v.nativeEvidence=clip.nativeEvidence;}
const uncertain={receipt:runPath,actionIndex:30,guardConflictActionIndex:36,buildId:run.buildId,extensionInstanceId:run.extensionInstanceId,expectedScope:run.expectedScope,status:'UNKNOWN_PARTIAL_EFFECT',rawBindingReceiptVerified:true,semanticWriteRequests:0,navigationRequests:1,claimScope:'Track/scene binding receipt verified, subsequent independent cursor arm guard conflicts with prior bank arm. No safe unchanged-arm claim; source of conflict UNKNOWN. Original binding receipt preserved.'};binding.status='UNKNOWN_PARTIAL_EFFECT';binding.nativeEvidence.push(uncertain);for(const v of binding.variants.filter(v=>Object.keys(v.selector).length===0||v.selector.cursor==='selection')){v.feasibilityStatus='UNKNOWN_PARTIAL_EFFECT';v.lastNativeStatus='UNKNOWN_PARTIAL_EFFECT';v.nativeEvidence.push(uncertain);}
for(const name of ['bitwig_copy_clip','bitwig_control_clip','bitwig_humanize_notes','bitwig_quantize_note_durations']){const e=matrix.entries.find(e=>e.tool===name);e.blockedNativeWriteCases.push({group:'G2_G3_OWN_COPY_ONLY',status:'BLOCKED_PREREQUISITE',reason:'Post-binding arm safety conflict; zero writes dispatched. Four-write authorization cannot bypass held scope.',hold:matrix.holdReceipt});}
matrix.counts=matrix.entries.reduce((n,e)=>(n[e.status]=(n[e.status]??0)+1,n),{NOT_TESTED:0,PASS_PARTIAL:0,FAIL_CONFIRMED:0,UNKNOWN_PARTIAL_EFFECT:0,BLOCKED_PREREQUISITE:0});assert.equal(matrix.counts.PASS_PARTIAL,15);assert.equal(matrix.counts.UNKNOWN_PARTIAL_EFFECT,1);assert.equal(matrix.entries.length,191);const matrixPath='docs/LIFECYCLE_G2_G3_ARM_HELD_MATRIX_20261016.json';await writeFile(matrixPath,JSON.stringify(matrix,null,2)+'\n',{flag:'wx'});
const handover='docs/LIFECYCLE_G2_G3_ARM_HOLD_HANDOVER_20261016.md',current=`
## Aktuell: G2/G3 vor erstem Write wegen Arm-Konflikt gesperrt

16.10.2026. Konkrete neue menschliche Freigabe call_2b4a7860389b41b98f424a6f0f5df868 erlaubte ausschließlich Copy innerhalb derselben TEST-Spur→Rename eigener Kopie→Humanize Velocity/Dauer einer kopierten Note→Dauerquantisierung, höchstens vier semantische Toolaufträge; notwendige Bindung/Leser, nach jedem Write Doppelreadback, Original-/Verbindungsprüfung. **Tatsächlich 0 Writes, 0 bestätigte Setter, keine Kopie angelegt und keine Noten bearbeitet.**

Neuer Scope bleibt Build13a0428bfbd2a613f66f0abc45bb9117b3d46db490a803b638a5aaf73736cdb6 / Instanz134c028c-388a-41e8-8eb0-d4d1c051685b / MCP TEST Lifecycle Stability 20261016 / Root5124bd6a-eca0-4bf5-b7bf-54285d084759. Erster Treiberlauf: 15 bestätigte Leser, 0 Writes/Navigation; falsche Erwartung16 statt vollständiger8 Slots. Originaljournal erhalten, passiv bewiesen keine native UNKNOWN-Wirkung, nur Cardinalityprüfung korrigiert; neue Session/Journal, kein DELETE. Acht gezielte Offline-Gatetests bestanden, kein Produktcode/Build/Extension-/Host-/Bitwig-Neustart.

**Echter neuer Stopp:** korrigierter Lauf37 Toolaktionen, davon eine erlaubte Auswahlbindung. Vor Bindung tracks.3.arm=false; Bindung auf eigene Secondary-ID/SceneIndex1 bestätigt, genau ClipLauncherSlot.select() und showInEditor() zurückgekehrt. Danach cursorTrack.channelId und Launcher-Track-/Scene-ID passend, Loop4 und mute=true; **cursorTrack.arm=true**. Sofortiger Stopp vor dem ersten semantischen Write; kein nachfolgender nativer RPC, Disarm, Retry, Undo/Rollback, Save, Close, Discard, Cleanup oder Session-DELETE. Hosthealth ist verbunden/pending0/quarantine=false, dennoch gilt **currentScopeHeld=true** aufgrund des externen unabhängigen Guards. Eine unquarantänisierte Hostmeldung hebt die dokumentierte Sperre nicht auf.

Verbindung/UUID unverändert, Generation49/Scopegeneration1 über den beobachteten Vorbereitungsablauf. **Stabilität während Writes: NOT_TESTED**, da0Writes. Ursache des Arm-Konflikts UNKNOWN: kein nachträglicher Bankread; reale Auto-Arm-Nebenwirkung, Cursor-/Valueabweichung und externer Eingriff nicht unterschieden. Lokale öffentliche Track.arm-Javadoc liefert keinen kausalen Autoarm-Nachweis. Keine Einstellung ändern oder Guard lockern, um fortzufahren.

Neue instanzgebundene Matrix: **15 PASS_PARTIAL /1 UNKNOWN /175 NOT_TESTED /0 PASS_FULL**,191 Tools/1224 Varianten. Vier geplante Writes ausdrücklich BLOCKED_PREREQUISITE, nicht fehlgeschlagene Setter. Gesamt dieses Scopes1009 Toolaktionen/1478 Bridge-Receipts, davon eine Bindungsnavigation,0semantische Writes. Vorheriges3-Minutenfenster957Leser/2Reconnects und14Statusfälle bleibt historisch gültig; der neue Vorbereitungsfehler hebt seine engeren Nachweise nicht auf. Alte d6a/ddd-Matrix und historischer Cross-Track-Move bleiben separat unverändert UNKNOWN.

TEST-Datei/Sicherung b4c4d1…/61039 Byte unverändert hashgeprüft, Journale/Autorisierung/Dateien und1478-Receipt-Bridge-Snapshot unter builds/lifecycle-g2-g3-arm-hold-20261016 gesichert. Projekt-live-modified **nach Bindung nicht erneut gelesen**; keine unveränderte Liveprojektbehauptung. New1 bleibt geschützt und offen gemäß letzter Sichtprüfung; keine New1-Befehle. TEST bleibt offen. Menschliche Entscheidung zur konkreten Auflösung angefragt: nur diese TEST-Kopie ohne Speichern schließen und New1 offen lassen, oder TEST offen lassen. Noch keine Antwort/keine Cleanupfreigabe; keine automatische Umsetzung.

[Hold](docs/LIFECYCLE_G2_G3_ARM_GUARD_HOLD_20261016.json), [aktuelle Matrix](${matrixPath}), [Übergabe](${handover}). Nächster sicherer Schritt: passive/offline Ursachenanalyse; native Scopeauflösung ausschließlich nach konkreter neuer Entscheidung. Weitere Schreibgruppen brauchen separate Freigabe. Original20+0–7+Native8+Reset8 unverändert aktiv; Gesamtziel offen. Vier lokale Second-Brain-Pendingdateien aktuell, Vault unverändert, **secondBrainSynced=false**. Frühere Abschnitte sind historische Nachweise, keine aktuelle Recoveryfreigabe.
`;
const paths=[...new Set([...checkpoint.documents.map(d=>d.path),'docs/LIFECYCLE_STABILITY_NATIVE_HANDOVER_20261016.md'])],documents=[];
for(const path of paths){const before=await readFile(path),text=before.toString('utf8'),backupPath=backup+'/'+path.replaceAll('/','_');await copyFile(path,backupPath,constants.COPYFILE_EXCL);let next=text,found=false;for(const name of ['status-wire-cluster-current','connection-stability-current','lifecycle-stability-current']){const aMarker='<!-- '+name+':start -->',bMarker='<!-- '+name+':end -->',a=text.indexOf(aMarker),b=text.indexOf(bMarker,a);if(a>=0&&b>=0){next=text.slice(0,a)+aMarker+current+bMarker+text.slice(b+bMarker.length);found=true;break;}}if(!found)next='<!-- lifecycle-stability-current:start -->'+current+'<!-- lifecycle-stability-current:end -->\n\n'+text;await writeFile(path,next);documents.push({path,sha256:sha(await readFile(path)),previousSha256:sha(before),backup:backupPath});}
const diagnosis=`# G2/G3 Arm-Konflikt – Offline-Diagnose,16.10.2026

Beleg: korrigiertes Gruppenjournal Aktion23 tracks.3.arm=false; Aktion30 bind_note_clip Selection der Secondary-Spur Scene1, beide erlaubten API-Navigationsaufrufe zurückgekehrt; Aktionen31–35 Identität/Loop/Mute bestätigt; Aktion36 cursorTrack.arm=true. Keine Arm-Mutation angefordert.37 Aktionen,0semantische Writes. UUID/Connectiongeneration bleiben gleich. Schutzstopp des Treibers ist bestätigt, Ursache nicht.

| Hypothese | Beleg | Grenze | Nächster zulässiger Schritt |
|---|---|---|---|
| Host schaltet durch Auswahl/Editoröffnung scharf | Konflikt folgt select/showInEditor | Kein post-bind Trackbankread/GUIbeleg; zeitliche Folge beweist Ursache nicht | Erst nach Scopeauflösung neuer ausdrücklich begrenzter Navigationstest mit unabhängigen Vor-/Nachwerten; keine Settingsänderung |
| Cursor-Receiver oder Value-Epoche abweichend | Bankfalse vor Bindung, Cursortrue danach; IDs stimmen | Werte nicht gleichzeitig gelesen; kein Beweis fehlerhafter Callbackbindung | Statische Prüfung Init-/RegisterChannel-/Graph-Receiver und vorhandener Fixtures |
| Externe Benutzeraktion | Liveprojekt wurde in früheren Sitzungen extern verändert | Kein Beleg in dieser neuen Sitzung | Keine Zuschreibung; unveränderliche Zeitfolge erhalten |
| Reinit/Disconnect | Früheres Projektproblem | In dieser Gruppe keine UUID-/Generationsänderung, alle beobachteten Healths verbunden | Diese Hypothese erklärt den aktuellen Arm-Konflikt nicht durch vorhandene Belege |

Lokale API25 Track.arm beschreibt den Arm-Zustand des Tracks, aber keinen garantierten Auto-Arm-Nebeneffekt von ClipLauncherSlot.select/showInEditor. SelectionNoteBinding ruft nur diese zwei Navigationen auf; kein expliziter Arm-Setter im nativen Receipt. Identitätsreadback ist kein Beleg unveränderter Armflags. Kein Produktfix ohne reproduzierbare kausale Lücke; keine Guardlockerung oder zusätzliche Disarm-Mutation.

Treiberkorrektur getrennt: ursprünglicher limit16-Fehler war eine falsche Mindest-/Exaktanzahlannahme. Native Antwort complete=true,totalItems=returned=8 korrekt. Original UNKNOWN-Catchflag bleibt erhalten; zero-write/zero-navigation/alleknown-Passivdiagnose beweist einen Metadatenfehler, keine native UNKNOWN-Transaktion. Für den neuen tatsächlichen Arm-Konflikt gilt diese Entlastung ausdrücklich nicht.
`;
await writeFile('docs/LIFECYCLE_G2_G3_ARM_CONFLICT_OFFLINE_DIAGNOSIS_20261016.md',diagnosis,{flag:'wx'});
const text=`# Project
Bitwig API MCP – G2/G3 native Vorprüfung angehalten.

# Date
16.10.2026,${hold.timestamp}; DEV release-candidates/note-preflight-evidence-20261010,Branch codex/new-bitwig-api-mcp.

# Goal
Vier konkret freigegebene G2/G3-Writes an eigener Clipkopie, maximale4, Doppelreadbacks und Originalschutz. Keine anderen Writes oder Scopebereinigung erlaubt.

# Starting State
Build13a/UUID134c, eigene frische b4c-TEST-Kopie,957 bestätigte Leser/2Reconnects/14Statusfälle; New1 geschützt offen. Explizite Gruppenfreigabe liegt als LIFECYCLE_STABILITY_G2_G3_WRITE_AUTHORIZATION_20261016.json vor.

# Work Performed
Treiber mit Reihenfolge-/Ziel-/Budget-/Unknown-Gates erstellt; acht gezielte Offlineprüfungen PASS. Erster Lauf15 bekannte Leser/0Navigation/0Writes, wegen falscher16-Slot-Erwartung beendet. Native vollständige8-Slot-Antwort und reine Leser unabhängig bewiesen; Fehlerjournal/Session erhalten, begrenzte Kardinalitätsprüfung repariert. Getrennte neue Session:37Aktionen, eine erlaubte Clip-Bindung, Arm-Konflikt vor erstem Write, sofortiger Scopehold. Keine Wiederholung dieser gehaltenen Kette.

# Changed Files
Neue Rootskripte native-lifecycle-g2-g3-four-writes-20261016.mjs,diagnose-g2-g3-cardinality-read-stop-20261016.mjs,seal/document-lifecycle-g2-g3-arm-hold-20261016.mjs; Check lifecycle-four-write-driver-gates-20261016.test.mjs. Produkt-/Extensioncode unverändert; kein Build/Swap/Neustart.30 bestehende Unterlagen aktualisiert, neue Held-Matrix/Hold/Diagnose.

# Tools Used
PowerShell/CIM,Node,MCP-SDK/ownedSession,Bitwig-API-Leser und erlaubte Auswahlbindung; lokale öffentliche API25-Javadoc. Kein Computer-/Browser-Use in dieser Schreibgruppenetappe, keine Systemänderung.

# Commands
Offline: node --test checks/lifecycle-four-write-driver-gates-20261016.test.mjs (8/8 PASS). Nativer Treiber bereits terminal EXIT1; **nicht wiederholen**. Host PID36228/exec16814 läuft; keinen neuen Host starten. Nur passive health-Datei-/Loganalyse am gehaltenen Scope.

# Tests Performed
Budget4/FünftesWritegesperrt, pendingBelegzwang, UNKNOWNirreversibel, falscheZiele/Delete/mehrSpreadabgewiesen, CLIohneAusführungsflag0Netz, echteProduktplaner und aufgezeichnete8-Szenen-Kardinalität. Erste7er-Fixture hatte schemafremde requestedCell-/Humanizekeys bei Quantize; Testdaten korrigiert, finale8PASS. Keine neue volleSuite nötig, Produktcode nicht geändert.

# Verified Working
Vor Bindung Root/IDs/Transport/Record/Automation/Engine/Mute/Arm und project.isModified=false bestätigt. Auswahlbindung eigene Secondary-ID/Scene1/Loop4/Muted bestätigt. Verbindung/UUID/Generation49/Scope1 in75 Healthsamples unverändert. Autorisierte0von4Writes ausgeführt; Kopie/Umbenennung/Notenedits/Quantisierung **NOT_TESTED/BLOCKED_PREREQUISITE**. Datei/Sicherung und Snapshot-Backups bytegleich.

# Not Verified
Ursache von cursorTrack.arm=true nach tracks.3.arm=false. Kein post-bind Bankread oder Modifiedread wegen sofortigem Stopp. Kein Write-Stabilitätsnachweis, keine Audio-/Persistenz-/Gesamtabnahme. Historischer Move unverändert UNKNOWN.

# Problems
currentScopeHeld=true wegen unabhängiger Schutzwiderspruchsprüfung; Host-nativeSafety.quarantined=false ist korrekt, da RPCs bestätigt wurden. Nicht als Recoveryfreigabe verwenden. Alle aktuellen Testtreiber stoppen und erhalten Sessions ohne DELETE.

# Failed Attempts
Falsche Exaktanzahl16 im Treiber repariert, ersterBeleg unverändert erhalten. ZweiterLauf offenbart Arm-Konflikt; kein weiterer nativer Versuch, keine automatische Entschärfung. Nicht zu einem bloßen Treiberfehler uminterpretieren.

# Technical Discoveries
Erfolgreiche Clip-Auswahlidentität beweist keine unveränderten Armflags. Rawbind-Receipt enthält genau select/showInEditor, keinen Arm-Setter. Vor-/Nachwerte betreffen verschiedeneZeitpunkte/Receiver; Ursache offen. Quelle für Hypothesen: LIFECYCLE_G2_G3_ARM_CONFLICT_OFFLINE_DIAGNOSIS_20261016.md.

# Limitations
Keine automatische Recovery-/Cleanup-/Save-/Close-Freigabe. New1 vollständig geschützt. Bridgejournal offen, unveränderter1478-Receipt-Snapshot gesichert. Instanzmatrix1009Aktionen/15TeilPASS/1UNKNOWN/175NOT_TESTED/0FULL; historische andereInstanzen nicht addieren.

# TODO
Konkrete Nutzerentscheidung zur neuen TEST-Scopeauflösung abwarten; Frage nur TESTohneSave schließen/New1offen oder TESToffen ist gestellt. Bis Antwort nurpassiv/offline. Keine vierWrites nachholen, alteFreigabe nicht als Hold-Übergehung nutzen. Produktfix erst bei belegter Ursache, Gruppenteststrategie erhalten.

# Recommended Next Steps
1. Aktuellen Checkpoint/Hold lesen; nativen Treiber nicht starten.
2. Nur eine direkt menschlich eingegangene neue Auflösungsentscheidung ausführen; vorgeschlagene Aktion ist **noch nicht freigegeben**. New1 weder speichern/verwerfen/schließen/verändern.
3. Nach kontrollierter Auflösung frische unabhängige Scopebindung und ggf. gezielt autorisierte Arm-/Navigationsregression planen; kein blindes Replay/Disarm/Settings-Toggle.

# Documentation / Second Brain
Alle30Statusunterlagen/191erHeldMatrix konsistent; vier lokale Second-Brain-Pendingdateien aktuell. Vault nicht geschrieben,secondBrainSynced=false. Gesamtziel Original20+0–7+Native8+Reset8 aktiv und unvollständig.
`;
await writeFile(handover,text,{flag:'wx'});Object.assign(checkpoint,{timestamp:new Date().toISOString(),status:'NATIVE_G2_G3_PREWRITE_ARM_CONFLICT_SCOPE_HELD',phase:'C_HELD_ARM_GUARD_CONFLICT',currentScopeHeld:true,unknown:true,semanticNativeWritesAuthorized:false,currentWriteAuthorizationEndedByHold:true,currentWriteMaximumSemanticToolRequests:4,nativeToolActions:hold.totalNativeToolActionsThisInstance,nativeBridgeReceipts:hold.bridgeSnapshot.receipts,navigationRequests:1,semanticWriteRequests:0,confirmedSemanticWriteRequests:0,counts:matrix.counts,matrix:matrixPath,matrixSha256:sha(await readFile(matrixPath)),currentUnknownSeal:matrix.holdReceipt,pendingIndependentWriteCheck:null,projectModified:null,projectModifiedAfterGroupUnknown:true,passiveHealth:hold.passiveHealth,runningJournals:[],candidateNativeStatusGroupVerified:true,nativePhaseBlocked:true,heldScopeDecision:'AWAITING_EXPLICIT_NEW_SCOPE_RESOLUTION',heldScopeResolutionRequested:true,heldScopeUserDecision:null,newWriteAuthorizationRequired:true,hostNativeQuarantined:false,scopeHoldEnforcedBy:'Driver plus authoritative checkpoint; not host process quarantine',nextStep:'Await concrete human resolution of new held TEST; passive/offline only, no native RPC/Disarm/Save/Close/DELETE/Restart/Retry.',documents,handover,handoverSha256:sha(await readFile(handover)),offlineArmDiagnosis:'docs/LIFECYCLE_G2_G3_ARM_CONFLICT_OFFLINE_DIAGNOSIS_20261016.md',goalStatus:'active',fullGoalComplete:false,secondBrainSynced:false});await writeFile(checkpointPath,JSON.stringify(checkpoint,null,2)+'\n');
const out={timestamp:new Date().toISOString(),status:'ARM_HOLD_MATRIX_HANDOVER_AND_THIRTY_DOCUMENTS_UPDATED',documents,matrix:{path:matrixPath,sha256:sha(await readFile(matrixPath)),counts:matrix.counts,toolCount:191,variantCount:1224},handover:{path:handover,sha256:sha(await readFile(handover))},checkpoint:{path:checkpointPath,sha256:sha(await readFile(checkpointPath))},fullGoalComplete:false,secondBrainSynced:false};await writeFile('docs/LIFECYCLE_G2_G3_ARM_HOLD_DOCUMENTATION_20261016.json',JSON.stringify(out,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify({status:out.status,documents:documents.length,counts:matrix.counts,toolActions:1009,writes:0,currentScopeHeld:true,hostQuarantined:false}));
