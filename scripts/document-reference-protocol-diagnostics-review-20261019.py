"""Record protocol source review and actual synthetic diagnostic reproductions."""
import hashlib
import json
import subprocess
from datetime import datetime,timezone
from pathlib import Path

root=Path(__file__).resolve().parents[1]
ref=root/'research/beat-twin'
prefix='docs/REFERENCE_PROTOCOL_DIAGNOSTICS_REVIEW_20261019'
now=datetime.now(timezone.utc).isoformat()
def load(name):return json.loads((root/name).read_text(encoding='utf-8-sig'))
def sha(name):return hashlib.sha256((root/name).read_bytes()).hexdigest()
def write(name,value):(root/name).write_text(value,encoding='utf-8',newline='\n')
def save(name,value):write(name,json.dumps(value,ensure_ascii=False,indent=2)+'\n')
assert not (root/(prefix+'.json')).exists(),'Review exists; do not repeat.'
catalog=load('docs/REFERENCE_REPOSITORY_REVIEW_CATALOG_20261012.json')
assert subprocess.check_output(['git','-C',str(ref),'rev-parse','HEAD'],text=True).strip()==catalog['commit']
assert not subprocess.check_output(['git','-C',str(ref),'status','--porcelain','--untracked-files=no'],text=True).strip()
prior=set(catalog['reviewedFilePaths'])
for n in ['REFERENCE_DOCUMENTATION_RUNTIME_REVIEW_20261018','REFERENCE_CONSTRUCTION_MIDI_DEPLOYMENT_REVIEW_20261018','REFERENCE_PERSISTENCE_ACCEPTANCE_REVIEW_20261018','REFERENCE_HOST_PROVENANCE_REVIEW_20261019','REFERENCE_MIDI_TARGET_BOUNDARIES_20261019','REFERENCE_MIX_TRANSPORT_TEST_REVIEW_20261019']:
 prior.update(v['path'] for v in load('docs/'+n+'.json')['reviewedFiles'])
assert len(prior)==155
files={v['path']:v for v in catalog['files']}
assert len(files)==369 and all(sha('research/beat-twin/'+n)==v['sha256'] for n,v in files.items())
reviewed=['tests/protocol-smoke.test.ts','tests/local-bitwig-relay.test.ts','tests/read-only-smoke.test.js',
 'tests/session-inspect.test.js','tests/mcp-diagnostics.test.ts','tests/bitwig-web-bridge.test.ts','tests/tool-registry.test.ts']
