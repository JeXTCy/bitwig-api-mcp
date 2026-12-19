"""Record source-reviewed reference provenance and a nonexecuting case template."""
import copy
import hashlib
import json
import subprocess
from datetime import datetime, timezone
from pathlib import Path

root=Path(__file__).resolve().parents[1]
ref=root/'research/beat-twin'
prefix='docs/REFERENCE_HOST_PROVENANCE_REVIEW_20261019'
now=datetime.now(timezone.utc).isoformat()
def load(name):return json.loads((root/name).read_text(encoding='utf-8-sig'))
def sha(name):return hashlib.sha256((root/name).read_bytes()).hexdigest()
def write(name,value):(root/name).write_text(value,encoding='utf-8',newline='\n')
def save(name,value):write(name,json.dumps(value,ensure_ascii=False,indent=2)+'\n')
assert not (root/(prefix+'.json')).exists(),'Inspect existing review before repeating.'
catalog=load('docs/REFERENCE_REPOSITORY_REVIEW_CATALOG_20261012.json')
assert subprocess.check_output(['git','-C',str(ref),'rev-parse','HEAD'],text=True).strip()==catalog['commit']
assert not subprocess.check_output(['git','-C',str(ref),'status','--porcelain','--untracked-files=no'],text=True).strip()
prior=set(catalog['reviewedFilePaths'])
for name in ['REFERENCE_DOCUMENTATION_RUNTIME_REVIEW_20261018','REFERENCE_CONSTRUCTION_MIDI_DEPLOYMENT_REVIEW_20261018','REFERENCE_PERSISTENCE_ACCEPTANCE_REVIEW_20261018']:
 prior.update(v['path'] for v in load('docs/'+name+'.json')['reviewedFiles'])
assert len(prior)==117
files={v['path']:v for v in catalog['files']}
assert len(files)==369 and all(sha('research/beat-twin/'+name)==v['sha256'] for name,v in files.items())
reviewed=[
 '.agents/reports/parity-20260928-functional-host-paths.md',
 '.agents/reports/fix-20260928-bitwig-live-regressions.md',
 '.agents/reports/feature-20260928-bitwig-musical-parity.md',
 '.agents/reports/feature-20260927-bitwig-capability-port.md',
 '.agents/reports/feature-20260928-bitwig-parity-next.md',
 '.agents/reports/feature-20260928-bitwig-transport-port.md',
 '.agents/reports/feature-20260928-bitwig-mix-port.md',
 'docs/BITWIG_MCP_TRANSPORT.md','docs/BITWIG_MCP_PORT.md',
 'bitwig-api-docs/README.md','docs/BITWIG_MCP_MIX.md',
 'docs/BITWIG_MCP_PARITY_NEXT.md','SECURITY.md']
assert len(set(reviewed)-prior)==13
template='docs/MUSIC_MVP_NATIVE_CASE_EVIDENCE_TEMPLATE_20261019.json'
case=dict(schemaVersion=1,status='UNEXECUTED_EVIDENCE_TEMPLATE',executable=False,nativeActionsAllowed=False,
 personalWorkReadyConfirmed=False,caseId=None,semanticAction=None,
 runtime=dict(loadedBuildId=None,extensionInstanceId=None,projectRootId=None,projectName=None,ownProjectOwnershipVerified=False),
 source=dict(candidateBuildId=None,archiveSha256=None,sourceProof=None,sourceProofSha256=None),
 before=dict(readbackWitnesses=[],transportStoppedVerified=False,recordingStoppedVerified=False,originalContentWitness=None),
 dispatch=dict(requestId=None,accepted=None,executed=None,executionUnknown=None,rawJournalPath=None,rawJournalSha256=None),
 after=dict(independentReadbacks=[],originalUnchangedVerified=False,identityUnchangedVerified=False,unexpectedEffects=[]),
 audio=dict(evaluated=False,sourceBuildId=None,projectBindingVerified=False,routeVerified=False,capturePath=None,captureSha256=None,metrics=None,humanListeningEvaluated=False),
 persistence=dict(evaluated=False,activeOwnFileBindingVerified=False,modifiedTransitionVerified=False,fileWitnesses=[],reopenedContentVerified=False),
 sourceChangedAfterEvidence=False,finalSourceReplayPerformed=False,evidenceApplicability='NONE_UNEXECUTED',
 result=dict(nativeStatus='NOT_TESTED',verified=False,scope=None,limitations=[],historicalUnknownPreserved=True),
 rules=['Use only fresh own TEST identity after explicit personal readiness and G0.',
 'Bind every actual case and audio/file witness to the source/build/instance that produced it.',
 'Source changes do not transfer earlier native or audio acceptance to a new build; record exact replay coverage.',
 'Cached getter, initial display callback, setter echo, host API entry, independent later state and audible result are separate evidence.',
 'Do not equate bank-local index, matching name, browser-close or fixed delay with own target/effect proof.',
 'Cue launch is playback; excluded from a marker-only creation/readback case.',
 'On UNKNOWN stop affected scope; do not complete missing fields through further native reads, retry, Undo, reload or cleanup.',
 'Record unavailable observations explicitly; null never means false, zero, empty or success.',
 'Store only project-scoped evidence without credentials, personal projects or unrelated application audio.'])
