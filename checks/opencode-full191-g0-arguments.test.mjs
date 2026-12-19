import assert from 'node:assert/strict';
import test from 'node:test';
import { resolve } from 'node:path';
import { parseFull191G0Arguments } from '../scripts/opencode-full191-g0-arguments.mjs';

const defaults = Object.freeze({
  authorizationPath: resolve('docs/default-g0.json'),
  candidateMetadataPath: resolve('drafts/default-candidate.json'),
  installedArchivePath: resolve('Documents/default.bwextension'),
  projectName: 'MCP TEST OpenCode Full191 A1 20261023'
});

test('keeps the existing minimal capture command and resolves configured defaults', () => {
  const parsed = parseFull191G0Arguments(['--authorization', 'docs/decision.json', '--capture'], defaults);
  assert.deepEqual(parsed, {
    authorizationPath: resolve('docs/decision.json'),
    candidateMetadataPath: defaults.candidateMetadataPath,
    installedArchivePath: defaults.installedArchivePath,
    projectName: defaults.projectName
  });
});

test('accepts exact candidate, archive, and project-name overrides', () => {
  const parsed = parseFull191G0Arguments([
    '--authorization', 'docs/decision.json',
    '--candidate-metadata', 'drafts/candidate.json',
    '--installed-archive', 'C:/Bitwig/Extensions/test.bwextension',
    '--project-name', 'MCP TEST Empty 20261024',
    '--capture'
  ], defaults);
  assert.deepEqual(parsed, {
    authorizationPath: resolve('docs/decision.json'),
    candidateMetadataPath: resolve('drafts/candidate.json'),
    installedArchivePath: resolve('C:/Bitwig/Extensions/test.bwextension'),
    projectName: 'MCP TEST Empty 20261024'
  });
});

test('requires an authorization and explicit capture flag', () => {
  assert.throws(() => parseFull191G0Arguments(['--capture'], defaults));
  assert.throws(() => parseFull191G0Arguments(['--authorization', 'docs/decision.json'], defaults),
    /FULL191_G0_EXPLICIT_CAPTURE_FLAG_REQUIRED/);
});

test('rejects project names outside the exact frame gate length', () => {
  assert.throws(() => parseFull191G0Arguments([
    '--authorization', 'docs/decision.json', '--project-name', '', '--capture'
  ], defaults), /FULL191_G0_PROJECT_NAME_INVALID/);
  assert.throws(() => parseFull191G0Arguments([
    '--authorization', 'docs/decision.json', '--project-name', 'X'.repeat(257), '--capture'
  ], defaults), /FULL191_G0_PROJECT_NAME_INVALID/);
});

test('rejects unknown and malformed options before host inspection', () => {
  assert.throws(() => parseFull191G0Arguments([
    '--authorization', 'docs/decision.json', '--capture', '--pid', '48512'
  ], defaults));
  assert.throws(() => parseFull191G0Arguments([
    '--authorization', 'docs/decision.json', '--capture', '--candidate-metadata'
  ], defaults));
});
