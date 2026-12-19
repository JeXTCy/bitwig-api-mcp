"""Independently verify the dated offline survey, unchanged product and handover."""
import hashlib
import json
import os
import re
import zipfile
from datetime import datetime, timezone
from pathlib import Path

from lxml import html

ROOT = Path(__file__).resolve().parent.parent
DEV = ROOT / "release-candidates/note-preflight-evidence-20261010"
OUTPUT = ROOT / "docs/PROJECT_PERSISTENCE_API_FINAL_AUDIT_20261018.json"


def path(value):
    p = Path(value)
    return p if p.is_absolute() else ROOT / p


def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def data(value):
    return json.loads(path(value).read_text(encoding="utf-8-sig"))


def verify_rows(rows):
    for row in rows:
        assert sha(path(row["path"])) == row["sha256"], row["path"]


def main():
    assert not OUTPUT.exists(), "Keep dated audits immutable."
    f = data("docs/ACTION_PROJECT_GUARD_FINAL_OFFLINE_VERIFIED_20261018.json")
    c = data("docs/STATUS_WIRE_CLUSTER_CURRENT_CHECKPOINT_20261016.json")
    plan = data("docs/MUSIC_MVP_NATIVE_ACCEPTANCE_PLAN_20261018.json")
    survey = data("docs/PROJECT_PERSISTENCE_PUBLIC_API_SURVEY_20261018.json")
    doc = data("docs/PROJECT_PERSISTENCE_API_DOCUMENTATION_UPDATED_20261018.json")
    probe = data("docs/PROJECT_PERSISTENCE_SCRIPT_ONLY_PROBE_20261018.json")
    for record in [c, plan, survey, doc]:
        assert record["candidateBuildId"] == f["candidateBuildId"]
    assert c["currentDevelopmentPackaged"] and c["currentProductMatchesNewFrozen"]
    assert c["currentDevelopmentPackageValidationComplete"] and c["validationAppliesToWorkingSource"]
    assert c["validationNodeTests"] == f["nodeTests"] == {
        "tests": 3928, "pass": 3928, "fail": 0, "cancelled": 0, "skipped": 0, "todo": 0}
    assert c["toolCount"] == 191 and c["variantCount"] == 1228
    assert c["counts"] == {"NOT_TESTED": 191, "PASS_PARTIAL": 0, "FAIL_CONFIRMED": 0}
    assert c["passFull"] == 0
    for record in [c, plan]:
        assert record["userDecision"] == "KEEP_OPEN_OFFLINE_ONLY"
        assert not record["fullGoalComplete"] and not record["secondBrainSynced"]
    assert not plan["executable"] and not plan["nativeActionsAllowed"]
    assert not plan["candidateInstalled"] and not plan["candidateNativeAccepted"]
    assert plan["runtimeIdentifiers"] is None and plan["newNativeScope"] is None
    assert not plan["safeReleaseConditions"]["readyForNativeNow"]
    save = next(p for p in plan["priorities"] if p["id"] == "P6")
    assert save["implementationStatus"] == "MISSING_SPECIALIZED_VERIFIED_MCP_SAVE_WORKFLOW"
    assert not save["genericActionPostDispatchReadRecoveryAllowed"]
    assert save["metadataFindingsOpen"] == 3 and save["scriptLoadMustNotBeUsedAsProjectOpen"]
    assert not c["nativeActionsAllowedByCurrentDecision"] and c["new1Protected"] and c["new1MustRemainOpen"]
    assert c["nativeCallsThisPhase"] == c["fullBuildsThisPhase"] == c["extensionSwapsThisPhase"] == c["bitwigRestartsThisPhase"] == 0
    verify_rows(f["sourceTree"])
    assert len(f["sourceTree"]) == 408
    verify_rows(survey["sources"])
    verify_rows([survey["inventory"], survey["candidateProof"]])
    verify_rows(doc["supportFiles"])
    verify_rows(c["documents"])
    verify_rows(doc["documents"])
    verify_rows([doc["handover"]])
    assert c["handoverSha256"] == doc["handover"]["sha256"]
    assert len(c["documents"]) == 15
    assert len([d for d in c["documents"] if "second-brain-pending" in d["path"]]) == 4
    assert len(survey["sources"]) == 212
    assert sum(s["declaredMethodCount"] for s in survey["sources"]) == 1545
    for source in survey["sources"]:
        tree = html.fromstring(path(source["path"]).read_bytes())
        # Broader independent name check, including a plain save() if present.
        names = tree.xpath('//section[contains(@class,"detail")]/@id')
        assert not [name for name in names if re.match(r"(?:save|openProject)", name, re.I)], source["path"]
    api = Path("C:/Program Files/Bitwig Studio/resources/doc/control-surface/api/com/bitwig/extension/controller/api")
    declarations = {}
    for name in ["ControllerHost", "DocumentState"]:
        tree = html.fromstring((api / (name + ".html")).read_bytes())
        declaration = tree.xpath('//div[contains(@class,"type-signature")]')
        assert len(declaration) == 1
        declarations[name] = " ".join(declaration[0].text_content().split())
    assert "extends Host" in declarations["ControllerHost"]
    assert "extends Settings" in declarations["DocumentState"]
    assert len(probe["mismatches"]) == 3 and probe["nativeCalls"] == probe["hostInstancesCreated"] == 0
    assert not probe["productionClassesRecompiled"] and not probe["productFixed"]
    assert all(m["genericCallableByPolicy"] and not m["documentedJavaExtensionAllowed"] and
               m["metadataMismatchReproduced"] and not m["executed"] for m in probe["mismatches"])
    assert sorted(m["name"] for m in probe["mismatches"]) == ["load", "loadAPI", "setShouldFailOnDeprecatedUse"]

    prepared = data("docs/ACTION_PROJECT_GUARD_PACKAGE_PREPARED_20261018.json")
    archive = path(prepared["archive"])
    assert sha(archive) == f["archiveSha256"]
    runtime = data(DEV / "docs/cue-launch-runtime.json")
    class_proofs = []
    with zipfile.ZipFile(archive) as zipped:
        for name in ["Graph", "RuntimeCapabilities"]:
            relative = "de/jextcy/bitwigmcp/" + name + ".class"
            matches = [Path(p) / relative for p in runtime["classpath"].split(os.pathsep) if (Path(p) / relative).is_file()]
            assert matches, name
            binary = zipped.read(relative)
            assert matches[0].read_bytes() == binary, name
            class_proofs.append({"class":name, "firstClasspathMatch":str(matches[0]), "sha256":sha(matches[0]),
                                 "matchesCandidateArchive":True})
    frozen = []
    for snapshot in [f["frozen"], f["preservedBaseline"]]:
        folder = path(snapshot["path"])
        manifest = folder / "MANIFEST.json"
        assert sha(manifest) == snapshot["manifestSha256"]
        manifest_data = data(manifest)
        assert len(manifest_data["files"]) == snapshot["files"]
        for row in manifest_data["files"]:
            assert sha(folder / row["path"]) == row["sha256"], row["path"]
        frozen.append({"path":str(folder), "files":snapshot["files"], "manifestSha256":sha(manifest)})
    report = {
        "timestamp":datetime.now(timezone.utc).isoformat(),
        "status":"PROJECT_PERSISTENCE_API_SOURCE_FROZEN_DOCUMENTATION_AUDIT_PASS_WITH_OPEN_METADATA_DEFECTS",
        "candidateBuildId":f["candidateBuildId"],
        "candidateArchiveSha256":f["archiveSha256"],
        "sourceFilesUnchanged":408,
        "officialHtmlFilesVerified":212,
        "declaredMethodsInspected":1545,
        "inheritanceDeclarations":declarations,
        "actualProbeClassProvenance":class_proofs,
        "metadataMismatchesConfirmed":3,
        "metadataMismatchesFixed":False,
        "newProductTests":0,
        "targetedExistingTestsRechecked":69,
        "previousFullNodeTests":f["nodeTests"],
        "fullNodeSuiteRepeated":False,
        "frozenCandidatesVerified":frozen,
        "handoverDocumentsVerified":15,
        "pendingSecondBrainDocumentsVerified":4,
        "currentPlanSha256":sha(path("docs/MUSIC_MVP_NATIVE_ACCEPTANCE_PLAN_20261018.json")),
        "currentCheckpointSha256":sha(path("docs/STATUS_WIRE_CLUSTER_CURRENT_CHECKPOINT_20261016.json")),
        "documentationRecordSha256":sha(path("docs/PROJECT_PERSISTENCE_API_DOCUMENTATION_UPDATED_20261018.json")),
        "auditScriptSha256":sha(Path(__file__).resolve()),
        "productBuilds":0,
        "nativeCalls":0,
        "new1Touched":False,
        "nativeActionsAllowed":False,
        "saveVerified":False,
        "arrangerPlacementVerified":False,
        "secondBrainSynced":False,
        "fullGoalComplete":False,
    }
    with OUTPUT.open("x", encoding="utf-8", newline="\n") as stream:
        json.dump(report, stream, ensure_ascii=False, indent=2)
        stream.write("\n")
    print(json.dumps({k: report[k] for k in ["status", "sourceFilesUnchanged", "officialHtmlFilesVerified",
          "metadataMismatchesConfirmed", "targetedExistingTestsRechecked", "nativeCalls"]}))


if __name__ == "__main__":
    main()
