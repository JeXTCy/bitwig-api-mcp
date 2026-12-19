"""Record complete VM-test content review and unexecuted mapping evidence fields."""
from pathlib import Path
from datetime import datetime,timezone
import hashlib
import json
import subprocess

root=Path(__file__).resolve().parents[1];ref=root/'research/beat-twin'
prefix='docs/REFERENCE_CREATIVE_IDENTITY_REVIEW_20261019';now=datetime.now(timezone.utc).isoformat()
def load(name):return json.loads((root/name).read_text(encoding='utf-8-sig'))
def sha(name):return hashlib.sha256((root/name).read_bytes()).hexdigest()
def write(name,value):(root/name).write_text(value,encoding='utf-8',newline='\n')
def save(name,value):write(name,json.dumps(value,ensure_ascii=False,indent=2)+'\n')
assert not (root/(prefix+'.json')).exists(),'Keep prior review.'
catalog=load('docs/REFERENCE_REPOSITORY_REVIEW_CATALOG_20261012.json');prior=set(catalog['reviewedFilePaths'])
for n in ['REFERENCE_DOCUMENTATION_RUNTIME_REVIEW_20261018','REFERENCE_CONSTRUCTION_MIDI_DEPLOYMENT_REVIEW_20261018','REFERENCE_PERSISTENCE_ACCEPTANCE_REVIEW_20261018','REFERENCE_HOST_PROVENANCE_REVIEW_20261019','REFERENCE_MIDI_TARGET_BOUNDARIES_20261019','REFERENCE_MIX_TRANSPORT_TEST_REVIEW_20261019','REFERENCE_PROTOCOL_DIAGNOSTICS_REVIEW_20261019','REFERENCE_MIDI_AUDIO_LIFECYCLE_REVIEW_20261019']:
 prior.update(v['path'] for v in load('docs/'+n+'.json')['reviewedFiles'])
assert len(prior)==166
assert subprocess.check_output(['git','-C',str(ref),'rev-parse','HEAD'],text=True).strip()==catalog['commit']
assert not subprocess.check_output(['git','-C',str(ref),'status','--porcelain','--untracked-files=no'],text=True).strip()
files={v['path']:v for v in catalog['files']};assert len(files)==369
assert all(sha('research/beat-twin/'+n)==v['sha256'] for n,v in files.items())
reviewed=['tests/bitwig-controller-creative.test.ts','tests/bitwig-controller-parity.test.ts','tests/mcp-capability-port.test.ts','tests/bitwig-controller-port.test.ts']
assert len(set(reviewed)-prior)==4
findings=[
 {'id':'MULTIPLE_IDENTITY_EPOCHS','source':'tests/bitwig-controller-creative.test.ts','finding':'VM tests distinguish device/track binding, page/parameter mapping, browser query/result/filter/session identities. Away-and-back changes invalidate the old token even when final tuple matches; equal callbacks do not invent a change. Native delivery/timing not proved.'},
 {'id':'INITIAL_CACHE_NOT_WRITE_CALLBACK','source':'tests/bitwig-controller-creative.test.ts','finding':'Interested unchanged getters may read after real binding observation/settling without duplicate value callbacks, but mutation confirmation still needs the changed field notification; unrelated callbacks or setter echo are insufficient.'},
 {'id':'BROWSER_CLOSURE_ONLY','source':'tests/bitwig-controller-creative.test.ts','finding':'Commit explicitly returns browser_closed_only, verified:false and insertionVerified:false. Result proxies clearing on close is not insertion; exact later device inventory remains separate.'},
 {'id':'BANK_COUNT_NOT_COLUMN_PLUS_ONE','source':'tests/bitwig-controller-creative.test.ts','finding':'Tests show27column entries/28bank items, clamped final offset12, wildcard-only and alternate0/4 layouts. Derive coverage from actual bank.itemCount; no universal+1 or fixed page increment assumption.'},
 {'id':'PRESSURE_VERSION_LIMIT_NOT_NATIVE_PROOF','source':'tests/bitwig-controller-creative.test.ts','finding':'Host version is an injected string.6.1.1 spellings produce null/unreadable/unwritable pressure and reject mixed batch before setters;6.1.0/6.1.10/6.2.0/unknown keep contractual callbacks. No host behavior on any installed version proved by these VM cases.'},
 {'id':'LATE_CALLBACK_NOT_UNKNOWN_RECOVERY','source':'tests/bitwig-controller-creative.test.ts','finding':'Synthetic10second deadline latches uncertainty; late matching callback does not unblock writes. Reference permits selected diagnostic reads/cleanup after timeout; that policy is not adopted over own immediate UNKNOWN stop.'},
 {'id':'GLOBAL_UI_NOT_OWN_OBJECT','source':'tests/bitwig-controller-parity.test.ts','finding':'Global focus/effect remain unverified. Project-wide resets, drum-parent following, undo availability and marker-at-playback-position calls do not become own target-safe operations from VM settlement.'},
 {'id':'BOUNDED_NOTE_WINDOW_NOT_FULL_CLIP','source':'tests/bitwig-controller-port.test.ts','finding':'64steps/channel0/128pitches and completeClip:false are explicit. Unknown occupancy/note states fail rather than empty; one matching window or bank local index cannot prove entire clip or stable project object.'},
 {'id':'MCP_PORT_CONTRACT_ONLY','source':'tests/mcp-capability-port.test.ts','finding':'Direct/wrapper InMemory cases validate schemas, detached arguments, revocation and one RPC. Returned synthetic observed/partial fields and historical13-tool prefix are not native receipts.'},
]
proof={'timestamp':now,'status':'CREATIVE_REMOTE_BROWSER_NOTE_IDENTITY_VM_TEST_SOURCES_REVIEWED',
 'referenceCommit':catalog['commit'],'freshUpstreamFetch':False,'referenceTrackedFilesHashVerified':369,'referenceCheckoutClean':True,
 'reviewedFiles':[dict(**files[n],reviewStatusThisBatch='COMPLETE_CONTENT_REVIEW_FOR_THIS_FILE') for n in reviewed],
 'newlyReviewedFiles':4,'cumulativeDistinctFullContentReviews':170,'fullRepositoryReviewComplete':False,
 'findings':findings,'referenceTestSuitesExecutedThisBatch':0,'ownProductTestsExecutedThisBatch':0,'nativeCalls':0,'hostActions':0,'audioCaptures':0,'productSourceChanges':0,'referenceSourceChanges':0,'builds':0,'dependenciesInstalled':0,'personalWorkReadyConfirmed':False,'fullGoalComplete':False,'secondBrainSynced':False}
