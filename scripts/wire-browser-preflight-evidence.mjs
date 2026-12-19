import assert from 'node:assert/strict';import {readFile,writeFile} from 'node:fs/promises';
const path='release-candidates/note-preflight-evidence-20261010/extension/src/main/java/de/jextcy/bitwigmcp/CommandEvidence.java';let source=await readFile(path,'utf8');
function replace(old,value){assert.equal(source.split(old).length,2);source=source.replace(old,value);}
replace('Frame(JsonObject r){valueRead=', 'Frame(JsonObject r){browserValues=Extension.str(r,"op","").equals("browserControl");valueRead=');
replace('"writeNotes","editNotes","deleteNotes","midi").contains(op)', '"writeNotes","editNotes","deleteNotes","midi","browserControl").contains(op)');
replace('if(noteMutation){out.put("executionScope","project_mutation_only");', 'if(browserValues){out.put("executionScope","browser_value_mutation_only");out.put("verificationScope","browser_preflight_and_instrumented_value_mutations_only");}\n            if(noteMutation){out.put("executionScope","project_mutation_only");');
replace('receipt.put("available",frame!=null);', 'if(frame!=null&&frame.browserValues)out.put("executionScope","browser_value_mutation_only");\n        receipt.put("available",frame!=null);');
await writeFile(path,source);console.log('Browser-Preflight und instrumentierte Value-Setter haben nun einen separaten Ausführungsnachweis.');
