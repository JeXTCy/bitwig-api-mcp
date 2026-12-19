"""Reconcile mutable handovers with completed offline evidence; never touch Bitwig."""
import copy
import hashlib
import json
import re
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
NOW = datetime.now(timezone.utc).isoformat()


def load(name):
    return json.loads((ROOT / name).read_text(encoding="utf-8-sig"))


def sha(name):
    return hashlib.sha256((ROOT / name).read_bytes()).hexdigest()


def save(name, value):
    (ROOT / name).write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")


proof_name = "docs/SCOPE_HANDOFF_FINAL_OFFLINE_VERIFIED_20261018.json"
proof = load(proof_name)
assert sha(proof_name) == "19e3ec82655e64a8403234255f182042818de11a436d1081852fead0b9020455"
assert proof["nodeTests"] == {"tests": 3943, "pass": 3943, "fail": 0, "cancelled": 0, "skipped": 0, "todo": 0}
assert not (ROOT / "docs/SCOPE_HANDOFF_FINAL_HANDOVER_AUDIT_20261018.json").exists(), "Final handover already exists; inspect before updating."
assert proof["fullNodeValidation"]["status"] == "COMPLETE_PASS"
assert proof["nativeCalls"] == 0 and not proof["installed"]
build = proof["candidateBuildId"]
gate_name = "docs/SCOPE_HANDOFF_OS_ONLY_RELEASE_GATE_20261018.json"
gate = load(gate_name)
assert not gate["personalWorkReadyConfirmed"] and gate["nativeActions"] == 0
check_name = "docs/SCOPE_HANDOFF_CURRENT_CANDIDATE_PREFLIGHT_20261018.json"
check = load(check_name)
assert check["buildId"] == build and check["frozenManifestFilesVerified"] == 793
assert not check["authorizationGrantedByThisCheck"]
checkpoint_name = "docs/STATUS_WIRE_CLUSTER_CURRENT_CHECKPOINT_20261016.json"
c = load(checkpoint_name)
assert not c["personalWorkReadyConfirmed"]

block = f"""<!-- scope-handoff-fix-current:start -->
### Aktuell: Scope-Fix offline geprüft und eingefroren (18.10.2026)

Kandidat `{build}`: **3.943/3.943 Node-/SDK-/HTTP-Tests bestanden**, 486 Syntaxmodule und 409 Produkt-/Lockdateien geprüft; neun neue Regressionen (erste gezielte Gruppe 98/98). Kindinventuren übernehmen im Batch den ursprünglichen Projektanker; ein dazwischen wechselnder Root wird vor der Navigation abgewiesen. Separater Scope-Fehler, keine bewiesene Ursache des historischen Nachbarnotenfehlers. Geänderte Module: `src/inventory-scope.mjs`, `src/batch.mjs` im Entwicklungsbaum `release-candidates/note-preflight-evidence-20261010`.

Terminaler Ersatzlauf PID120892: COMPLETE_PASS/Exit0, beendet 21:43:05UTC; kein laufender Prüflauf und kein weiterer Start nötig. Der erste unterbrochene Lauf samt Teilprotokoll bleibt unverändert erhalten. 501 Java-Klassen bytegleich aus97df übernommen, kein neuer Java-Vollbuild; 148 Java-Test-Main-Befehle sind historische Basisnachweise. ArchivSHA `{proof['archiveSha256']}`, 793 eingefrorene Dateien; lesender Kandidatenprüfer bestanden. Ein Windows-Zeilenumbruchfehler ausschließlich in der Manifestdarstellung wurde mit gesichertem Original und unabhängigem Hashvergleich auf die vorgesehene LF-Darstellung korrigiert; Quellen, Archiv und finaler Prüfbeleg unverändert.

**Native Freigabe weiter ausstehend.** Die reine Windows-Beobachtung 21:51:36UTC zeigt laufende Bitwig-Komponenten und das unveränderte installierte13a-Archiv. Geöffnete Projekte und persönliche Arbeit wurden nicht nativ abgefragt; keine Bereitschaft bestätigt. New1 und alle persönlichen Projekte bleiben geschützt.0nativeRPCs/UI-/Host-/Bitwig-/Projektaktionen/Installationen. Neuer Kandidat nicht installiert/geladen/abgenommen; native Matrix191NOT_TESTED/0FULL. Sechs lokale SDK-Aufträge/0Bridgecalls belegen ausschließlich lokale Teilfunktionen (2PARTIAL/189NOT), keine native Abnahme.

Fortsetzung erst nach ausdrücklicher persönlicher TEST-Bereitschaft, dann Sicherheitsprüfung und frisches lesendes G0; begrenzte eigene Produktionsgruppen und unabhängige Doppelreadbacks. Instrumenten-Insert nur als einzelner Schritt im bestehenden `bitwig_batch` mit frischem `expectedScope`. UNKNOWN ohne Retry/Undo/Reset/Cleanup; Save-/Arranger-/exakte Onset- und Dauerursachenbelege bleiben offen.97df bleibt historische Baseline mit Scope-Lücke, nicht für neue schreibende Abnahme verwenden. Gesamtziel unvollständig. Details: `docs/SCOPE_HANDOFF_FIX_FINDINGS_20261018.md`, `{proof_name}`, `{check_name}`, `{gate_name}`. Vier Second-Brain-Pending-Dateien aktualisiert; Obsidian-Vault weiterhin nicht synchronisiert. Frühere Statusblöcke darunter sind Historie.
<!-- scope-handoff-fix-current:end -->"""
markdown = [d["path"] for d in c["documents"]]
markdown += ["docs/G2_G4_G5_GROUP_HANDOVER_20261018.md", "docs/BITWIG_SKILL_NATIVE_FINDINGS_20261018.md", "docs/MUSIC_MVP_DIRECT_NATIVE_READINESS_20261018.md", "docs/MUSIC_MVP_20261025.md"]
for name in dict.fromkeys(markdown):
    path = ROOT / name
    text = path.read_text(encoding="utf-8-sig")
    pattern = r"<!-- scope-handoff-fix-current:start -->.*?<!-- scope-handoff-fix-current:end -->"
    text = re.sub(pattern, lambda _: block, text, count=1, flags=re.S) if re.search(pattern, text, re.S) else block + "\n\n" + text
    path.write_text(text, encoding="utf-8", newline="\n")

