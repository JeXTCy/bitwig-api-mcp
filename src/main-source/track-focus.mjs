/** Keep a matching cursor untouched; inventory readers cannot select tracks.
 * Reads are actual public observations, never a fabricated targetTrack receipt.
 * The caller supplies its own DomainError type and guarded read/call functions.
 */
export async function focusResolvedTrack({read,call,makeError}, item, {allowSelection=true}={}) {
  const unknown=r=>r?.executionUnknown===true||r?.guardExecutionUnknown===true||r?.executed===null;
  const observed=async path=>{
    const r=await read(path);
    if(unknown(r))throw makeError('EXECUTION_UNKNOWN','Cursor-Leseausführung unbekannt; keine weitere Abfrage.',{result:r});
    if(r?.success!==true||r.verified!==true)
      throw makeError('READBACK_FAILED','Trackcursor konnte vor Auswahl nicht bestätigt werden.');
    return r;
  };
  const exists=await observed('cursorTrack.exists');
  if(typeof exists.value!=='boolean')throw makeError('READBACK_FAILED','Ungültige Trackcursor-Existenzbeobachtung.');
  const select=async()=>{
    const result=await call({op:'targetTrack',trackId:item.id});
    if(unknown(result))throw makeError('EXECUTION_UNKNOWN','Trackauswahl unbekannt; keine weiteren Zugriffe.',{result});
    if(result?.success!==true||result.verified!==true)
      throw makeError('TRACK_FOCUS_UNCONFIRMED','Trackauswahl nicht bestätigt; keine weiteren Zugriffe.',{result});
    return item;
  };
  // Bitwig's public cursorTrack.channelId may be inaccessible while the
  // cursor has no target; Graph.require then reports TARGET_NOT_FOUND. The
  // exists getter is the complete observation for that state.
  if(!exists.value){
    if(!allowSelection)throw makeError('CURSOR_SELECTION_REQUIRED','Geräteinventur wählt keine andere Spur: Cursor zuerst in einem ausdrücklich freigegebenen Schritt binden. Auswahl kann Bitwig-Auto-Arm auslösen.');
    return select();
  }
  const current=await observed('cursorTrack.channelId');
  if(typeof current.value!=='string')throw makeError('READBACK_FAILED','Ungültige Trackcursor-ID-Beobachtung.');
  if(current.value===item.id)return item;
  if(!allowSelection)throw makeError('CURSOR_SELECTION_REQUIRED','Geräteinventur wählt keine andere Spur: Cursor zuerst in einem ausdrücklich freigegebenen Schritt binden. Auswahl kann Bitwig-Auto-Arm auslösen.');
  return select();
}
