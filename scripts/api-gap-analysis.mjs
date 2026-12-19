// Static/runtime discovery only. A callable declaration is never execution evidence.
export function selectHandles(handles, maximum = 192) {
  if (!Array.isArray(handles) || handles.some(p => typeof p !== 'string') || !Number.isInteger(maximum) || maximum < 1) throw Error('INVALID_HANDLE_SCAN');
  const all = [...new Set(handles)].sort(), selected = [], shapes = new Set();
  const priority = p => p.includes('.') ? p.split('.').length : 0;
  for (const path of [...all].sort((a,b) => priority(a)-priority(b) || a.localeCompare(b))) {
    const shape = path.replace(/(^|\.)(\d+)(?=\.|$)/g, '$1#');
    if (shapes.has(shape)) continue;
    shapes.add(shape);
    if (selected.length < maximum) selected.push(path);
  }
  return {selected, registeredHandleCount: all.length, distinctPathShapes: shapes.size, completeHandleInspection: selected.length === all.length, numericExamplesAreRepresentativesOnly: true};
}
export function analyzeDeclarations(inventory, inspections) {
  const observed = new Map();
  for (const inspection of inspections) {
    if (!inspection || typeof inspection.target !== 'string' || !Array.isArray(inspection.methods)) throw Error('INVALID_INSPECTION');
    for (const method of inspection.methods) {
      if (typeof method.signature !== 'string' || typeof method.callable !== 'boolean') throw Error('INVALID_METHOD_DECLARATION');
      const record = observed.get(method.signature) || {signature: method.signature, paths: [], callablePaths: [], blockedPaths: []};
      record.paths.push(inspection.target);
      (method.callable ? record.callablePaths : record.blockedPaths).push(inspection.target);
      observed.set(method.signature, record);
    }
  }
  const rows = inventory.methods.map((method,index) => {
    const signatures = [...new Set((method.reflectedMethods || []).map(m => m.signature))];
    const bindings = signatures.map(signature => observed.get(signature)).filter(Boolean);
    const callable = bindings.some(b => b.callablePaths.length), blocked = bindings.some(b => b.blockedPaths.length);
    return {index, type: method.type, method: method.method, documentedSignature: method.signature,
      classification: callable && blocked ? 'MIXED_BINDING_POLICY_EXECUTION_UNPROVEN' : callable ? 'CALLABLE_DECLARATION_ON_INSPECTED_BINDING_EXECUTION_UNPROVEN' : blocked ? 'DECLARATION_PRESENT_GENERIC_POLICY_BLOCKED' : 'DECLARATION_NOT_OBSERVED_IN_THIS_BOUNDED_SCAN',
      documentedAvailable: method.available === true, inventoryReflectedSignatures: signatures,
      inspectedBindings: bindings, executed: null, executionEvidence: 'NOT_COLLECTED_PER_DECLARATION', targetStateVerified: false,
      globalApiLimitationProven: false};
  });
  const counts = {};
  for (const row of rows) counts[row.classification] = (counts[row.classification] || 0) + 1;
  return {rows, counts, observedDeclarationCount: observed.size,
    unmatchedRuntimeDeclarations: [...observed.values()].filter(o => !rows.some(r => r.inventoryReflectedSignatures.includes(o.signature)))};
}
