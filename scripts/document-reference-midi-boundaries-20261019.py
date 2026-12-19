"""Record reference target boundaries without running MIDI, DAW or provider tools."""
import hashlib
import json
import subprocess
from datetime import datetime, timezone
from pathlib import Path

root=Path(__file__).resolve().parents[1]
ref=root/'research/beat-twin'
prefix='docs/REFERENCE_MIDI_TARGET_BOUNDARIES_20261019'
now=datetime.now(timezone.utc).isoformat()
def load(name):return json.loads((root/name).read_text(encoding='utf-8-sig'))
def sha(name):return hashlib.sha256((root/name).read_bytes()).hexdigest()
def write(name,value):(root/name).write_text(value,encoding='utf-8',newline='\n')
def save(name,value):write(name,json.dumps(value,ensure_ascii=False,indent=2)+'\n')
assert not (root/(prefix+'.json')).exists(),'Existing review must be inspected, not overwritten.'
catalog=load('docs/REFERENCE_REPOSITORY_REVIEW_CATALOG_20261012.json')
assert subprocess.check_output(['git','-C',str(ref),'rev-parse','HEAD'],text=True).strip()==catalog['commit']
assert not subprocess.check_output(['git','-C',str(ref),'status','--porcelain','--untracked-files=no'],text=True).strip()
prior=set(catalog['reviewedFilePaths'])
for name in ['REFERENCE_DOCUMENTATION_RUNTIME_REVIEW_20261018','REFERENCE_CONSTRUCTION_MIDI_DEPLOYMENT_REVIEW_20261018','REFERENCE_PERSISTENCE_ACCEPTANCE_REVIEW_20261018','REFERENCE_HOST_PROVENANCE_REVIEW_20261019']:
 prior.update(v['path'] for v in load('docs/'+name+'.json')['reviewedFiles'])
assert len(prior)==130
files={v['path']:v for v in catalog['files']}
assert len(files)==369 and all(sha('research/beat-twin/'+name)==v['sha256'] for name,v in files.items())
reviewed=['docs/NANODAW_MIDI_IMPORT.md','docs/NANODAW_MIDI_EXPORT.md','docs/NANODAW_BUILT_IN_INSTRUMENTS.md',
 '.agents/reports/feature-20261009-midi-import.md','.agents/reports/feature-20261009-midi-import-v11.md',
 '.agents/reports/feature-20261009-midi-export.md','.agents/reports/feature-20260718-issue-36-instrument-slice.md',
 '.agents/reports/bt-live-105-step-editor.md','.agents/reports/bt-live-106-midi-recording.md',
 'docs/NANODAW_AUDIO_ASSET_REFERENCES.md','packages/adapters/bitwig/README.md',
 '.agents/reports/feature-20260715-bt-212-bitwig-adapter.md','docs/DUAL_TARGET_RUNTIME.md']
assert len(set(reviewed)-prior)==13
candidate=load('docs/SCOPE_TERMINAL_FINAL_OFFLINE_VERIFIED_20261019.json')
dev='release-candidates/note-preflight-evidence-20261010/'
own=['src/midi-file-notes.mjs','src/note-window-export.mjs','src/server.mjs']
tree={v['path']:v for v in candidate['sourceTree']}
source=[]
for rel in own:
 path=root/dev/rel;entry=tree[str(path)]
 assert hashlib.sha256(path.read_bytes()).hexdigest()==entry['sha256']
 source.append({'path':dev+rel,'sha256':entry['sha256'],'sourceReviewScope':'Complete MIDI implementation files; registered tool descriptions for server module, not full server rereview.'})
