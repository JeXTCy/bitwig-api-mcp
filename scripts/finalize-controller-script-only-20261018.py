"""Seal one terminal full Java/Node build; never touches Bitwig or installed extensions."""
import hashlib
import json
import os
import re
import shutil
import zipfile
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEV = ROOT / "release-candidates/note-preflight-evidence-20261010"


def data(p):
    return json.loads(Path(p).read_text(encoding="utf-8-sig"))


def sha(p):
    return hashlib.sha256(Path(p).read_bytes()).hexdigest()


def write_new(p, value):
    with Path(p).open("x", encoding="utf-8", newline="\n") as out:
        json.dump(value, out, ensure_ascii=False, indent=2)
        out.write("\n")


def verify_frozen(frozen):
    folder = Path(frozen["path"])
    assert sha(folder / "MANIFEST.json") == frozen["manifestSha256"]
    manifest = data(folder / "MANIFEST.json")
    assert len(manifest["files"]) == frozen["files"]
    for row in manifest["files"]:
        assert sha(folder / row["path"]) == row["sha256"], row["path"]
    return manifest


def main():
    output = ROOT / "docs/CONTROLLER_SCRIPT_ONLY_FINAL_OFFLINE_VERIFIED_20261018.json"
    assert not output.exists()
    status = data(ROOT / "docs/CONTROLLER_SCRIPT_ONLY_BUILD_STATUS_20261018.json")
    assert status["status"] == "COMPLETE_PASS" and status["exitCode"] == 0 and status["finishedAt"]
    prepared = data(ROOT / "docs/CONTROLLER_SCRIPT_ONLY_PREPARED_20261018.json")
    baseline = data(ROOT / "docs/ACTION_PROJECT_GUARD_FINAL_OFFLINE_VERIFIED_20261018.json")
    contracts = data(ROOT / "docs/CONTROLLER_SCRIPT_ONLY_20261018_CONTRACTS.json")
    counts = data(ROOT / "docs/CONTROLLER_SCRIPT_ONLY_JAVA_COMMAND_COUNT_20261018.json")
    assert sha(DEV / "build.ps1") == counts["buildScriptSha256"]
    assert counts["allJavaTestMainInvocations"] == 148 and counts["allJavaCommands"] == 149
    log_path = ROOT / status["log"]
    log = log_path.read_text(encoding="utf-8-sig")
    tests = {}
    for field in ["tests", "pass", "fail", "cancelled", "skipped", "todo"]:
        values = re.findall(r"^ℹ " + field + r" (\d+)\s*$", log, re.M)
        assert len(values) == 1, (field, values)
        tests[field] = int(values[0])
    assert tests == {"tests": 3934, "pass": 3934, "fail": 0, "cancelled": 0, "skipped": 0, "todo": 0}
    syntax = [json.loads(line.strip()) for line in log.splitlines() if line.strip().startswith('{"status":"CANDIDATE_SYNTAX_PASS"')]
    assert len(syntax) == 1 and syntax[0]["modules"] == 485
    assert "ControllerScriptOnlyApiTest PASS checks=118 receipts=12 hostCalls=0" in log
    assert "API metadata: 1583/1583 rows classified" in log
    assert "ApiInventoryOrderTest PASS checks=3167" in log
    source_proof = data(DEV / "docs/SOURCE_VERIFICATION.json")
    assert source_proof["status"] == "SOURCE_HASH_PASS"
    assert source_proof["sourceHash"] == source_proof["buildId"] == prepared["candidateBuildId"]
    assert source_proof["filesPlusDependencyLock"] == len(prepared["sourceTree"]) == 409
    for row in prepared["sourceTree"]:
        assert sha(row["path"]) == row["sha256"], row["path"]
    actual = {str(p) for folder in [DEV / "src", DEV / "extension"] for p in folder.rglob("*")
              if p.is_file() and p.suffix in {".java", ".mjs", ".json"}}
    actual.add(str(DEV / "package-lock.json"))
    assert actual == {row["path"] for row in prepared["sourceTree"]}
    info = data(DEV / "build-info.json")
    assert info["buildId"] == prepared["candidateBuildId"] == contracts["candidateBuildId"]
    archive = DEV / "dist/Bitwig-API-MCP.bwextension"
    baseline_manifest = verify_frozen(baseline["frozen"])
    verify_frozen(baseline["preservedBaseline"])
    runtime = data(DEV / "docs/cue-launch-runtime.json")
    class_roots = [Path(p) for p in runtime["classpath"].split(os.pathsep) if (Path(p) / "de/jextcy/bitwigmcp/Graph.class").is_file()]
    assert len(class_roots) == 1 and class_roots[0].name.startswith("classes-")
    with zipfile.ZipFile(archive) as current, zipfile.ZipFile(Path(baseline["frozen"]["path"]) / "Bitwig-API-MCP.bwextension") as previous:
        names = {item.filename for item in current.infolist() if not item.is_dir()}
        assert names == {item.filename for item in previous.infolist() if not item.is_dir()}
        changed = sorted(name for name in names if current.read(name) != previous.read(name))
        assert changed == ["api-inventory.json", "build-info.json", "de/jextcy/bitwigmcp/Graph.class", "de/jextcy/bitwigmcp/RuntimeCapabilities.class"], changed
        classes = sorted(name for name in names if name.endswith(".class"))
        assert len(classes) == 501 and len(names) == 507
        assert not any(name.endswith("Test.class") for name in classes)
        for name in classes:
            assert current.read(name) == (class_roots[0] / name).read_bytes(), name
        assert json.loads(current.read("build-info.json")) == info
        assert current.read("api-inventory.json") == (DEV / "docs/api-inventory.json").read_bytes()
        assert current.read("META-INF/services/com.bitwig.extension.ExtensionDefinition").decode().strip() == "de.jextcy.bitwigmcp.Definition"
        now_api, old_api = json.loads(current.read("api-inventory.json")), json.loads(previous.read("api-inventory.json"))
        changes = []
        for index, row in enumerate(now_api["methods"]):
            old = old_api["methods"][index]
            if row != old:
                assert row["type"] == "com.bitwig.extension.controller.api.ControllerHost"
                assert row["method"] in {"loadAPI", "load", "setShouldFailOnDeprecatedUse"}
                assert old["writable"] and not row["writable"] and row["available"] and not row["verified"]
                restored = json.loads(json.dumps(row))
                restored["writable"] = True
                assert len(restored["reflectedMethods"]) == 1
                assert not restored["reflectedMethods"][0]["runtimeCallable"] and not restored["reflectedMethods"][0]["writable"]
                restored["reflectedMethods"][0].update(runtimeCallable=True, writable=True)
                assert restored == old
                changes.append(row["method"])
        assert len(changes) == 3
        now_api["methods"] = old_api["methods"]
        now_api.pop("generatedAt", None); old_api.pop("generatedAt", None)
        assert now_api == old_api
    audit = {"timestamp":datetime.now(timezone.utc).isoformat(), "status":"ALL_507_ARCHIVE_ENTRIES_AND_501_FRESH_CLASSES_VERIFIED",
             "candidateBuildId":info["buildId"], "archive":str(archive), "archiveSha256":sha(archive), "archiveBytes":archive.stat().st_size,
             "nonDirectoryEntries":507, "classEntries":501, "changedEntries":changed,
             "compiledClassRoot":str(class_roots[0]), "allPackagedClassesMatchFreshCompilation":True,
             "exactCorrectedInventoryMethods":changes, "otherInventoryFieldsUnchangedIgnoringGeneratedAt":True,
             "nativeCalls":0, "installed":False, "nativeVerified":False}
    audit_path = ROOT / "docs/CONTROLLER_SCRIPT_ONLY_ARCHIVE_VERIFIED_20261018.json"
    write_new(audit_path, audit)
    folder = ROOT / ("builds/controller-script-only-candidate-20261018-" + info["buildId"][:12])
    folder.mkdir()
    files = []
    def copy(src, destination):
        target = folder / destination
        target.parent.mkdir(parents=True, exist_ok=True)
        assert not target.exists()
        shutil.copyfile(src, target)
        assert sha(src) == sha(target)
        files.append({"path":destination, "bytes":target.stat().st_size, "sha256":sha(target)})
    for row in baseline_manifest["files"]:
        rel = row["path"].replace("\\", "/")
        if rel.startswith("source/"):
            copy(DEV / rel[7:], rel)
    for rel in ["extension/src/test/java/de/jextcy/bitwigmcp/ControllerScriptOnlyApiTest.java", "test/controller-script-only-api.test.mjs", "test/controller-script-only-contract-compatibility.mjs", "test/fixtures/controller-script-only-predecessor.json"]:
        copy(DEV / rel, "source/" + rel)
    copy(archive, "Bitwig-API-MCP.bwextension")
    for name in ["CONTROLLER_SCRIPT_ONLY_PREPARED_20261018.json", "CONTROLLER_SCRIPT_ONLY_BUILD_STATUS_20261018.json", "CONTROLLER_SCRIPT_ONLY_FULL_BUILD_20261018.log", "CONTROLLER_SCRIPT_ONLY_ARCHIVE_VERIFIED_20261018.json", "CONTROLLER_SCRIPT_ONLY_20261018_CONTRACTS.json", "CONTROLLER_SCRIPT_ONLY_20261018_TOOL_VARIANT_PLAN.json", "CONTROLLER_SCRIPT_ONLY_JAVA_COMMAND_COUNT_20261018.json", "CONTROLLER_SCRIPT_ONLY_TARGETED_NODE_20261018.log", "CONTROLLER_SCRIPT_ONLY_TARGETED_JAVA_20261018.log", "CONTROLLER_SCRIPT_ONLY_TARGETED_EXISTING_JAVA_20261018.log", "CONTROLLER_SCRIPT_ONLY_TARGETED_JAVA_RECEIPTS_20261018.json", "CONTROLLER_SCRIPT_ONLY_API_FIX_FINDINGS_20261018.md"]:
        copy(ROOT / "docs" / name, "evidence/" + name)
    for name in ["controller-script-only-api-fixtures.json", "SOURCE_VERIFICATION.json", "api-inventory.json", "MCP_TOOLS.md", "EXAMPLES.md"]:
        copy(DEV / "docs" / name, "evidence/generated/" + name)
    for name in ["prepare-controller-script-only-20261018.mjs", "build-controller-script-only-20261018.ps1", "document-controller-script-only-20261018.mjs", "finalize-controller-script-only-20261018.py", "tool-input-variants.mjs"]:
        copy(ROOT / "scripts" / name, "verification/scripts/" + name)
    assert len(files) == len({row["path"] for row in files})
    manifest = {"timestamp":datetime.now(timezone.utc).isoformat(), "candidateBuildId":info["buildId"], "archiveSha256":audit["archiveSha256"],
                "files":files, "sourceSnapshotsNeedGeneratedFixturesAndDependenciesBeforeStandaloneUse":True,
                "validationMethod":"FULL_JAVA_BUILD_SINGLE_FULL_NODE_PASS", "installed":False, "nativeVerified":False, "fullGoalComplete":False}
    write_new(folder / "MANIFEST.json", manifest)
    frozen = {"path":str(folder), "files":len(files), "manifestSha256":sha(folder / "MANIFEST.json"),
              "candidateBuildId":info["buildId"], "archiveSha256":audit["archiveSha256"], "installed":False, "nativeVerified":False}
    verify_frozen(frozen)
    proof = {"timestamp":datetime.now(timezone.utc).isoformat(), "status":"CONTROLLER_SCRIPT_ONLY_JAVA_POLICY_FULL_SOURCE_ARCHIVE_CONTRACTS_OFFLINE_VERIFIED",
             "candidateBuildId":info["buildId"], "archiveSha256":audit["archiveSha256"], "archiveBytes":audit["archiveBytes"],
             "sourceTree":prepared["sourceTree"], "sourceFilesPlusDependencyLock":409, "syntaxModules":485, "nodeTests":tests,
             "fullBuild":{**status, "logSha256":sha(log_path), "explicitJavaTestMainCommands":134, "fixtureLoopJavaTestMainCommands":14, "allJavaTestMainCommands":148, "additionalInventoryHelperCommands":1, "allJavaCommands":149,
                          "javaCommandCountScope":"Main invocations in build.ps1, including its fixture loop; excludes nested Java test calls and Java fixtures spawned by Node/SDK tests."},
             "validationMethod":"FULL_JAVA_BUILD_SINGLE_FULL_NODE_PASS", "javaCompilationPerformed":True, "productionJavaCompilationPerformed":True,
             "targetedNodeTests":10, "newNodeTests":6, "newJavaChecks":118, "directJavaReceipts":12, "metadataDefectsFixedOffline":3,
             "archiveAudit":str(audit_path), "allPackagedClassesFreshlyCompiledAndVerified":True,
             "toolCount":191, "toolContractsSha256":contracts["toolContractsSha256"], "matrix":contracts["matrix"], "finiteVariantCount":1228,
             "counts":{"NOT_TESTED":191,"PASS_PARTIAL":0,"FAIL_CONFIRMED":0}, "passFull":0,
             "frozen":frozen, "preservedBaseline":baseline["frozen"], "userDecision":"KEEP_OPEN_OFFLINE_ONLY",
             "nativeCalls":0, "installed":False, "nativeLoaded":False, "nativeVerified":False, "new1Touched":False,
             "saveEffectVerified":False, "arrangerPlacementVerified":False, "fullGoalComplete":False, "secondBrainSynced":False}
    write_new(output, proof)
    print(json.dumps({"status":proof["status"],"buildId":info["buildId"],"nodeTests":tests,"javaTestMains":148,"archiveSha256":audit["archiveSha256"],"frozenFiles":len(files),"nativeCalls":0}))


if __name__ == "__main__":
    main()
