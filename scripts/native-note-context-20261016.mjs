// A context is opaque. Use only the latest verified native note sample;
// never reconstruct it or retain a baseline token across coordinate changes.
export function verifiedNoteContext(receipt,cursor='selection'){
 const d=receipt?.data;
 if(receipt?.success!==true||receipt.verified!==true||d?.cursor!==cursor||d.contextUnchanged!==true||d.notesReadbackVerified!==true||!(d.matchingReadPasses>=2)||typeof d.context!=='string'||!d.context)throw Error('VERIFIED_CURRENT_NOTE_CONTEXT_REQUIRED');
 return d.context;
}
