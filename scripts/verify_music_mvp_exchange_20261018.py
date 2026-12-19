"""Independent persisted XML readback against the owned musical specification."""
import hashlib
import json
import math
from pathlib import Path
import zipfile
from lxml import etree

ROOT = Path(__file__).resolve().parent.parent
SPEC = [("intro", 0, 16), ("build", 16, 16), ("break", 32, 16), ("drop", 48, 64), ("outro", 112, 16)]


def require(condition, code):
    if not condition:
        raise ValueError(code)


def close(actual, expected):
    return math.isfinite(float(actual)) and math.isclose(float(actual), expected, rel_tol=1e-12, abs_tol=1e-12)


def verify_project(data, template):
    require(b"<!DOCTYPE" not in data.upper() and b"<!ENTITY" not in data.upper(), "XML_EXTERNAL_DECLARATION")
    parser = etree.XMLParser(resolve_entities=False, no_network=True, load_dtd=False)
    root = etree.fromstring(data, parser)
    schema = etree.XMLSchema(etree.parse(str(ROOT / "references/dawproject-20261018/Project.xsd"), parser))
    schema.assertValid(root)
    ids = {node.get("id"): node for node in root.iter() if node.get("id") is not None}
    require(len(ids) == len(root.xpath(".//*[@id]")), "DUPLICATE_ID")
    for node in root.iter():
        for attribute in ["track", "destination", "reference", "parameter", "device"]:
            if node.get(attribute) is not None:
                require(node.get(attribute) in ids, "DANGLING_REFERENCE")
    require(not root.xpath(".//Devices | .//File | .//TempoAutomation | .//TimeSignatureAutomation"), "UNPLANNED_CONTENT")
    require(close(root.find("Transport/Tempo").get("value"), 120), "TEMPO_CHANGED")
    require(root.find("Transport/TimeSignature").get("numerator") == "4" and root.find("Transport/TimeSignature").get("denominator") == "4", "METER_CHANGED")
    structure = root.findall("Structure/Track")
    require(len(structure) == 5, "TRACK_COUNT")
    master = [t for t in structure if t.find("Channel").get("role") == "master"]
    require(len(master) == 1, "MASTER_IDENTITY")
    expected_names = [t["name"] for t in template["tracks"]]
    actual_names = [t.get("name") for t in structure if t not in master]
    require(actual_names == expected_names and len(set(actual_names)) == 4, "TRACK_IDENTITY")
    lanes = root.find("Arrangement/Lanes")
    require(lanes.get("timeUnit") == "beats" and len(lanes) == 4, "TIMELINE_UNIT_OR_LANES")
    sections = {s["key"]: s for s in template["sections"]}
    result = []
    for track, source in zip([t for t in structure if t not in master], template["tracks"], strict=True):
        channel = track.find("Channel")
        require(channel.get("destination") == master[0].find("Channel").get("id"), "ROUTING_REFERENCE")
        require(channel.find("Mute").get("value") == "true", "TRACK_NOT_MUTED")
        require(close(channel.find("Volume").get("value"), .25) and close(channel.find("Pan").get("value"), .5), "MIXER_VALUE")
        matching = [l for l in lanes if l.get("track") == track.get("id")]
        require(len(matching) == 1 and matching[0].get("timeUnit") == "beats", "TRACK_LANE_REFERENCE")
        clips = matching[0].findall("Clips/Clip")
        require(len(clips) == 5, "CLIP_COUNT")
        for clip, (key, start, length) in zip(clips, SPEC, strict=True):
            require(clip.get("name") == sections[key]["name"], "CLIP_NAME")
            require(close(clip.get("time"), start) and close(clip.get("duration"), length), "CLIP_POSITION_OR_LENGTH")
            require(close(clip.get("playStart"), 0) and close(clip.get("playStop"), length) and clip.get("contentTimeUnit") == "beats" and clip.get("enable") == "true", "CLIP_PLAY_RANGE")
            require(clip.get("reference") is None and clip.get("loopStart") is None and clip.get("loopEnd") is None, "UNPLANNED_LOOP_OR_ALIAS")
            content = clip.find("Notes")
            require(content is not None and content.get("timeUnit") == "beats", "NOTE_TIME_UNIT")
            actual = []
            for n in content:
                require(n.tag == "Note" and len(n) == 0, "UNPLANNED_NOTE_EXPRESSION")
                velocity = float(n.get("vel")) * 127
                require(close(velocity, round(velocity)) and 1 <= velocity <= 127, "VELOCITY_VALUE")
                actual.append((float(n.get("time")), float(n.get("duration")), int(n.get("channel")), int(n.get("key")), round(velocity)))
            pattern = next(c for c in source["clips"] if c["section"] == key)
            expected = [(n["step"] / 4 + offset, n["duration"], n["channel"], n["pitch"], n["velocity"]) for offset in range(0, length, 8) for n in pattern["notes"]]
            require(sorted(actual) == sorted(expected), "NOTE_CONTENT_MISMATCH")
            result.append({"track": track.get("name"), "section": key, "startBeat": start, "lengthBeats": length, "notes": len(actual)})
    actual_markers = [(float(m.get("time")), m.get("name")) for m in root.findall("Arrangement/Markers/Marker")]
    expected_markers = [(start, sections[key]["name"]) for key, start, _ in SPEC] + [(128, "End")]
    require(actual_markers == expected_markers, "MARKER_CONTENT")
    require(len(root.findall("Scenes/Scene")) == 0, "UNPLANNED_LAUNCHER_SCENES")
    return {"regularTracks": 4, "masterTracks": 1, "clips": result, "expandedNotes": sum(c["notes"] for c in result), "markers": actual_markers, "endBeat": 128, "allRegularTracksMuted": True}


