"""Keep in-progress versus completed offline evidence separate; no native access."""
from pathlib import Path
import copy
import datetime
import hashlib
import json
import re

root=Path(__file__).resolve().parent.parent
load=lambda name:json.loads((root/name).read_text(encoding='utf-8-sig'))
sha=lambda name:hashlib.sha256((root/name).read_bytes()).hexdigest()
def text(name,value):
 (root/name).write_text(value,encoding='utf-8',newline='\n')
def save(name,value):text(name,json.dumps(value,ensure_ascii=False,indent=2)+'\n')
now=datetime.datetime.now(datetime.timezone.utc).isoformat()
prefix='SCOPE_TERMINAL_20261019'
prepared='docs/SCOPE_TERMINAL_PACKAGE_PREPARED_20261019.json'
final='docs/SCOPE_TERMINAL_FINAL_OFFLINE_VERIFIED_20261019.json'
report_name='docs/SCOPE_TERMINAL_CURRENT_CANDIDATE_PREFLIGHT_20261019.json'
p=load(prepared);status=load('docs/'+prefix+'_VALIDATION_STATUS.json')
assert status['status'] in ['RUNNING','COMPLETE_PASS','COMPLETE_FAIL']
complete=status['status']=='COMPLETE_PASS'
f=load(final) if complete else None
if complete:
 assert f['candidateBuildId']==p['candidateBuildId'] and f['nodeTests']['pass']==3952 and f['frozen']['files']>0
assert all(sha(v['path'])==v['sha256'] for v in p['sourceTree'])
baseline='docs/SCOPE_HANDOFF_FINAL_OFFLINE_VERIFIED_20261018.json'
b=load(baseline);owner=load('docs/SCOPE_TERMINAL_VALIDATION_OWNER_20261019.json')
checkpoint='docs/STATUS_WIRE_CLUSTER_CURRENT_CHECKPOINT_20261016.json'
c=load(checkpoint);assert not c['personalWorkReadyConfirmed']
assert c.get('documentationFormat')!='consolidated-current-v1', 'Historical append-style updater retired after documentation consolidation; update current purpose-specific documents and checkpoint deliberately.'
findings='docs/SCOPE_TERMINAL_INHERITANCE_FINDINGS_20261019.md'
state=('3.952/3.952 Tests vollständig bestanden, Exit0; Kandidat eingefroren. Kein Prüflauf mehr abzuwarten.' if complete else 'Gesamtlauf noch ohne terminales PASS. Erwartete3.952 sind keine bestandene Testzahl. Lauf nicht erneut starten; Prozessidentität und Status prüfen.')
block=f"""<!-- scope-terminal-inheritance-current:start -->
### Aktuell: Terminale Inventurfehler abgesichert (19.10.2026)

Zusätzliche Offline-Regression: fünf fehlende Sperren im Inventur-Hilfsmodul reproduziert (9Tests:4PASS/5FAIL vor Fix). Fehler während Kind-Sampling und fehlende Projektbereitschaft sperren nun den eigenen sowie alle aktiven Elternanker derselben Bridge dauerhaft; ein vorverankerter fremder Kindanker darf nicht unter einen anderen Elternanker eintreten. Andere Bridges und reine lokale Eingabefehler bleiben getrennt. Öffentlicher Batch stoppte den untersuchten Kindfehler bereits vor dem Fix; keine neue native Fehlwirkung oder Erklärung des Nachbarnotenfehlers behauptet.

Ein Produktmodul `src/inventory-scope.mjs` geändert, neun neue Tests. Gezielte Gruppe80/80PASS;487 SyntaxmodulePASS. {state} Neuer Kandidat`{p['candidateBuildId']}` / ArchivSHA`{p['archiveSha256']}`.501 Java-Klassen bytegleich übernommen, kein Java-Vollbuild.191 unveränderte Verträge/1228 Varianten, sechs lokale SDK-Aufträge/0Bridgecalls; native191NOT_TESTED/0FULL. Letzter vorheriger Vollnachweis1a3315 mit3943PASS/793 eingefrorenen Dateien bleibt erhalten.

Native Bereitschaftsbestätigung weiterhin ausstehend;0nativeRPCs/UI-/Bitwig-/Host-/Projektaktionen/Installationen. New1 und alle persönlichen Projekte geschützt. Erst nach vollständigem Kandidatennachweis und ausdrücklicher Bereitschaft frisches lesendes G0. UNKNOWN ohne Retry/Undo/Reset/Cleanup. Save/Arranger/exakte Onsets und historische Dauerursache offen. Details `{findings}`. Vier Second-Brain-Pending-Dateien aktuell, Vault nicht synchronisiert. Frühere Statusblöcke darunter sind Historie; Gesamtziel unvollständig.
<!-- scope-terminal-inheritance-current:end -->"""
paths=[v['path'] for v in c['documents']]+['docs/G2_G4_G5_GROUP_HANDOVER_20261018.md','docs/BITWIG_SKILL_NATIVE_FINDINGS_20261018.md','docs/MUSIC_MVP_DIRECT_NATIVE_READINESS_20261018.md','docs/MUSIC_MVP_20261025.md']
for name in dict.fromkeys(paths):
 s=(root/name).read_text(encoding='utf-8-sig');pattern=r'<!-- scope-terminal-inheritance-current:start -->.*?<!-- scope-terminal-inheritance-current:end -->'
 text(name,re.sub(pattern,lambda _:block,s,count=1,flags=re.S) if re.search(pattern,s,re.S) else block+'\n\n'+s)
