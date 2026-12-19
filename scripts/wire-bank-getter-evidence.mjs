import assert from 'node:assert/strict';import {readFile,writeFile} from 'node:fs/promises';
const base='release-candidates/note-preflight-evidence-20261010/extension/src/main/java/de/jextcy/bitwigmcp/';
async function edit(name,replacements){let text=await readFile(base+name,'utf8');for(const [before,after] of replacements){assert.equal(text.split(before).length,2,name+' unique anchor');text=text.replace(before,after);}await writeFile(base+name,text);}
await edit('CommandEvidence.java',[
 ['query,valueRead,noteMutation,browserValues;','query,valueRead,noteMutation,browserValues,bankRead;'],
 ['Frame(JsonObject r){browserValues=', 'Frame(JsonObject r){bankRead=Extension.str(r,"op","").equals("deviceBankItems");browserValues='],
 ['query=valueRead||Set.of(', 'query=bankRead||valueRead||Set.of('],
 ['"deleteNotes","midi","browserControl").contains(op)', '"deleteNotes","midi","browserControl","deviceBankItems").contains(op)'],
 ['if(browserValues){out.put("executionScope","browser_value_mutation_only");','if(bankRead){out.put("executionScope","requested_bank_value_getters_only");out.put("verificationScope","instrumented_bank_value_getter_entry_and_return_only");}\n            if(browserValues){out.put("executionScope","browser_value_mutation_only");'],
 ['receipt.put("available",frame!=null);','if(frame!=null&&frame.bankRead)out.put("executionScope","requested_bank_value_getters_only");\n        receipt.put("available",frame!=null);']
]);
await edit('Graph.java',[
 ['/** Track only getters for the requested Value path, never preflight/context reads. */','/** Track the requested Value or bank getters; unrelated context/ancestor getters remain outside this scope. */'],
 ['frame!=null&&frame.valueRead&&path.equals(frame.readTarget);','frame!=null&&(frame.valueRead&&path.equals(frame.readTarget)||frame.bankRead&&(path.equals(frame.readTarget)||path.startsWith(frame.readTarget+".")));']
]);
await edit('Traversal.java',[
 ['int capacity=bank.getCapacityOfBank();','int capacity=((Number)graph.readGetter(path,"Bank.getCapacityOfBank",bank::getCapacityOfBank)).intValue();']
]);
console.log('Bank-Getter haben jetzt tatsächliche Eintritt-/Rückkehrbelege; unbekannte Getter bleiben unbekannt.');