save(template,case)
proof=dict(timestamp=now,status='REFERENCE_HOST_EVIDENCE_PROVENANCE_SOURCE_REVIEW_AND_OWN_CASE_TEMPLATE_PREPARED',referenceCommit=catalog['commit'],freshUpstreamFetch=False,referenceTrackedFilesHashVerified=369,referenceCheckoutClean=True,
 reviewedFiles=[dict(**files[name],reviewStatusThisBatch='COMPLETE_CONTENT_REVIEW_FOR_THIS_FILE') for name in reviewed],newlyReviewedFiles=13,cumulativeDistinctFullContentReviews=130,fullRepositoryReviewComplete=False,
 primaryFindings=[
  dict(id='EVIDENCE_SOURCE_REVISION_BOUNDARIES',source='.agents/reports/parity-20260928-functional-host-paths.md',finding='Author explicitly distinguishes final-source filter replay from earlier-tranche sound/MPE/device evidence acquired before final identity hardening. No blanket final-revision acceptance follows.'),
  dict(id='INITIAL_VALUES_ARE_NOT_COMPLETION_CALLBACKS',source='.agents/reports/parity-20260928-functional-host-paths.md',finding='Reported nonempty display plus interested getter permits bounded initial-zero reads; mutation numeric callbacks remain distinct. No guessed zero/default or successful unchanged field is justified.'),
  dict(id='LOCAL_HANDSHAKE_IS_NOT_AUTHENTICATION_SECURITY',source='SECURITY.md',crossCheckedCurrentCode=['index.ts:228','bitwig-controller/BeatTwin/BeatTwin.control.ts:1655'],finding='Current empty-parameter local-only handshake and loopback relay trust local processes. Older authenticated terminology is historical, not a secret credential boundary; no own-bridge protection change proposed.'),
  dict(id='SET_IMMEDIATELY_IS_NOT_NATIVE_SUCCESS',source='docs/BITWIG_MCP_MIX.md',finding='Reference uses absolute normalized immediate dispatch after live takeover failures. Neither a JavaScript interop correction nor setter return establishes own Java/Bitwig effect or a dB unit; no speculative patch copied.'),
  dict(id='CUE_JUMP_IS_PLAYBACK',source='docs/BITWIG_MCP_TRANSPORT.md',finding='Historical jump aliases launch quantized playback. They cannot be used for a silent marker read/creation test or exact Arranger region positioning.'),
  dict(id='GLOBAL_ACTIONS_AND_PADS_ARE_CONTEXTUAL',source='docs/BITWIG_MCP_PARITY_NEXT.md',finding='Panel layout does not prove focus/clipboard/history target. Pad FOLLOW_SELECTION may move parent device cursor; mock identity cannot establish native behavior. No global reset or blind recovery adopted.'),
  dict(id='VENDOR_API_CORPUS_NOT_REDISTRIBUTED',source='bitwig-api-docs/README.md',finding='Reference removed vendor API paraphrase/corpus from publication. Use local official docs and concise findings, not vendored bulk reference text.'),
 ],ownTemplate=template,ownTemplateSha256=sha(template),referenceTestsExecutedThisBatch=0,productTestsExecutedThisBatch=0,productSourceChanged=False,builds=0,dependenciesInstalled=0,nativeCalls=0,hostActions=0,extensionChanges=0,personalProjectActions=0,personalWorkReadyConfirmed=False,nativeAcceptanceTransferred=False,secondBrainSynced=False,fullGoalComplete=False)
