// Extend the already isolated getter-failure patch. No release/install mutation.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..'),source='drafts/note-read-failure-20261019/NoteGridScopes.java';
const proof=JSON.parse(await readFile(resolve(root,'docs/NOTE_READ_FAILURE_OFFLINE_VERIFIED_20261019.json'),'utf8'));
let text=await readFile(resolve(root,source),'utf8');assert.equal(createHash('sha256').update(text).digest('hex'),proof.sources.find(f=>f.path===source).sha256);
function replace(a,b){assert.equal(text.split(a).length,2,'Unexpected terminal-bundle source anchor');text=text.replace(a,b);}
replace('if(readFailure||projectRoot==null||context==null)return false;','if(readFailure||contextLost||projectRoot==null||context==null)return false;');
replace('out.put("guardExecutionUnknown",readFailure);','out.put("guardExecutionUnknown",readFailure||contextLost);\n            out.put("bindingScopeUnconfirmed",readFailure||contextLost);');
replace('if(hasNavigation||readFailure)out.put("noAutomaticRetry",true);','if(hasNavigation||readFailure||contextLost)out.put("noAutomaticRetry",true);');
replace('"solution","Den neuen Kontext und die lokal gelesenen Rasterkoordinaten verwenden. Kein globaler Offset oder stabiler Note-ID-Nachweis; Navigation nicht automatisch wiederholen."',
 '"solution",readFailure||contextLost?"Betroffenen nativen Bereich halten. Keine Folgeabfrage, Wiederholung, Rückstellung oder automatische Bereinigung; Auflösung gesondert klären.":"Den neuen Kontext und die lokal gelesenen Rasterkoordinaten verwenden. Kein globaler Offset oder stabiler Note-ID-Nachweis; Navigation nicht automatisch wiederholen."');
await mkdir(resolve(root,'drafts/note-read-terminal-bundle-20261019'),{recursive:true});
await writeFile(resolve(root,'drafts/note-read-terminal-bundle-20261019/NoteGridScopes.java'),text);
console.log('Terminal note-read bundle prepared from hash-verified prior patch; 4 exact replacements, no candidate mutation.');
