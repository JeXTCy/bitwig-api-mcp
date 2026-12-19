"""Preserve source-only MIDI/audio review and prepare unexecuted evidence fields."""
from pathlib import Path
from datetime import datetime,timezone
import hashlib
import json
import subprocess

root=Path(__file__).resolve().parents[1]
ref=root/'research/beat-twin';prefix='docs/REFERENCE_MIDI_AUDIO_LIFECYCLE_REVIEW_20261019'
now=datetime.now(timezone.utc).isoformat()
def load(name):return json.loads((root/name).read_text(encoding='utf-8-sig'))
def sha(name):return hashlib.sha256((root/name).read_bytes()).hexdigest()
def write(name,text):(root/name).write_text(text,encoding='utf-8',newline='\n')
def save(name,value):write(name,json.dumps(value,ensure_ascii=False,indent=2)+'\n')
assert not (root/(prefix+'.json')).exists(),'Review exists; inspect before changing.'
catalog=load('docs/REFERENCE_REPOSITORY_REVIEW_CATALOG_20261012.json')
assert subprocess.check_output(['git','-C',str(ref),'rev-parse','HEAD'],text=True).strip()==catalog['commit']
assert not subprocess.check_output(['git','-C',str(ref),'status','--porcelain','--untracked-files=no'],text=True).strip()
prior=set(catalog['reviewedFilePaths'])
for n in ['REFERENCE_DOCUMENTATION_RUNTIME_REVIEW_20261018','REFERENCE_CONSTRUCTION_MIDI_DEPLOYMENT_REVIEW_20261018','REFERENCE_PERSISTENCE_ACCEPTANCE_REVIEW_20261018','REFERENCE_HOST_PROVENANCE_REVIEW_20261019','REFERENCE_MIDI_TARGET_BOUNDARIES_20261019','REFERENCE_MIX_TRANSPORT_TEST_REVIEW_20261019','REFERENCE_PROTOCOL_DIAGNOSTICS_REVIEW_20261019']:
 prior.update(v['path'] for v in load('docs/'+n+'.json')['reviewedFiles'])
assert len(prior)==162
files={v['path']:v for v in catalog['files']};assert len(files)==369
assert all(sha('research/beat-twin/'+n)==v['sha256'] for n,v in files.items())
reviewed=['tests/bitwig-controller-midi.test.ts','tests/mcp-musical-parity.test.ts','tests/ear-client.test.ts','tests/ear-local-provider.test.ts']
assert len(set(reviewed)-prior)==4
candidate=load('docs/SCOPE_TERMINAL_FINAL_OFFLINE_VERIFIED_20261019.json');tree={v['path']:v for v in candidate['sourceTree']}
own=[]
for rel,scope in [
 ('src/midi-schema.mjs','Complete request schema read, not native send execution.'),
 ('src/midi-lifecycle-schema.mjs','Complete timed-note/panic request schema read, no timed note or panic sent.'),
 ('extension/src/main/java/de/jextcy/bitwigmcp/MidiBindings.java','Relevant routing/channel/delivery metadata excerpts read; no new complete class review credited.'),
 ('extension/src/main/java/de/jextcy/bitwigmcp/MidiNoteLifecycle.java','Lifecycle metadata and scope/release guards reviewed; no new complete class review credited.')]:
 path=root/'release-candidates/note-preflight-evidence-20261010'/rel;assert sha(path)==tree[str(path)]['sha256'];own.append({'path':str(path),'sha256':sha(path),'reviewScope':scope})