findings_name = "docs/SCOPE_HANDOFF_FIX_FINDINGS_20261018.md"
findings = (ROOT / findings_name).read_text(encoding="utf-8-sig")
start = findings.index("Ein Ersatzlauf laeuft")
end = findings.index("## Schutz und Fortsetzung", start)
findings = findings[:start] + """Der einzige Ersatzlauf PID120892 ist terminal COMPLETE_PASS/Exit0:3.943/3.943 Tests,0FAIL/0CANCEL/0SKIP/0TODO,486 Syntaxmodule und409 Produkt-/Lockdateien. Alle9 neuen Regressionen stehen im Vollprotokoll. Abschluss21:43:05UTC; der Prozess ist beendet. VollprotokollSHA cad788fc82b28a8ca2414a5ce8f56f794a82316434357e9159174f0973710511. Kein weiterer Start oder Testwiederholung nötig.

Finalisierer hat Quellen,191 Verträge/1228 Varianten,501 übernommene Java-Klassen sowie793 eingefrorene Dateien geprüft. Finale Belege: SCOPE_HANDOFF_FINAL_OFFLINE_VERIFIED_20261018.json und SCOPE_HANDOFF_CURRENT_CANDIDATE_PREFLIGHT_20261018.json. Gefrorener Pfad: builds/scope-handoff-candidate-20261018-1a3315ab5a0f.

Ein anschließender unabhängiger Prüfer erkannte einen Manifest-Metadatenfehler: Python hatte unter Windows LF in CRLF umgewandelt, der deklarierte Hash bezog sich auf LF. Rohoriginal gesichert als SCOPE_HANDOFF_INITIAL_CRLF_MANIFEST_20261018.json; exakt dessen CRLF→LF-Normalisierung reproduzierte den deklarierten Hash68dd4aaf43784d782f52ed2bc249ec738310b16e564816e8558bcd3152f83333. Audit SCOPE_HANDOFF_MANIFEST_NEWLINE_REPAIR_20261018.json. Alle793 Einträge und Archiv unverändert, finaler Beleg weiter SHA19e3ec82655e64a8403234255f182042818de11a436d1081852fead0b9020455. Nur Manifestdarstellung berichtigt; kein erneuter Produktbuild oder Testlauf. Root-Finalisierer speichert jetzt explizit LF und prüft rücklesend; sein eingefrorener ursprünglicher Ausführungssnapshot bleibt als Historie unverändert.

""" + findings[end:]
findings = findings.replace("und noch nicht vollstaendig validiert", "aber vollständig offline validiert")
(ROOT / findings_name).write_text(findings, encoding="utf-8", newline="\n")

release_name = "docs/NATIVE_CONDITIONAL_RELEASE_PREFLIGHT_20261018.json"
r = load(release_name)
r["preScopeHandoffSnapshot"] = {k: copy.deepcopy(r[k]) for k in ["timestamp", "candidate", "osOnlyInspection", "offlinePreparation", "additionalOfflineProductionPreparation", "proposedAfterExplicitConfirmation"]}
r["timestamp"] = NOW
r["osOnlyInspection"] = {"observation": gate_name, "observedAt": gate["observedAt"], "processPresence": gate["processPresence"], "new1OpenState": "NOT_OBSERVED_NO_NATIVE_INSPECTION", "personalWorkSaved": "NOT_CONFIRMED", "noPersonalSafetyInferred": True}
r["candidate"] = dict(buildId=build, archiveSha256=proof["archiveSha256"], archiveBytes=proof["archiveBytes"], offlineProof=proof_name, offlineTestsPreviouslyPassed=3943, testsRepeatedThisPhase=0, frozenFilesReverified=793, productSourceFilesReverified=409, installed=False, nativeVerified=False)
r["proposedAfterExplicitConfirmation"] = [s.replace("97df archive", "1a3315 archive") for s in r["proposedAfterExplicitConfirmation"]]
current_check = dict(script=check["checkerScript"], scriptSha256=sha(check["checkerScript"]), report=check_name, reportSha256=sha(check_name), status=check["status"], genericInstallerMatchesCandidate=False, installed=False, nativeVerified=False)
r["offlinePreparation"] = current_check
r["additionalOfflineProductionPreparation"] = copy.deepcopy(c["instrumentGroupCurrentPreparation"])
save(release_name, r)