save(prefix+'.json',proof)
write(prefix+'.md',"""# Referenz: Versionsbindung echter Host-Nachweise

19.10.2026. Dreizehn weitere Dokumente vollständig gelesen und gehasht; kumulativ130/369 unterschiedliche Vollreviews,239 Dateien weiterhin außerhalb dieser Vollreview-Liste. Gepinnter Commit360cca5eebd0d898b79e3bfc3a8ef0503b059f34, alle369 Kataloghashes bestätigt, Checkout unverändert. Kein frischer Upstreamabruf, kein vollständiger Repository-PASS.

## Ergebnisse

Der Bericht Functional host paths trennt finalen Filter-Replay ausdrücklich von früheren Audio-/MPE-/Instrumententests vor der letzten Identitätskorrektur. Ein späterer Build erbt dadurch keine vollständige native Abnahme. Alle privaten Autorenjournale bleiben hier unabhängig ungeprüft. Die früheren Trancheberichte mit70/104/126/161/187 Tools beschreiben historische Versionen; die heutige Registry hat190 direkte Referenztools.

Initiale Nullwerte werden im Referenzbericht über interessierte Getter plus Displaybeobachtung lesbar; das ist keine numerische Setter-Bestätigung. Ein Cachewert, zwei Flushzyklen oder eine normale API-Rückkehr beweisen keine neue Wirkung. Die Referenzkorrektur auf setImmediately betrifft absolute normalisierte Werte und einen dort gemessenen Software-Takeoverfall; kein Anlass, unsere Java-Setter ohne eigene Diagnose zu ändern.

SECURITY.md und aktueller Controller/index-Code zeigen einen leeren local-only-Handshake, keinen Geheimnisnachweis. Historisches Wort authenticated in den alten Trancheverträgen ist keine heutige Zugangsschutzgarantie. Keine Services gestartet, Netzverbindungen hergestellt oder eigenen Sicherheitseinstellungen geändert.

Cue-jump-Aliase starten quantisierte Wiedergabe; Marker lesen/erstellen und stilles Positionieren bleiben getrennt. Arranger-Panel/Zoom ist keine Clipplatzierung. Panelzustand beweist weder Tastaturfokus noch Clipboard-/Undo-Ziel. Drum-Pad-Selektion kann Cursor/Parent ändern und braucht später eigene Beobachtung. Globale Resets, automatische Wiederherstellung und fremde Reload-Recovery werden nicht übernommen.

Die Referenz hält Bitwigs Vendor-API-Korpus aus dem veröffentlichten Repository heraus. Für eigene Aussagen bleiben lokale offizielle Ressourcen und kurze belegte Erkenntnisse maßgeblich.

## Eigene konkrete Vorbereitung

MUSIC_MVP_NATIVE_CASE_EVIDENCE_TEMPLATE_20261019.json bindet einen späteren echten Testfall getrennt an Sourceproof/Archivhash, geladene Build-/Instanz-/Projektidentität, Vorzustand, Dispatch, unabhängigen Nachzustand sowie optionale Audio-/Speicherbelege. Alle Werte ungebunden, NOT_TESTED, executable=false. Versionswechsel und tatsächlich wiederholte Fallabdeckung sind ausdrückliche Felder. UNKNOWN verbietet auch das nachträgliche native Füllen fehlender Nachweisfelder.

Der Gesamtplan verweist auf diese Vorlage; sie führt keine Aktionen aus und erteilt keine Freigabe. Kandidatcc53b7 mit3952 Offline-PASS unverändert und nicht installiert.0Produktänderungen/Tests/Builds/Installationen/nativeAktionen in dieser Runde. Frühere UNKNOWNs erhalten. Persönliche TEST-Bereitschaft fehlt weiterhin. Übergaben und Second-Brain-Pending aktualisiert, Vault nicht synchronisiert; Gesamtziel offen.
""")
plan_name='docs/MUSIC_MVP_NATIVE_ACCEPTANCE_PLAN_20261018.json';plan=load(plan_name)
assert not plan['executable'] and not plan['nativeActionsAllowed'] and not plan['personalWorkReadyConfirmed']
plan['nativeCaseEvidenceTemplate']={'path':template,'sha256':sha(template),'executable':False,'nativeEvidencePresent':False,'sourceRevisionSpecificAcceptanceRequired':True,'missingFieldsAfterUnknownMustRemainMissing':True}
review_pointer={'proof':prefix+'.json','sha256':sha(prefix+'.json'),'newlyReviewed':13,'cumulativeDistinct':130,'nativeEvidenceTransferred':False,'testsExecutedThisBatch':0}
plan['referenceHostEvidenceProvenanceReview']=review_pointer;save(plan_name,plan)
for name in ['docs/REFERENCE_CURRENT_191_COMPARISON_20261018.json','docs/REFERENCE_TOOL_COMPARISON.json']:
 comp=load(name);comp['hostEvidenceProvenanceReview']=review_pointer
 comp['referenceRepositoryReview']['currentContentReviewLedger'].update(latestReview=prefix+'.json',newlyReviewedFilesThisBatch=13,cumulativeDistinctFullContentReviews=130)
 save(name,comp)