text(findings,f"""# Terminale Scope-Vererbung: Diagnose und Regression

19.10.2026 (Prüfstart18.10.22:05UTC). Kein nativer Bitwig-Zugriff.

## Ausgangszustand

1a3315 ist mit3943 Tests und793 eingefrorenen Dateien belegt. Sein öffentlicher Batch beendet den untersuchten fehlerhaften Kindleser bereits, ohne Folgeschritt oder weiteren Read. Der Scope-Helfer selbst setzte bei unvollständigem Kind-Sampling (Rootdrift, Lesefehler) den Eltern-Latch nicht. Ein vollständiger Ankervergleich sperrte nur den nächsten Elternanker. PROJECT_NOT_READY sperrte einen bestehenden eigenen Scope nicht dauerhaft, und run() prüfte einen vorher außerhalb angelegten Kindanker nicht gegen den aktuellen Elternanker. Keine behauptete neue native Fehlwirkung; kein Nachweis der historischen Notendauerursache.

## Reproduktion und Korrektur

Baseline: docs/SCOPE_TERMINAL_INHERITANCE_BASELINE_20261019.json/.log, tatsächlicher Node-Exit1:9Tests,4PASS/5FAIL. Nach minimaler Korrektur ausschließlich in src/inventory-scope.mjs:80/80 Tests der gezielten Gruppe bestanden. Neun neue Testfälle prüfen Rootdrift während Sampling, ungewissen Getter, mehrere Elternanker, Bereitschaftsverlust, vorverankerten fremden Kindanker, fremde Bridge, harmlose Eingabeablehnung, stabilen Normalfall und den öffentlichen Batch-Abbruch. Keine Remote- oder persönlichen Daten; Services vollständig synthetisch.

Matching-Bridge-Invalidierung durchläuft alle aktiven Vorfahren. Jede Sampling-Ausnahme wird für diesen Scope und dessen aktive passende Vorfahren terminal, ohne ursprünglichen Fehlercode umzuschreiben. run() prüft den geerbten Anker vor Eintritt in den Handler. Reine Handler-Eingabefehler ohne Scope-Sampling sperren nichts automatisch. Kein globaler Verbindungs-Latch und keine behauptete atomare Projektsicht.

## Paket und Prüfung

Kandidat{p['candidateBuildId']}; Archiv{p['archiveSha256']}.409 Produkt-/Lockdateien,501 exakt übernommene Java-Klassen,507 Archiveinträge; ausschließlich build-info.json im Archiv geändert. Java-Basis97df,148 historische Test-Main-Befehle; keine erneute direkte Java-Build-Ausführung.191 gleiche SDK-Verträge/1228 Varianten. Sechs aktuelle InMemory-SDK-Aufträge und vier lokale Dateihelfer,0Bridgecalls, keine vollständige Insert- oder Klangprüfung.487 SyntaxmodulePASS. {state}

Prüfprozess{status['processId']}, Status docs/{prefix}_VALIDATION_STATUS.json; Rohlog docs/{prefix}_FULL_NODE.log. Prozessbeobachtung getrennt in SCOPE_TERMINAL_VALIDATION_OWNER_20261019.json; Statusdatei allein beweist keine Aktivität. Vorherigen Kandidaten, Logs und UNKNOWN-Historie erhalten. Keine Java-Neukompilierung oder native Installation.

## Fortsetzung und Grenzen

Native Bereitschaft fehlt weiterhin. New1/andere persönliche Projekte nicht abgefragt oder verändert; kein automatisches Schließen, Speichern, Undo oder Cleanup. Erst terminaler vollständiger Kandidatennachweis, genaue lesende Dateiprüfung und ausdrückliche Bereitschaft, dann G0. Native191NOT_TESTED/0FULL; Gesamtziel bleibt offen. Nachbarnotenursache, exakte Onsetmessung, native Arranger-Platzierung und sichere Save-/Reopen-Wirkung unbewiesen. Second-Brain-Pending aktualisiert; Vault nicht synchronisiert.
""")
c.setdefault('scopeTerminalPreviousCheckpoint',{k:copy.deepcopy(c.get(k)) for k in ['candidateBuildId','archiveSha256','frozenCandidate','currentDevelopmentSourceProof','nodeTests','controlledNativeCandidateCheck','currentHostEvidence']})
c.update(timestamp=now,status='SCOPE_TERMINAL_FULL_NODE_PASS_FROZEN_NATIVE_CONFIRMATION_PENDING' if complete else 'SCOPE_TERMINAL_TARGETED_PASS_FULL_NODE_VALIDATION_RUNNING',phase='FINAL_OFFLINE' if complete else 'FULL_NODE_VALIDATION',candidateBuildId=p['candidateBuildId'],archiveSha256=p['archiveSha256'],archiveBytes=p['archiveBytes'],currentDevelopmentSourceProof=final if complete else prepared,currentDevelopmentPackageValidationComplete=complete,currentProductMatchesNewFrozenCandidate=complete,candidateInstalled=False,candidateLoaded=False,candidateNativeBaselineVerified=False,candidateInstallationEligible=False,frozenCandidate=f['frozen'] if complete else None,validationRunning=not complete and status['status']=='RUNNING',validationOwnerPid=None if complete else status['processId'],validationOwnerLastVerifiedAt=owner['observedAt'],validationOwnerObservedAlive=owner['ownerAlive'],validationProcessWitness='docs/SCOPE_TERMINAL_VALIDATION_OWNER_20261019.json',nodeTests=f['nodeTests'] if complete else None,nodeTestsPlanned=3952,syntaxModules=487,fullBuildStatus='FULL_NODE_PASS_JAVA_CLASSES_REUSED_NO_JAVA_RECOMPILE' if complete else 'FULL_NODE_RUNNING_JAVA_CLASSES_REUSED',currentHostEvidence='docs/SCOPE_TERMINAL_20261019_HOST_EVIDENCE.json',currentHostEvidenceSha256=sha('docs/SCOPE_TERMINAL_20261019_HOST_EVIDENCE.json'),toolContractsProof='docs/SCOPE_TERMINAL_20261019_CONTRACTS.json',currentHostCountsScope='Current cc53b7 local SDK/file/dry-plan partial evidence only; native191NOT/0FULL.')
c['previousFullyValidatedCandidate']={'candidateBuildId':b['candidateBuildId'],'proof':baseline,'frozen':b['frozen'],'nodeTests':b['nodeTests'],'terminalScopeHelperGapsRecorded':True}
c['validationExitCode']=status['exitCode']
c['developmentSourceDigest']=p['candidateBuildId']
c['validationStatusFile']='docs/'+prefix+'_VALIDATION_STATUS.json'
c['validationRunSelection']='docs/SCOPE_TERMINAL_VALIDATION_RUN_SELECTION_20261019.json'
c['validationNodeTests']=f['nodeTests'] if complete else None
c['validationMethod']='SINGLE_FULL_NODE_PASS_REUSED_BYTE_IDENTICAL_JAVA' if complete else 'FULL_NODE_RUNNING_REUSED_BYTE_IDENTICAL_JAVA'
c['lastCompletedValidationOwnerPid']=status['processId'] if complete else None
c['validationProcessId']=None if complete else status['processId']
c['previousSdkOfflineFunctionalEvidenceBeforeScopeTerminal']=copy.deepcopy(c.get('currentSdkOfflineFunctionalEvidence')) if 'previousSdkOfflineFunctionalEvidenceBeforeScopeTerminal' not in c else c['previousSdkOfflineFunctionalEvidenceBeforeScopeTerminal']
c['currentSdkOfflineFunctionalEvidence']={'path':c['currentHostEvidence'],'sha256':c['currentHostEvidenceSha256'],'candidateBuildId':p['candidateBuildId'],'actualSdkToolCalls':6,'localHelperCalls':4,'bridgeCalls':0,'nativeAcceptanceTransferred':False}
c['scopeTerminalInheritance']={'findings':findings,'newNodeTests':9,'baselinePass':4,'baselineFail':5,'targetedPass':80,'changedProductFiles':['src/inventory-scope.mjs'],'fullValidationComplete':complete,'nativeVerified':False,'publicBatchAlreadyStoppedChildFailure':True,'causeOfHistoricalDurationBugProven':False}
instrument_name='docs/MUSIC_MVP_INSTRUMENT_GROUP_PREPARED_PLAN_20261018.json';instrument=load(instrument_name)
instrument.setdefault('preScopeTerminalBinding',{'candidateBuildId':instrument['candidateBuildId'],'currentCandidateProof':instrument['currentCandidateProof'],'sha256':sha(instrument_name)})
instrument.update(candidateBuildId=p['candidateBuildId'],currentCandidateProof=final if complete else prepared,candidateValidationComplete=complete,candidateInstalled=False)
instrument['currentSdkLocalSourceEvidence'].update(path=c['currentHostEvidence'],sha256=c['currentHostEvidenceSha256'],candidateBuildId=p['candidateBuildId'])
instrument['currentLocalFileRefresh'].update(toolContractProof=c['toolContractsProof'],toolContractProofFileSha256=sha(c['toolContractsProof']))
save(instrument_name,instrument)
c['instrumentGroupCurrentPreparation'].update(candidateBuildId=p['candidateBuildId'],planSha256=sha(instrument_name),refreshProof=c['currentHostEvidence'])
plan_name='docs/MUSIC_MVP_NATIVE_ACCEPTANCE_PLAN_20261018.json';plan=load(plan_name)
assert not plan['executable'] and not plan['nativeActionsAllowed'] and not plan['personalWorkReadyConfirmed']
plan.setdefault('preScopeTerminalCandidate',{'buildId':plan['candidateBuildId'],'proof':plan['candidateOfflineProof'],'frozen':plan['candidateFrozen']})
plan.update(candidateBuildId=p['candidateBuildId'],candidateArchiveSha256=p['archiveSha256'],candidateOfflineProof=final if complete else prepared,candidateValidationComplete=complete,candidateFrozen=f['frozen'] if complete else None,candidateInstalled=False,candidateNativeAccepted=False,candidateInstallationEligible=False,toolContractsProof=c['toolContractsProof'],toolContractsFileSha256=sha(c['toolContractsProof']),directFoundationProof=c['currentHostEvidence'],currentFunctionalSdkEvidence=c['currentHostEvidence'])
plan['scopeTerminalDevelopmentHold']={'fullValidationComplete':complete,'nativeReadinessPending':True,'findings':findings,'noNativePermissionInferred':True}
plan['instrumentGroupCurrentPreparation']=copy.deepcopy(c['instrumentGroupCurrentPreparation'])
for stage in plan['priorities']:
 if stage['id']=='P3':stage.update(planSha256=sha(instrument_name),planCandidateBuildId=p['candidateBuildId'])
