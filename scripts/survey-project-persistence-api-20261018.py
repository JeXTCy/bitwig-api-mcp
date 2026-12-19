"""Read installed public Javadocs and existing candidate metadata, without a DAW connection."""
import hashlib
import json
import re
from datetime import datetime, timezone
from pathlib import Path

from lxml import html

ROOT = Path(__file__).resolve().parent.parent
DEV = ROOT / "release-candidates/note-preflight-evidence-20261010"
API = Path("C:/Program Files/Bitwig Studio/resources/doc/control-surface/api")
PACKAGE = API / "com/bitwig/extension/controller/api"
OUTPUT = ROOT / "docs/PROJECT_PERSISTENCE_PUBLIC_API_SURVEY_20261018.json"


def digest(path):
    data = path.read_bytes()
    return {"path": str(path), "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()}


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def normalized(node):
    return " ".join(node.text_content().split())


def main():
    assert not OUTPUT.exists(), "Preserve the original dated evidence; use a new filename for a rerun."
    candidate = read_json(ROOT / "docs/ACTION_PROJECT_GUARD_FINAL_OFFLINE_VERIFIED_20261018.json")
    inventory_path = DEV / "docs/api-inventory.json"
    inventory = read_json(inventory_path)
    paths = sorted(PACKAGE.glob("*.html")) + [API / "com/bitwig/extension/api/Host.html"]
    assert len(paths) > 200
    sources, declarations = [], []
    for path in paths:
        tree = html.fromstring(path.read_bytes())
        details = tree.xpath('//section[contains(concat(" ", normalize-space(@class), " "), " detail ")]')
        methods = []
        for section in details:
            signature = section.xpath('.//div[contains(concat(" ", normalize-space(@class), " "), " member-signature ")]')
            if not signature or "(" not in section.get("id", ""):
                continue
            method = section.get("id").split("(", 1)[0]
            block = section.xpath('.//div[contains(concat(" ", normalize-space(@class), " "), " block ")]')
            row = {
                "type": path.stem,
                "method": method,
                "memberId": section.get("id"),
                "signature": normalized(signature[0]),
                "description": " ".join(normalized(n) for n in block),
                "source": str(path),
            }
            declarations.append(row)
            methods.append(row["memberId"])
        sources.append({**digest(path), "declaredMethodCount": len(methods)})

    # Search method names separately from prose, so a browser's file accessor is
    # retained as a candidate rather than silently treated as a project path.
    keyword = re.compile(r"project|sav(?:e|ing)|file|path|directory|folder", re.I)
    candidates = [r for r in declarations if keyword.search(r["method"]) or
                  (r["type"] == "ControllerHost" and r["method"] in {"load", "getDocumentState"})]
    restricted = [r for r in declarations if "cannot be called from a Java controller extension" in r["description"]]
    assert {r["method"] for r in restricted} == {"loadAPI", "load", "setShouldFailOnDeprecatedUse"}
    findings = []
    for row in restricted:
        matches = [r for r in inventory["methods"] if r["type"] ==
                   "com.bitwig.extension.controller.api.ControllerHost" and r["method"] == row["method"]]
        assert len(matches) == 1
        meta = matches[0]
        findings.append({
            **row,
            "inventoryWritable": meta["writable"],
            "inventoryReflectedMethods": meta["reflectedMethods"],
            "javaExtensionAllowedByDocumentedContract": False,
            "metadataMismatchConfirmed": any(m["runtimeCallable"] for m in meta["reflectedMethods"]),
            "nativeInvocationAttempted": False,
        })
    assert all(r["metadataMismatchConfirmed"] for r in findings)
    selected = {name: [r for r in declarations if r["type"] == name] for name in
                ["Application", "Project", "DocumentState", "Settings", "Host"]}
    assert selected["Project"] and selected["Application"] and selected["Host"]
    assert selected["DocumentState"] == []  # DocumentState inherits Settings.
    save_names = [r for r in declarations if re.search(r"save(?:Project|As)|openProject", r["method"], re.I)]
    project_path = [r for r in declarations if re.search(
        r"(?:project.*(?:path|file|folder|directory)|(?:path|file|folder|directory).*project)", r["method"], re.I)]
    assert save_names == [] and project_path == []
    checked_sources = []
    for row in candidate["sourceTree"]:
        actual = digest(Path(row["path"]))
        assert actual["sha256"] == row["sha256"], row["path"]
        checked_sources.append(actual)
    report = {
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "status": "INSTALLED_PUBLIC_API_SURVEY_WITH_THREE_JAVA_METADATA_MISMATCHES",
        "candidateBuildId": candidate["candidateBuildId"],
        "candidateArchiveSha256": candidate["archiveSha256"],
        "sourceTreeUnchanged": True,
        "sourceFilesChecked": len(checked_sources),
        "candidateProof": digest(ROOT / "docs/ACTION_PROJECT_GUARD_FINAL_OFFLINE_VERIFIED_20261018.json"),
        "inventory": digest(inventory_path),
        "sources": sources,
        "htmlFiles": len(sources),
        "typesWithDeclaredMethods": sum(s["declaredMethodCount"] > 0 for s in sources),
        "declaredMethodsInspected": len(declarations),
        "nameSearch": {"saveOrOpenProject": save_names, "projectFilePath": project_path},
        "keywordCandidates": candidates,
        "selectedTypeDeclarations": selected,
        "javaScriptOnlyMetadataFindings": findings,
        "interpretation": {
            "documentedDirectSaveOrOpenProjectMethodFound": False,
            "documentedActiveProjectFilePathAccessorFound": False,
            "loadIsControllerScriptNotProject": True,
            "documentStateIsCustomSettingsNotFilePath": True,
            "scanIncludesControllerPackageDeclaredMethodsAndInheritedHost": True,
            "doesNotExcludeAllPossibleActionOrFutureApiRoutes": True,
            "controllerHostRegisteredInCurrentGraph": False,
            "controllerHostBindingEvidence": digest(DEV / "extension/src/main/java/de/jextcy/bitwigmcp/Extension.java"),
            "noRuntimeExploitOrActualHostAvailabilityClaim": True,
            "metadataFixDeferredToNextBundledJavaValidation": True,
        },
        "userDecision": "KEEP_OPEN_OFFLINE_ONLY",
        "nativeCalls": 0,
        "projectFilesReadOrWritten": 0,
        "new1Touched": False,
        "productSourcesChanged": False,
        "productBuilds": 0,
        "saveVerified": False,
        "arrangerPlacementVerified": False,
        "fullGoalComplete": False,
    }
    with OUTPUT.open("x", encoding="utf-8", newline="\n") as stream:
        json.dump(report, stream, ensure_ascii=False, indent=2)
        stream.write("\n")
    print(json.dumps({k: report[k] for k in ["status", "htmlFiles", "typesWithDeclaredMethods",
          "declaredMethodsInspected", "sourceFilesChecked", "nativeCalls"]}))


if __name__ == "__main__":
    main()