assert len(set(reviewed)-prior)==7
probe_name='docs/REFERENCE_READINESS_POLICY_PLATFORM_PROBE_20261019.json';probe=load(probe_name)
assert probe['syntheticDiagnosticCases']==5 and probe['networkAttempts']==probe['subprocessAttempts']==probe['nativeCalls']==0
assert sum(not v['classificationsAgree'] for v in probe['policyCases'])==2
proof={'timestamp':now,'status':'REFERENCE_PROTOCOL_DIAGNOSTICS_SOURCE_REVIEW_WITH_SYNTHETIC_POLICY_PLATFORM_PROBE',
 'referenceCommit':catalog['commit'],'freshUpstreamFetch':False,'referenceTrackedFilesHashVerified':369,'referenceCheckoutClean':True,
 'reviewedFiles':[dict(**files[n],reviewStatusThisBatch='COMPLETE_CONTENT_REVIEW_FOR_THIS_FILE') for n in reviewed],
 'newlyReviewedFiles':7,'cumulativeDistinctFullContentReviews':162,'fullRepositoryReviewComplete':False,
 'diagnosticProbe':{'path':probe_name,'sha256':sha(probe_name),'actualSyntheticCases':5,'policyMismatches':2,'networkAttempts':0,'subprocessAttempts':0,'nativeCalls':0},
 'findings':[
 {'id':'READINESS_POLICY_MASK_DRIFT','classification':'REFERENCE_DEFECT_REPRODUCED_OFFLINE','evidence':probe_name,'result':'With all readiness layers injected as successful, midi_write/audio_capture are enabled by canonical diagnostics but readiness reports ready_read_only. Transport control reports ready_write_policy_enabled. Not an own-server failure or authorization.'},
 {'id':'WINDOWS_PROCESS_TEST_ASSUMPTION','classification':'REFERENCE_PLATFORM_TEST_LIMITATION','evidence':probe_name,'result':'Explicit win32 returns unknown without calling injected Linux table; explicit linux reads fixture and reports process_not_running. Existing test omits platform override, so its Linux-specific expectation is not portable.'},
 {'id':'TCP_IS_NOT_G0','classification':'SOURCE_EVIDENCE_BOUNDARY','evidence':'tests/protocol-smoke.test.ts','result':'Synthetic local server/FakeSocket tests framing/fragmentation/timeout/reconnect/TCP-connected scope. TCP listener, ping or recovery alone does not verify actual loaded Build/UUID/project/root/ownership or unknown write outcome.'},
 {'id':'RELAY_REPLACEMENT_NOT_WRITE_RECOVERY','classification':'SOURCE_EVIDENCE_BOUNDARY','evidence':'tests/local-bitwig-relay.test.ts','result':'In-process fake controller tests request-ID remapping, disconnect rejection/no replay and replacement ping. Successful replacement ping does not establish native instance continuity, settle an old write or authorize cleanup.'},
 {'id':'CONFIG_NAME_LIST_NOT_SCHEMA_OR_RUNTIME','classification':'SOURCE_EVIDENCE_BOUNDARY','evidence':'tests/mcp-diagnostics.test.ts','result':'Tests explicitly daw_checked=false; supplied name-list comparison ignores descriptions/schemas and cannot certify current live client cache or arguments. Windows skips /dev/null test; no Windows coverage inferred from historical totals.'},
 {'id':'WEB_CONFIRMATION_IS_SOURCE_CONTRACT','classification':'SOURCE_EVIDENCE_BOUNDARY','evidence':'tests/bitwig-web-bridge.test.ts','result':'Injected calls verify exact action-confirmation string/policy and successful response shape; no rendered browser, actual person, native transport change or personal project safety proved.'},
 {'id':'SESSION_READS_ARE_BOUNDED_SEQUENTIAL','classification':'SOURCE_EVIDENCE_BOUNDARY','evidence':'tests/session-inspect.test.js','result':'Ten injected read surfaces cover observed snapshot projection, not an atomic project identity or complete track/clip content state.'},
 {'id':'DISCOVERY_NOT_HOST_CAPABILITY','classification':'SOURCE_EVIDENCE_BOUNDARY','evidence':'tests/tool-registry.test.ts','result':'Historical schema digest, tool pagination, wrapper validation/revocation and InMemory dispatch establish registry behavior. Annotation and enabled write policy are not safe-target or human authorization proofs.'},
 ],'referenceTestSuitesExecutedThisBatch':0,'ownProductTestsExecutedThisBatch':0,'actualSyntheticDiagnosticCases':5,'productSourceChanges':0,'referenceSourceChanges':0,'builds':0,'dependenciesInstalled':0,'nativeActions':0,'personalWorkReadyConfirmed':False,'secondBrainSynced':False,'fullGoalComplete':False}