save(plan_name,plan)
if (root/report_name).exists():
 check=load(report_name);assert check['buildId']==p['candidateBuildId']
 c['controlledNativeCandidateCheck']={'script':check['checkerScript'],'scriptSha256':sha(check['checkerScript']),'report':report_name,'reportSha256':sha(report_name),'status':check['status'],'installed':False,'nativeVerified':False}
else:
 c['controlledNativeCandidateCheck']={'status':'SUPERSEDED_PENDING_NEW_FROZEN_VALIDATION','previousCheck':'docs/SCOPE_HANDOFF_CURRENT_CANDIDATE_PREFLIGHT_20261018.json','previousCandidateNotRelabelled':True,'nativeVerified':False}
plan['controlledNativeCandidateCheck']=copy.deepcopy(c['controlledNativeCandidateCheck'])
for stage in plan['priorities']:
 if stage['id']=='P0':stage['offlinePreparationCheck']=report_name
plan['offlinePreparationGuards']['candidateCheckCurrentStatus']=c['controlledNativeCandidateCheck']['status']
plan['offlinePreparationGuards']['candidateAndPlanCheck']=report_name
save(plan_name,plan)
release_name='docs/NATIVE_CONDITIONAL_RELEASE_PREFLIGHT_20261018.json';release=load(release_name)
release.setdefault('preScopeTerminalCandidate',copy.deepcopy(release['candidate']))
release.update(timestamp=now,candidate={'buildId':p['candidateBuildId'],'archiveSha256':p['archiveSha256'],'archiveBytes':p['archiveBytes'],'offlineProof':final if complete else prepared,'fullValidationComplete':complete,'offlineTestsPassed':3952 if complete else None,'targetedTestsPassed':80,'installed':False,'nativeVerified':False},offlinePreparation=copy.deepcopy(c['controlledNativeCandidateCheck']))
release['additionalOfflineProductionPreparation']=copy.deepcopy(c['instrumentGroupCurrentPreparation'])
release['proposedAfterExplicitConfirmation']=[s.replace('1a3315 archive','cc53b7 archive') for s in release['proposedAfterExplicitConfirmation']]
save(release_name,release)
if complete:
 for name in ['docs/REFERENCE_CURRENT_191_COMPARISON_20261018.json','docs/REFERENCE_TOOL_COMPARISON.json']:
  comp=load(name)
  comp.setdefault('preScopeTerminalContractBinding',{k:copy.deepcopy(comp[k]) for k in ['candidateBuildId','candidateProof','toolContractsProof','localNodeTests']})
  comp.update(candidateBuildId=p['candidateBuildId'],candidateProof=final,toolContractsProof=c['toolContractsProof'],localNodeTests=3952,timestamp=now)
  for row in comp['rows']:
   for mapping in row['currentLocalComparison'].get('mappings',[]):
    mapping.setdefault('preScopeTerminalBuildId',mapping['candidateBuildId']);mapping['candidateBuildId']=p['candidateBuildId']
  comp['scopeTerminalContractRefresh']={'contractsUnchanged':True,'nativeEvidenceTransferred':False,'newSemanticReview':False}
  save(name,comp)
 c['referenceComparison']['candidateBuildId']=p['candidateBuildId']
 c['referenceComparison']['jsonSha256']=sha('docs/REFERENCE_CURRENT_191_COMPARISON_20261018.json')