rows=[
 {'dimension':'Runtime and purpose','reference':'Browser-owned Song import/export and four Tone.js roles; separate bounded Bitwig launcher adapter.','own':'Explicit local SMF inspection, relative native note-grid import and note-window export; direct production group separately planned.','parityConclusion':'DIFFERENT_TARGETS_NO_NATIVE_PRODUCTION_CREDIT'},
 {'dimension':'MIDI inspection versus import','reference':'Browser import accepts notes-only Type0/1 PPQ; changing tempo/controllers/pressure/SysEx rejected by documented contract.','own':'Inspector can decode bounded Format0/1/2 and valid SMPTE/PPQ containers; actual note import accepts only0/1 PPQ and reports omitted non-note events.','parityConclusion':'INSPECTION_SUPPORT_IS_NOT_IMPORT_SUPPORT'},
 {'dimension':'File/event/note budgets','reference':'Documented1MiB/64source tracks/20000events/4096notes; output up to15melodic and1drum track.','own':'MIDI_LIMITS1MiB/64tracks/16384events/4096starts/16KiBpayload; actual import1..128selected notes on one explicit source track/channel.','parityConclusion':'DIFFERENT_BOUNDS_NOT_SUPERSET'},
 {'dimension':'Import musical time','reference':'Arbitrary PPQ beat ratios retained in browser model; existing song tempo preserved, missing song takes source/default tempo.','own':'Explicit relative target grid/sourceStartTick/stepSize; representability tolerance checked, out-of-grid onset rejected; source tempo not imported.','parityConclusion':'NO_ABSOLUTE_BITWIG_ARRANGER_MAPPING'},
 {'dimension':'Export container/time','reference':'SMF1,480PPQ, song tempo and conductor/instrument tracks, absolute arrangement endpoints rounded to nearest tick.','own':'SMF0,960PPQ,one channel/current relative window, exact representability tolerance required; no song tempo meta event emitted by encoder.','parityConclusion':'NO_FULL_SONG_EXPORT_PARITY'},
 {'dimension':'Velocity/overlap','reference':'Zero-velocity notes omitted; same-pitch sounding overlap or zero-rounded duration rejected.','own':'Normalized velocity rounded7bit, rounded-zero rejected; same-pitch overlap rejected; observed releaseVelocity rendered when valid.','parityConclusion':'BASIC_NOTE_RENDER_NOT_FULL_PERFORMANCE'},
 {'dimension':'Instruments/drums','reference':'Tone drums/bass/chords/lead; browser IDs rejected by Bitwig adapter until mapped; no GM drum conversion/program mapping.','own':'Factory-device file search and source helpers offline verified; actual insertion/classification/audio still native-unverified.','parityConclusion':'BROWSER_ROLE_IS_NOT_INSTALLED_BITWIG_DEVICE'},
 {'dimension':'Recording/atomicity','reference':'BT-LIVE105/106 browser Song commands and capture buffer; one browser revision/undo checkpoint.','own':'Native grouped tools preserve individual receipts, stop on unknown, no atomicity/rollback promise.','parityConclusion':'BROWSER_ATOMIC_BATCH_NOT_DAW_TRANSACTION'},
 {'dimension':'Audio assets','reference':'Schema3 reference metadata/hash/opaque locator only; matching audio bytes, decode, clip attachment/playback deferred.','own':'Own audio/file inspection capabilities separate from native loaded asset/readback proof.','parityConclusion':'ASSET_METADATA_NOT_AUDIO_OR_PROJECT_PERSISTENCE'},
 {'dimension':'Adapter documentation drift','reference':'Old adapter README/July report require Bridge secret; current DUAL_TARGET_RUNTIME and controller use local-only empty handshake.','own':'No credentials/settings read or changed; no foreign adapter started.','parityConclusion':'HISTORICAL_SETUP_NOT_CURRENT_AUTHORIZATION'},
]
proof={'timestamp':now,'status':'MIDI_BROWSER_VERSUS_NATIVE_TARGET_BOUNDARIES_SOURCE_VERIFIED','referenceCommit':catalog['commit'],'freshUpstreamFetch':False,'referenceTrackedFilesHashVerified':369,'referenceCheckoutClean':True,
 'reviewedFiles':[dict(**files[name],reviewStatusThisBatch='COMPLETE_CONTENT_REVIEW_FOR_THIS_FILE') for name in reviewed],
 'newlyReviewedFiles':13,'cumulativeDistinctFullContentReviews':143,'fullRepositoryReviewComplete':False,
 'ownCandidateBuildId':candidate['candidateBuildId'],'ownSourceEvidence':source,
 'referenceCodeCrossChecks':[{'path':'packages/adapters/bitwig/src/index.ts','line':634,'finding':'Explicit instrumentId rejected as unmapped.'},{'path':'packages/core/src/midi.ts','line':4,'finding':'480PPQ with endpoint rounding; source excerpts only, no new full implementation review counted.'}],
 'comparison':rows,'nativeEvidenceTransferred':False,'nativeCalls':0,'nativeUiActions':0,'projectActions':0,'testsExecutedThisBatch':0,'builds':0,'productSourceChanged':False,'dependenciesInstalled':0,'personalWorkReadyConfirmed':False,'secondBrainSynced':False,'fullGoalComplete':False}
