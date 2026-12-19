import assert from'node:assert/strict';import{readFile,writeFile}from'node:fs/promises';import{createHash}from'node:crypto';import{resolve}from'node:path';
const hash=async p=>createHash('sha256').update(await readFile(p)).digest('hex');
const json=async p=>JSON.parse(await readFile(p,'utf8'));
const plan=await json('docs/FOCUS_SAFE_NATIVE_E2E_PLAN_20261020.json'),manifest=await json('drafts/opencode-observation-diagnostics-20261020/MANIFEST.json');
const bound=[];async function check(path,expected){const actual=await hash(path);assert.equal(actual,expected,path);bound.push({path:resolve(path),sha256:actual});}
for(const s of plan.sources)await check(s.path,s.sha256);
await check('C:/Users/JeXTCy-Razer/Documents/Bitwig Studio/Extensions/Bitwig-API-MCP.bwextension',plan.candidateArchiveSha256);
await check(plan.personalPreservation.file,plan.personalPreservation.sha256);
await check('docs/STATUS_WIRE_CLUSTER_CURRENT_CHECKPOINT_20261016.json',plan.priorHeldScope.checkpointSha256);
await check('docs/CC53B7_REOPEN_READONLY_BRIDGE_20261019.ndjson',plan.priorHeldScope.journalSha256);
await check('docs/OPENCODE_PRODUCTION2_SAFETY_HOLD_20261020.json',plan.priorProductionHold.proofSha256);
await check('docs/OPENCODE_PRODUCTION2_BRIDGE_20261020.ndjson',plan.priorProductionHold.journalSha256);
await check(plan.nodeOverlay.originalServer,plan.nodeOverlay.originalServerSha256);
for(const f of manifest.files){await check('release-candidates/note-preflight-evidence-20261010/extension/src/main/java/de/jextcy/bitwigmcp/'+f.name,f.originalSha256);await check(f.path,f.stagedSha256);}
const held=await json('docs/FOCUS_SAFE_INSERT_HOLD_FINAL_HASH_20261020.json');await check('docs/FOCUS_SAFE_NATIVE_BRIDGE_20261020.ndjson',held.finalJournalSha256);
const message='\nFortsetzung13:48UTC: Reine Java-Zählerdiagnostik als separat hashgebundener Entwurf in drafts/opencode-observation-diagnostics-20261020 vorbereitet, nicht installiert. Graph zeigt ausschließlich Queueumfang/Highwater/verlorene Änderungsmeldungen; Extension ergänzt diese Zähler im Heartbeat. Grenze2048, Gap-Resetablauf und Fachguards unverändert. Zwei veränderte Java-Dateien gegen vorhandene cc53b7-Klassen separat kompiliert. Eigener Diagnosetest bestätigt reine Leser, exakte Zähler und echte Trackbank-Abweisung bei Gap. Bestehender TrackBankWindowTest besteht mit2100Checks/151Receipts/24ActionReceipts; NativeEventsTest ebenfalls bestanden. Zusammen mit unverändertem Graph-Grenzreproducer vier getrennte Java-Mains dieser Fortsetzung; alles offline, kein neuer nativer Lauf/Extensionarchiv/Installationsnachweis. Exakte native Burstgröße weiterhin ungemessen. Nächster Schritt: diagnostischen Entwurf und Ereignis-Recovery samt Scopewirkung offline weiter prüfen; current held Scope bleibt gesperrt.\n';
const vault='C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub';
const docs=['docs/OPENCODE_INTEGRATION_HANDOVER_20261020.md',resolve(vault,'06_Musik/Bitwig API MCP - OpenCode Fortsetzung 2026-10-20.md'),resolve(vault,'99_System/Agent_Memory/2026-10-20 Bitwig API MCP OpenCode Beleggrenzen.md'),resolve(vault,'99_System/Changelog/2026-10-20 Bitwig API MCP OpenCode.md')];
const readback=[];
for(const p of docs){const next=await readFile(p,'utf8')+message;await writeFile(p,next);assert.equal(await readFile(p,'utf8'),next);readback.push({path:resolve(p),sha256:await hash(p)});}
const report={timestamp:new Date().toISOString(),status:'NATIVE_INSERT_SCOPE_HELD_OFFLINE_DIAGNOSTICS_PREPARED_DOCUMENTED',
 goalComplete:false,nativeRequestsAllowed:false,noAutomaticRetry:true,noCleanup:true,installedExtensionUnchanged:true,
 personalPreservationUnchanged:true,historicalHoldsUnchanged:true,currentHeldJournalUnchangedAfterStop:true,
 diagnosticOnlyNotInstalled:true,nodeTestsPassed:67,javaMainProgramsPassed:4,boundFiles:bound,documentationReadBack:readback};
await writeFile('docs/OPENCODE_INSERT_HOLD_FINAL_STATE_20261020.json',JSON.stringify(report,null,2)+'\n',{flag:'wx'});
assert.equal((await json('docs/OPENCODE_INSERT_HOLD_FINAL_STATE_20261020.json')).boundFiles.length,bound.length);
console.log(JSON.stringify({status:report.status,boundFilesVerified:bound.length,documentationReadBack:readback.length,goalComplete:false}));
