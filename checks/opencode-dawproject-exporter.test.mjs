import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { mkdir, mkdtemp, readFile, realpath, rm } from "node:fs/promises";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { buildDawproject, dawprojectOutputRoot, writeDawprojectArtifact } from "../src/opencode-dawproject-exporter.mjs";
import { readStoredZipEntries } from "../src/dawproject-stored-zip.mjs";
import { createDawprojectMcpServer } from "../src/opencode-dawproject-server.mjs";

function fixture() {
  const sections = [
    { id: "intro", name: "Intro", start: 1, length: 4, color: "#446688" },
    { id: "drop", name: "Drop", start: 5, length: 4, color: "#dd5533" },
  ];
  const tracks = [
    { id: 1, name: "MCP Test Bass", type: "bass", color: "#3366aa", midiChannel: 2, muted: true },
    { id: 2, name: "MCP Test Lead", type: "synth", color: "#aa6633", midiChannel: 1, muted: true },
  ];
  const patterns = [];
  for (const track of tracks) {
    for (const [index, section] of sections.entries()) {
      patterns.push({
        id: `${track.id}-${section.id}`,
        trackId: track.id,
        start: section.start,
        length: section.length,
        name: `${track.name} ${section.name}`,
        color: track.color,
        notes: [
          { pitch: track.id === 1 ? 36 : 72, startBeat: index * 0.5, durationBeats: 0.5, velocity: 0.8 },
          { pitch: track.id === 1 ? 43 : 76, startBeat: index * 0.5 + 1, durationBeats: 0.25, velocity: 0.6 },
        ],
      });
    }
  }
  return {
    version: 1,
    name: "MCP Arranger Import Test 20261022",
    bpm: 128,
    key: "F#",
    scale: "Minor",
    genre: "Prog Psy",
    totalBars: 8,
    tracks,
    patterns,
    sections,
    automation: [],
    loop: { enabled: false, start: 1, end: 9 },
  };
}

let tempOutput;
before(async () => {
  await mkdir(dawprojectOutputRoot, { recursive: true });
  tempOutput = await mkdtemp(path.join(dawprojectOutputRoot, ".offline-test-"));
});
after(async () => {
  if (tempOutput) await rm(tempOutput, { recursive: true, force: true });
});

