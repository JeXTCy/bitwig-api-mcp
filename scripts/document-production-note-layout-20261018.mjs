import assert from 'node:assert/strict';import {readFile,writeFile} from 'node:fs/promises';import {createHash} from 'node:crypto';
const j=async p=>JSON.parse(await readFile(p,'utf8')),sha=b=>createHash('sha256').update(b).digest('hex');
const preparedPath='docs/PRODUCTION_NOTE_LAYOUT_PACKAGE_PREPARED_20261018.json',finalPath='docs/PRODUCTION_NOTE_LAYOUT_FINAL_OFFLINE_VERIFIED_20261018.json',statusPath='docs/PRODUCTION_NOTE_LAYOUT_20261018_VALIDATION_STATUS.json';
const p=await j(preparedPath),v=await j(statusPath),contracts=await j('docs/PRODUCTION_NOTE_LAYOUT_20261018_CONTRACTS.json'),host=await j('docs/PRODUCTION_NOTE_LAYOUT_20261018_HOST_EVIDENCE.json');
for(const f of p.sourceTree)assert.equal(sha(await readFile(f.path)),f.sha256,f.path);
let final=null;try{final=await j(finalPath);}catch(e){if(e.code!=='ENOENT')throw e;}const done=final!==null;if(done)assert.equal(v.status,'COMPLETE_PASS');
const planPath='docs/MUSIC_MVP_NATIVE_ACCEPTANCE_PLAN_20261018.json',planBytes=await readFile(planPath),plan=JSON.parse(planBytes);
if(plan.candidateBuildId!==p.candidateBuildId)await writeFile('docs/PRODUCTION_NOTE_LAYOUT_PREVIOUS_MUSIC_PLAN_20261018.json',planBytes,{flag:'wx'});
Object.assign(plan,{timestamp:new Date().toISOString(),candidateBuildId:p.candidateBuildId,candidateArchiveSha256:p.archiveSha256,candidateOfflineProof:done?finalPath:null,candidateValidationComplete:done,candidateFrozen:final?.frozen??null,candidateValidationMethod:final?.validationMethod??'PENDING_FULL_NODE_SUITE',
 candidateInstalled:false,candidateNativeAccepted:false,directFoundationProof:'docs/PRODUCTION_NOTE_LAYOUT_20261018_HOST_EVIDENCE.json',directFoundationEvidencePointer:'/directFoundation',
 toolContractsProof:'docs/PRODUCTION_NOTE_LAYOUT_20261018_CONTRACTS.json',toolContractsSha256:contracts.toolContractsSha256,
 productionNoteLayout:{baseline:'docs/PRODUCTION_NOTE_LAYOUT_BASELINE_20261018.json',findings:'docs/PRODUCTION_NOTE_LAYOUT_FINDINGS_20261018.md',explicitAndPatternPolicyUnified:true,targetedTests:100,newProductTests:28,fullNodeValidationComplete:done,nativeCollisionBehaviorProven:false,historicalDurationCauseProven:false},
 executable:false,nativeActionsAllowed:false,newNativeScope:null,runtimeIdentifiers:null,nativeCalls:0,fullGoalComplete:false,secondBrainSynced:false});
