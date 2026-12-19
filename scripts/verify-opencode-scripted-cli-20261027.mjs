// Dateibasierte Endprüfung und Aktualisierung bestehender Statusverweise.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const root=resolve(import.meta.dirname,'..'), own=resolve(root,'drafts/opencode-scripted-cli-20261027');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const json=async file=>JSON.parse((await readFile(file,'utf8')).replace(/^\uFEFF/,''));
const baselinePath=resolve(root,'drafts/opencode-run-evidence-20261027/OFFLINE_VERIFIED.json');
assert.equal(sha(await readFile(baselinePath)),'655d768dad7ded1ad7e63869fba19741e545380ecb5172b1179a85b1dc1d061e');
const baseline=await json(baselinePath);
for(const file of [...baseline.runtimeFiles,...baseline.cliCompanionFiles]) assert.equal(sha(await readFile(file.path)),file.sha256,'EXISTING_SOURCE_CHANGED');
const historical=await json(resolve(root,'drafts/opencode-runtime-review-20261027/OFFLINE_RUNTIME_REVIEW.json'));
for(const file of historical.evidence)assert.equal(sha(await readFile(file.path)),file.sha256,'HISTORICAL_EVIDENCE_CHANGED');
const runPath=resolve(own,'runs/2026-10-26T23-53-07.513Z-ecbc6ff5/RESULT.json'),run=await json(runPath);
assert.equal(run.status,'ACTUAL_CLI_SCRIPTED_PROTOCOL_PASS');assert.equal(run.providerRequests,5);assert.equal(run.actualInferenceRequests,0);assert.equal(run.nativeRequests,0);assert.equal(run.liveEligible,false);
for(const file of run.sources)assert.equal(sha(await readFile(resolve(root,file.path))),file.sha256);
const mockEvents=(await readFile(resolve(own,'runs/2026-10-26T23-53-07.513Z-ecbc6ff5/MOCK_EVENTS.jsonl'),'utf8')).trim().split('\n').map(JSON.parse);
assert.equal(mockEvents.filter(event=>event.type==='mock_backend_call').length,1);assert.equal(mockEvents.at(-1).type,'mock_stdin_ended');
const processProbe=await json(resolve(own,'MOCK_PROCESS_READBACK.json'));assert.equal(processProbe.matchingFixtureProcesses,0);
const block='<!-- scripted-cli-20261027:start -->\n**27.10.2026:** Tatsächliche OpenCode-CLI1.18.32 mit eigenem lokalen Protokolltestanbieter und SDK-Mock erfolgreich geprüft: fünf skriptgesteuerte Requests, vier Routertools in korrekter Folge, genau ein Mock-Read; Exit0 und vollständige Ereignisintegrität. **ACTUAL_CLI_SCRIPTED_PROTOCOL_PASS, keine Modellinferenz und keine Bitwig-Abnahme.** Die vorherigen184/184Regressionen sowie182Runtime-/15CLI-Dateibindungen bleiben unverändert; Backendhash593927ad… und17historischeBelegdateien nachgelesen. Keine Installation, globale Profiländerung, Bitwig-/Bridge-/UI-Aktion oder Bereinigung. Letzte Fensterbeobachtung23:36UTC: New1; „mach weiter“ bestätigt keine Sicherung oder konkrete TEST-Identität. G0 und normaler Modellworkflow bleiben offen. [Aktuelle Übergabe und Belege](C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/drafts/opencode-scripted-cli-20261027/HANDOVER.md).\n<!-- scripted-cli-20261027:end -->';
const docs=['HANDOVER.md','PROGRESS.md','TEST_RESULTS.md','ROADMAP.md','docs/OPENCODE_REVIEWED_CONNECTION_20261021.md','drafts/opencode-dynamic-tool-router-20261021/HANDOVER.md'].map(path=>resolve(root,path));
const brain='C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub/06_Musik/Bitwig API MCP - OpenCode Fortsetzung 2026-10-20.md';
const outputs=[];
for(const path of [...docs,brain]){
  const before=await readFile(path,'utf8');const expression=/<!-- run-evidence-20261027:start -->[\s\S]*?<!-- run-evidence-20261027:end -->/g;
  assert.equal([...before.matchAll(expression)].length,1,'CURRENT_STATUS_MARKER_NOT_UNIQUE');
  let after=before.replace(expression,block);
  if(path===brain)after=after.replace('## Aktueller Stand 27.10.2026 – Modellereignisse vollständig bewerten','## Aktueller Stand 27.10.2026 – echte CLI-Protokollkette ohne Inferenz geprüft');
  await writeFile(path,after);assert.equal(await readFile(path,'utf8'),after);outputs.push({path,sha256:sha(Buffer.from(after)),writtenAndReadBack:true});
}
const handover=resolve(own,'HANDOVER.md');outputs.push({path:handover,sha256:sha(await readFile(handover)),writtenAndReadBack:true});
const proof={timestamp:new Date().toISOString(),status:'SCRIPTED_CLI_PROTOCOL_AND_UNCHANGED_RUNTIME_READ_BACK',run:{path:runPath,sha256:sha(await readFile(runPath)),status:run.status},actualInferenceRequests:0,nativeRequests:0,uiInputs:0,globalConfigurationChanged:false,runtimeFilesVerified:baseline.runtimeFiles.length,cliCompanionFilesVerified:baseline.cliCompanionFiles.length,historicalEvidenceFilesVerified:historical.evidence.length,previousRegression:{tests:184,passed:184,rerun:false,sourceUnchanged:true},newScripts:await Promise.all(['scripts/probe-opencode-scripted-cli-20261027.mjs','checks/opencode-scripted-stdio-fixture.mjs','scripts/verify-opencode-scripted-cli-20261027.mjs'].map(async path=>({path,sha256:sha(await readFile(resolve(root,path)))}))),mockFixtureEnded:true,ownFixtureProcessesRemaining:0,documents:outputs,secondBrainWrittenAndReadBack:true,userContinuedButPersonalSaveAndTestIdentityUnconfirmed:true,liveEligible:false};
await writeFile(resolve(own,'FINAL_READBACK.json'),JSON.stringify(proof,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:proof.status,runtimeFilesVerified:proof.runtimeFilesVerified,cliCompanionFilesVerified:proof.cliCompanionFilesVerified,historicalEvidenceFilesVerified:proof.historicalEvidenceFilesVerified,docsReadBack:outputs.length,secondBrainWrittenAndReadBack:true,runSha256:proof.run.sha256}));
