"""Record fully read reference files and strengthen the unexecutable TEST plan."""
import hashlib
import json
import subprocess
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REF = ROOT / "research/beat-twin"
STAMP = datetime.now(timezone.utc).isoformat()
PREFIX = "docs/REFERENCE_PERSISTENCE_ACCEPTANCE_REVIEW_20261018"


def load(name):
    return json.loads((ROOT / name).read_text(encoding="utf-8-sig"))


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def write(name, content):
    (ROOT / name).write_text(content, encoding="utf-8", newline="\n")


def save(name, value):
    write(name, json.dumps(value, ensure_ascii=False, indent=2) + "\n")


assert not (ROOT / (PREFIX + ".json")).exists(), "Review exists; inspect instead of duplicating."
catalog = load("docs/REFERENCE_REPOSITORY_REVIEW_CATALOG_20261012.json")
assert subprocess.check_output(["git", "-C", str(REF), "rev-parse", "HEAD"], text=True).strip() == catalog["commit"]
assert not subprocess.check_output(["git", "-C", str(REF), "status", "--porcelain", "--untracked-files=no"], text=True).strip()
prior = set(catalog["reviewedFilePaths"])
for name in ["docs/REFERENCE_DOCUMENTATION_RUNTIME_REVIEW_20261018.json", "docs/REFERENCE_CONSTRUCTION_MIDI_DEPLOYMENT_REVIEW_20261018.json"]:
    prior.update(item["path"] for item in load(name)["reviewedFiles"])
assert len(prior) == 106
by_path = {item["path"]: item for item in catalog["files"]}
assert len(by_path) == 369
assert all(digest(REF / name) == item["sha256"] for name, item in by_path.items())
reviewed = [
    ".agents/reports/feature-20260928-bitwig-construction-port.md",
    ".agents/reports/parity-20260928-expression-persistence.md",
    "PROJECT_SUMMARY.md", "docs/BT-104-ARRANGEMENT-PLAN.md", "docs/SPRINT-4-SAVE-LOAD.md",
    "tests/arrangement-plan.test.js", "tests/bitwig-controller-construction.test.ts",
    "tests/mcp-construction-port.test.ts", "tests/project-persistence.test.ts",
    "tests/test_clips.js", "tests/TestClient.js",
]
assert len(set(reviewed) - prior) == 11
proof = dict(timestamp=STAMP, status="REFERENCE_PERSISTENCE_CONSTRUCTION_ACCEPTANCE_BOUNDARIES_SOURCE_REVIEWED", referenceCommit=catalog["commit"], referenceFreshUpstreamFetch=False,
    trackedReferenceFilesHashVerified=369, referenceCheckoutClean=True,
    reviewedFiles=[dict(**by_path[name], reviewStatusThisBatch="COMPLETE_CONTENT_REVIEW_FOR_THIS_FILE") for name in reviewed],
    newlyReviewedFiles=11, cumulativeDistinctFullContentReviews=len(prior | set(reviewed)), fullRepositoryReviewComplete=False,
    findings=[
        dict(id="ARRANGEMENT_PLAN_IS_NOT_PLACEMENT", evidence=["docs/BT-104-ARRANGEMENT-PLAN.md", "tests/arrangement-plan.test.js", "index.ts"], conclusion="The planner constructs plan-only data from injected/read session calls. Tests assert zero writes; neither actual timeline placement nor musical playback is proved."),
        dict(id="BROWSER_SAVE_IS_NOT_BWPROJECT", evidence=["docs/SPRINT-4-SAVE-LOAD.md", "PROJECT_SUMMARY.md"], conclusion="Playground Song serialization to localStorage/JSON is explicitly outside the Bitwig MCP path and cannot satisfy native own-project Save."),
        dict(id="SAVE_ACTION_IS_DISPATCH_ONLY", evidence=["tests/project-persistence.test.ts", "bitwig-controller/BeatTwin/BeatTwin.control.ts:1467"], conclusion="Exact Save/Save as IDs, name/stopped/authentication checks are tested with VM stubs. Returned path=null, saved=null, verified=false. Project-name-only identity does not establish ownership or completion."),
        dict(id="AUTHOR_PERSISTENCE_REPORT_REMAINS_BOUNDED", evidence=[".agents/reports/parity-20260928-expression-persistence.md"], conclusion="Author reports Bitwig6.1.1 saved3 notes/reopened same manifest/unsaved4th absent and limited sound capture. Raw private output is unpublished and not independently verified here; no universal Arranger, pressure, asset or Windows proof."),
        dict(id="LEGACY_LIVE_TEST_NOT_OWN_ACCEPTANCE", evidence=["tests/test_clips.js", "tests/TestClient.js"], conclusion="Live script launches fixed scene0/clip0:1 and stops track0, accepts OK replies plus500ms waits, lacks project/own-target and independent state witnesses. Client inherits process.env, starts stdio child in current cwd, and returns parsed content without preserving isError. Source review only; neither script nor client executed."),
        dict(id="CONSTRUCTION_FIXTURE_LIMIT", evidence=["tests/bitwig-controller-construction.test.ts", "tests/mcp-construction-port.test.ts", ".agents/reports/feature-20260928-bitwig-construction-port.md"], conclusion="VM/SDK fixtures cover validation, exact calls, barriers and partial dispatch with explicit false verification. Observer changes are manually simulated. No native observer timing or automatic collision behavior is proved; foreign readback_then_reload recovery cannot override our UNKNOWN stop."),
    ], referenceTestsExecutedThisBatch=0, ownProductTestsAdded=0, productSourcesChanged=False, builds=0, dependenciesInstalled=0,
    nativeCalls=0, nativeUiActions=0, hostActions=0, personalProjectActions=0, personalWorkReadyConfirmed=False, candidateInstalled=False, fullGoalComplete=False, secondBrainSynced=False)
