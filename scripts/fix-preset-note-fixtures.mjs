import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
const prep=JSON.parse(await readFile('docs/PRESET_CANDIDATE_PREPARATION.json','utf8'));
function once(text,before,after){if(text.split(before).length!==2)throw Error('Eindeutiger Mockanker fehlt.');return text.replace(before,after);}
for(const[file,operation]of [['test/note-grid-integration.test.mjs','notes'],['test/note-transform-integration.test.mjs','transformNotes']]){
 let text=await readFile(join(prep.directory,file),'utf8');text=once(text,'let calls=0;const commands=[],bridge=','let calls=0,backgroundReads=0;const commands=[],bridge=');text=once(text,'bridge.call=async command=>{commands.push(command);return frames[calls++];};',`bridge.call=async command=>{if(command.op==='read'){backgroundReads++;return {success:false,verified:false,executed:false,error:{code:'EVENT_FIXTURE_READ_UNAVAILABLE',message:'Keine Ereignis-Inventur in dieser Notenfixture.'}};}assert.equal(command.op,'${operation}');commands.push(command);return frames[calls++];};`);
 if(operation==='notes')text=once(text,'try{await client.connect(transport);','try{await client.connect(transport);assert.equal(await server.semanticFeed.refresh(),false);assert.ok(backgroundReads>=1);assert.equal(calls,0);');else text=once(text,'await client.connect(transport);const tools=','await client.connect(transport);assert.equal(await server.semanticFeed.refresh(),false);assert.ok(backgroundReads>=1);assert.equal(calls,0);const tools=');await writeFile(join(prep.directory,file),text);
}
console.log('NOTEN_FIXTURES_OPERATIONEN_UNTERSCHIEDEN');