def verify_owned_files():
    proof = json.loads((ROOT / "docs/MUSIC_MVP_EXCHANGE_CREATED_20261018.json").read_text(encoding="utf-8"))
    template_bytes = Path(proof["template"]).read_bytes()
    require(hashlib.sha256(template_bytes).hexdigest() == proof["templateSha256"], "TEMPLATE_CHANGED")
    for ref in proof["references"]:
        require(hashlib.sha256(Path(ref["path"]).read_bytes()).hexdigest() == ref["sha256"], "REFERENCE_CHANGED")
    for item in proof["files"]:
        require(hashlib.sha256(Path(item["path"]).read_bytes()).hexdigest() == item["sha256"], "ARTIFACT_CHANGED")
    path = Path(proof["files"][0]["path"])
    with zipfile.ZipFile(path) as archive:
        require(archive.namelist() == ["project.xml", "metadata.xml"], "ZIP_UNEXPECTED_ENTRIES")
        require(sum(i.file_size for i in archive.infolist()) <= 1048576, "ZIP_SIZE_LIMIT")
        require(archive.testzip() is None, "ZIP_CRC_FAILURE")
        project, metadata = archive.read("project.xml"), archive.read("metadata.xml")
    require(hashlib.sha256(project).hexdigest() == proof["projectXmlSha256"], "PROJECT_XML_CHANGED")
    require(hashlib.sha256(metadata).hexdigest() == proof["metadataXmlSha256"], "METADATA_XML_CHANGED")
    parser = etree.XMLParser(resolve_entities=False, no_network=True, load_dtd=False)
    etree.XMLSchema(etree.parse(str(ROOT / "references/dawproject-20261018/MetaData.xsd"), parser)).assertValid(etree.fromstring(metadata, parser))
    result = verify_project(project, json.loads(template_bytes))
    result.update(status="PERSISTED_DAWPROJECT_OFFLINE_SCHEMA_AND_ALL_NOTE_POSITIONS_VERIFIED", files=proof["files"], nativeCalls=0, bitwigImportVerified=False, bitwigSaveReopenVerified=False, audioVerified=False, fullGoalComplete=False)
    out = ROOT / "docs/MUSIC_MVP_DAWPROJECT_CONTENT_VERIFIED_20261018.json"
    with out.open("x", encoding="utf-8") as handle:
        json.dump(result, handle, ensure_ascii=False, indent=2)
        handle.write("\n")
    print(json.dumps({"status": result["status"], "notes": result["expandedNotes"], "clips": len(result["clips"]), "endBeat": result["endBeat"], "nativeCalls": 0}))


if __name__ == "__main__":
    verify_owned_files()
