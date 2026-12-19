import {DomainError,matches} from './core.mjs';

const properties=({selected,requestedCell,...note})=>note;
const key=n=>`${n.channel}:${n.step}:${n.pitch}`;
const same=(a,b)=>Object.keys(a).length===Object.keys(b).length&&Object.entries(a).every(([k,v])=>matches(b[k],v,1e-5));
const fail=(code,message,details)=>{throw new DomainError(code,message,details);};

// Public grid cells do not expose exact/subgrid onsets. This is a bounded
// preservation check, never a collision predictor or an atomic clip snapshot.
export function durationNeighborReadback({service,cursor,channel,targets,check}){
 const pitches=[...new Set(targets.filter(n=>Object.hasOwn(n.changes,'duration')).map(n=>n.pitch))].sort((a,b)=>a-b);
 const cells=pitches.flatMap(pitch=>Array.from({length:128},(_,step)=>({step,pitch})));
 let before=null,beforeRevision=null,verified=false,differences=[];
 const evidence=()=>({neighborReadbackVerified:verified,durationNeighborCoverage:{coordinates:'current_cursor_grid',channel,pitches,
  stepsPerPitch:128,cellsPerPass:cells.length,maximumCellsPerRequest:256,matchingNativeReadPassesRequired:2,
  fullClipVerified:false,absoluteCoordinatesVerified:false,exactOnsetsVerified:false,atomic:false,
  nonOnsetCoverageChangesAllowed:true},...(differences.length?{neighborDifferences:differences.slice(0,128),neighborDifferenceCount:differences.length,neighborDifferencesTruncated:differences.length>128}:{})});
 async function sample(context){
  const out=[];let revision=null;
  for(let offset=0;offset<cells.length;offset+=256){
   check();const requested=cells.slice(offset,offset+256),r=await service.call({op:'notes',cursor,context,channel,cells:requested});check();
   if(r?.success!==true||r.verified!==true||r.executed!==false||r.executionUnknown===true)fail(r?.error?.code??'NOTE_NEIGHBOR_READ_FAILED','Nachbarlesung nicht als bestätigte reine Getterabfrage nachgewiesen.');
   const d=r.data,g=d?.grid;
   if(d?.context!==context||d.cursor!==cursor)fail('STALE_TARGET','Nachbarlesung gehört zu einer anderen Cursorbindung.');
   if(d.contextUnchanged!==true||d.notesReadbackVerified!==true||!Number.isSafeInteger(d.matchingReadPasses)||d.matchingReadPasses<2||g?.scopeVerified!==true||g.navigationExecutionUnknown!==false||g.coordinates!=='current_cursor_grid'||g.windowSteps!==128||g.windowKeys!==128||d.windowSteps!==128||!Number.isSafeInteger(g.revision)||g.revision<1||d.readScope!=='requested_cells'||d.cellsPerPass!==requested.length||!Array.isArray(d.cells)||d.cells.length!==requested.length)fail('NOTE_NEIGHBOR_SAMPLE_INCOMPLETE','Vollständige begrenzte Nachbarzellen und zwei passende Getterpässe fehlen.');
   if(revision!==null&&revision!==g.revision)fail('STALE_TARGET','Rasterrevision während der begrenzten Nachbarlesung geändert.');revision=g.revision;
   const wanted=new Set(requested.map(n=>`${channel}:${n.step}:${n.pitch}`)),seen=new Set();
   for(const cell of d.cells){
    if(!cell||cell.channel!==channel||!Number.isInteger(cell.step)||!Number.isInteger(cell.pitch)||!wanted.has(key(cell))||seen.has(key(cell))||!['Empty','NoteSustain','NoteOn'].includes(cell.state))fail('NOTE_NEIGHBOR_SAMPLE_INCOMPLETE','Nachbarzellen fehlen, sind doppelt oder falsch zugeordnet.');
    if(cell.state==='NoteOn'&&(!Number.isFinite(cell.duration)||cell.duration<=0||!Number.isFinite(cell.velocity)||!Number.isFinite(cell.pressure)))fail('NOTE_NEIGHBOR_SAMPLE_INCOMPLETE','Öffentliche Notenbasiswerte fehlen.');
    seen.add(key(cell));out.push(properties(cell));
   }
  }
  return {cells:out,revision};
 }
 return {evidence,async before(context){
  const snapshot=await sample(context);before=snapshot.cells;beforeRevision=snapshot.revision;
  // The wider read must still agree with the earlier selected-cell CAS sample.
  for(const n of targets.filter(n=>pitches.includes(n.pitch))){const found=before.find(c=>key(c)===key(n));if(!found||!same(found,properties(n.expectedCurrent)))fail('CONCURRENT_CHANGE','Zielnote änderte sich vor dem Dauerauftrag während der Nachbarinventur.');}
 },async after(context){
  if(!before)fail('NOTE_NEIGHBOR_READ_FAILED','Vorherige Nachbarinventur fehlt.');
  const snapshot=await sample(context);
  if(snapshot.revision!==beforeRevision)fail('STALE_TARGET','Rasterrevision zwischen Vorher- und Nachbarreadback geändert.');
  const after=new Map(snapshot.cells.map(n=>[key(n),n]));
  for(const prior of before){
   const actual=after.get(key(prior));
   // Empty <-> Sustain is expected when a duration covers different grid cells.
   // Every NoteOn appearance/disappearance and every NoteOn property is checked.
   if(prior.state!=='NoteOn'&&actual.state!=='NoteOn')continue;
   const target=targets.find(n=>key(n)===key(prior)),wanted={...prior,...target?.changes};
   if(!same(wanted,actual))for(const field of new Set([...Object.keys(wanted),...Object.keys(actual)]))if(!matches(actual[field],wanted[field],1e-5))differences.push({channel:prior.channel,step:prior.step,pitch:prior.pitch,field,expected:wanted[field]??null,actual:actual[field]??null,requestedTarget:!!target});
  }
  if(differences.length)fail('NOTE_NEIGHBOR_CHANGED','Dauerauftrag hat angeforderte oder benachbarte sichtbare Noten nicht wie vorgesehen erhalten.',{differences:differences.slice(0,128)});
  verified=true;
 }};
}