findings=[
 {'id':'MIDI_STUBS_NOT_ACOUSTIC_RELEASE','source':'tests/bitwig-controller-midi.test.ts','finding':'Stubbed NoteInput and host.scheduleTask verify lease ownership, stale token rejection, bounded requests, pedal handling and explicit cleanup errors. They do not prove physical routing, engine receipt, exact release time, audible silence or actual MPE/aftertouch effect.'},
 {'id':'INJECTED_AND_PHYSICAL_MIDI_ARE_DIFFERENT','source':'tests/bitwig-controller-midi.test.ts','finding':'Reference documents raw NoteInput injection channel ignored and translation tables not applying; incoming physical MIDI/expressive mapping is separate. MIDI profile includeInAllInputs=false is only a configured/tested call, not a routed own track.'},
 {'id':'FOREIGN_RECOVERY_NOT_OWN_PERMISSION','source':'tests/bitwig-controller-midi.test.ts','finding':'Reference auto-sends release after post-send exception, retries lease release and cleans up on disconnect/exit. These are its implemented lifecycle rules, not authorization to issue native cleanup or change our UNKNOWN boundary.'},
 {'id':'OPAQUE_EAR_PAYLOAD_NOT_MEASURED_AUDIO','source':'tests/ear-client.test.ts','finding':'Injected fetch tests bounded origins/redirect/body/timeout/revocation and preserves external-unverified JSON. Successful JSON and connected flags do not certify captured bytes, source, musical analysis or Bitwig audio.'},
 {'id':'SYNTHETIC_PCM_NOT_NATIVE_CAPTURE','source':'tests/ear-local-provider.test.ts','finding':'Known constant/zero PCM verifies RMS/peak/WAV and fake runner behavior. Some suite cases start local synthetic HTTP/Node children, not real pactl/ffmpeg capture. No suite rerun, listener, child or actual audio access in this review.'},
 {'id':'LINUX_MONITOR_NOT_WINDOWS_ROUTE','source':'tests/ear-local-provider.test.ts','finding':'Provider expects explicitly selected Pulse/PipeWire output-monitor via pactl/ffmpeg. This is not a Windows capture route and system-monitor audio can include other applications; no install, routing or settings change authorized.'},
 {'id':'OWN_METADATA_ALREADY_LIMITED','source':'Own pinned MidiBindings/MidiNoteLifecycle excerpts','finding':'physicalDestinationVerified/musicalDeliveryVerified/musicalReleaseVerified/timerAccuracyVerified remain false, lifecycle ledgerOnly=true, and NoteInput channel-ignore is explicit. No new own product defect inferred.'},
]
proof={'timestamp':now,'status':'MIDI_AUDIO_LIFECYCLE_TEST_SOURCES_REVIEWED_NO_LIVE_EFFECT_CLAIM','referenceCommit':catalog['commit'],'freshUpstreamFetch':False,'referenceTrackedFilesHashVerified':369,'referenceCheckoutClean':True,
 'reviewedFiles':[dict(**files[n],reviewStatusThisBatch='COMPLETE_CONTENT_REVIEW_FOR_THIS_FILE') for n in reviewed],
 'newlyReviewedFiles':4,'cumulativeDistinctFullContentReviews':166,'fullRepositoryReviewComplete':False,'ownCandidateBuildId':candidate['candidateBuildId'],'ownSourceEvidence':own,'findings':findings,
 'referenceTestSuitesExecutedThisBatch':0,'ownProductTestsExecutedThisBatch':0,'networkCalls':0,'subprocessStarts':0,'audioCaptures':0,'midiSends':0,'nativeActions':0,'productSourceChanges':0,'referenceSourceChanges':0,'builds':0,'dependenciesInstalled':0,'globalSettingsChanged':False,'personalWorkReadyConfirmed':False,'fullGoalComplete':False,'secondBrainSynced':False}
