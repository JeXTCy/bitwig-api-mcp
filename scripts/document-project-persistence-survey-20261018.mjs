import assert from 'node:assert/strict';
import {readFile, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

const sha = data => createHash('sha256').update(data).digest('hex');
const json = async path => JSON.parse((await readFile(path, 'utf8')).replace(/^\uFEFF/, ''));
const evidence = async path => {const data = await readFile(path); return {path, bytes:data.length, sha256:sha(data)};};
const surveyPath = 'docs/PROJECT_PERSISTENCE_PUBLIC_API_SURVEY_20261018.json';
const findingsPath = 'docs/PROJECT_PERSISTENCE_API_FINDINGS_20261018.md';
const probePath = 'docs/PROJECT_PERSISTENCE_SCRIPT_ONLY_PROBE_20261018.json';
const checkpointPath = 'docs/STATUS_WIRE_CLUSTER_CURRENT_CHECKPOINT_20261016.json';
const planPath = 'docs/MUSIC_MVP_NATIVE_ACCEPTANCE_PLAN_20261018.json';
const survey = await json(surveyPath), probe = await json(probePath);
const candidate = await json('docs/ACTION_PROJECT_GUARD_FINAL_OFFLINE_VERIFIED_20261018.json');
const checkpointBytes = await readFile(checkpointPath), checkpoint = JSON.parse(checkpointBytes);
const planBytes = await readFile(planPath), plan = JSON.parse(planBytes);
assert.equal(survey.candidateBuildId, candidate.candidateBuildId);
assert.equal(checkpoint.candidateBuildId, candidate.candidateBuildId);
assert.equal(plan.candidateBuildId, candidate.candidateBuildId);
assert.equal(survey.htmlFiles, 212);
assert.equal(survey.declaredMethodsInspected, 1545);
assert.equal(survey.javaScriptOnlyMetadataFindings.length, 3);
assert.equal(probe.mismatches.length, 3);
assert.ok(probe.mismatches.every(row => row.metadataMismatchReproduced && row.executed === false));
assert.equal(probe.nativeCalls, 0);
assert.equal(probe.hostInstancesCreated, 0);
assert.equal(probe.productFixed, false);
for (const row of candidate.sourceTree) assert.equal(sha(await readFile(row.path)), row.sha256, row.path);
for (const row of survey.sources) assert.equal(sha(await readFile(row.path)), row.sha256, row.path);
const testLogPath = 'docs/PROJECT_PERSISTENCE_GUARD_RECHECK_20261018.log';
const testLog = await readFile(testLogPath, 'utf8');
for (const marker of ['tests 69', 'pass 69', 'fail 0', 'cancelled 0', 'skipped 0', 'todo 0']) assert.ok(testLog.includes(marker), marker);
assert.equal(checkpoint.userDecision, 'KEEP_OPEN_OFFLINE_ONLY');
assert.equal(plan.executable, false);

// Preserve the preceding checkpoint and plan once; no project files or frozen
// candidate artifacts are opened for writing.
await writeFile('docs/PROJECT_PERSISTENCE_PREVIOUS_CHECKPOINT_20261018.json', checkpointBytes, {flag:'wx'});
await writeFile('docs/PROJECT_PERSISTENCE_PREVIOUS_MUSIC_PLAN_20261018.json', planBytes, {flag:'wx'});

const observation = {
  findings:findingsPath,
  survey:surveyPath,
  javaProbe:probePath,
  htmlFiles:212,
  declaredMethodsInspected:1545,
  metadataMismatches:3,
  metadataMismatchesFixed:false,
  controllerHostRegisteredAsGraphRoot:false,
  demonstratedNativeReachability:false,
  directSaveOrOpenMethodFound:false,
  activeProjectFilePathAccessorFound:false,
  genericActionFollowupReadsForbiddenAfterUnverifiedResult:true,
  specializedSaveWorkflowImplemented:false,
  targetedExistingTestsRechecked:69,
  newProductTests:0,
  fullNodeSuiteRepeated:false,
  productionJavaCompiled:false,
  nativeCalls:0,
};
plan.timestamp = new Date().toISOString();
plan.projectPersistenceSurvey = observation;
Object.assign(plan.priorities.find(row => row.id === 'P6'), {
  apiSurvey:surveyPath,
  saveEvidenceDesign:findingsPath,
  currentProjectPathWitness:'MISSING_NO_DOCUMENTED_PUBLIC_ACCESSOR_IN_SURVEYED_INTERFACES',
  genericActionIsNotSpecializedSaveWorkflow:true,
  genericActionPostDispatchReadRecoveryAllowed:false,
  scriptLoadMustNotBeUsedAsProjectOpen:true,
  metadataFindingsOpen:3,
  nextDevelopment:'Bundle three script-only Java method policy/inventory corrections in the next necessary Java validation. Before choosing a Save implementation, establish a supported active-own-project/path witness and exact fresh native Save semantics in a later explicitly permitted bounded diagnostic. Do not invent a Save tool or clear quarantine to collect post-Action reads.',
});
await writeFile(planPath, JSON.stringify(plan, null, 2) + '\n');

const marker = 'project-persistence-survey-current';
const block = `<!-- ${marker}:start -->
### Fortsetzung: Projektpfad und MCP-Speicherabschluss (18.10.2026)

KEEP_OPEN_OFFLINE_ONLY bleibt verbindlich; New1 unangetastet,0 native RPCs/Hostwechsel/Extensionwechsel/Bitwigstarts. Direkte Musikproduktion in Bitwig über MCP ab25.10. bleibt das Ziel; Offline-Dateien ersetzen sie nicht. Gesamtziel191Tools/G0–G8 aktiv.

212 installierte öffentliche API-HTML-Dateien mit1.545 deklarierten Methoden geprüft und gehasht. Kein dokumentierter direkter Projekt-Save-/Open-Aufruf oder aktiver Projektdateipfad in den untersuchten Schnittstellen. ControllerHost.load(path) lädt ein Controllerskript und ist wie loadAPI/setShouldFailOnDeprecatedUse für Java-Extensions ausdrücklich ausgeschlossen; DocumentState liefert eigene Settings, keinen Dateipfad. Unsere Metadaten stufen diese3Methoden trotzdem als aufrufbar ein. Mit vorhandenem Graph/RuntimeCapabilities und installierter API offline reproduziert; kein ControllerHost erzeugt oder aufgerufen. Der aktuelle Init registriert ihn nicht als Graph-Root; kein nativer Aufruf oder tatsächliche Erreichbarkeit behauptet.3Metadatenfehler offen, nächste nötige Java-Welle gebündelt korrigieren.

Der optionale Action-Projektschutz ist weiterhin nur eine Voraussetzung. Ein ausgeführter, unverifizierter generischer Action-Toolauftrag quarantänisiert den Scope; kein automatisches Freischalten/Neustarten für Folgeabfragen. Ein eigener Save-Workflow braucht belegte aktive Projekt-/Dateipfadzuordnung, konkrete frische Action-Semantik, tatsächlichen Abschluss und unabhängige Datei-/Reopen-/Inhaltsnachweise. Projektname, Modified=false oder Dateihash allein sind kein Save-PASS. Arrangerplatzierung und historische Nachbardauerursache bleiben offen.

69/69 bestehende Action-/Quarantäne-Node-/SDK-/HTTP-Tests gezielt erneut bestanden; nicht als neue Tests zur Gesamtsuite addiert.408Produktquellen unverändert. Kandidat ${candidate.candidateBuildId}, ArchivSHA ${candidate.archiveSha256}; vorheriger vollständiger Lauf3928/3928PASS gilt weiter für diese unveränderten Quellen. Kein zusätzlicher Produktbuild oder Gesamtlauf; separat nur kleiner Metadaten-Prüfadapter kompiliert. Native- und Persistenzabnahme weiterhin false.

Details: ${findingsPath}; reproduzierbare lokale Quellen in ${surveyPath}; drei tatsächliche Klassifizierungsbefunde in ${probePath}. MUSIC_MVP_NATIVE_ACCEPTANCE_PLAN_20261018.json bleibt nicht ausführbar. Vor späteren Tests ausdrücklich geänderte Offlineentscheidung und sichere New1-/Kandidaten-/Scope-Bedingungen erforderlich; zuerst lesendes G0. Keine Routinefreigabe jetzt erfragt. Bestehende4 Second-Brain-Pending-Dateien aktualisiert, Vault unangetastet, secondBrainSynced=false. Nachfolgende frühere Statusblöcke sind Historie.
<!-- ${marker}:end -->`;
async function update(path) {
  const text = await readFile(path, 'utf8');
  assert.ok(!text.includes(`<!-- ${marker}:start -->`), 'Dated update already exists: ' + path);
  await writeFile(path, block + '\n\n' + text);
  return evidence(path);
}
const documents = [];
for (const old of checkpoint.documents) documents.push(await update(old.path));
assert.equal(documents.length, 15);
assert.equal(documents.filter(row => row.path.includes('second-brain-pending')).length, 4);
const handover = await update(checkpoint.currentHandover);
for (const path of ['docs/MUSIC_MVP_DIRECT_NATIVE_READINESS_20261018.md', 'docs/BITWIG_SKILL_NATIVE_FINDINGS_20261018.md', 'docs/MUSIC_MVP_20261025.md']) await update(path);

Object.assign(checkpoint, {
  timestamp:new Date().toISOString(),
  status:'PROJECT_PERSISTENCE_API_SURVEY_COMPLETE_THREE_METADATA_GAPS_OPEN',
  phase:'OFFLINE_ACTIVE_PROJECT_PATH_AND_SAVE_ACCEPTANCE_DESIGN',
  projectPersistenceSurvey:observation,
  fullBuildsThisPhase:0,
  productBuildsThisPhase:0,
  nativeCallsThisPhase:0,
  extensionSwapsThisPhase:0,
  bitwigRestartsThisPhase:0,
  documents,
  handoverSha256:handover.sha256,
  secondBrainPendingDocuments:documents.filter(row => row.path.includes('second-brain-pending')),
  latestOfflineResearch:'docs/PROJECT_PERSISTENCE_API_FINAL_AUDIT_20261018.json',
  nextStep:'Drei bestätigte Java-Skriptmethoden-Metadatenfehler bei nächster notwendiger Java-Welle gebündelt korrigieren; eigener aktiver Projekt-/Dateipfadnachweis und konkrete Save-Semantik fehlen weiter. Keine nativen Aktionen unter KEEP_OPEN_OFFLINE_ONLY; New1 unangetastet.',
});
await writeFile(checkpointPath, JSON.stringify(checkpoint, null, 2) + '\n');
const supportPaths = [
  surveyPath, probePath, findingsPath, testLogPath,
  'scripts/survey-project-persistence-api-20261018.py',
  'scripts/document-project-persistence-survey-20261018.mjs',
  'checks/project-persistence-api-20261018/ScriptOnlyMetadataProbe.java',
  'checks/project-persistence-api-20261018/classes/de/jextcy/bitwigmcp/ScriptOnlyMetadataProbe.class',
  'docs/PROJECT_PERSISTENCE_SCRIPT_ONLY_PROBE_COMPILE_20261018.log',
  'docs/PROJECT_PERSISTENCE_SCRIPT_ONLY_PROBE_20261018.log',
];
const record = {
  timestamp:new Date().toISOString(),
  status:'PROJECT_PERSISTENCE_API_SURVEY_AND_DOCUMENTATION_UPDATED',
  candidateBuildId:candidate.candidateBuildId,
  candidateArchiveSha256:candidate.archiveSha256,
  observation,
  documents,
  handover,
  supportFiles:await Promise.all(supportPaths.map(evidence)),
  fullGoalComplete:false,
  secondBrainSynced:false,
  nativeCalls:0,
};
await writeFile('docs/PROJECT_PERSISTENCE_API_DOCUMENTATION_UPDATED_20261018.json', JSON.stringify(record, null, 2) + '\n', {flag:'wx'});
console.log(JSON.stringify({status:record.status, documents:documents.length, nativeCalls:0, sourceFilesUnchanged:408, metadataMismatches:3, productBuilds:0}));