save(PREFIX + ".json", proof)
write(PREFIX + ".md", """# Referenzprüfung: Speicherung, Arrangement und native Abnahme

18.10.2026; gepinnter Beat-Twin-Commit360cca5eebd0d898b79e3bfc3a8ef0503b059f34, kein aktueller Upstreamabruf. Elf weitere Dateien vollständig gelesen,369 Dateihashes gegen den Katalog bestätigt, Checkout unverändert. Kumulativ117 unterschiedliche Vollreviews;252 Dateien weiterhin nicht vollständig in dieser Review-Liste geprüft. Keine vollständige Repository- oder native Parität behauptet.

## Nachweise und Grenzen

- `bitwig_arrangement_plan` bleibt ein Vorschlag aus Sessiondaten. Seine drei Originaltests verwenden eingespritzte Leseresultate und verlangen0Writes. Das ist kein Arranger-Platzierungsweg.
- `SPRINT-4-SAVE-LOAD.md` beschreibt ausdrücklich Browser-Song-JSON/localStorage ohne Bitwig-/MCP-Schreibwirkung. Nicht mit `.bwproject`-Speicherung gleichsetzen.
- `project-persistence.test.ts` prüft exakte Action-IDs, Eingaben, Namen und Stoppzustand in VM-Stubs/SDK-Aufrufen. Controllerzeilen1467–1489 melden nur `dispatched`, `projectPath:null`, `saved:null`, `verified:false`. Der Zielname allein identifiziert keine eigene Datei.
- Der Autorenbericht vom28.09. beschreibt einen begrenzten realen Save-/Reopen-Vergleich auf Bitwig6.1.1: drei gespeicherte Noten und eine nach Reopen fehlende ungespeicherte vierte. Private Rohbelege sind nicht veröffentlicht. Historischer Autorenbericht, hier nicht unabhängig reproduziert; keine Übertragung auf unseren Kandidaten, Arranger, Windows oder alle Kanäle/Assets.
- `tests/test_clips.js` startet unmittelbar feste Szenen/Clips und prüft nur OK/500ms, ohne eigenen Projektanker oder unabhängigen Zustandsnachweis. `TestClient.js` übernimmt die Umgebung, verwendet einen cwd-relativen stdio-Entry und entfernt beim Parsen den MCP-Envelope samt `isError`. Beide ausschließlich gelesen, nicht ausgeführt; nicht als eigene native Abnahme übernehmen.
- Construction-Tests simulieren Observer und Notenzustände selbst. Sie belegen Guards/Dispatch/Fehlerrückgaben, keine echte Host-Synchronisation oder Nachbarnoten-Kollisionsursache. Fremde Recoveryanweisung `readback_then_reload_controller` hebt unsere UNKNOWN-Stop-Regel nicht auf.

## Übernahme in unseren TEST-Plan

Native Referenz-Live-Skripte und deren TestClient sind als Abnahmeausführer ausgeschlossen. Erfolg verlangt unseren aktuellen Build-/Instanz-/Projektanker und unabhängigen Bitwig-Readback. Browser-Save, Plan-only, OK-Antworten und Autorenberichte dürfen keine native Erfolgsstufe aufwerten. Bekannter Drei-Noten-/ungespeicherte-vierte-Vergleich bleibt optional erst nach vollständig verifiziertem eigenem Save und nur solange sämtliche Effekte bekannt bleiben.

Keine Tests erneut gestartet: Die vier gelesenen Offline-Suiten sind bereits historische Testbelege; diese Runde ergänzt Inhaltsreview und Nachweisgrenzen, keine Testausführung.0Produktänderungen/Builds/Installationen/nativeAktionen. Kandidat1a3315 bleibt offline validiert und nicht installiert. Persönliche Bereitschaftsbestätigung fehlt; alle persönlichen Projekte geschützt. Obsidian-Synchronisation weiterhin ausstehend.
""")
plan_name = "docs/MUSIC_MVP_NATIVE_ACCEPTANCE_PLAN_20261018.json"
plan = load(plan_name)
assert not plan["executable"] and not plan["nativeActionsAllowed"] and not plan["personalWorkReadyConfirmed"]
plan["referenceAcceptanceEvidenceReview"] = dict(proof=PREFIX + ".json", sha256=digest(ROOT / (PREFIX + ".json")), newlyReviewed=11, cumulativeDistinct=117, referenceTestsExecutedThisBatch=0, nativeEvidenceTransferred=False)
plan["referenceLiveAcceptanceExclusions"] = dict(paths=["research/beat-twin/tests/test_clips.js", "research/beat-twin/tests/TestClient.js"], executeAsOwnAcceptance=False, reason="Fixed unowned targets, inherited environment/cwd, parsed MCP envelope, reply-only assertions and no independent state proof.", excludedEvidenceForNativeSuccess=["plan-only arrangement", "browser localStorage Song save", "OK response or elapsed delay", "unpublished author report", "VM observer manipulation"], requireOwnFreshScopeAndIndependentReadbacks=True)
save(plan_name, plan)
for name in ["docs/REFERENCE_CURRENT_191_COMPARISON_20261018.json", "docs/REFERENCE_TOOL_COMPARISON.json"]:
    comp = load(name)
    comp["persistenceAcceptanceReview"] = plan["referenceAcceptanceEvidenceReview"]
    ledger = comp["referenceRepositoryReview"]["currentContentReviewLedger"]
    ledger.update(latestReview=PREFIX + ".json", newlyReviewedFilesThisBatch=11, cumulativeDistinctFullContentReviews=117)
    save(name, comp)