save(prefix+'.json',proof)
write(prefix+'.md',"""# Referenz: Protokoll, Verbindungsbereitschaft und Diagnose

19.10.2026. Sieben weitere Testdateien vollständig gelesen, kumulativ162/369 Vollreviews;207 Dateien außerhalb dieser Liste. Alle369 Kataloghashes passend, Referenzcheckout unverändert am gepinnten Commit360cca5eebd0d898b79e3bfc3a8ef0503b059f34. Kein frischer Upstreamabruf und kein Referenzsuite-Replay.

## Tatsächlich reproduzierte Referenzbefunde

Fünf synthetische Diagnosefälle wurden mit den echten exportierten Referenzfunktionen ausgeführt. Socket.connect/fetch und Subprozessfunktionen waren vor Import gesperrt;0Netzwerkversuche,0Subprozessversuche,0nativeCalls. Sämtliche Readiness-Layer kamen aus expliziten Fakefunktionen, keine Windows-Prozess- oder Bitwig-Abfrage.

1. Nur midi_write oder nur audio_capture: zentrale MCP-Diagnose meldet selective-writes und die aktivierte Klasse; hasEnabledWritePolicy und Readiness melden dagegen false/ready_read_only. Der alte Readiness-Maskensatz enthält diese beiden inzwischen vorhandenen Klassen nicht. Kontrollfall transport wird richtig erkannt. Zwei konkrete Referenz-Fehlklassifikationen, kein eigener Produktfehler.
2. Explizites win32 liefert unknown/unsupported_platform, ohne die injizierte Linux-Prozesstabelle zu lesen. Explizites linux liest dieselbe Tabelle und liefert process_not_running. Der vorhandene Test injiziert die Linux-Tabelle ohne platform:linux; seine Erwartung gilt nicht plattformübergreifend. Nicht als tatsächliche Abwesenheit von Bitwig interpretieren.

Rohbeleg: REFERENCE_READINESS_POLICY_PLATFORM_PROBE_20261019.json. Fremden Code nicht verändert; keinen Diagnose-CLI oder Referenzrelay gestartet.

## Grenzen der gelesenen Tests

Protokoll- und Relaytests benutzen lokale Testserver, FakeSocket und künstlichen Controller. Sie prüfen4Byte-Frames, Antwortzuordnung, Fragmentierung, Timeout, Verbindungsersatz und Nicht-Wiederholung eines verlorenen Writes. Ein neuer Ping beweist keine frühere Writewirkung, Build-/Instanzkontinuität oder eigene Projektbindung. Diese Tests wurden nur gelesen, nicht neu ausgeführt.

Readiness-Tests trennen Prozess/TCP/Protokoll/MCP, bleiben aber injizierte Layer. MCP-Konfigurationsdiagnose kennzeichnet daw_checked=false und vergleicht eingereichte Toolnamen; Beschreibungen und Schemas werden dabei bewusst ignoriert. Namegleichheit ist kein Schema-/Runtime-/Livecachebeleg. Der /dev/null-Test ist unter Windows ausdrücklich übersprungen.

Session-Inspektion kombiniert zehn sequenzielle Fakeantworten, keinen atomaren Projektzustand. Web-Bridge-Tests prüfen eine exakte Bestätigungszeichenfolge und Policy gegen injizierte Calls; sie beweisen weder reale menschliche Freigabe noch Browser-/DAW-Wirkung. Registry/SDK/InMemory-Tests prüfen Namen, Schemas und Dispatch, keine native Fähigkeit.

## Eigene Fortsetzung

Den Referenz-Readinessstatus nicht als eigenes G0 oder als persönliche TEST-Bestätigung verwenden. Nach Freigabe immer eigene frische Build-/UUID-/Projekt-/Root-/Schutzprüfung. Nach Reconnect ein verlorener Write weiter UNKNOWN; kein Retry/Undo/automatisches Cleanup. Die aktuelle3952er Suite und Kandidatcc53b7 bleiben unverändert; kein Build oder installierter/nativer Nachweis entsteht durch diese Referenzproben. Fallbeleg-Vorlage und Produktionsplan wurden um die Diagnosegrenze ergänzt. Aktive Dokumente gezielt aktualisiert, keine neue Statuschronik an alle Dateien angehängt. Vault-Synchronisation bleibt ausstehend.
""")
pointer={'proof':prefix+'.json','sha256':sha(prefix+'.json'),'newlyReviewed':7,'cumulativeDistinct':162,'actualSyntheticDiagnosticCases':5,'nativeEvidenceTransferred':False}
plan_name='docs/MUSIC_MVP_NATIVE_ACCEPTANCE_PLAN_20261018.json';plan=load(plan_name)
assert not plan['executable'] and not plan['nativeActionsAllowed'] and not plan['personalWorkReadyConfirmed']
plan['referenceProtocolDiagnosticsReview']=pointer
plan['referenceReadinessNotOwnG0']={'canonicalPolicyAndLegacyReadinessMayDisagree':True,'linuxFixtureNotWindowsProcessProof':True,'reconnectedPingDoesNotResolveUnknown':True,'referenceDiagnosticDoesNotGrantNativePermission':True}
template='docs/MUSIC_MVP_NATIVE_CASE_EVIDENCE_TEMPLATE_20261019.json';t=load(template)
t['rules'].append('A TCP listener, ping, supplied tool-name list or legacy readiness classification is not G0/build/project/ownership proof; a successful reconnect does not resolve an earlier UNKNOWN write.')
save(template,t);plan['nativeCaseEvidenceTemplate']['sha256']=sha(template);save(plan_name,plan)
for n in ['docs/REFERENCE_CURRENT_191_COMPARISON_20261018.json','docs/REFERENCE_TOOL_COMPARISON.json']:
 comp=load(n);comp['protocolDiagnosticsReview']=pointer;comp['referenceRepositoryReview']['currentContentReviewLedger'].update(latestReview=prefix+'.json',newlyReviewedFilesThisBatch=7,cumulativeDistinctFullContentReviews=162);save(n,comp)
