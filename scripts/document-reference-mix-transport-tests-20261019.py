"""Classify fully read test sources without executing their live entrypoints."""
from pathlib import Path
from datetime import datetime,timezone
import hashlib
import json
import re
import subprocess

root=Path(__file__).resolve().parents[1]
ref=root/'research/beat-twin'
prefix='docs/REFERENCE_MIX_TRANSPORT_TEST_REVIEW_20261019'
now=datetime.now(timezone.utc).isoformat()
def load(name):return json.loads((root/name).read_text(encoding='utf-8-sig'))
def sha(name):return hashlib.sha256((root/name).read_bytes()).hexdigest()
def write(name,text):(root/name).write_text(text,encoding='utf-8',newline='\n')
def save(name,value):write(name,json.dumps(value,ensure_ascii=False,indent=2)+'\n')
assert not (root/(prefix+'.json')).exists(),'Preserve existing review.'
catalog=load('docs/REFERENCE_REPOSITORY_REVIEW_CATALOG_20261012.json')
assert subprocess.check_output(['git','-C',str(ref),'rev-parse','HEAD'],text=True).strip()==catalog['commit']
assert not subprocess.check_output(['git','-C',str(ref),'status','--porcelain','--untracked-files=no'],text=True).strip()
prior=set(catalog['reviewedFilePaths'])
for name in ['REFERENCE_DOCUMENTATION_RUNTIME_REVIEW_20261018','REFERENCE_CONSTRUCTION_MIDI_DEPLOYMENT_REVIEW_20261018','REFERENCE_PERSISTENCE_ACCEPTANCE_REVIEW_20261018','REFERENCE_HOST_PROVENANCE_REVIEW_20261019','REFERENCE_MIDI_TARGET_BOUNDARIES_20261019']:
 prior.update(v['path'] for v in load('docs/'+name+'.json')['reviewedFiles'])
assert len(prior)==143
files={v['path']:v for v in catalog['files']}
assert len(files)==369 and all(sha('research/beat-twin/'+n)==v['sha256'] for n,v in files.items())
reviewed=['tests/test_application.js','tests/test_creation.js','tests/test_devices.js','tests/mcp-mix-port.test.ts',
 'tests/controller-profiles.test.ts','tests/historical-coverage.test.ts','tests/bitwig-controller-mix.test.ts',
 'tests/mcp-transport-port.test.ts','tests/bitwig-controller-transport.test.ts',
 'tests/bitwig-controller-security.test.ts','tests/mcp-metadata.test.js','tests/policy-gate.test.ts']
assert len(set(reviewed)-prior)==12
declarations=[]
for name in reviewed:
 source=(ref/name).read_text(encoding='utf-8')
 names=re.findall(r'^test\("([^"\n]+)"',source,re.M)
 declarations.append({'path':name,'testDeclarations':names,'countIsSourceDeclarationsNotNewExecutions':len(names),'classification':'LIVE_ENTRY_NOT_EXECUTED' if name.startswith('tests/test_') else 'OFFLINE_VM_SDK_SOURCE_TEST_NOT_EXECUTED_THIS_PHASE'})