for name in ["docs/REFERENCE_CURRENT_191_COMPARISON_20261018.json", "docs/REFERENCE_TOOL_COMPARISON.json"]:
    d = load(name)
    assert d["localCount"] == 191 and d["beatTwinCount"] == 190
    d["scopeHandoffPreviousContractBinding"] = {k: copy.deepcopy(d[k]) for k in ["candidateBuildId", "candidateProof", "toolContractsProof", "localNodeTests"]}
    d.update(candidateBuildId=build, candidateProof=proof_name, toolContractsProof="docs/SCOPE_HANDOFF_20261018_CONTRACTS.json", localNodeTests=3943, timestamp=NOW)
    for row in d["rows"]:
        for mapping in row["currentLocalComparison"].get("mappings", []):
            mapping["previousCandidateBuildId"] = mapping["candidateBuildId"]
            mapping["candidateBuildId"] = build
    d["scopeHandoffContractRefresh"] = dict(unchangedContracts=True, contractsSha256=proof["toolContractsSha256"], newSemanticReview=False, nativeEvidenceTransferred=False, nativeCalls=0)
    save(name, d)
assert sha("docs/REFERENCE_CURRENT_191_COMPARISON_20261018.json") == sha("docs/REFERENCE_TOOL_COMPARISON.json")

witness_name = "docs/SCOPE_HANDOFF_CURRENT_PROCESS_WITNESS_20261018.json"
w = load(witness_name)
w = dict(observedAt=NOW, status="COMPLETE_PASS", processId=120892, previousRunningObservation=w, terminalEvidence="docs/SCOPE_HANDOFF_RESUMED_20261018_VALIDATION_STATUS.json", ownerAlive=None, ownerStatus="NOT_RECHECKED_AFTER_TERMINAL_COMPLETION", nativeActions=0)
save(witness_name, w)
c["previousControlledNativeCandidateCheckBeforeScopeHandoff"] = c["controlledNativeCandidateCheck"]
c["controlledNativeCandidateCheck"] = current_check
c["fullBuildStatusBeforeScopeHandoff"] = c["fullBuildStatus"]
c["fullBuildStatus"] = "FULL_NODE_PASS_JAVA_CLASSES_REUSED_NO_JAVA_RECOMPILE"
c["validationOwnerLastVerifiedAt"] = NOW
c["validationOwnerObservedAlive"] = None
c["currentReleaseGateObservation"] = gate_name
c["currentReleaseGateObservationSha256"] = sha(gate_name)
c["referenceComparison"]["candidateBuildId"] = build
c["referenceComparison"]["jsonSha256"] = sha("docs/REFERENCE_CURRENT_191_COMPARISON_20261018.json")
c["manifestRepresentationRepair"] = "docs/SCOPE_HANDOFF_MANIFEST_NEWLINE_REPAIR_20261018.json"
c["timestamp"] = NOW
for entry in c["documents"]:
    entry["sha256"] = sha(entry["path"])
c["handoverSha256"] = sha(c["handover"])
audit_name = "docs/SCOPE_HANDOFF_FINAL_HANDOVER_AUDIT_20261018.json"
c["latestDocumentationAudit"] = audit_name
save(checkpoint_name, c)
audit_paths = list(dict.fromkeys(markdown + [findings_name, release_name, witness_name, checkpoint_name, check_name, proof_name, gate_name, "docs/REFERENCE_CURRENT_191_COMPARISON_20261018.json", "docs/REFERENCE_TOOL_COMPARISON.json", "docs/MUSIC_MVP_NATIVE_ACCEPTANCE_PLAN_20261018.json", "docs/MUSIC_MVP_INSTRUMENT_GROUP_PREPARED_PLAN_20261018.json", "docs/SCOPE_HANDOFF_MANIFEST_NEWLINE_REPAIR_20261018.json", str(Path(__file__).relative_to(ROOT)).replace("\\", "/")]))
audit = dict(timestamp=NOW, status="TERMINAL_OFFLINE_HANDOVER_HASH_READBACK_PASS_NATIVE_CONFIRMATION_PENDING", files=[dict(path=p, sha256=sha(p)) for p in audit_paths], nodeTests=proof["nodeTests"], frozenFiles=793, fullGoalComplete=False, personalWorkReadyConfirmed=False, nativeActions=0, candidateInstalled=False, secondBrainSynced=False)
save(audit_name, audit)
assert all(sha(e["path"]) == e["sha256"] for e in load(audit_name)["files"])
assert all(sha(e["path"]) == e["sha256"] for e in load(checkpoint_name)["documents"])
print(json.dumps(dict(status=audit["status"], auditedFiles=len(audit_paths), candidateBuildId=build, tests=3943, nativeActions=0, personalWorkReadyConfirmed=False)))