save(prefix+'.json',proof)
write(prefix+'.md',"""# Referenz: MIDI-Lebensdauer und Audio-Nachweise

19.10.2026. Vier weitere umfangreiche Testdateien vollständig gelesen; kumulativ166/369 Vollreviews,203 Dateien außerhalb dieser Liste.369Kataloghashes passend, Referenzcheckout unverändert am gepinnten Commit360cca5eebd0d898b79e3bfc3a8ef0503b059f34. Vier eigene MIDI-Quelldateien gegen Kandidatcc53b7 gehasht; vollständige Node-Schemas, relevante Java-Metadaten/Guardabschnitte betrachtet. Kein neuer Produktfehler behauptet.

## MIDI: Was die Tests tatsächlich abdecken

Die Referenz ersetzt NoteInput und Scheduler durch Stubs. Sie prüft Rückrufe vor Ausgabe, begrenzte Leases, Ablehnung doppelter Pitches, Schutz vor alten Rückrufen, Pedalzustände, Schedulerfehler, sichtbare Cleanupfehler und unveränderte Parameterübergabe. Aufgerufene API und interner Notentracker beweisen weder Engine-Empfang noch genaue Notendauer oder akustische Stille. Ein weiter klingender Release oder eine falsche Route lässt sich daraus nicht ausschließen.

Raw-NoteInput-Injektion und physisch eingehendes MIDI sind getrennt: Laut Referenz wird der injizierte Kanal ignoriert und Key-/Velocity-Translation greift dort nicht. MPE/Aftertouch-Enumübergabe ist kein akustischer Effekt. Ein separat definiertes MIDI-Profil und includeInAllInputs=false beweisen noch keine richtige eigene Trackroute.

Die Referenz führt bei Post-Send-Fehlern automatische NoteOff-Versuche, Lease-Retries und Disconnect-/Exit-Cleanup aus. Diese fremden Regeln werden nicht als eigene Freigabe oder Ersatz unserer UNKNOWN-Stop-Regel übernommen. Insbesondere keine spontane Panik, Entschärfung, Routenänderung oder Wiederholung nach unbekanntem Ergebnis.

## Audio: Was die Tests nicht beweisen

EarClient benutzt injizierte fetch-Antworten und kennzeichnet Payload als external-unverified. Origin-/Byte-/Timeout-/Revocation-Tests beweisen keinen echten Captureinhalt oder musikalische Analyse. EarLocalProvider prüft künstliches konstantes/Null-PCM und WAV-Header; Fake-Runner ersetzen pactl/ffmpeg. Die Suite enthält synthetische lokale HTTP- und Node-Prozessfälle, wurde hier aber nicht ausgeführt.0Listener/Netzwerk-/Subprozess-/Audio-/MIDI-Aktionen in dieser Runde.

Pulse/PipeWire-Monitorauswahl ist ein Linux-Weg, kein Windows-Installations- oder Routingnachweis. Ein Systemmonitor kann andere Anwendungen mit aufnehmen. Ein späterer eigener Capture braucht eine nachweislich passende eigene Quelle; keine persönlichen Inhalte oder fremden Anwendungsaudios miterfassen. Stille kann auch Mute/falsche Route bedeuten; nicht allein als erfolgreiche MIDI-Abnahme verwenden.

## Eigener Stand und konkrete Vorbereitung

Die vorhandenen eigenen MIDI-Antworten unterscheiden schon API-Rückkehr/ledgerOnly von physicalDestinationVerified, musicalDeliveryVerified, musicalReleaseVerified und timerAccuracyVerified. Diese bleiben false. Die Fallbeleg-Vorlage erhält ungebundene MIDI-/Releasefelder und getrennte Stille-/Fremdaudio-/Timerfelder; NOT_TESTED/executable=false bleibt bestehen. MIDI-Port-,Controller- und Audioeinstellungen bleiben ohne gesonderte Freigabe ausgeschlossen. Direkte Clip-/Notenproduktion hat Vorrang vor Hardware-MIDI-Injektion.

Kandidatcc53b7/3952OfflinePASS unverändert, nicht installiert. Keine Tests oder Builds erneut ausgeführt. Native Bereitschaft fehlt; New1 und alle persönlichen Projekte geschützt. Aktuelle Kurzunterlagen gezielt aktualisiert, Historie unverändert. Vault-Synchronisation ausstehend, Gesamtziel offen.
""")
pointer={'proof':prefix+'.json','sha256':sha(prefix+'.json'),'newlyReviewed':4,'cumulativeDistinct':166,'nativeEvidenceTransferred':False,'testSuitesExecutedThisPhase':0}
template='docs/MUSIC_MVP_NATIVE_CASE_EVIDENCE_TEMPLATE_20261019.json';t=load(template)
assert not t['executable'] and t['result']['nativeStatus']=='NOT_TESTED'
t['midi']={'evaluated':False,'injectionUsed':False,'expectedOwnDestination':None,'port':None,'requestedChannel':None,'channelSemanticsVerified':False,'translationApplicationVerified':False,'leaseId':None,'leasePhase':None,'noteOffApiReturned':None,'musicalDeliveryVerified':False,'musicalReleaseVerified':False,'timerAccuracyVerified':False,'ledgerIsNotAcousticEvidence':True}
t['audio'].update(otherApplicationsExcludedVerified=False,digitalSilenceVerified=False,captureDelayAfterNoteOffMs=None,releaseTailEvaluated=False)
t['rules'].extend(['A note tracker, lease callback or returned NoteOff API does not prove musical delivery, exact duration or acoustic silence.','Raw NoteInput injection and physically incoming MIDI have different channel/translation semantics; explicit endpoint proof required.','Do not capture unrelated application audio or change MIDI/controller/audio settings without the required separate scope.'])
save(template,t)
plan_name='docs/MUSIC_MVP_NATIVE_ACCEPTANCE_PLAN_20261018.json';p=load(plan_name)
assert not p['executable'] and not p['nativeActionsAllowed'] and not p['personalWorkReadyConfirmed']
p['referenceMidiAudioLifecycleReview']=pointer;p['nativeCaseEvidenceTemplate']['sha256']=sha(template)
p['midiAudioEvidenceBoundary']={'clipNoteProductionPriority':True,'hardwareMidiNotAutomaticallyIncluded':True,'noGlobalRoutingControllerAudioChangesWithoutSeparateRelease':True,'leaseLedgerNotAcousticProof':True,'returnedNoteOffNotExactDuration':True,'linuxMonitorNotWindowsRoute':True,'unrelatedApplicationCaptureExcluded':True,'foreignCleanupPolicyNotAdopted':True}
save(plan_name,p)
for n in ['docs/REFERENCE_CURRENT_191_COMPARISON_20261018.json','docs/REFERENCE_TOOL_COMPARISON.json']:
 comp=load(n);comp['midiAudioLifecycleReview']=pointer;comp['referenceRepositoryReview']['currentContentReviewLedger'].update(latestReview=prefix+'.json',newlyReviewedFilesThisBatch=4,cumulativeDistinctFullContentReviews=166);save(n,comp)
