import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const sha=b=>createHash('sha256').update(b).digest('hex');
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const pre=await json('docs/G5_BUNDLED_PREBUILD_CHECKPOINT_20261015.json');
for(const f of pre.sourceFiles)assert.equal(sha(await readFile(f.path)),f.sha256);
const attemptPath='release-candidates/note-preflight-evidence-20261010/docs/midi-file-attempt-stateless-selection-dry.json';
const attempt=await json(attemptPath);assert.equal(attempt.result.executionUnknown,true);assert.equal(attempt.result.nativeBitwigVerified,false);
assert.equal(attempt.commands.some(c=>c.op==='writeNotes'),false);
const current=await json('docs/G5_CONTRACT_CORRECTED_RUNNING_CHECKPOINT_20261015.json');
const brief=`## Aktueller G5-Zwischenstand: zweiter Volltest mit beobachtetem Fehler

Session **85376 läuft weiterhin**, noch kein Terminalstatus. Im Log logs/g5-bundled-full-build-contract-corrected-20261015.log ist der Fall **SDK MIDI file stateless selection dry** fehlgeschlagen. Sein Offline-Beleg enthält zwölf Bridge-Aufträge, aber nur elf Responses; der letzte Auftrag ist ein notes-Read. Kein writeNotes-Auftrag wurde eingereicht. Produkt meldet deshalb executionUnknown=true. Dies ist eine isolierte Java-/SDK-Fixture, kein neuer nativer Bitwig-UNKNOWN. Die genaue Ursache bleibt bis zum vollständigen Fehlerbericht ungeklärt; keine Flaky-Test-Behauptung.

**Kein Installieren und kein Bitwig-Schließen/Neustart.** Lauf vollständig auslaufen lassen, tatsächlichen Terminalstatus und alle Fehler sichern, dann Diagnose bündeln. Produktquellen weiterhin alle390Dateien unverändert bei5dc0999e. Installiert bleibt fad5, eigeneMain-Datei489c unverändert. Der vorbereitete Installer und die native Regression sind NICHT ausgeführt. Für spätere Kontrollen zusätzlich vorbereitet: scripts/native-g5-preclose-readonly-20261015.mjs und scripts/native-g5-exact-reopened-20261015.mjs (Syntaxcheck bestanden, nicht ausgeführt).

In dieser Fortsetzung bislang drei Computer-Use-Toolaufrufe mit fünf sky-API-Aufrufen: Fensterliste, Fensterbindung/State, Aktivierung/State. Erste Stateaufnahme zeigte ein verdeckendes Codex-Fenster; darin keinerlei Eingabe. Nach Aktivierung eigenes Bitwig-Main-TEST mit zwei eigenen TEST-Tabs sichtbar. Keine GUI-Schreibaktion, kein Extensiontausch, kein neuer Buildstart. Vault weiter unbeschrieben; secondBrainSynced=false, fullGoalComplete=false.

**Resume:** write_stdin Session85376 bis Terminal verfolgen; keinen neuen Vollbuild starten, keine Produktquellen ändern. Bei erwartbar fehlerhaftem Abschluss vollständigen zweiten Stand immutable sichern und den MIDI-Fixture-Fehler gezielt untersuchen. Die früher vorbereitete Erfolgssequenz ist bis erfolgreicher vollständiger Validierung gesperrt.
`;
const wanted=new Set(['README.md','HANDOVER.md','PROGRESS.md','TEST_BATCH_RESULTS.md','BUG_CLUSTER_BACKLOG.md','docs/G5_BUNDLED_FIX_HANDOVER_20261015.md']);
const updated=[];
for(const f of current.documents){if(!wanted.has(f.path.replaceAll('\\','/'))&&!f.path.includes('second-brain-pending'))continue;
 const old=await readFile(f.path,'utf8');assert.equal(sha(Buffer.from(old)),f.sha256,f.path);
 await writeFile(f.path,'<!-- g5-second-build-observed-failure-20261015:start -->\n'+brief+'<!-- g5-second-build-observed-failure-20261015:end -->\n\n'+old);
 updated.push({path:f.path,sha256:sha(await readFile(f.path))});
}
const report={timestamp:new Date().toISOString(),status:'SECOND_G5_FULL_BUILD_LIVE_ONE_OFFLINE_FAILURE_OBSERVED_NO_INSTALL',sessionId:85376,terminalVerified:false,candidateBuildId:pre.candidateSourceHash,sourceFiles:pre.sourceFiles.length,attemptPath,attemptSha256:sha(await readFile(attemptPath)),attempt,documents:updated,guiToolCalls:3,skyApiCalls:5,guiWrites:0,installationAttempted:false,nativeRegressionStarted:false,fullGoalComplete:false,secondBrainSynced:false};
await writeFile('docs/G5_SECOND_BUILD_OBSERVED_FAILURE_CHECKPOINT_20261015.json',JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:report.status,documents:updated.length,sourceFiles:report.sourceFiles,fixtureCommands:attempt.commands.length,fixtureResponses:attempt.evidence.length,noNoteSetterCommand:true,terminalVerified:false}));
