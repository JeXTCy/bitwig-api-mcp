// Prepare a scoped repair; do not mutate the running full-build workspace.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..');let source=await readFile(resolve(root,'builds/note-reader-integration-workspace-20261019/src/note-window-export.mjs'),'utf8');
const before=" }catch(e){const unknown=navigationUnknown(s);return {...base(),success:false,verified:false,executed:created?true:unknown?null:false,executionUnknown:unknown,state:unknown?'EXECUTION_UNKNOWN':'NOTE_WINDOW_EXPORT_STOPPED',nativeNoteSampleVerified:sampleValidated,error:{code:unknown?'EXECUTION_UNKNOWN':e instanceof z.ZodError?'INVALID_ARGUMENTS':e.code||'NOTE_EXPORT_FAILED',message:e instanceof DomainError?e.message:'MIDI-Fensterexport konnte nicht sicher abgeschlossen werden.'}};}";
assert.equal(source.split(before).length,2);
source=source.replace(before,` }catch(e){
  // The traversal latch may stop on a guard-only failure while the native
  // receipt still proves its target call returned. Local file creation is
  // tracked separately; never invent an uncertain file write from that guard.
  const r=e instanceof DomainError?e.details?.result:null;
  const guardOnly=r?.success===false&&r.verified===false&&typeof r.executed==='boolean'&&r.executionUnknown===false&&r.executionUncertain!==true&&r.state!=='EXECUTION_UNKNOWN'&&(r.guardExecutionUnknown===true||r.bindingContextReadEvidence?.executionUnknown===true);
  const unknown=navigationUnknown(s)&&!guardOnly;
  const guardCode=guardOnly&&['READBACK_FAILED','STALE_TARGET','GUARD_READ_UNKNOWN'].includes(r.error?.code)?r.error.code:'GUARD_READ_UNKNOWN';
  return {...base(),success:false,verified:false,executed:created?true:unknown?null:false,executionUnknown:unknown,...(guardOnly?{guardExecutionUnknown:true}:{}),state:unknown?'EXECUTION_UNKNOWN':guardOnly?'GUARD_READ_UNKNOWN':'NOTE_WINDOW_EXPORT_STOPPED',nativeNoteSampleVerified:sampleValidated,error:{code:unknown?'EXECUTION_UNKNOWN':guardOnly?guardCode:e instanceof z.ZodError?'INVALID_ARGUMENTS':e.code||'NOTE_EXPORT_FAILED',message:guardOnly?'Export nach unbestätigter Schutzabfrage gestoppt. Keine Folgeabfrage, Wiederholung oder automatische Bereinigung.':e instanceof DomainError?e.message:'MIDI-Fensterexport konnte nicht sicher abgeschlossen werden.'}};
 }
`);
await mkdir(resolve(root,'drafts/note-export-guard-20261019'),{recursive:true});
await writeFile(resolve(root,'drafts/note-export-guard-20261019/note-window-export.product.mjs'),source);
await writeFile(resolve(root,'drafts/note-export-guard-20261019/note-window-export.offline.mjs'),source.replaceAll("from './","from '../../builds/note-reader-integration-workspace-20261019/src/"));
console.log('Export guard receipt overlay prepared; running full-build source unchanged.');