save(prefix+'.json',proof)
table='\n'.join('| '+v['dimension']+' | '+v['reference']+' | '+v['own']+' |' for v in rows)
write(prefix+'.md',f"""# MIDI- und Instrumentengrenzen im Referenzvergleich

19.10.2026; gepinnter Commit{catalog['commit']}, kein frischer Upstreamabruf.13 weitere Dokumente vollständig gelesen, kumulativ143/369 unterschiedliche Vollreviews;226 Dateien noch außerhalb der Vollreview-Liste.369 Dateihashes bestätigt, Referenzcheckout unverändert. Drei eigene Quelldateien gegen Kandidatcc53b7 gehasht; MIDI-Implementierungen vollständig gelesen, Server nur registrierte einschlägige Toolbeschreibungen geprüft.

| Dimension | Beat Twin | Eigener Server |
|---|---|---|
{table}

## Konsequenz für die Abnahme

MIDI-Dateiprüfung, Browser-Song, exportiertes Arrangement und echte Bitwig-Projektwirkung bleiben getrennte Ziele. Kein Containerformat oder PPQ-Wert ergibt einen allgemeinen Funktionsvorsprung. Unser Inspektor darf Format2/SMPTE beschreiben, aber der eigentliche Notenimport lehnt diese Zeitbasen ab. Ein erfolgreicher relativer Fensterrender beweist weder ursprüngliche absolute Notenkoordinaten noch Arranger-Platzierung, Instrument-/Soundzustand oder Projektpersistenz.

Die Referenzberichte unterscheiden Export-Download-Anforderung von tatsächlich gespeicherter Datei; private Browser-/QA-Nachweise sind hier nicht erneut ausgeführt. Import-Undo/CAS und atomare Browserzustände sind keine nativen Undo-/Rollback-Garantien. Vollständige Formataufzählungen bleiben auf die jeweiligen Verträge begrenzt.

Der eigene Produktionsplan erhält diese Vergleichsquelle als ergänzenden Beleg. Direkte Track-/Clip-/Noten-/Markererstellung und überprüfbares Speichern in Bitwig bleiben das primäre Produktionsziel. Keine MIDI-/DAWproject-Erzeugung oder -Importaktion in dieser Runde.0Tests/Builds/Installationen/nativeAktionen; die3952PASS sind unveränderte frühere Vollprüfungen. Historische UNKNOWNs und Schutz persönlicher Projekte bleiben bestehen. Native Bereitschaftsbestätigung fehlt; Vault-Synchronisation ausstehend.
""")
pointer={'proof':prefix+'.json','sha256':sha(prefix+'.json'),'newlyReviewed':13,'cumulativeDistinct':143,'nativeEvidenceTransferred':False,'supplementaryOnly':True}
plan_name='docs/MUSIC_MVP_NATIVE_ACCEPTANCE_PLAN_20261018.json';plan=load(plan_name)
assert not plan['executable'] and not plan['nativeActionsAllowed'] and not plan['personalWorkReadyConfirmed']
plan['referenceMidiTargetBoundaryReview']=pointer
plan['midiHandoffEvidencePolicy']={'primaryProductionPath':'DIRECT_NATIVE_MCP_PRODUCTION','fileContainersOrBrowserNotesDoNotProveNativeProduction':True,'inspectorTimebaseCoverageIsNotImporterCoverage':True,'relativeWindowNotAbsoluteArranger':True,'browserInstrumentIdsNotBitwigDeviceMapping':True,'browserAtomicUndoNotNativeRollback':True}
save(plan_name,plan)
for name in ['docs/REFERENCE_CURRENT_191_COMPARISON_20261018.json','docs/REFERENCE_TOOL_COMPARISON.json']:
 comp=load(name);comp['midiTargetBoundaryReview']=pointer;comp['referenceRepositoryReview']['currentContentReviewLedger'].update(latestReview=prefix+'.json',newlyReviewedFilesThisBatch=13,cumulativeDistinctFullContentReviews=143);save(name,comp)