checkpoint='docs/STATUS_WIRE_CLUSTER_CURRENT_CHECKPOINT_20261016.json';c=load(checkpoint)
assert not c['personalWorkReadyConfirmed'] and c['nodeTests']['pass']==3952
block="""<!-- reference-host-provenance-review:start -->
### Referenz-Hostnachweise an konkrete Versionen gebunden (19.10.2026)

13 weitere Vollreviews, kumulativ130/369; alle369 Kataloghashes passend, gepinnter Checkout unverändert. Referenz-Audio/MPE/Instrumentenbelege teilweise vor letzter Identitätskorrektur, finaler Replay nur für konkret benannte Filterfälle: kein pauschaler Versions-PASS. Initialgetter/Display-/Settercallbacks, unabhängiger Readback und Audio getrennt. Aktueller Referenz-Handshake local-only ohne Geheimnis, ältere Authentifizierungsformulierungen historisch. Cue-jump startet Playback; globale Fokus-/Undo- und Pad-Parentwirkungen brauchen eigenen Nachweis.

Nicht ausführbare Fallbeleg-Vorlage mit Source-/Build-/Instanz-/Projektbindung, unabhängigen Vor-/Nachreads, gesondertem Audio/Save und exakter Replayabdeckung erstellt; alle Laufzeitwerte ungebunden. Nach UNKNOWN keine fehlenden Felder durch weitere native Reads ergänzen. Details docs/REFERENCE_HOST_PROVENANCE_REVIEW_20261019.md/.json. Keine Produktänderungen, Tests/Builds/Installationen oder nativen Aktionen. Kandidatcc53b7/3952OfflinePASS unverändert, nicht installiert; native191NOT/0FULL, persönliche Freigabe ausstehend. Second-Brain-Pending aktuell, Vault nicht synchronisiert; ältere Reviewzahlen darunter historisch. Gesamtziel offen.
<!-- reference-host-provenance-review:end -->

"""
markdown=[v['path'] for v in c['documents']]+['docs/G2_G4_G5_GROUP_HANDOVER_20261018.md','docs/REFERENCE_CURRENT_191_COMPARISON_20261018.md','docs/BITWIG_SKILL_NATIVE_FINDINGS_20261018.md']
for name in dict.fromkeys(markdown):write(name,block+(root/name).read_text(encoding='utf-8-sig'))
c.update(timestamp=now,referenceHostEvidenceProvenanceReview=review_pointer,nativeCaseEvidenceTemplate=plan['nativeCaseEvidenceTemplate'])
c['referenceComparison']['jsonSha256']=sha('docs/REFERENCE_CURRENT_191_COMPARISON_20261018.json')
c['previousDocumentationAudit']=c['latestDocumentationAudit'];c['latestDocumentationAudit']=prefix+'_HANDOVER_AUDIT.json'
c['goalContinuationAudit']={'previousTurn':'progress','currentTurn':'progress','evidence':'13 complete reference reviews,369 file hashes checked, source-revision evidence template and production-plan guard prepared without native actions.'}
for v in c['documents']:v['sha256']=sha(v['path'])
c['handoverSha256']=sha(c['handover']);save(checkpoint,c)
paths=list(dict.fromkeys(markdown+[prefix+'.md',prefix+'.json',template,plan_name,checkpoint,'docs/REFERENCE_CURRENT_191_COMPARISON_20261018.json','docs/REFERENCE_TOOL_COMPARISON.json',str(Path(__file__).relative_to(root)).replace('\\','/')]))
save(prefix+'_HANDOVER_AUDIT.json',{'timestamp':now,'status':'REFERENCE_SOURCE_PROVENANCE_AND_UNEXECUTABLE_TEMPLATE_READBACK_PASS','files':[{'path':p,'sha256':sha(p)} for p in paths],'nativeActions':0,'testsExecuted':0,'personalWorkReadyConfirmed':False,'secondBrainSynced':False,'fullGoalComplete':False})
assert all(sha(v['path'])==v['sha256'] for v in load(prefix+'_HANDOVER_AUDIT.json')['files'])
assert sha('docs/REFERENCE_CURRENT_191_COMPARISON_20261018.json')==sha('docs/REFERENCE_TOOL_COMPARISON.json')
print(json.dumps({'status':'SOURCE_PROVENANCE_REVIEW_AND_HANDOVER_PASS','additionalReviewedFiles':13,'totalDistinctFullReviews':130,'referenceFileHashesVerified':369,'handoverFilesVerified':len(paths),'nativeActions':0,'testsExecuted':0}))