runner='scripts/run-live-tests.js'
assert runner in prior
proof={'timestamp':now,'status':'MIX_TRANSPORT_TEST_SOURCE_EVIDENCE_AND_LIVE_ENTRY_EXCLUSIONS_VERIFIED',
 'referenceCommit':catalog['commit'],'freshUpstreamFetch':False,'referenceTrackedFilesHashVerified':369,'referenceCheckoutClean':True,
 'reviewedFiles':[dict(**files[n],reviewStatusThisBatch='COMPLETE_CONTENT_REVIEW_FOR_THIS_FILE') for n in reviewed],
 'alreadyReviewedSourceReinspected':[{'path':runner,'sha256':files[runner]['sha256'],'newFullReviewCredit':False}],
 'newlyReviewedFiles':12,'cumulativeDistinctFullContentReviews':155,'fullRepositoryReviewComplete':False,'testSourceDeclarations':declarations,
 'findings':[
  {'id':'TRACK_CLIP_CREATION_REPLY_ONLY','source':['tests/test_application.js','tests/test_creation.js'],'evidence':'Accepts OK from create calls; fixed track0/slot3 for clip creation, no independent new-object/readback or own-project check.'},
  {'id':'DEVICE_TEST_PARTIAL_ASSERTIONS','source':['tests/test_devices.js'],'evidence':'Window toggle has a later status comparison; remote parameter is read but its value assertion is commented out. Fixed100ms delays and exactly8controls assumed; page_next has no page/state witness and no own-project binding.'},
  {'id':'RUNNER_DEFAULT_WRITE_ENABLE','source':[runner],'evidence':'Auto-discovers test_*.js; inherited environment with BITWIG_MCP_ENABLE_WRITES default1. This is executable scope, not human authorization. Not run.'},
  {'id':'VM_OBSERVER_TEST_BOUNDARY','source':['tests/bitwig-controller-mix.test.ts','tests/bitwig-controller-transport.test.ts'],'evidence':'Tests set cached values, invoke observer notifications/flushes manually, and assert exact calls/guards. Valuable callback/identity/no-op behavior fixtures, not real host delivery or musical effects.'},
  {'id':'SDK_DISPATCH_BOUNDARY','source':['tests/mcp-mix-port.test.ts','tests/mcp-transport-port.test.ts','tests/policy-gate.test.ts'],'evidence':'Injected call functions and InMemory transport cover schemas, revocation, immutable arguments, one dispatch, error/coverage preservation. Expected verified:false remains false; no native result implied.'},
  {'id':'PROFILE_SOURCE_NOT_LOADED_PROOF','source':['tests/controller-profiles.test.ts','tests/bitwig-controller-security.test.ts','tests/mcp-metadata.test.js'],'evidence':'Generated-source equality/VM definition and regex checks prove bounded packaging/declared identities, not loaded controller, live MIDI routing or secure credential authentication. Reconnect scheduler is a VM stub.'},
  {'id':'REGISTRY_MATRIX_NOT_EFFECT_MATRIX','source':['tests/historical-coverage.test.ts'],'evidence':'164 historical rows reconcile names/categories/policies against registry; no arguments/runtime/native parity or effect proof.'},
 ],
 'referenceTestsExecutedThisBatch':0,'newProductTests':0,'productSourcesChanged':False,'builds':0,'dependenciesInstalled':0,'nativeCalls':0,'hostActions':0,'projectActions':0,'personalWorkReadyConfirmed':False,'nativeEvidenceTransferred':False,'fullGoalComplete':False,'secondBrainSynced':False}