block = """<!-- reference-persistence-acceptance-review:start -->
### Referenz-Abnahmegrenzen erweitert (18.10.2026)

Elf weitere vollständige Referenzreviews, kumulativ117/369; alle369 Kataloghashes weiterhin passend, gepinnter Checkout unverändert. Arrangement-Vorschlag und Browser-localStorage-Save erfüllen keine native Timeline-/Projektspeicherung. Historischer Save-/Reopen-Autorenbericht bleibt auf dessen begrenzten Messumfang beschränkt und hier unabhängig unbestätigt. Altes Live-Clip-Skript mit festen Indizes/OK-/Warteprüfungen und Umgebung erbendem TestClient nicht als eigenen TEST-Abnahmeweg übernehmen; nur gelesen, nicht ausgeführt. Construction-/Save-VM-Tests beweisen keine echte Host-Synchronisation oder Nachbarnotenkollision. Fremde Recoveryregeln nicht übernehmen.

Eigenen weiterhin nicht ausführbaren Produktionsplan um diese Beweisgrenzen ergänzt. Keine neuen/erneuten Tests, Produktquelländerungen, Builds, Installationen oder nativen Aktionen; Kandidat1a3315 unverändert offline geprüft, native191NOT_TESTED/0FULL. Persönliche TEST-Bestätigung fehlt, New1 und alle persönlichen Projekte geschützt. Gesamtziel unvollständig. Details docs/REFERENCE_PERSISTENCE_ACCEPTANCE_REVIEW_20261018.md/.json. Second-Brain-Pending aktualisiert, Vault nicht synchronisiert; ältere Reviewzahlen darunter sind Historie.
<!-- reference-persistence-acceptance-review:end -->

"""
c_name = "docs/STATUS_WIRE_CLUSTER_CURRENT_CHECKPOINT_20261016.json"
c = load(c_name)
changed_markdown = [v["path"] for v in c["documents"]] + ["docs/G2_G4_G5_GROUP_HANDOVER_20261018.md", "docs/REFERENCE_CURRENT_191_COMPARISON_20261018.md", "docs/BITWIG_SKILL_NATIVE_FINDINGS_20261018.md"]
for name in dict.fromkeys(changed_markdown):
    write(name, block + (ROOT / name).read_text(encoding="utf-8-sig"))