checkpoint='docs/STATUS_WIRE_CLUSTER_CURRENT_CHECKPOINT_20261016.json';c=load(checkpoint)
assert c['documentationFormat']=='consolidated-current-v1' and not c['personalWorkReadyConfirmed']
modified=[]
for name,before,after in [('HANDOVER.md','162unterschiedliche Vollreviews,207Dateien','166unterschiedliche Vollreviews,203Dateien'),('PROGRESS.md','Vergleich162/369','Vergleich166/369'),('CAPABILITY_MATRIX.md','BeatTwin162/369','BeatTwin166/369'),('docs/second-brain-pending/g5-observer-budget-20261015/PROGRESS.md','162/369','166/369')]:
 s=(root/name).read_text(encoding='utf-8');assert before in s;write(name,s.replace(before,after));modified.append(name)
s=(root/'PROGRESS.md').read_text(encoding='utf-8');s=s.replace('## Noch nicht erreicht','- MIDI-/Audio-Referenztests nach Nachweisumfang geprüft; Fallvorlage trennt Notentracker/NoteOff-API, Routing, Timer, Releasefahne und echte Stille. Keine Aufnahmen oder MIDI-Sends. [Details]('+(root/(prefix+'.md')).as_posix()+').\n\n## Noch nicht erreicht');write('PROGRESS.md',s)
pending='docs/second-brain-pending/g5-observer-budget-20261015/API_FINDINGS.md';s=(root/pending).read_text(encoding='utf-8');s+='\nMIDI-/Audio-Ergänzung19.10.: Lease/NoteOff-Rückkehr ist kein Klang-/Dauer-/Stillenachweis; injizierter und eingehender MIDI-Pfad getrennt. Linux-Monitor ist keine Windows-Route; kein fremdes Anwendungsaudio erfassen. Eigene Metadaten kennzeichnen diese Grenzen bereits. [Beleg]('+(root/(prefix+'.md')).as_posix()+').\n';write(pending,s);modified.append(pending)
c.update(timestamp=now,referenceMidiAudioLifecycleReview=pointer,nativeCaseEvidenceTemplate=p['nativeCaseEvidenceTemplate']);c['referenceComparison']['jsonSha256']=sha('docs/REFERENCE_CURRENT_191_COMPARISON_20261018.json');c['previousDocumentationAudit']=c['latestDocumentationAudit'];c['latestDocumentationAudit']=prefix+'_HANDOVER_AUDIT.json';c['goalContinuationAudit']={'previousTurn':'progress','currentTurn':'progress','evidence':'Four complete reference MIDI/audio test reviews, current own metadata inspected; unexecuted native evidence fields separate lease/API/routing/time/audio and current summaries updated.'}
for v in c['documents']:v['sha256']=sha(v['path'])
c['handoverSha256']=sha(c['handover']);save(checkpoint,c)
paths=list(dict.fromkeys(modified+[prefix+'.md',prefix+'.json',plan_name,template,checkpoint,'docs/REFERENCE_CURRENT_191_COMPARISON_20261018.json','docs/REFERENCE_TOOL_COMPARISON.json',str(Path(__file__).relative_to(root)).replace('\\','/')]))
save(prefix+'_HANDOVER_AUDIT.json',{'timestamp':now,'status':'MIDI_AUDIO_SOURCE_REVIEW_AND_UNEXECUTED_CASE_TEMPLATE_READBACK_PASS','files':[{'path':n,'sha256':sha(n)} for n in paths],'testSuitesExecuted':0,'midiSends':0,'audioCaptures':0,'nativeActions':0,'fullGoalComplete':False,'secondBrainSynced':False})
assert all(sha(v['path'])==v['sha256'] for v in load(prefix+'_HANDOVER_AUDIT.json')['files'])
print(json.dumps({'status':'MIDI_AUDIO_LIFECYCLE_REVIEW_PASS','newFullReviews':4,'distinctFullReviews':166,'referenceFileHashesVerified':369,'ownSourceHashesVerified':4,'auditedFiles':len(paths),'testExecutions':0,'midiSends':0,'audioCaptures':0,'nativeActions':0}))
