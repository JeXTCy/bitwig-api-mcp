import {readFile,writeFile} from 'node:fs/promises';
const once=(t,a,b)=>{if(t.split(a).length!==2)throw Error('Eindeutiger Anker fehlt');return t.replace(a,b);};
const p='scripts/prepare-playing-notes-candidate.mjs';let t=await readFile(p,'utf8');
const old="t=once(t,' assert.deepEqual([...seen].sort(),[...EVENT_NAMES].sort());',\" const notes=(actual,rev)=>value('tracks.0.playingNotes',actual,rev,++now,{trackId:'track-a',pitchVelocityOnly:true,noteIdentityVerified:false,clipContentVerified:false});assert.deepEqual(p.ingest(notes([],1)),[]);collect(p.ingest(notes([{pitch:60,velocity:100}],2)));\\n assert.deepEqual([...seen].sort(),[...EVENT_NAMES].sort());\");";
const anchor=" collect(p.ingestInventory(inventory(['new-track'],++now,{projectRootId:'root-b'})));";
const added=" const notes=(actual,rev)=>value('tracks.0.playingNotes',actual,rev,++now,{trackId:'track-a',pitchVelocityOnly:true,noteIdentityVerified:false,clipContentVerified:false});assert.deepEqual(p.ingest(notes([],1)),[]);collect(p.ingest(notes([{pitch:60,velocity:100}],2)));";
t=once(t,old,`t=once(t,${JSON.stringify(anchor)},${JSON.stringify(added+'\n'+anchor)});`);await writeFile(p,t);
for(const [from,to,edits]of [
 ['scripts/verify-method-arguments-owned-process.ps1','scripts/verify-playing-notes-owned-process.ps1',[['METHOD_ARGUMENTS_OWN_HTTP_PROCESS','PLAYING_NOTES_OWN_HTTP_PROCESS']]],
 ['scripts/read-method-arguments-final.mjs','scripts/read-playing-notes-final.mjs',[['METHOD_ARGUMENTS_CANDIDATE','PLAYING_NOTES_CANDIDATE'],['METHOD_ARGUMENTS_OWN_HTTP_PROCESS','PLAYING_NOTES_OWN_HTTP_PROCESS'],['method-arguments-final-readonly','playing-notes-final-readonly'],['methodArgumentsJavaChecks:b.methodArgumentsJavaChecks','playingNotesJavaChecks:b.playingNotesJavaChecks'],['newArgumentPreflightExecutedInBitwig','newPlayingNoteObserverExecutedInBitwig']]]
]){let s=await readFile(from,'utf8');for(const[a,b]of edits){if(!s.includes(a))throw Error('Anker fehlt: '+a);s=s.replaceAll(a,b);}await writeFile(to,s);}
console.log('Vorbereitung reproduzierbar korrigiert; neue ausschließlich lesende Schlussprüfer geschrieben. Kandidat unverändert.');