save(prefix+'.json',proof)
write(prefix+'.md',"""# Referenztests: Mixer, Geräte und Transport

19.10.2026. Zwölf weitere Testdateien vollständig gelesen, kumulativ155/369 unterschiedliche Vollreviews;214 Dateien außerhalb dieser Liste. Alle369 Kataloghashes passend, gepinnter Referenzcheckout unverändert. Bereits geprüften run-live-tests.js nur erneut gelesen, kein zusätzlicher Reviewpunkt. Kein Test oder Live-Skript ausgeführt.

## Konkrete Abnahmegrenzen

`test_application.js` und `test_creation.js` nehmen OK-Antworten für Track-/Szenen-/Clip-Erstellung an; neue Objektidentität, Inhalt und Projektzuordnung werden nicht unabhängig geprüft. Der Clip verwendet fest Track0/Slot3.

`test_devices.js` hat eine echte Vor-/Nachvergleichsassertion für das Gerätefenster. Für den Remote-Parameter ist die Wertassertion jedoch auskommentiert; Lesen allein bestätigt den angeforderten Wert nicht. Genau8Controls und100ms Wartezeit sind fest angenommen; page_next wird ohne Seitenreadback oder Restore ausgeführt. Projekt-/Eigentumsbindung fehlt. Nicht pauschal als vollständig lesender oder vollständig verifizierter Test bezeichnen.

`scripts/run-live-tests.js` entdeckt test_*.js und setzt bei fehlendem Umgebungswert BITWIG_MCP_ENABLE_WRITES auf1. Die historische TestClient-Umgebung und cwd-Verwendung bleiben zusätzliche Grenzen. Diese Scripts werden nicht als eigener TEST-Ausführer verwendet; keine Runner-/Subprozess-/Bitwig-Aktion erfolgt.

Die Mixer-/Transport-Controller-Tests verwenden VM-Objekte mit ausdrücklich simulierten Getterwerten, Notifications und Flushs. Sie prüfen sinnvolle Verträge: Callbackpflicht, Null/Unbekannt, tatsächliche Bankfenster, Count-Veränderungen, Cross-Proxy-Invalidierung, vorab gesperrte Strukturwrites, sofortige normalisierte Setter, fehlende Browser-Fallbacks und keine Wiederholung bei Hostfehler. Sie können Graal-Java-Interop, reale Observerzeit, tatsächliche Werte oder Klang nicht nachweisen. Initial-Display/Getterevidence bleibt numerischer Mutationsbestätigung untergeordnet.

MCP-/Policy-Tests verwenden eingespritzte Calls oder InMemoryTransport und verlangen nur korrekte Methoden/Argumente/Policy/Fehler/Metadaten; verified:false ist erwartetes Ergebnis. Controllerprofil-Tests vergleichen erzeugte Quellen und VM-Definitionen; Regex-Sicherheitstests/Stub-Reconnect beweisen weder native Installation noch Routing oder geheimnisgestützte Authentifizierung. Die164-Zeilen-Prüfung versöhnt Registrykategorien, keine native Funktionsparität.

## Eigener Nutzen

Gesamtplan schließt zusätzlich diese alten Live-Scripts und den standardmäßig schreibenden Runner aus. Die nicht ausführbare Fallbeleg-Vorlage kennt nun die Trennung von Parameterfenster-/API-Aufruf- und Wertnachweis sowie Registry-/Profilbeleg und echter Laufzeitwirkung. Keine pauschale Übertragung von Referenztests auf unseren Kandidaten oder neue Testerfolgszählung.

Kandidatcc53b7/3952OfflinePASS unverändert, nicht installiert.0Produktänderungen/Tests/Builds/Installationen/nativeAktionen. Native Bereitschaft fehlt weiterhin; New1 und alle persönlichen Projekte bleiben geschützt. UNKNOWN ohne Folgezugriff/Retry/Undo/Cleanup. Übergaben und vier lokale Second-Brain-Pending-Dateien aktuell, Vault nicht synchronisiert. Gesamtziel offen.
""")
pointer={'proof':prefix+'.json','sha256':sha(prefix+'.json'),'newlyReviewed':12,'cumulativeDistinct':155,'nativeEvidenceTransferred':False,'testExecutionsThisPhase':0}
plan_name='docs/MUSIC_MVP_NATIVE_ACCEPTANCE_PLAN_20261018.json';p=load(plan_name)
assert not p['executable'] and not p['nativeActionsAllowed'] and not p['personalWorkReadyConfirmed']
p['referenceMixTransportTestReview']=pointer
exclusions=p['referenceLiveAcceptanceExclusions'];exclusions['paths']=list(dict.fromkeys(exclusions['paths']+['research/beat-twin/'+n for n in reviewed if n.startswith('tests/test_')]+['research/beat-twin/'+runner]))
exclusions['additionalReasons']={'trackAndClipCreation':'OK without independent object/content proof','deviceParameter':'Value assertion commented out; window toggle proof narrower than complete device acceptance','runner':'Default global write enable and automatic legacy test discovery are not own TEST authorization'}
save(plan_name,p)
template='docs/MUSIC_MVP_NATIVE_CASE_EVIDENCE_TEMPLATE_20261019.json';t=load(template)
assert not t['executable'] and t['result']['nativeStatus']=='NOT_TESTED'
t['rules'].extend(['Device-window toggling does not verify a remote parameter value or selected page; record each effect separately.','Generated profile equality, registry/category coverage and VM observer notifications are source/offline evidence, not loaded runtime/target effect proof.'])
save(template,t)
p['nativeCaseEvidenceTemplate']['sha256']=sha(template);save(plan_name,p)
for name in ['docs/REFERENCE_CURRENT_191_COMPARISON_20261018.json','docs/REFERENCE_TOOL_COMPARISON.json']:
 comp=load(name);comp['mixTransportTestSourceReview']=pointer;comp['referenceRepositoryReview']['currentContentReviewLedger'].update(latestReview=prefix+'.json',newlyReviewedFilesThisBatch=12,cumulativeDistinctFullContentReviews=155);save(name,comp)
