import copy
import importlib.util
import json
from pathlib import Path
import unittest
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parent.parent


def load(name):
    spec = importlib.util.spec_from_file_location(name, ROOT / "scripts" / (name + ".py"))
    result = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(result)
    return result


writer = load("music_mvp_exchange_20261025")
reader = load("verify_music_mvp_exchange_20261018")


class MusicExchangeTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.template = json.loads((ROOT / "docs/MUSIC_MVP_20261025_OFFLINE_TEMPLATE.json").read_text())
        cls.timeline = json.loads((ROOT / "docs/MUSIC_MVP_20261025_OFFLINE_PROOF.json").read_text())["plannedTimeline"]

    def test_schema_and_independent_complete_content_check(self):
        plan = writer.normalize_plan(self.template, self.timeline)
        result = reader.verify_project(writer.project_xml(plan), self.template)
        self.assertEqual(result["expandedNotes"], 648)
        self.assertEqual(len(result["clips"]), 20)
        self.assertEqual(result["endBeat"], 128)

    def test_same_inputs_produce_same_zip_and_midi_bytes(self):
        plan = writer.normalize_plan(self.template, self.timeline)
        xml, metadata = writer.project_xml(plan), writer.metadata_xml()
        self.assertEqual(writer.archive_bytes(xml, metadata), writer.archive_bytes(xml, metadata))
        self.assertEqual(writer.midi_bytes(plan), writer.midi_bytes(plan))

    def test_source_note_collision_rejected(self):
        request = copy.deepcopy(self.template)
        n = copy.deepcopy(request["tracks"][0]["clips"][0]["notes"][0])
        request["tracks"][0]["clips"][0]["notes"].append(n)
        with self.assertRaisesRegex(ValueError, "SAME_PITCH_COLLISION"):
            writer.normalize_plan(request, self.timeline)

    def test_note_crossing_loop_boundary_rejected(self):
        request = copy.deepcopy(self.template)
        request["tracks"][0]["clips"][0]["notes"][0]["duration"] = 9
        with self.assertRaisesRegex(ValueError, "OUTSIDE_CLIP"):
            writer.normalize_plan(request, self.timeline)

    def test_nonfinite_and_fractional_tick_values_rejected(self):
        for field, value in [("duration", float("nan")), ("duration", .333333), ("velocity", 0), ("channel", 16), ("step", True)]:
            with self.subTest(field=field, value=value):
                request = copy.deepcopy(self.template)
                request["tracks"][0]["clips"][0]["notes"][0][field] = value
                with self.assertRaises(ValueError):
                    writer.normalize_plan(request, self.timeline)

    def test_gap_or_false_repeat_count_rejected(self):
        for field, value in [("startBeat", 1), ("plannedRepetitions", 99)]:
            timeline = copy.deepcopy(self.timeline)
            timeline[0][field] = value
            with self.assertRaises(ValueError):
                writer.normalize_plan(self.template, timeline)

    def test_devices_and_nonmuted_track_rejected(self):
        for field, value in [("devices", [{"unsupported": True}]), ("mute", False)]:
            request = copy.deepcopy(self.template)
            request["tracks"][0][field] = value
            with self.assertRaisesRegex(ValueError, "TRACK_OR_DEVICE_UNSUPPORTED"):
                writer.normalize_plan(request, self.timeline)

    def test_missing_clip_and_extra_note_expression_rejected(self):
        request = copy.deepcopy(self.template)
        request["tracks"][0]["clips"].pop()
        with self.assertRaisesRegex(ValueError, "EACH_TRACK_REQUIRES"):
            writer.normalize_plan(request, self.timeline)
        request = copy.deepcopy(self.template)
        request["tracks"][0]["clips"][0]["notes"][0]["pressure"] = .5
        with self.assertRaisesRegex(ValueError, "BASIC_NOTE_FIELDS"):
            writer.normalize_plan(request, self.timeline)

    def test_schema_valid_tampering_fails_semantic_readback(self):
        xml = writer.project_xml(writer.normalize_plan(self.template, self.timeline))
        mutations = [
            (".//Note", "key", "99"), (".//Note", "duration", ".125"),
            (".//Note", "vel", ".1"), (".//Clip", "time", "1"),
            (".//Marker", "name", "Wrong"), (".//Notes", "timeUnit", "seconds"),
            (".//Channel/Mute", "value", "false"), (".//Channel", "destination", "missing_id"),
        ]
        for path, attribute, value in mutations:
            with self.subTest(path=path, attribute=attribute):
                root = ET.fromstring(xml)
                root.find(path).set(attribute, value)
                with self.assertRaises(Exception):
                    reader.verify_project(ET.tostring(root), self.template)

    def test_extra_note_and_duplicate_lane_rejected(self):
        xml = writer.project_xml(writer.normalize_plan(self.template, self.timeline))
        root = ET.fromstring(xml)
        notes = root.find(".//Notes")
        notes.append(copy.deepcopy(notes[0]))
        with self.assertRaisesRegex(ValueError, "NOTE_CONTENT_MISMATCH"):
            reader.verify_project(ET.tostring(root), self.template)
        root = ET.fromstring(xml)
        lanes = root.find("Arrangement/Lanes")
        lanes.append(copy.deepcopy(lanes[0]))
        with self.assertRaises(Exception):
            reader.verify_project(ET.tostring(root), self.template)

    def test_xml_external_entities_rejected_before_parsing(self):
        with self.assertRaisesRegex(ValueError, "XML_EXTERNAL_DECLARATION"):
            reader.verify_project(b'<!DOCTYPE Project [<!ENTITY test SYSTEM "file:///NOT_READ">]><Project/>', self.template)

    def test_xml_name_text_is_escaped_and_roundtrips(self):
        request = copy.deepcopy(self.template)
        request["tracks"][0]["name"] = 'Owned & <Drums> "one"'
        data = writer.project_xml(writer.normalize_plan(request, self.timeline))
        self.assertIn(b"&amp;", data)
        self.assertEqual(reader.verify_project(data, request)["expandedNotes"], 648)


if __name__ == "__main__":
    unittest.main(verbosity=2)