// Read-only identity checks belong inside the later authorized G0; they cannot
// be demanded as already performed before permission for that first native read.
plan.safeReleaseConditions.beforeAnyNative=[
 'Terminal passing candidate validation and independent source/archive/frozen-manifest proof.',
 'Explicit concrete change of KEEP_OPEN_OFFLINE_ONLY; protect New1 and personal unsaved work.',
 'Supported native interaction path and safe candidate loading plan compatible with protected open projects.',
 'Bounded own TEST group and complete effect accounting with independent double readbacks and UNKNOWN stop policy.'
];
plan.safeReleaseConditions.beforeAnyNativeWrite=[
 'After explicit permission, complete read-only G0 in the loaded candidate: fresh build/instance/root/project/cursor identities and independently owned target.',
 'Stopped playback, no recording or automation, known arm/mute state; exact current write plan and native preconditions.'
];
plan.safeReleaseConditions.readyForNativeNow=false;
await writeFile(planPath,JSON.stringify(plan,null,2)+'\n');
const wave=`### Maßgeblicher aktueller Stand: einheitliche Noten-Vorprüfung für direkte MCP-Produktion (18.10.2026)

Direkte Musikproduktion in Bitwig über MCP bleibt vorrangig: Spuren/MIDI-Clips/Noten erzeugen und bearbeiten, tatsächliche Arrangerplatzierung, Abschnittsmarker und eigenes Projekt über MCP speichern. Erste Trackgerüste ab25.10.;191-Tool-Gesamtziel bleibt aktiv. Offline-MIDI-/DAWproject-Dateien und Import sind ergänzende Tests und kein Ersatz. Ältere Statusblöcke darunter sind datierte Historie.

Aktueller Kandidat ${p.candidateBuildId}, ArchivSHA ${p.archiveSha256}, ${p.archiveBytes} Bytes. Zwei Node-Module geändert: production-patterns.mjs und production.mjs. Die vorhandene Layoutregel der Patterns wird jetzt gemeinsam für explizite vollständige Produktionsnotenlisten verwendet. Doppelkoordinaten und Überschneidungen gleicher Kanal-/Pitch-Paare werden vor erster Szenen-/Spurerzeugung geprüft. Andere Pitches/Kanäle dürfen überlappen; direkt anschließende Noten, Eingabereihenfolge und gefrorene Callerarrays bleiben erhalten. Vorhandene1e-9-Vergleichstoleranz unverändert. Kein Prädiktor für native Subgrid-Onsets, keine Behauptung einer bewiesenen Bitwig-Kollisionsregel oder Reparatur des historischen Nachbardauerfehlers.

Baseline PRODUCTION_NOTE_LAYOUT_BASELINE_20261018.json bestätigt vor dem Eingriff: explizite .625-Beats-Note abSchritt0 plus gleiche Tonhöhe/Kanal abSchritt2 kompiliert; äquivalentes Pattern INVALID_ARGUMENTS.100/100 gezielte Tests bestanden, darunter28 neue Fälle für beide Eingabeformen, Sortierung, Polyphonie/Kanäle, Randanschluss, Unveränderlichkeit, Vier-Spur-Vorlage und tatsächliche SDK-HTTP-Sitzungsmodi. Ein ungültiger späterer Track stoppt den gesamten Auftrag vor jedem Bridgeaufruf; executed=false/executionUnknown=false ohne unnötige Quarantäne. Bestehende Dauer-Nachbarregression mitgeprüft.474 Syntaxmodule bestanden.

${done?`Ein vollständiger Node-/SDK-/HTTP-Lauf mit ${final.nodeTests.pass}/${final.nodeTests.tests} PASS,0FAIL/0SKIP; Exit0 und SourceHash nach Tests bestätigt. ${final.frozen.files} Dateien eingefroren unter ${final.frozen.path}, ManifestSHA ${final.frozen.manifestSha256}; Beleg ${finalPath}.`:`Gesamtprüfung läuft: Status ${v.status}, ${statusPath}. Noch kein terminaler Gesamt-PASS oder eingefrorener neuer Kandidat; der vorherige8cf-PASS3759 ist separat historisch.`}

Frische tatsächliche SDK-Discovery: alle191 veröffentlichten Verträge vollständig gleich, VertragsSHA ${contracts.toolContractsSha256},1228 endliche Varianten unverändert.6 tatsächliche InMemory-SDK-Toolaufrufe: vier reale Factory-Dateisuche-/Hashvorprüfungen, direkter Produktions-DryRun4Tracks/5Szenen/20Launcherclips/156Basisnoten/84Schritte und Abweisung der überlappenden expliziten Liste vor Dispatch. Host-Teilabdeckung ausschließlich für diese beiden Tools2PARTIAL/189NOT/0FULL; alle191 nativen Toolzeilen für diesen Kandidaten NOT_TESTED. Lokale Factory-Dateien und SDK-Pläne beweisen weder native Instrumente, Klang, Timeline noch Persistenz.

406 Quellen einschließlich Lock;501 Java-Klassen aus8cf bytegleich wiederverwendet. Alle507 Archivdateien unabhängig verglichen: nur build-info.json geändert. Keine neue Java-Kompilierung, Installation, API-Inventur oder Bitwig-/Hostaktion. Quellen und wichtige frühere Kandidaten/Fehlerbelege erhalten.

KEEP_OPEN_OFFLINE_ONLY unverändert, New1 unangetastet,0nativeCalls, Paket nicht installiert/geladen/nativ abgenommen. Der generische Actionpfad bestätigt weiterhin nur Ausführung, keinen Save-/Arrangereffekt. Beatgenaue Arranger-Platzierung und spezialisierter verifizierter MCP-Speicherworkflow bleiben offen. MUSIC_MVP_NATIVE_ACCEPTANCE_PLAN_20261018.json ist aktuell auf diesen Kandidaten gebunden und nicht ausführbar. Voraussetzungen vor einer späteren Freigabe und lesende G0-Prüfungen vor Writes getrennt; keine Nativefreigabefrage. Details MUSIC_MVP_DIRECT_NATIVE_READINESS_20261018.md und PRODUCTION_NOTE_LAYOUT_FINDINGS_20261018.md. Gesamtziel aktiv/unvollständig; Vault unangetastet,4 lokale Second-Brain-Pending-Dateien aktualisiert, secondBrainSynced=false.
`;
const checkpointPath='docs/STATUS_WIRE_CLUSTER_CURRENT_CHECKPOINT_20261016.json',checkpointBytes=await readFile(checkpointPath),c=JSON.parse(checkpointBytes);
if(c.candidateBuildId!==p.candidateBuildId)await writeFile('docs/PRODUCTION_NOTE_LAYOUT_PREVIOUS_CHECKPOINT_20261018.json',checkpointBytes,{flag:'wx'});
const pattern=/<!-- production-note-layout-current:start -->[\s\S]*?<!-- production-note-layout-current:end -->/,replacement='<!-- production-note-layout-current:start -->\n'+wave+'<!-- production-note-layout-current:end -->';
async function update(path){let s=await readFile(path,'utf8');s=pattern.test(s)?s.replace(pattern,()=>replacement):replacement+'\n'+s;await writeFile(path,s);return sha(s);}
const documents=[];for(const f of c.documents)documents.push({path:f.path,sha256:await update(f.path)});const handoverSha256=await update(c.currentHandover);
await update('docs/BITWIG_SKILL_NATIVE_FINDINGS_20261018.md');await update('docs/MUSIC_MVP_20261025.md');
Object.assign(c,{timestamp:new Date().toISOString(),status:final?.status??'PRODUCTION_NOTE_LAYOUT_FULL_NODE_VALIDATION_RUNNING',phase:done?'OFFLINE_DIRECT_MCP_ARRANGER_SAVE_GAP_DEVELOPMENT':'OFFLINE_PRODUCTION_NOTE_LAYOUT_GROUP_VALIDATION',candidateBuildId:p.candidateBuildId,developmentSourceDigest:p.candidateBuildId,
 currentDevelopmentSourceProof:done?finalPath:preparedPath,currentDevelopmentPackaged:true,currentDevelopmentPackageValidationComplete:done,currentProductMatchesNewFrozen:done,currentProductMatches8cfFrozen:false,frozenCandidate:final?.frozen??null,
 archiveSha256:p.archiveSha256,archiveBytes:p.archiveBytes,candidateInstalled:false,candidateLoaded:false,candidateNativeBaselineVerified:false,
 validationRunning:v.status==='RUNNING',validationProcessId:v.status==='RUNNING'?v.processId:null,validationExecSessionId:v.status==='RUNNING'?91112:null,validationExitCode:v.exitCode,validationStatusFile:statusPath,validationNodeTests:final?.nodeTests??null,validationMethod:final?.validationMethod??'PENDING_FULL_NODE_SUITE',syntaxModules:474,
 currentHostEvidence:'docs/PRODUCTION_NOTE_LAYOUT_20261018_HOST_EVIDENCE.json',currentHostCounts:host.counts,currentHostScope:host.coverageScope,matrix:contracts.matrix,matrixSha256:contracts.matrixSha256,toolContractsSha256:contracts.toolContractsSha256,
 counts:{NOT_TESTED:191,PASS_PARTIAL:0,FAIL_CONFIRMED:0},passFull:0,directJavaTestMainCommands:0,additionalJavaInventoryHelperCommands:0,totalDirectJavaCommands:0,fullJavaBuildsProductionLayoutWave:0,fullBuildStatus:'NODE_ONLY_REPACKAGE_REUSES_VALIDATED_JAVA',runningJournals:[],documents,handoverSha256,secondBrainPendingDocuments:documents.filter(f=>f.path.includes('second-brain-pending')),
 productionNoteLayout:{baseline:'docs/PRODUCTION_NOTE_LAYOUT_BASELINE_20261018.json',findings:'docs/PRODUCTION_NOTE_LAYOUT_FINDINGS_20261018.md',fixedInSource:true,fullyOfflineRegressionVerified:done,newTargetedTests:28,targetedGroupTests:100,historicalDurationCauseProven:false,nativeVerified:false},
 nextStep:done?'Direkte MCP-Arrangerplatzierung und eigenen Speicherworkflow entlang tatsächlicher API-/Actionbelege weiterentwickeln; native Offlinegrenze unverändert.':'Laufenden vollständigen3787er Node-/SDK-/HTTP-Lauf auswerten, danach Kandidat und Belege einfrieren; native Offlinegrenze unverändert.',fullGoalComplete:false,secondBrainSynced:false});
Object.assign(c.musicMvp,{goalMode:'DIRECT_NATIVE_MCP_PRODUCTION',directFoundationProof:'docs/PRODUCTION_NOTE_LAYOUT_20261018_HOST_EVIDENCE.json',directFoundationEvidencePointer:'/directFoundation',complementaryFilesAreNotNativeProductionAcceptance:true});
await writeFile(checkpointPath,JSON.stringify(c,null,2)+'\n');for(const d of documents)assert.equal(sha(await readFile(d.path)),d.sha256);
console.log(JSON.stringify({status:c.status,build:p.candidateBuildId,documents:documents.length,pendingSecondBrainDocuments:c.secondBrainPendingDocuments.length,validationComplete:done,nativeCalls:0}));