c["referencePersistenceAcceptanceReview"] = plan["referenceAcceptanceEvidenceReview"]
c["referenceComparison"]["jsonSha256"] = digest(ROOT / "docs/REFERENCE_CURRENT_191_COMPARISON_20261018.json")
c["previousDocumentationAudit"] = c["latestDocumentationAudit"]
c["latestDocumentationAudit"] = PREFIX + "_HANDOVER_AUDIT.json"
c["goalContinuationAudit"] = dict(previousTurn="progress", currentTurn="progress", evidence="Eleven additional complete reference content reviews,369 catalog hashes verified; own unexecutable production acceptance explicitly excludes reply-only foreign live scripts and cross-target browser/plan evidence.")
c["timestamp"] = STAMP
for entry in c["documents"]:
    entry["sha256"] = digest(ROOT / entry["path"])
c["handoverSha256"] = digest(ROOT / c["handover"])
save(c_name, c)
paths = list(dict.fromkeys(changed_markdown + [PREFIX + ".md", PREFIX + ".json", plan_name, "docs/REFERENCE_CURRENT_191_COMPARISON_20261018.json", "docs/REFERENCE_TOOL_COMPARISON.json", c_name, str(Path(__file__).relative_to(ROOT)).replace("\\", "/")]))
audit = dict(timestamp=STAMP, status="SOURCE_REVIEW_AND_UNEXECUTABLE_ACCEPTANCE_GUARDS_HASH_READBACK_PASS", files=[dict(path=p, sha256=digest(ROOT / p)) for p in paths], nativeActions=0, testsExecuted=0, personalWorkReadyConfirmed=False, secondBrainSynced=False, fullGoalComplete=False)
save(PREFIX + "_HANDOVER_AUDIT.json", audit)
assert all(digest(ROOT / v["path"]) == v["sha256"] for v in load(PREFIX + "_HANDOVER_AUDIT.json")["files"])
assert digest(ROOT / "docs/REFERENCE_CURRENT_191_COMPARISON_20261018.json") == digest(ROOT / "docs/REFERENCE_TOOL_COMPARISON.json")
print(json.dumps(dict(status=audit["status"], additionalFullReviews=11, totalDistinctFullReviews=117, referenceFilesHashVerified=369, handoverFilesHashVerified=len(paths), nativeActions=0, testsExecuted=0)))
