import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readStoredZipEntries } from "../src/dawproject-stored-zip.mjs";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const projectName = "MCP TEST OpenCode Full191 A1 20261023";
const tracks = [
  { id: 1, name: "Drums", type: "drum", color: "#cc5533", midiChannel: 10, muted: true },
  { id: 2, name: "Bass", type: "bass", color: "#3366aa", midiChannel: 1, muted: true },
  { id: 3, name: "Lead", type: "synth", color: "#aa66bb", midiChannel: 2, muted: true },
];
const sections = [
  { id: "intro", name: "Intro", start: 1, length: 4 },
  { id: "build", name: "Build", start: 5, length: 4 },
  { id: "drop", name: "Drop", start: 9, length: 4 },
  { id: "outro", name: "Outro", start: 13, length: 4 },
];

function notesFor(trackId, sectionIndex) {
  if (trackId === 1) {
    return [
      { pitch: 36, startBeat: 0, durationBeats: 0.5, velocity: 0.9 },
      { pitch: 42, startBeat: 1, durationBeats: 0.125, velocity: 0.55 },
      { pitch: 38, startBeat: 2, durationBeats: 0.5, velocity: 0.8 },
      { pitch: 42, startBeat: 3, durationBeats: 0.125, velocity: 0.55 },
    ];
  }
  if (trackId === 2) {
    const shift = sectionIndex % 2;
    return [
      { pitch: 36 + shift, startBeat: 0, durationBeats: 1, velocity: 0.8 },
      { pitch: 43 + shift, startBeat: 1, durationBeats: 1, velocity: 0.74 },
      { pitch: 38 + shift, startBeat: 2, durationBeats: 0.5, velocity: 0.76 },
      { pitch: 43 + shift, startBeat: 3, durationBeats: 0.75, velocity: 0.72 },
    ];
  }
  const shift = sectionIndex % 3;
  return [
    { pitch: 72 + shift, startBeat: 0, durationBeats: 0.5, velocity: 0.7 },
    { pitch: 76 + shift, startBeat: 0.5, durationBeats: 0.5, velocity: 0.72 },
    { pitch: 79 + shift, startBeat: 1.5, durationBeats: 0.5, velocity: 0.75 },
    { pitch: 83 + shift, startBeat: 2.5, durationBeats: 1, velocity: 0.78 },
  ];
}

const patterns = tracks.flatMap((track) => sections.map((section, sectionIndex) => ({
  id: `${track.id}-${section.id}`,
  trackId: track.id,
  start: section.start,
  length: section.length,
  name: `${track.name} ${section.name}`,
  color: track.color,
  notes: notesFor(track.id, sectionIndex),
})));

const project = {
  version: 1,
  name: projectName,
  bpm: 138,
  key: "F#",
  scale: "Minor",
  genre: "Prog Psy",
  totalBars: 16,
  tracks,
  patterns,
  sections,
  automation: [],
  loop: { enabled: false, start: 1, end: 17 },
};

const client = new Client({ name: "opencode-dawproject-native-import-test-builder", version: "1.0.0" });
const transport = new StdioClientTransport({
  command: "node",
  args: ["src/opencode-dawproject-server.mjs"],
  cwd: projectRoot,
  stderr: "inherit",
});

try {
  await client.connect(transport);
  const listed = await client.listTools();
  assert.deepEqual(listed.tools.map((tool) => tool.name), ["dawproject_export_arrangement"]);
  const call = await client.callTool({ name: "dawproject_export_arrangement", arguments: { project } });
  assert.equal(call.isError, undefined);
  const result = call.structuredContent;
  assert.equal(result.status, "OFFLINE_EXPORT_VERIFIED_NOT_IMPORTED");
  assert.equal(result.tracks, 3);
  assert.equal(result.clips, 12);
  assert.equal(result.notes, 48);
  assert.equal(result.sectionMarkers, 4);
  assert.equal(result.bitwigImportVerified, false);
  assert.equal(result.nativeBitwigCalls, 0);
  const persisted = await readFile(result.path);
  const entries = readStoredZipEntries(persisted);
  const projectXml = entries.get("project.xml").toString("utf8");
  const metadataXml = entries.get("metadata.xml").toString("utf8");
  assert.equal(metadataXml.includes(`<Title>${projectName}</Title>`), true);
  for (const beat of [0, 16, 32, 48]) {
    assert.equal(projectXml.includes(`time="${beat}" duration="16"`), true);
  }
  process.stdout.write(`${JSON.stringify({
    ...result,
    tool: "dawproject_export_arrangement",
    toolDiscoveryCount: listed.tools.length,
    projectName,
    expectedClipStartsPerTrack: [0, 16, 32, 48],
    expectedClipDurationBeats: 16,
    expectedMarkerNames: sections.map((section) => section.name),
    expectedMarkerBeats: [0, 16, 32, 48],
    tracksMuted: true,
    persistedXmlEntries: [...entries.keys()].sort(),
  }, null, 2)}\n`);
} finally {
  await client.close();
}
