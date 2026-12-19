export class DomainError extends Error {
  constructor(code, message, details = {}) { super(message); this.code = code; this.details = details; }
}
export function failure(error) {
  return { success: false, verified: false, state: 'FAILED', error: { code: error.code || 'INTERNAL_ERROR', message: error.code ? error.message : 'Interner Fehler; lokale Diagnose erforderlich.', ...error.details } };
}
export function resolveTarget(items, target, kind) {
  if (!target || !['id','index','name'].some(key=>target[key]!==undefined)) throw new DomainError('INVALID_TARGET', 'ID, Index oder Name erforderlich.');
  const normalized=s=>String(s).normalize('NFKC').toLocaleLowerCase('en-US').replace(/[^\p{L}\p{N}]/gu,'');
  if(target.name!==undefined&&target.nameMatch==='normalized'&&!normalized(target.name))throw new DomainError('INVALID_TARGET','Normalisierter Name enthält keine Buchstaben/Ziffern.');
  const matches = items.filter(i => (target.id === undefined || i.id === target.id) && (target.index === undefined || i.index === target.index) && (target.name === undefined || (target.nameMatch==='normalized'?normalized(i.name)===normalized(target.name):i.name === target.name)));
  if (matches.length !== 1) throw new DomainError(matches.length ? `AMBIGUOUS_${kind}` : `${kind}_NOT_FOUND`, 'Ziel nicht eindeutig gefunden.', { target, candidates: matches, solution: 'Erneut auflisten und eine konkrete ID verwenden.' });
  return matches[0];
}
export function parseNatural(value) {
  const m = String(value).trim().match(/^([+-]?(?:\d+(?:\.\d*)?|\.\d+))\s*(Hz|kHz|dB|ms|s|%|BPM|beats|:1)$/i);
  if (!m) throw new DomainError('INVALID_VALUE', 'Wert mit unterstützter Einheit erforderlich.');
  let amount = Number(m[1]), unit = m[2].toLowerCase();
  if (unit === 'khz') { amount *= 1000; unit = 'hz'; }
  if (unit === 's') { amount *= 1000; unit = 'ms'; }
  return { amount, unit };
}
export function normalize(value, mapping) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 0 || value > 1) throw new DomainError('VALUE_OUT_OF_RANGE', 'Normalisierter Wert muss zwischen 0 und 1 liegen.');
    return { normalized: value };
  }
  const natural = parseNatural(value);
  if (natural.unit === '%' && !mapping) return { normalized: normalize(natural.amount / 100).normalized, natural };
  if (!mapping) throw new DomainError('UNIT_CONVERSION_UNAVAILABLE', 'Für diesen Parameter fehlt eine belegte Einheitenskala. Normalisierten Wert verwenden oder eine explizite Skala angeben.');
  if (natural.unit !== mapping.unit.toLowerCase()) throw new DomainError('INVALID_VALUE', 'Einheit passt nicht zur angegebenen Skala.');
  const { min, max, scale } = mapping;
  if (!(Number.isFinite(min) && Number.isFinite(max) && min < max) || (scale === 'log' && min <= 0)) throw new DomainError('INVALID_MAPPING', 'Ungültige Skala.');
  const n = scale === 'log' ? Math.log(natural.amount / min) / Math.log(max / min) : (natural.amount - min) / (max - min);
  return { normalized: normalize(n).normalized, natural };
}
export function matches(actual, expected, tolerance = 1e-6) {
  if (typeof actual === 'number' && typeof expected === 'number') return Number.isFinite(actual) && Number.isFinite(expected) && Math.abs(actual - expected) <= tolerance;
  if(Array.isArray(actual)&&Array.isArray(expected))return actual.length===expected.length&&actual.every((v,i)=>matches(v,expected[i],tolerance));
  return JSON.stringify(actual) === JSON.stringify(expected);
}
export function validateDisplay(display, requested, tolerance) {
  if (!requested) return true;
  try { const n = parseDisplayNatural(display,requested.displayConvention); return n.unit === requested.unit && matches(n.amount, requested.amount, tolerance ?? 1e-6); }
  catch { return false; }
}
export function parseDisplayNatural(display,convention='input:output') {
  const ratio=String(display).trim().match(/^(\d+(?:\.\d+)?|∞|inf(?:inity)?)\s*:\s*(\d+(?:\.\d+)?|∞|inf(?:inity)?)$/i);
  if(ratio){const number=s=>/^(∞|inf(?:inity)?)$/i.test(s)?Infinity:Number(s);const a=number(ratio[1]),b=number(ratio[2]);const amount=convention==='output:input'?b/a:a/b;if(a<=0||b<=0||Number.isNaN(amount))throw new DomainError('INVALID_VALUE','Ratio muss eindeutig und positiv sein.');return {amount,unit:':1'};}
  return parseNatural(display);
}
export class SerialExecutor {
  #tail = Promise.resolve(); #pending = 0; #accepting = true;
  run(fn) {
    if (!this.#accepting) return Promise.reject(new DomainError('MCP_SERVER_CLOSING', 'Der Server beendet laufende Aufträge; neue Handler werden nicht gestartet.'));
    if (this.#pending >= 64) return Promise.reject(new DomainError('BACKPRESSURE', 'Zu viele ausstehende Operationen.'));
    this.#pending++;
    const result = this.#tail.then(fn);
    this.#tail = result.catch(() => {}).finally(() => this.#pending--);
    return result;
  }
  get pending() { return this.#pending; }
  stopAccepting() { this.#accepting = false; }
  async drain() { await this.#tail; }
}
export class Transactions {
  constructor(call) { this.call = call; this.journals = new Map(); }
  begin(id) {
    if (this.journals.size >= 64) throw new DomainError('BACKPRESSURE', 'Transaktionslimit erreicht.');
    this.journals.set(id, { id, state: 'OPEN', changes: [] }); return this.journals.get(id);
  }
  record(id, operation, result) {
    const tx = this.get(id);
    if (tx.state !== 'OPEN') throw new DomainError('TRANSACTION_CLOSED', 'Transaktion ist geschlossen.');
    tx.changes.push({ operation, result });
    if (!result.verified) tx.state = 'FAILED';
  }
  get(id) { const tx = this.journals.get(id); if (!tx) throw new DomainError('TRANSACTION_NOT_FOUND', 'Transaktion nicht gefunden.'); return tx; }
  async commit(id) {
    const tx = this.get(id);
    if (tx.state !== 'OPEN') return { success: false, verified: false, ...tx };
    // Re-read every target before commit; no reliance on earlier successful writes.
    const targets=new Map();for(const c of tx.changes)targets.set(JSON.stringify([c.operation.direct?c.operation.path:c.result.target,c.operation.parameterId,c.result.context]),c);
    for (const c of targets.values()) {
      let read;try{read=await this.call(c.operation.direct ? { op: 'readDirect', path: c.operation.path, parameterId: c.operation.parameterId, context: c.result.context } : { op: 'read', path: c.result.target, mode: c.operation.mode || 'normalized' });}catch(e){read=failure(e);}
      c.commitReadback = read;
      if (read.success !== true || read.verified !== true || !Object.hasOwn(read,'value') || c.result.context && read.context !== c.result.context || !matches(read.value, c.result.actual, c.operation.tolerance) || c.operation.natural && !validateDisplay(read.display, c.operation.natural)) tx.state = 'FAILED';
    }
    if (tx.state === 'OPEN') tx.state = 'COMMITTED';
    return { success: tx.state === 'COMMITTED', verified: tx.state === 'COMMITTED', ...tx };
  }
  async rollback(id) {
    const tx = this.get(id);
    if (!['OPEN', 'FAILED'].includes(tx.state)) throw new DomainError('TRANSACTION_CLOSED', 'Geschlossene Transaktion kann nicht wiederhergestellt werden.');
    const results = [];
    for (const c of [...tx.changes].reverse()) {
      if(c.result.executionUncertain||c.result.executed===null||!c.result.verified&&c.result.executed!==false&&c.result.previous===undefined){results.push(failure(new DomainError('EXECUTION_UNCERTAIN','Ausführung eines Befehls ist unbekannt; Wiederherstellung kann nicht bestätigt werden.')));continue;}
      if (c.result.previous === undefined || !c.result.executed) continue;
      // Compare-and-set prevents overwriting an intervening manual change.
      try{results.push(await this.call(c.operation.direct ? { op: 'setDirect', path: c.operation.path, parameterId: c.operation.parameterId, context: c.result.context, value: c.result.previous, expectedCurrent: c.result.actual, tolerance: c.operation.tolerance } : { op: 'set', path: c.result.target, context: c.result.context, value: c.result.previous, expectedCurrent: c.result.actual, mode: c.operation.mode || 'normalized', tolerance: c.operation.tolerance }));}catch(e){results.push(failure(e));}
    }
    tx.state = results.every(r => r.verified) ? 'ROLLED_BACK' : 'ROLLBACK_FAILED';
    return { success: tx.state === 'ROLLED_BACK', verified: tx.state === 'ROLLED_BACK', id, state: tx.state, results };
  }
}
