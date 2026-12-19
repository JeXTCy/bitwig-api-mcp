import {isDeepStrictEqual} from 'node:util';import {DomainError} from './core.mjs';
const fail=()=>{throw new DomainError('NOTE_EXPORT_READBACK_FAILED','Vollständige konsistente Noten-/Zellabdeckung des angeforderten Raster-Samples fehlt.');},key=n=>n.step+':'+n.pitch,properties=({selected,requestedCell,...n})=>n;
/** Payload completeness is checked independently of a top-level verified flag. */
export function validateNoteExportSample(r,a){
 if(r?.success===false&&typeof r.error?.code==='string'&&/^[A-Z_]{1,80}$/.test(r.error.code))throw new DomainError(r.error.code,'Native Notenleseabfrage wurde nicht bestätigt.');
 if(r?.data&&r.data.context!==a.context)throw new DomainError('STALE_TARGET','Zurückgelesener Rasterkontext entspricht nicht dem ausdrücklich erwarteten Exportkontext.');
 const d=r?.data;if(r?.success!==true||r.verified!==true||r.executed!==false||r.executionUnknown===true||r.guardExecutionUnknown===true||d?.context!==a.context||d.cursor!==a.cursor||d.notesReadbackVerified!==true||d.contextUnchanged!==true||!Number.isSafeInteger(d.matchingReadPasses)||d.matchingReadPasses<2||d.grid?.scopeVerified!==true||d.grid.navigationExecutionUnknown!==false||d.windowSteps!==128||!Array.isArray(d.notes)||d.notes.length>4096)fail();
 if(d.notes.some(n=>!n||typeof n!=='object'||n.state!=='NoteOn'||n.channel!==a.channel||!Number.isInteger(n.step)||n.step<0||n.step>127||!Number.isInteger(n.pitch)||n.pitch<0||n.pitch>127)||new Set(d.notes.map(key)).size!==d.notes.length)fail();
 if(a.cells){
  if(d.readScope!=='requested_cells'||d.completeCursorWindow!==false||d.cellsPerPass!==a.cells.length||!Array.isArray(d.cells)||d.cells.length!==a.cells.length)fail();const expected=new Set(a.cells.map(key)),seen=new Set();
  for(const c of d.cells){if(!c||typeof c!=='object'||!Number.isInteger(c.step)||!Number.isInteger(c.pitch)||!expected.has(key(c))||seen.has(key(c))||c.channel!==a.channel||!['Empty','NoteOn','NoteSustain'].includes(c.state))fail();seen.add(key(c));}
  const onsets=d.cells.filter(n=>n.state==='NoteOn');if(onsets.length!==d.notes.length||d.notes.some(n=>!isDeepStrictEqual(properties(n),properties(onsets.find(c=>key(c)===key(n))??{}))))fail();
 }else if(d.readScope!=='complete_cursor_window'||d.completeCursorWindow!==true||d.cellsPerPass!==128*128)fail();
 return d;
}
export function verifyExportGetter(r){
 if(r?.success!==true||r.verified!==true||r.executionUnknown===true||r.guardExecutionUnknown===true)fail();
 if(r.executed===false)return r;
 const e=r.nativeCallEvidence;if(r.executed!==true||r.executionUnknown!==false||r.executionScope!=='requested_public_getter_only'||e?.available!==true||e.untrackedMutationPossible!==false||e.effectsTruncated!==false||!Number.isSafeInteger(e.entered)||e.entered<1||e.entered!==e.returned||r.enteredApiCalls!==e.entered||r.returnedApiCalls!==e.returned)fail();return r;
}
