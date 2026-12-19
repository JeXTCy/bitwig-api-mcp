import test from 'node:test';
import assert from 'node:assert/strict';
import { projectReadToolProof, nativeProjectReadProof } from '../scripts/opencode-event-proof.mjs';
const project = 'MCP TEST SYNTHETIC EVENT';
const result = { success: true, verified: true, target: 'application.projectName', value: project, requestId: 'SYNTHETIC_ID' };
const event = () => ({ type: 'tool_use', part: { type: 'tool', tool: 'bitwig-mcp_bitwig_api_read', state: { status: 'completed', input: { path: 'application.projectName' }, output: JSON.stringify(result) } } });
test('completed real-tool shape can identify a result but free-form success text cannot', () => {
  assert.equal(projectReadToolProof(event(), project).projectReadVerified, true);
  assert.equal(projectReadToolProof({ type: 'text', part: { type: 'text', text: JSON.stringify(result) } }, project).projectReadVerified, false);
});
test('wrong server prefix, failed tool and wrong project never count as native read proof', () => {
  const wrong = event(); wrong.part.tool = 'bitwig-api_bitwig_api_read'; assert.equal(projectReadToolProof(wrong, project).projectReadVerified, false);
  const failed = event(); failed.part.state.status = 'error'; assert.equal(projectReadToolProof(failed, project).projectReadVerified, false);
  assert.equal(projectReadToolProof(event(), 'MCP TEST OTHER').projectReadVerified, false);
});
test('nested MCP text content is supported without accepting an unrelated target', () => {
  const e = event(); e.part.state.output = JSON.stringify({ content: [{ type: 'text', text: JSON.stringify(result) }] });
  assert.equal(projectReadToolProof(e, project).projectReadVerified, true);
  e.part.state.input.path = 'transport.tempo'; assert.equal(projectReadToolProof(e, project).projectReadVerified, false);
});
test('native proof requires own before/after scope, verified receipt and the exact requested read', () => {
  const receipt = { request: { op: 'read', path: 'application.projectName' }, ownScopeBefore: true, ownScopeAfter: true, resultReceived: true, result };
  assert.equal(nativeProjectReadProof([receipt], project), true); assert.equal(nativeProjectReadProof([], project), false);
  assert.equal(nativeProjectReadProof([{ ...receipt, ownScopeAfter: false }], project), false);
  assert.equal(nativeProjectReadProof([{ ...receipt, request: { op: 'writeNotes' } }], project), false);
});