checkpoint='docs/STATUS_WIRE_CLUSTER_CURRENT_CHECKPOINT_20261016.json';c=load(checkpoint)
assert not c['personalWorkReadyConfirmed'] and c['nodeTests']['pass']==3952
block="""<!-- reference-mix-transport-test-review:start -->
### Referenztests nach tatsächlichem Nachweisumfang geprüft (19.10.2026)

Zwölf weitere Vollreviews, kumulativ155/369;369 Referenzhashes passend, Checkout unverändert. Alte Track-/Clip-Livetests prüfen nur OK; Gerätetest vergleicht Fensterzustand, seine Remote-Wertassertion ist jedoch auskommentiert, Seitenwechsel ungeprüft. Runner aktiviert Schreibzugriffe standardmäßig. Diese Scripts einschließlich Runner als eigenen TEST-Ausführer ausgeschlossen, ausschließlich gelesen. VM-/SDK-Tests belegen Guard/Dispatch/Callback-Simulation; Profil-/Regex-/164-Zeilen-Registryprüfungen keine native Installation, Routing oder musikalische Wirkung. Details docs/REFERENCE_MIX_TRANSPORT_TEST_REVIEW_20261019.md/.json.

Produktionsplan und nicht ausführbare Fallbeleg-Vorlage entsprechend präzisiert.0Produktänderungen/Testausführungen/Builds/Installationen/nativeAktionen. Kandidatcc53b7/3952OfflinePASS unverändert, nicht installiert; native191NOT/0FULL. TEST-Bestätigung fehlt, persönliche Projekte geschützt. Second-Brain-Pending aktualisiert, Vault nicht synchronisiert; ältere Reviewzahlen darunter historisch. Gesamtziel offen.
<!-- reference-mix-transport-test-review:end -->

"""
markdown=[v['path'] for v in c['documents']]+['docs/G2_G4_G5_GROUP_HANDOVER_20261018.md','docs/REFERENCE_CURRENT_191_COMPARISON_20261018.md','docs/BITWIG_SKILL_NATIVE_FINDINGS_20261018.md']
for name in dict.fromkeys(markdown):write(name,block+(root/name).read_text(encoding='utf-8-sig'))
c.update(timestamp=now,referenceMixTransportTestReview=pointer,nativeCaseEvidenceTemplate=p['nativeCaseEvidenceTemplate'])
c['referenceComparison']['jsonSha256']=sha('docs/REFERENCE_CURRENT_191_COMPARISON_20261018.json')
c['previousDocumentationAudit']=c['latestDocumentationAudit'];c['latestDocumentationAudit']=prefix+'_HANDOVER_AUDIT.json'
c['goalContinuationAudit']={'previousTurn':'progress','currentTurn':'progress','evidence':'Twelve complete reference test content reviews; excluded legacy write runner/weak live assertions and refined nonexecuting native-case evidence boundaries.'}
for v in c['documents']:v['sha256']=sha(v['path'])
c['handoverSha256']=sha(c['handover']);save(checkpoint,c)
paths=list(dict.fromkeys(markdown+[prefix+'.md',prefix+'.json',plan_name,template,checkpoint,'docs/REFERENCE_CURRENT_191_COMPARISON_20261018.json','docs/REFERENCE_TOOL_COMPARISON.json',str(Path(__file__).relative_to(root)).replace('\\','/')]))
save(prefix+'_HANDOVER_AUDIT.json',{'timestamp':now,'status':'REFERENCE_TEST_SOURCE_REVIEW_HANDOVER_READBACK_PASS','files':[{'path':n,'sha256':sha(n)} for n in paths],'nativeActions':0,'testsExecuted':0,'personalWorkReadyConfirmed':False,'fullGoalComplete':False,'secondBrainSynced':False})
assert all(sha(v['path'])==v['sha256'] for v in load(prefix+'_HANDOVER_AUDIT.json')['files'])
assert sha('docs/REFERENCE_CURRENT_191_COMPARISON_20261018.json')==sha('docs/REFERENCE_TOOL_COMPARISON.json')
print(json.dumps({'status':'REFERENCE_TEST_SOURCE_REVIEW_PASS','newFullReviews':12,'distinctFullReviews':155,'sourceTestDeclarations':sum(v['countIsSourceDeclarationsNotNewExecutions'] for v in declarations),'testsActuallyExecuted':0,'nativeActions':0,'handoverFilesVerified':len(paths)}))
