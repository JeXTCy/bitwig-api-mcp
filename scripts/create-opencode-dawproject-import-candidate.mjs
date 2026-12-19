import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readStoredZipEntries } from "../src/dawproject-stored-zip.mjs";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const tracks = [
  { id: 1, name: "MCP Import Test Drums", type: "drum", color: "#cc5533", midiChannel: 10, muted: true },
  { id: 2, name: "MCP Import Test Bass", type: "bass", color: "#3366aa", midiChannel: 1, muted: true },
  { id: 3, name: "MCP Import Test Chords", type: "synth", color: "#669944", midiChannel: 2, muted: true },
  { id: 4, name: "MCP Import Test Melody", type: "synth", color: "#aa66bb", midiChannel: 3, muted: true },
];
const sections = [
  { id: "intro", name: "Intro", start: 1, length: 4 },
  { id: "build", name: "Build", start: 5, length: 4 },
  { id: "break", name: "Break", start: 9, length: 4 },
  { id: "drop", name: "Drop", start: 13, length: 16 },
  { id: "outro", name: "Outro", start: 29, length: 4 },
];

function note(pitch, startBeat, durationBeats, velocity) {
  return { pitch, startBeat, durationBeats, velocity };
}

function notesFor(trackId, section) {
  const notes = [];
  for (let bar = 0; bar < section.length; bar += 1) {
    const offset = bar * 4;
    if (trackId === 1) {
      notes.push(note(36, offset, 0.25, 0.9), note(42, offset + 1, 0.125, 0.55), note(38, offset + 2, 0.25, 0.8), note(42, offset + 3, 0.125, 0.55));
    } else if (trackId === 2) {
      for (let beat = 0; beat < 4; beat += 1) notes.push(note(36 + ((bar + beat) % 2) * 7, offset + beat, 0.75, 0.78));
    } else if (trackId === 3) {
      const chordA = [60, 63, 67];
      const chordB = [62, 65, 69];
      for (const pitch of chordA) notes.push(note(pitch, offset, 1.5, 0.62));
      for (const pitch of chordB) notes.push(note(pitch, offset + 2, 1.5, 0.62));
    } else {
      const pitches = [72, 76, 79, 83, 79, 76];
      pitches.forEach((pitch, index) => notes.push(note(pitch + ((bar + section.start) % 2), offset + index * 0.5, 0.25, 0.72)));
      if (bar === 0 && ["intro", "build", "break", "drop"].includes(section.id)) {
        notes.push(note(84, offset + 3.25, 0.25, 0.68), note(86, offset + 3.5, 0.25, 0.68));
      }
    }
  }
  return notes;
}

const patterns = [];
for (const track of tracks) {
  for (const section of sections) {
    patterns.push({
      id: `${track.id}-${section.id}`,
      trackId: track.id,
      start: section.start,
      length: section.length,
      name: `${track.name} ${section.name}`,
      color: track.color,
      notes: notesFor(track.id, section),
    });
  }
}
const project = {
  version: 1,
  name: "MCP TEST OpenCode A1 20261022",
  bpm: 120,
  key: "F#",
  scale: "Minor",
  genre: "Prog Psy",
  totalBars: 32,
  tracks,
  patterns,
  sections,
  automation: [],
  loop: { enabled: false, start: 1, end: 33 },
};

const client = new Client({ name: "opencode-dawproject-candidate-builder", version: "1.0.0" });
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
  assert.equal(result.tracks, 4);
  assert.equal(result.clips, 20);
  assert.equal(result.notes, 648);
  assert.equal(result.sectionMarkers, 5);
  assert.equal(result.bitwigImportVerified, false);
  assert.equal(result.nativeBitwigCalls, 0);
  const persisted = await readFile(result.path);
  const entries = readStoredZipEntries(persisted);
  assert.equal(entries.get("project.xml").includes(Buffer.from("MCP Import Test Melody Drop")), true);
  assert.equal(entries.get("project.xml").includes(Buffer.from('name="Outro"')), true);
  process.stdout.write(`${JSON.stringify({ tool: "dawproject_export_arrangement", ...result, toolDiscoveryCount: listed.tools.length, persistedXmlEntries: [...entries.keys()].sort() }, null, 2)}\n`);
} finally {
  await client.close();
}
