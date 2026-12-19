"""Owned offline music artifacts; no Bitwig, network or UI control."""
from __future__ import annotations

import hashlib
import io
import json
import math
from pathlib import Path
import struct
import xml.etree.ElementTree as ET
import zipfile

ROOT = Path(__file__).resolve().parent.parent
REFERENCE = ROOT / "references/dawproject-20261018"
REFERENCE_COMMIT = "ee4dcdde75940f30e14e55401a26955a58b8322b"
OUTPUT = ROOT / "logs/music-mvp-20261025"
PPQ = 480


def number(value, low, high):
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value) or not low <= value <= high:
        raise ValueError("MVP_NUMBER_OUT_OF_RANGE")
    return value


def integer(value, low, high):
    number(value, low, high)
    if int(value) != value:
        raise ValueError("MVP_INTEGER_REQUIRED")
    return int(value)


def tag(parent, element_name, **attributes):
    return ET.SubElement(parent, element_name, {k: str(v) for k, v in attributes.items()})


def normalize_plan(request, timeline):
    """Expand only explicit basic notes, with all timeline positions in beats."""
    tempo = number(request["tempoBpm"], 20, 666)
    signature = request["timeSignature"]
    if signature != [4, 4]:
        raise ValueError("MVP_ONLY_FOUR_FOUR_SUPPORTED")
    if request.get("groups") or not 1 <= len(request["tracks"]) <= 16 or not 1 <= len(timeline) <= 32:
        raise ValueError("MVP_STRUCTURE_UNSUPPORTED")
    sections = {s["key"]: s for s in request["sections"]}
    if len(sections) != len(request["sections"]) or len(timeline) != len(sections):
        raise ValueError("MVP_SECTION_IDENTITY")
    cursor = 0
    planned = []
    for entry in timeline:
        source = sections.get(entry["section"])
        if source is None or any(p["key"] == entry["section"] for p in planned):
            raise ValueError("MVP_SECTION_IDENTITY")
        start = number(entry["startBeat"], 0, 1000000)
        end = number(entry["endBeat"], 0, 1000000)
        loop = number(source["lengthBeats"], .25, 32)
        repeats = integer((end - start) / loop, 1, 128)
        if start != cursor or entry["launcherLoopBeats"] != loop or entry["plannedRepetitions"] != repeats or entry["bars"] * 4 != end - start:
            raise ValueError("MVP_TIMELINE_GAP_OR_REPEAT_MISMATCH")
        planned.append({"key": source["key"], "name": source["name"], "start": start, "duration": end - start, "loop": loop, "repeats": repeats})
        cursor = end
    names = set()
    tracks = []
    for track in request["tracks"]:
        if track["name"] in names or track.get("type") != "instrument" or track.get("mute") is not True or track.get("devices") or track.get("sends"):
            raise ValueError("MVP_TRACK_OR_DEVICE_UNSUPPORTED")
        names.add(track["name"])
        clips = {c["section"]: c for c in track["clips"]}
        if len(clips) != len(track["clips"]) or set(clips) != set(sections):
            raise ValueError("MVP_EACH_TRACK_REQUIRES_EACH_SECTION")
        expanded = []
        for section in planned:
            clip = clips[section["key"]]
            if set(clip) != {"section", "notes"} or not 1 <= len(clip["notes"]) <= 1024:
                raise ValueError("MVP_EXPLICIT_BASIC_NOTES_REQUIRED")
            source_notes = []
            for n in clip["notes"]:
                if set(n) != {"channel", "step", "pitch", "velocity", "duration"}:
                    raise ValueError("MVP_BASIC_NOTE_FIELDS_ONLY")
                start = integer(n["step"], 0, 127) / 4
                duration = number(n["duration"], 1 / PPQ, 32)
                if start + duration > section["loop"]:
                    raise ValueError("MVP_NOTE_OUTSIDE_CLIP")
                # The MIDI alternative must not silently round musical times.
                if any(abs(v * PPQ - round(v * PPQ)) > 1e-9 for v in [start, duration]):
                    raise ValueError("MVP_TIME_NOT_EXACT_AT_PPQ")
                source_notes.append({"time": start, "duration": duration, "channel": integer(n["channel"], 0, 15), "key": integer(n["pitch"], 0, 127), "velocity": integer(n["velocity"], 1, 127)})
            ends = {}
            for n in sorted(source_notes, key=lambda n: n["time"]):
                lane = (n["channel"], n["key"])
                if ends.get(lane, -1) > n["time"]:
                    raise ValueError("MVP_SAME_PITCH_COLLISION")
                ends[lane] = n["time"] + n["duration"]
            notes = [{**n, "time": n["time"] + repetition * section["loop"]} for repetition in range(section["repeats"]) for n in source_notes]
            expanded.append({"name": section["name"], "time": section["start"], "duration": section["duration"], "notes": notes})
        tracks.append({"name": track["name"], "clips": expanded})
    if sum(len(c["notes"]) for t in tracks for c in t["clips"]) > 8192:
        raise ValueError("MVP_NOTE_LIMIT")
    return {"tempo": tempo, "signature": signature, "end": cursor, "sections": planned, "tracks": tracks}


