// One isolated Java file, no frozen candidate/product/install mutation.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const root=resolve(import.meta.dirname,'..'),source='builds/project-save-integration-workspace-20261019/extension/src/main/java/de/jextcy/bitwigmcp/NoteGridScopes.java';
let text=await readFile(resolve(root,source),'utf8');
function replace(a,b){assert.equal(text.split(a).length,2,'Unexpected source anchor');text=text.replace(a,b);}
replace('boolean sameContext(){if(projectRoot==null||context==null)return false;','boolean sameContext(){if(readFailure||projectRoot==null||context==null)return false;');
replace('}catch(IllegalArgumentException error){return false;}catch(RuntimeException error){readFailure=true;return false;}}',
 '}catch(IllegalArgumentException error){if(!NoteBindingNavigation.localFailure(error))readFailure=true;return false;}catch(RuntimeException error){readFailure=true;return false;}}');
replace('            if(contextLost)return true;','            if(contextLost||readFailure)return true;');
replace('            out.put("verificationScope","public_note_getters_in_current_cursor_grid");if(hasNavigation)out.put("noAutomaticRetry",true);',
 `            // Target/navigation execution and uncertain getter completion are
            // different facts. A failed pure read never implies a mutation.
            out.put("executionUnknown",hasNavigation&&navigation.get("executed")==null);
            out.put("guardExecutionUnknown",readFailure);
            out.put("getterReadEvidence",Map.of("executionUnknown",readFailure,"scope","public_note_binding_and_grid_getter_sequence","preciseGetterEntryCountAvailable",false));
            out.put("verificationScope","public_note_getters_in_current_cursor_grid");if(hasNavigation||readFailure)out.put("noAutomaticRetry",true);`);
await writeFile(resolve(root,'drafts/note-read-failure-20261019/NoteGridScopes.java'),text);
console.log('Note read failure overlay prepared: 4 exact substitutions, frozen candidate unchanged.');