save(prefix+'.json',proof)
write(prefix+'.md',"""# Referenz: Creative-Identität, Browser und Noten-Expressions

19.10.2026. Vier weitere umfangreiche Testdateien vollständig gelesen, kumulativ170/369 Vollreviews;199Dateien außerhalb dieser Liste.369Kataloghashes passend, Checkout unverändert am gepinnten Commit360cca5eebd0d898b79e3bfc3a8ef0503b059f34. Kein Referenztestlauf, keine native Operation und kein aktueller Upstreamabruf.

## Zielwechsel und Zuordnung

Creative-Tests unterscheiden Binding-,Parameter-,Page-,Browserquery-,Result- und Filterepoch. Ändert sich das Ziel weg und zurück, bleibt das alte Token ungültig, obwohl Name/Index am Ende gleich aussehen. Gleiche Notifications dürfen umgekehrt nicht selbst einen Wechsel erfinden. Erster echter Callback nach einem Cache-Seed ist von Callbackbeobachtung getrennt. Diese Regeln sind im VM-Modell getestet; sie beweisen keine tatsächliche Host-Observer-Reihenfolge.

Unveränderte interessierte Getter können nach echter Bindingbeobachtung und Settling lesbar werden, ohne erneut denselben Feldcallback zu verlangen. Ein tatsächlicher Write braucht jedoch den angeforderten Feldcallback; ein anderer Feldcallback oder gesetzter Cachewert reicht nicht. Nach synthetischemTimeout bleibt der Schreibbereich auch bei spätem passenden Callback gesperrt. Die von der Referenz danach erlaubten Diagnosereads/Cleanup werden nicht über unsere strengere UNKNOWN-Regel übernommen.

## Browser und Remote-Seiten

Browsercommit ist ausdrücklich browser_closed_only mit verified:false/insertionVerified:false. Geschlossene Browser-/geleerte Ergebnisproxies sind keine neue Geräteinstanz. Filtercoverage verwendet die tatsächliche Bankgröße:27Spalteneinträge/28Bankitems, letztes volles Fenster beiOffset12, wildcard-only und0/4Layouts sind im Test getrennt. Keine pauschale Spaltenzahl+1, keine festen Index-/Pagingannahmen.

Remote-Page- und Parameterzuordnung brauchen getrennte Nachweise; gleiche Position, Name und Wert können nach einem Zwischenwechsel ein anderes Objekt bezeichnen. Die eigene später erlaubte Instrumentengruppe muss weiterhin zwei unabhängige aktuelle Geräteinventuren/Originalprüfung liefern. Dateisource oder Browserclose allein reicht nicht.

## Druckwerte, Clipfenster und globale UI

Die Testharness injiziert Hostversionsstrings. Nur6.1.1-Varianten sperren dort Pressure und liefern null; andere Strings einschließlich6.1.0/6.1.10/6.2.0/unknown prüfen den verbleibenden Callbackvertrag. Kein dieser Fälle ist ein eigener nativer Versionsnachweis oder Erklärung unseres Nachbardauerfehlers. Mixedbatch mit nicht unterstützter Pressure wird im Modell vor Settern abgewiesen.

Der64-Step-/Kanal0-Reader kennzeichnet completeClip:false. Unbekannt ist nicht leer; Bankindex ist keine dauerhafte Identität. Globale App-/Projektreset-/Undo-/Padtests simulieren Fokus/Count/Selection und beweisen keine eigene sichere Zielbindung. Die MCP-Porttests belegen Schema/Dispatch mit eingespritzten Antworten und InMemoryTransport.

## Eigene Vorbereitung

Nicht ausführbare Fallvorlage um ungebundene Object-/Bank-/Page-/Mapping-/Browsersessionfelder und Versions-/Expressionverfügbarkeit ergänzt. Alle Laufzeitwerte null, NOT_TESTED; keine neue Ausführungsfreigabe. Produktionsplan betont Getrenntheit von Browserclose und Insertion sowie tatsächliche Bank-/Mappingevidenz. Kein Produktcode geändert, keine Suite wiederholt, kein Build/Installations-/Bitwig-/Host-/Audiozugriff. Kandidatcc53b7/3952OfflinePASS unverändert. Persönliche Bereitschaft fehlt, persönliche Projekte geschützt, Vault-Synchronisation offen.
""")
pointer={'proof':prefix+'.json','sha256':sha(prefix+'.json'),'newlyReviewed':4,'cumulativeDistinct':170,'nativeEvidenceTransferred':False,'testExecutionsThisPhase':0}
template='docs/MUSIC_MVP_NATIVE_CASE_EVIDENCE_TEMPLATE_20261019.json';t=load(template)
assert not t['executable'] and t['result']['nativeStatus']=='NOT_TESTED'
t['targetMapping']={'objectId':None,'ownerChannelId':None,'bankOffset':None,'bankItemCount':None,'bankCapacity':None,'mappingRevision':None,'pageIndex':None,'browserSessionId':None,'snapshotId':None,'intermediateTargetChangeObserved':None,'identityContinuityVerified':False}
t['expressionAvailability']={'observedHostVersion':None,'pressureReadable':None,'pressureWritable':None,'actualFieldCallbacksVerified':False,'completeClipVerified':False}
t['rules'].extend(['A target returning to the same name/index/value after a mapping change is not continuous identity; record original mapping and every observed revision boundary.','Browser closure or cleared browser results do not establish insertion; use later independent own device inventories.','Expression availability on injected VM version strings is not native host capability evidence; missing pressure remains unknown/null, never synthetic zero.'])
save(template,t)
plan_name='docs/MUSIC_MVP_NATIVE_ACCEPTANCE_PLAN_20261018.json';p=load(plan_name)
assert not p['executable'] and not p['nativeActionsAllowed'] and not p['personalWorkReadyConfirmed']
p['referenceCreativeIdentityReview']=pointer;p['nativeCaseEvidenceTemplate']['sha256']=sha(template)
p['creativeMappingEvidenceBoundary']={'sameNameIndexValueDoesNotResolveMappingChange':True,'useActualBankCountNotColumnPlusOne':True,'browserClosedNotInsertion':True,'remotePageAndParameterMappingDistinct':True,'mockVersionStringNotActualCapability':True,'lateCallbackNotUnknownRecovery':True}
save(plan_name,p)
for name in ['docs/REFERENCE_CURRENT_191_COMPARISON_20261018.json','docs/REFERENCE_TOOL_COMPARISON.json']:
 comp=load(name);comp['creativeIdentityReview']=pointer;comp['referenceRepositoryReview']['currentContentReviewLedger'].update(latestReview=prefix+'.json',newlyReviewedFilesThisBatch=4,cumulativeDistinctFullContentReviews=170);save(name,comp)