def project_xml(plan):
    project = ET.Element("Project", {"version": "1.0"})
    tag(project, "Application", name="Bitwig MCP Offline Export", version="0.1.0")
    transport = tag(project, "Transport")
    tag(transport, "Tempo", id="tempo", unit="bpm", value=plan["tempo"], min=20, max=666)
    tag(transport, "TimeSignature", id="meter", numerator=4, denominator=4)
    structure = tag(project, "Structure")
    for index, track in enumerate(plan["tracks"]):
        item = tag(structure, "Track", id=f"track_{index}", name=track["name"], contentType="notes", loaded="true")
        channel = tag(item, "Channel", id=f"channel_{index}", destination="channel_master", role="regular", audioChannels=2, solo="false")
        tag(channel, "Mute", id=f"mute_{index}", value="true")
        tag(channel, "Pan", id=f"pan_{index}", unit="normalized", value=.5, min=0, max=1)
        tag(channel, "Volume", id=f"volume_{index}", unit="linear", value=.25, min=0, max=2)
    master = tag(structure, "Track", id="track_master", name="Master", contentType="audio notes", loaded="true")
    channel = tag(master, "Channel", id="channel_master", role="master", audioChannels=2, solo="false")
    tag(channel, "Mute", id="mute_master", value="false")
    tag(channel, "Pan", id="pan_master", unit="normalized", value=.5, min=0, max=1)
    tag(channel, "Volume", id="volume_master", unit="linear", value=1, min=0, max=2)
    arrangement = tag(project, "Arrangement", id="arrangement")
    lanes = tag(arrangement, "Lanes", id="timeline", timeUnit="beats")
    for index, track in enumerate(plan["tracks"]):
        lane = tag(lanes, "Lanes", id=f"lane_{index}", track=f"track_{index}", timeUnit="beats")
        clips = tag(lane, "Clips", id=f"clips_{index}", timeUnit="beats")
        for ci, clip in enumerate(track["clips"]):
            item = tag(clips, "Clip", name=clip["name"], time=clip["time"], duration=clip["duration"], contentTimeUnit="beats", playStart=0, playStop=clip["duration"], enable="true")
            notes = tag(item, "Notes", id=f"notes_{index}_{ci}", timeUnit="beats")
            for n in clip["notes"]:
                tag(notes, "Note", time=n["time"], duration=n["duration"], channel=n["channel"], key=n["key"], vel=format(n["velocity"] / 127, ".17g"))
    markers = tag(arrangement, "Markers", id="markers", timeUnit="beats")
    for section in plan["sections"]:
        tag(markers, "Marker", name=section["name"], time=section["start"])
    tag(markers, "Marker", name="End", time=plan["end"])
    tag(project, "Scenes")
    ET.indent(project, space="  ")
    return ET.tostring(project, encoding="utf-8", xml_declaration=True)


def metadata_xml():
    metadata = ET.Element("MetaData")
    tag(metadata, "Title").text = "MCP MVP 32 Bars"
    tag(metadata, "Comment").text = "Editable MIDI sketch: Drums, Bass, Chords, Melody."
    return ET.tostring(metadata, encoding="utf-8", xml_declaration=True)