checkpoint='docs/STATUS_WIRE_CLUSTER_CURRENT_CHECKPOINT_20261016.json';c=load(checkpoint)
assert c['documentationFormat']=='consolidated-current-v1' and not c['personalWorkReadyConfirmed']
modified=[]
for name,before,after in [
 ('HANDOVER.md','155unterschiedliche Vollreviews,214Dateien','162unterschiedliche Vollreviews,207Dateien'),
 ('PROGRESS.md','Vergleich155/369','Vergleich162/369'),
 ('CAPABILITY_MATRIX.md','BeatTwin155/369','BeatTwin162/369'),
 ('docs/second-brain-pending/g5-observer-budget-20261015/PROGRESS.md','155/369','162/369')]:
 s=(root/name).read_text(encoding='utf-8');assert before in s;write(name,s.replace(before,after));modified.append(name)
progress='PROGRESS.md';s=(root/progress).read_text(encoding='utf-8');s=s.replace('## Noch nicht erreicht','- Referenzdiagnose mit fünf synthetischen Fällen geprüft: zwei Policy-Fehlklassifikationen und eine Windows-/Linux-Testgrenze belegt,0Netzwerk-/Subprozessversuche. Details: [Protokollreview]('+(root/(prefix+'.md')).as_posix()+').\n\n## Noch nicht erreicht');write(progress,s)
handover='HANDOVER.md';s=(root/handover).read_text(encoding='utf-8');s=s.replace('## Historie und Pflege','Referenz-Readiness ist kein eigenes G0: midi_write/audio_capture werden dort falsch als read-only klassifiziert, Prozessfixture ist Linux-spezifisch. Reconnect/Ping klärt keinen UNKNOWN-Write. [Details]('+(root/(prefix+'.md')).as_posix()+').\n\n## Historie und Pflege',1);write(handover,s)
c.update(timestamp=now,referenceProtocolDiagnosticsReview=pointer,nativeCaseEvidenceTemplate=plan['nativeCaseEvidenceTemplate'])
c['referenceComparison']['jsonSha256']=sha('docs/REFERENCE_CURRENT_191_COMPARISON_20261018.json')
c['previousDocumentationAudit']=c['latestDocumentationAudit'];c['latestDocumentationAudit']=prefix+'_HANDOVER_AUDIT.json'
c['goalContinuationAudit']={'previousTurn':'progress','currentTurn':'progress','evidence':'Seven complete reference test reviews and five actual network/process-blocked diagnostic probes:two policy misclassifications and platform limit reproduced;current summaries and native evidence guards updated.'}
for v in c['documents']:v['sha256']=sha(v['path'])
c['handoverSha256']=sha(c['handover']);save(checkpoint,c)
paths=list(dict.fromkeys(modified+[prefix+'.md',prefix+'.json',probe_name,'scripts/probe-reference-readiness-policy-platform-20261019.mjs',plan_name,template,checkpoint,'docs/REFERENCE_CURRENT_191_COMPARISON_20261018.json','docs/REFERENCE_TOOL_COMPARISON.json',str(Path(__file__).relative_to(root)).replace('\\','/')]))
save(prefix+'_HANDOVER_AUDIT.json',{'timestamp':now,'status':'PROTOCOL_DIAGNOSTIC_REVIEW_AND_SYNTHETIC_PROBE_HANDOVER_PASS','files':[{'path':n,'sha256':sha(n)} for n in paths],'syntheticDiagnosticCases':5,'referenceTestSuitesRerun':0,'productTestsRerun':0,'nativeActions':0,'fullGoalComplete':False,'secondBrainSynced':False})
assert all(sha(v['path'])==v['sha256'] for v in load(prefix+'_HANDOVER_AUDIT.json')['files'])
print(json.dumps({'status':'REFERENCE_PROTOCOL_DIAGNOSTICS_REVIEW_PASS','additionalFullReviews':7,'distinctFullReviews':162,'syntheticCasesExecuted':5,'policyMismatches':2,'networkAttempts':0,'subprocessAttempts':0,'nativeActions':0,'changedCurrentDocuments':4,'auditedFiles':len(paths)}))