checkpoint='docs/STATUS_WIRE_CLUSTER_CURRENT_CHECKPOINT_20261016.json';c=load(checkpoint)
assert c['candidateBuildId']==candidate['candidateBuildId'] and not c['personalWorkReadyConfirmed']
block="""<!-- reference-midi-target-boundaries:start -->
### MIDI- und Browsernachweise sauber abgegrenzt (19.10.2026)

13 weitere Vollreviews, kumulativ143/369;369 Referenzhashes geprüft, Checkout unverändert. Browser-SMF1-Arrangementexport480PPQ und eigener relativer SMF0-Notenfensterexport960PPQ sind unterschiedliche Verträge, kein pauschaler Paritäts-/Überlegenheitsnachweis. Eigener Format2/SMPTE-Inspektor ist kein Importeur für diese Zeitbasen. Browserrollen drums/bass/chords/lead im Referenz-Bitwigadapter explizit nicht gemappt; Browser-MIDI-Aufnahme/CAS/Undo und Asset-Metadaten belegen keine native Aufnahme/Transaktion/Projektpersistenz. Alte Adapter-Secret-Anleitung historisch, nicht aktuelle Setupgrundlage.

Produktionsplan um diese Quellen- und Abnahmegrenzen ergänzt; direkte Bitwig-Produktion bleibt Priorität.0Produktänderungen/Tests/Builds/Installationen/nativeAktionen oder MIDI-Dateierzeugung. Kandidatcc53b7/3952OfflinePASS unverändert, nicht installiert; native191NOT/0FULL. TEST-Bereitschaft ausstehend, persönliche Projekte geschützt. Details docs/REFERENCE_MIDI_TARGET_BOUNDARIES_20261019.md/.json. Second-Brain-Pending aktualisiert, Vault nicht synchronisiert; ältere Reviewzahlen darunter historisch. Gesamtziel offen.
<!-- reference-midi-target-boundaries:end -->

"""
markdown=[v['path'] for v in c['documents']]+['docs/G2_G4_G5_GROUP_HANDOVER_20261018.md','docs/REFERENCE_CURRENT_191_COMPARISON_20261018.md','docs/BITWIG_SKILL_NATIVE_FINDINGS_20261018.md']
for name in dict.fromkeys(markdown):write(name,block+(root/name).read_text(encoding='utf-8-sig'))
c.update(timestamp=now,referenceMidiTargetBoundaryReview=pointer)
c['referenceComparison']['jsonSha256']=sha('docs/REFERENCE_CURRENT_191_COMPARISON_20261018.json')
c['previousDocumentationAudit']=c['latestDocumentationAudit'];c['latestDocumentationAudit']=prefix+'_HANDOVER_AUDIT.json'
c['goalContinuationAudit']={'previousTurn':'progress','currentTurn':'progress','evidence':'Thirteen complete reference content reviews,369 hashes checked; own MIDI export/import/timebase limitations compared to browser target and direct-production plan evidence boundaries updated.'}
for v in c['documents']:v['sha256']=sha(v['path'])
c['handoverSha256']=sha(c['handover']);save(checkpoint,c)
paths=list(dict.fromkeys(markdown+[prefix+'.md',prefix+'.json',plan_name,checkpoint,'docs/REFERENCE_CURRENT_191_COMPARISON_20261018.json','docs/REFERENCE_TOOL_COMPARISON.json',str(Path(__file__).relative_to(root)).replace('\\','/')]))
save(prefix+'_HANDOVER_AUDIT.json',{'timestamp':now,'status':'MIDI_TARGET_BOUNDARY_REVIEW_AND_HANDOVER_READBACK_PASS','files':[{'path':p,'sha256':sha(p)} for p in paths],'nativeActions':0,'testsExecuted':0,'personalWorkReadyConfirmed':False,'secondBrainSynced':False,'fullGoalComplete':False})
assert all(sha(v['path'])==v['sha256'] for v in load(prefix+'_HANDOVER_AUDIT.json')['files'])
assert sha('docs/REFERENCE_CURRENT_191_COMPARISON_20261018.json')==sha('docs/REFERENCE_TOOL_COMPARISON.json')
print(json.dumps({'status':'MIDI_TARGET_BOUNDARY_REVIEW_AND_HANDOVER_PASS','additionalFullReviews':13,'distinctFullReviews':143,'referenceFileHashesVerified':369,'ownSourceHashesVerified':3,'handoverHashesVerified':len(paths),'nativeCalls':0,'testsExecuted':0}))