def archive_bytes(project, metadata):
    result = io.BytesIO()
    with zipfile.ZipFile(result, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        for name, value in [("project.xml", project), ("metadata.xml", metadata)]:
            info = zipfile.ZipInfo(name, (1980, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o600 << 16
            archive.writestr(info, value)
    return result.getvalue()


def vlq(value):
    value = integer(value, 0, 0x0fffffff)
    out = [value & 127]
    while value >> 7:
        value >>= 7
        out.insert(0, (value & 127) | 128)
    return bytes(out)


def midi_bytes(plan):
    # SMF1 is a portable basic-note alternative, not a device or clip export.
    def text(kind, value):
        encoded = value.encode("ascii")
        return bytes([255, kind]) + vlq(len(encoded)) + encoded

    def track(events):
        data = bytearray()
        previous = 0
        for tick, order, event in sorted(events, key=lambda e: (e[0], e[1])):
            data.extend(vlq(tick - previous))
            data.extend(event)
            previous = tick
        end_tick = round(plan["end"] * PPQ)
        data.extend(vlq(end_tick - previous) + b"\xff\x2f\x00")
        return b"MTrk" + struct.pack(">I", len(data)) + data

    tempo = round(60000000 / plan["tempo"])
    if abs(60000000 / tempo - plan["tempo"]) > 1e-9:
        raise ValueError("MVP_TEMPO_NOT_EXACT_IN_SMF")
    conductor = [(0, 0, text(3, "Arrangement")), (0, 1, b"\xff\x51\x03" + tempo.to_bytes(3, "big")), (0, 2, b"\xff\x58\x04\x04\x02\x18\x08")]
    conductor.extend((round(s["start"] * PPQ), 3, text(6, s["name"])) for s in plan["sections"])
    conductor.append((round(plan["end"] * PPQ), 3, text(6, "End")))
    tracks = [track(conductor)]
    for item in plan["tracks"]:
        events = [(0, -1, text(3, item["name"]))]
        for clip in item["clips"]:
            for n in clip["notes"]:
                tick = round((clip["time"] + n["time"]) * PPQ)
                events.append((tick, 1, bytes([0x90 | n["channel"], n["key"], n["velocity"]])))
                events.append((tick + round(n["duration"] * PPQ), 0, bytes([0x80 | n["channel"], n["key"], 0])))
        tracks.append(track(events))
    return b"MThd" + struct.pack(">IHHH", 6, 1, len(tracks), PPQ) + b"".join(tracks)


def create_owned_artifacts():
    template_path = ROOT / "docs/MUSIC_MVP_20261025_OFFLINE_TEMPLATE.json"
    proof_path = ROOT / "docs/MUSIC_MVP_20261025_OFFLINE_PROOF.json"
    template = json.loads(template_path.read_text(encoding="utf-8"))
    previous = json.loads(proof_path.read_text(encoding="utf-8"))
    if hashlib.sha256(template_path.read_bytes()).hexdigest() != previous["templateSha256"]:
        raise ValueError("MVP_TEMPLATE_HASH_CHANGED")
    plan = normalize_plan(template, previous["plannedTimeline"])
    project, metadata = project_xml(plan), metadata_xml()
    # Independent XML parser and pinned official schemas, with no external fetch.
    from lxml import etree
    parser = etree.XMLParser(resolve_entities=False, no_network=True, load_dtd=False)
    for name, data in [("Project", project), ("MetaData", metadata)]:
        schema = etree.XMLSchema(etree.parse(str(REFERENCE / (name + ".xsd")), parser))
        schema.assertValid(etree.fromstring(data, parser))
    daw = archive_bytes(project, metadata)
    midi = midi_bytes(plan)
    OUTPUT.mkdir(exist_ok=False)
    files = []
    for name, data in [("MCP MVP 32 Bars.dawproject", daw), ("MCP MVP 32 Bars.mid", midi)]:
        path = OUTPUT / name
        with path.open("xb") as handle:
            handle.write(data)
        reread = path.read_bytes()
        if reread != data:
            raise ValueError("MVP_FILE_READBACK_MISMATCH")
        files.append({"path": str(path), "bytes": len(data), "sha256": hashlib.sha256(reread).hexdigest()})
    references = []
    for name in ["Project.xsd", "MetaData.xsd", "LICENSE", "README.md", "Reference.html"]:
        data = (REFERENCE / name).read_bytes()
        references.append({"path": str(REFERENCE / name), "sha256": hashlib.sha256(data).hexdigest(), "url": f"https://raw.githubusercontent.com/bitwig/dawproject/{REFERENCE_COMMIT}/{name}"})
    proof = {"status": "OWNED_DAWPROJECT_AND_SMF1_CREATED_SCHEMA_VALIDATED_NOT_IMPORTED", "templateSha256": previous["templateSha256"], "template": str(template_path), "timelineSource": str(proof_path), "files": files, "referenceCommit": REFERENCE_COMMIT, "license": "MIT Copyright (c) 2020 Bitwig; unmodified license retained with pinned schemas", "references": references, "projectXmlSha256": hashlib.sha256(project).hexdigest(), "metadataXmlSha256": hashlib.sha256(metadata).hexdigest(), "regularTracks": len(plan["tracks"]), "masterTracks": 1, "clips": sum(len(t["clips"]) for t in plan["tracks"]), "expandedNotes": sum(len(c["notes"]) for t in plan["tracks"] for c in t["clips"]), "markers": len(plan["sections"]) + 1, "endBeat": plan["end"], "ppq": PPQ, "instrumentsIncluded": False, "allRegularTracksMuted": True, "nativeCalls": 0, "bitwigImportVerified": False, "bitwigArrangerTimelineVerified": False, "bitwigSaveReopenVerified": False, "audioVerified": False, "fullGoalComplete": False}
    with (ROOT / "docs/MUSIC_MVP_EXCHANGE_CREATED_20261018.json").open("x", encoding="utf-8") as handle:
        json.dump(proof, handle, ensure_ascii=False, indent=2)
        handle.write("\n")
    print(json.dumps({"status": proof["status"], "tracks": proof["regularTracks"], "clips": proof["clips"], "notes": proof["expandedNotes"], "markers": proof["markers"], "endBeat": proof["endBeat"], "files": files, "nativeCalls": 0}))


if __name__ == "__main__":
    create_owned_artifacts()