audit='docs/SCOPE_TERMINAL_20261019_HANDOVER_AUDIT.json'
c.setdefault('preScopeTerminalDocumentationAudit',c['latestDocumentationAudit']);c['latestDocumentationAudit']=audit
c['goalContinuationAudit']={'previousTurn':'progress','currentTurn':'progress','evidence':'Five primitive terminal-latch gaps reproduced and corrected;80 targeted tests pass; single full Node runner terminal.' if complete else 'Five primitive terminal-latch gaps reproduced and corrected;80 targeted tests pass; single full Node runner live at separately recorded observation.'}
for entry in c['documents']:entry['sha256']=sha(entry['path'])
c['handoverSha256']=sha(c['handover']);save(checkpoint,c)
files=list(dict.fromkeys(paths+[checkpoint,findings,prepared,plan_name,instrument_name,release_name,'docs/'+prefix+'_VALIDATION_STATUS.json','docs/SCOPE_TERMINAL_VALIDATION_OWNER_20261019.json',str(Path(__file__).relative_to(root)).replace('\\','/')]))
if complete:files.append(final)
if (root/report_name).exists():
 files.extend([report_name,'scripts/check-controlled-native-candidate-20261019.mjs','scripts/prepare-controlled-scope-terminal-checker-20261019.py','docs/REFERENCE_CURRENT_191_COMPARISON_20261018.json','docs/REFERENCE_TOOL_COMPARISON.json'])
save(audit,{'timestamp':now,'status':'TERMINAL_HANDOVER_HASH_READBACK_PASS' if complete else 'RUNNING_HANDOVER_HASH_READBACK_PASS_NOT_FULL_TEST_PASS','files':[{'path':name,'sha256':sha(name)} for name in files],'fullValidationComplete':complete,'nativeActions':0,'personalWorkReadyConfirmed':False,'secondBrainSynced':False,'fullGoalComplete':False})
# Runtime status and owner snapshots are allowed to advance after this audit.
assert all(sha(v['path'])==v['sha256'] for v in load(audit)['files'])
print(json.dumps({'status':load(audit)['status'],'candidateBuildId':p['candidateBuildId'],'targetedPass':80,'fullValidationComplete':complete,'filesReadBack':len(files),'nativeActions':0}))