test("encodes SongStructure bars and relative note beats into arrangement lanes and section markers", () => {
  const built = buildDawproject(fixture());
  const entries = readStoredZipEntries(built.archive);
  const xml = entries.get("project.xml").toString("utf8");
  assert.deepEqual([...entries.keys()].sort(), ["metadata.xml", "project.xml"]);
  assert.match(xml, /<Lanes id="arrangement-lanes" timeUnit="beats">/);
  assert.match(xml, /<Clip name="MCP Test Bass Intro"[^>]*time="0" duration="16"/);
  assert.match(xml, /<Clip name="MCP Test Bass Drop"[^>]*time="16" duration="16"/);
  assert.match(xml, /<Note time="0" duration="0.5" channel="1" key="36" vel="0.8"\/>/);
  assert.match(xml, /<Marker name="Intro"[^>]*time="0"\/>/);
  assert.match(xml, /<Marker name="Drop"[^>]*time="16"\/>/);
  assert.doesNotMatch(xml, /<Marker\b[^>]*\bid=/);
  const xmlIds = [...xml.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
  assert.equal(new Set(xmlIds).size, xmlIds.length);
  assert.deepEqual(built.counts, { tracks: 2, clips: 4, notes: 8, sectionMarkers: 2, loopMarkers: 0, endBeat: 32 });
  assert.equal(built.warnings.some((warning) => warning.includes("instruments")), true);
});

test("exports a named test shell with no arranger clips or markers", () => {
  const source = fixture();
  source.name = "MCP TEST OpenCode Native 20261024";
  source.tracks = [];
  source.patterns = [];
  source.sections = [];
  source.automation = [];
  source.loop = undefined;

  const built = buildDawproject(source);
  const metadata = readStoredZipEntries(built.archive).get("metadata.xml").toString("utf8");
  assert.match(metadata, /<Title>MCP TEST OpenCode Native 20261024<\/Title>/);
  assert.doesNotMatch(built.projectXml, /<Clip\b/);
  assert.doesNotMatch(built.projectXml, /<Marker\b/);
  assert.match(built.projectXml, /<Structure><\/Structure>/);
  assert.match(built.projectXml, /<Lanes id="arrangement-lanes" timeUnit="beats"><\/Lanes>/);
  assert.deepEqual(built.counts, { tracks: 0, clips: 0, notes: 0, sectionMarkers: 0, loopMarkers: 0, endBeat: 32 });
});

test("rejects invalid references, note ranges, and XML control characters", () => {
  const missingTrack = fixture();
  missingTrack.patterns[0].trackId = 99;
  assert.throws(() => buildDawproject(missingTrack), /DAWPROJECT_PATTERN_TRACK_MISSING/);

  const outOfRange = fixture();
  outOfRange.patterns[0].notes[0].startBeat = 16;
  assert.throws(() => buildDawproject(outOfRange), /DAWPROJECT_NOTE_OUT_OF_RANGE/);

  const invalidXml = fixture();
  invalidXml.name = "Invalid\u0001Name";
  assert.throws(() => buildDawproject(invalidXml), /DAWPROJECT_XML_CHARACTER_INVALID/);
});

test("exports supported MIDI CC automation and clearly marks a loop as two markers", () => {
  const source = fixture();
  source.loop = { enabled: true, start: 5, end: 9 };
  source.patterns[0].automation = [{ beat: 0, value: 64, controller: 74 }];
  source.automation = [{ id: "global-cutoff", trackId: 2, controller: 74, points: [{ beat: 0, value: 80 }] }];
  const built = buildDawproject(source);
  assert.match(built.projectXml, /<Target controller="74" channel="1"\/>/);
  assert.match(built.projectXml, /<Marker name="Loop Start \(SongStructure\)" time="16"\/>/);
  assert.match(built.projectXml, /<Marker name="Loop End \(SongStructure\)" time="32"\/>/);
  assert.match(built.warnings.join(" "), /no standardized global loop field/i);
  assert.equal(built.counts.loopMarkers, 2);
});

test("persists a unique artifact and verifies its bytes and XML entries by independent readback", async () => {
  const first = await writeDawprojectArtifact(fixture(), { targetRoot: tempOutput });
  const second = await writeDawprojectArtifact(fixture(), { targetRoot: tempOutput });
  assert.equal(first.status, "OFFLINE_EXPORT_VERIFIED_NOT_IMPORTED");
  assert.equal(first.bitwigImportVerified, false);
  assert.equal(first.nativeBitwigCalls, 0);
  assert.notEqual(first.path, second.path);
  assert.equal(path.basename(first.path), `${fixture().name}.dawproject`);
  assert.notEqual(path.dirname(first.path), path.dirname(second.path));
  const outputRoot = await realpath(tempOutput);
  const firstExportDirectory = await realpath(path.dirname(first.path));
  const relativeDirectory = path.relative(outputRoot, firstExportDirectory);
  assert.ok(relativeDirectory.length > 0 && relativeDirectory !== ".." && !relativeDirectory.startsWith(`..${path.sep}`) && !path.isAbsolute(relativeDirectory));
  const bytes = await readFile(first.path);
  assert.equal(bytes.length, first.bytes);
  assert.equal(readStoredZipEntries(bytes).get("project.xml").includes(Buffer.from("MCP Test Lead Drop")), true);
});

test("rejects Windows-invalid names before creating an export directory", async () => {
  const source = fixture();
  source.name = "MCP TEST OpenCode: Native";
  await assert.rejects(writeDawprojectArtifact(source, { targetRoot: tempOutput }), /DAWPROJECT_NAME_NOT_WINDOWS_FILE_SAFE/);
});

test("normal MCP discovery and a deterministic tool call return an offline artifact, not a native Bitwig claim", async () => {
  const server = createDawprojectMcpServer({ writeArtifact: (project) => writeDawprojectArtifact(project, { targetRoot: tempOutput }) });
  const client = new Client({ name: "dawproject-offline-client", version: "1.0.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  try {
    await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
    const listed = await client.listTools();
    assert.deepEqual(listed.tools.map((tool) => tool.name), ["dawproject_export_arrangement"]);
    const result = await client.callTool({ name: "dawproject_export_arrangement", arguments: { project: fixture() } });
    assert.equal(result.isError, undefined);
    const payload = result.structuredContent;
    assert.equal(payload.status, "OFFLINE_EXPORT_VERIFIED_NOT_IMPORTED");
    assert.equal(payload.tracks, 2);
    assert.equal(payload.clips, 4);
    assert.equal(payload.notes, 8);
    assert.equal(payload.nativeBitwigCalls, 0);
    assert.equal((await readFile(payload.path)).length, payload.bytes);
  } finally {
    await client.close();
    await server.close();
  }
});