checkpoint='docs/STATUS_WIRE_CLUSTER_CURRENT_CHECKPOINT_20261016.json';c=load(checkpoint)
assert c['documentationFormat']=='consolidated-current-v1' and not c['personalWorkReadyConfirmed']
modified=[]
for name,before,after in [('HANDOVER.md','166unterschiedliche Vollreviews,203Dateien','170unterschiedliche Vollreviews,199Dateien'),('PROGRESS.md','Vergleich166/369','Vergleich170/369'),('CAPABILITY_MATRIX.md','BeatTwin166/369','BeatTwin170/369'),('docs/second-brain-pending/g5-observer-budget-20261015/PROGRESS.md','166/369','170/369')]:
 s=(root/name).read_text(encoding='utf-8');assert before in s;write(name,s.replace(before,after));modified.append(name)
s=(root/'PROGRESS.md').read_text(encoding='utf-8');s=s.replace('## Noch nicht erreicht','- Creative-/Browser-/Remote-Identität in vier weiteren VM-Testquellen vollständig geprüft; Vorlage um ungebundene Mapping-/Page-/Session- und Expressionfelder ergänzt. Kein neuer Testlauf oder nativer Beleg. [Details]('+(root/(prefix+'.md')).as_posix()+').\n\n## Noch nicht erreicht');write('PROGRESS.md',s)
pending='docs/second-brain-pending/g5-observer-budget-20261015/API_FINDINGS.md';s=(root/pending).read_text(encoding='utf-8');s+='\nCreative-Ergänzung19.10.: Gleicher Endname/Index nach Zielwechsel beweist keine Identitätskontinuität; Browserclose keine Insertion, Filtercoverage nicht pauschal entryCount+1. VM-Versionsstring kein nativer Pressurebeleg; spätes Echo löst UNKNOWN nicht. [Beleg]('+(root/(prefix+'.md')).as_posix()+').\n';write(pending,s);modified.append(pending)
c.update(timestamp=now,referenceCreativeIdentityReview=pointer,nativeCaseEvidenceTemplate=p['nativeCaseEvidenceTemplate']);c['referenceComparison']['jsonSha256']=sha('docs/REFERENCE_CURRENT_191_COMPARISON_20261018.json');c['previousDocumentationAudit']=c['latestDocumentationAudit'];c['latestDocumentationAudit']=prefix+'_HANDOVER_AUDIT.json';c['goalContinuationAudit']={'previousTurn':'progress','currentTurn':'progress','evidence':'Four complete creative/parity/port VM-test source reviews; separate target mapping, browser closure/insertion and version-specific expression evidence in unexecuted native-case plan.'}
for v in c['documents']:v['sha256']=sha(v['path'])
c['handoverSha256']=sha(c['handover']);save(checkpoint,c)
paths=list(dict.fromkeys(modified+[prefix+'.md',prefix+'.json',plan_name,template,checkpoint,'docs/REFERENCE_CURRENT_191_COMPARISON_20261018.json','docs/REFERENCE_TOOL_COMPARISON.json',str(Path(__file__).relative_to(root)).replace('\\','/')]))
save(prefix+'_HANDOVER_AUDIT.json',{'timestamp':now,'status':'CREATIVE_IDENTITY_SOURCE_REVIEW_AND_UNEXECUTED_MAPPING_TEMPLATE_READBACK_PASS','files':[{'path':n,'sha256':sha(n)} for n in paths],'testExecutions':0,'nativeActions':0,'fullGoalComplete':False,'secondBrainSynced':False})
assert all(sha(v['path'])==v['sha256'] for v in load(prefix+'_HANDOVER_AUDIT.json')['files'])
print(json.dumps({'status':'CREATIVE_IDENTITY_REVIEW_PASS','newFullReviews':4,'distinctFullReviews':170,'referenceHashesVerified':369,'auditedFiles':len(paths),'testExecutions':0,'nativeActions':0}))
