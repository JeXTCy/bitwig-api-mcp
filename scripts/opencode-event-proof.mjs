// Only a completed real tool event plus a matching native receipt is evidence.
// Free-form assistant text, reasoning and an exit code are never sufficient.
function objects(value, depth = 0) {
  if (depth > 8 || value === null || value === undefined) return [];
  if (typeof value === 'string') { try { return objects(JSON.parse(value), depth + 1); } catch { return []; } }
  if (Array.isArray(value)) return value.flatMap(v => objects(v, depth + 1));
  if (typeof value !== 'object') return [];
  return [value, ...Object.values(value).flatMap(v => objects(v, depth + 1))];
}
export function projectReadToolProof(event, expectedProject) {
  const p = event?.part, state = p?.state;
  const matching = event?.type === 'tool_use' && p.type === 'tool' && p.tool === 'bitwig-mcp_bitwig_api_read' &&
    state?.status === 'completed' && state.input?.path === 'application.projectName';
  const result = matching ? objects(state.output).find(r => r.success === true && r.verified === true && r.target === 'application.projectName' && r.value === expectedProject) : undefined;
  return { eventType: event?.type || null, tool: p?.type === 'tool' ? p.tool : null, completed: matching,
    projectReadVerified: Boolean(result), requestId: result && typeof result.requestId === 'string' ? result.requestId : null };
}
export function nativeProjectReadProof(receipts, expectedProject) {
  return receipts.length > 0 && receipts.every(r => r.request?.op === 'read' && r.request.path === 'application.projectName' &&
    r.ownScopeBefore === true && r.ownScopeAfter === true && r.resultReceived === true && r.result?.success === true &&
    r.result.verified === true && r.result.value === expectedProject && r.result.executionUnknown !== true);
}
