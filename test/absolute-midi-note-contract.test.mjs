import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';

test('absolute MIDI note tool is separate from the legacy relative pitch contract', () => {
  const tool = definitions.find(item => item.name === 'bitwig_set_absolute_midi_note');
  const legacy = definitions.find(item => item.name === 'bitwig_set_notes');
  const gridReader = definitions.find(item => item.name === 'bitwig_get_notes');
  assert.ok(tool, 'absolute MIDI note tool is registered');
  assert.ok(legacy, 'legacy relative-grid tool remains registered');
  assert.ok(gridReader, 'note-grid reader is registered');
  assert.equal(gridReader.readOnly, false, 'the tool can navigate the native note grid');
  assert.equal(gridReader.destructive, false, 'grid navigation does not alter project content');
  assert.ok(gridReader.schema.navigate, 'the navigation-capable contract remains explicit');
  assert.equal(tool.readOnly, false);
  assert.equal(tool.destructive, true);
  assert.match(tool.description, /absolutePitchContractMatched/);
  assert.match(tool.description, /absolutePitchIndependentlyRead=false/);
  assert.doesNotMatch(tool.description, /absolutePitchVerified/);
  assert.ok(tool.schema.midiNote);
  assert.equal(tool.schema.pitch, undefined);
  assert.ok(legacy.schema.notes, 'legacy tool retains its notes array');

  const parser = z.object(tool.schema).strict();
  const valid = {
    context: 'fresh-pinned-clip-context',
    expectedExtensionInstanceId: '123e4567-e89b-42d3-a456-426614174000',
    step: 3,
    midiNote: 42,
    channel: 0,
    velocity: 96,
    duration: 0.25,
    confirm: true
  };
  assert.equal(parser.parse(valid).midiNote, 42);
  assert.equal(parser.parse(valid).dryRun, false);
  assert.equal(parser.safeParse({ ...valid, midiNote: 128 }).success, false);
  assert.equal(parser.safeParse({ ...valid, midiNote: 42, pitch: 42 }).success, false);
  assert.equal(parser.safeParse({ ...valid, expectedExtensionInstanceId: undefined }).success, false);
});
