import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
const path='release-candidates/note-preflight-evidence-20261010/src/server.mjs';
const previous=await readFile(path,'utf8');
const needle='Nicht angeforderter Pressure wird aus dem unmittelbar vor Dispatch gelesenen Wert als letzte Property wiederhergestellt und mitverifiziert;';
assert.equal(previous.split(needle).length,2);
const replacement='Nicht angeforderter Pressure wird aus dem unmittelbar vor Dispatch gelesenen Wert als letzte Property gesetzt; API25 kann diesen Wert jedoch nur im Setter-Cursor lokal anzeigen. Sobald effectiveChanges Pressure enthält, bleibt die Clip-Wirkung VERIFICATION_UNAVAILABLE mit executed=true, success=false und verified=false auch bei passenden Getter-Samples; kein Retry oder Rollback. persistenceVerified und independentCursorVerified sind false. Ohne Pressure bestätigt die Prüfung ausschließlich aktuelle Cursor-Getterwerte;';
await writeFile(path,previous.replace(needle,replacement));
console.log('Pressure-Toolbeschreibung an nativen Gegenbeleg angepasst.');
