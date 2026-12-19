import assert from 'node:assert/strict';import{readFile,writeFile}from'node:fs/promises';
let s=await readFile(new URL('./run-opencode-stepwise-production.mjs',import.meta.url),'utf8');
s=s.replaceAll('qwen3-bitwig-test-16k:20261020','qwen35-bitwig-test-16k:20261020')
 .replaceAll('logs/opencode-stepwise-production-20261020','logs/opencode-stepwise-production-9b-20261020')
 .replaceAll('docs/OPENCODE_STEPWISE_PRODUCTION_RESULT_20261020.json','docs/OPENCODE_STEPWISE_9B_PRODUCTION_RESULT_20261020.json');
const start=s.indexOf(" const created=await stage('Create'"),end=s.indexOf(" const loaded=await stage('Polysynth'",start);assert.ok(start>0&&end>start);
s=s.slice(0,start)+` const predecessor=await json('docs/OPENCODE_STEPWISE_PRODUCTION_RESULT_20261020.json');
 assert.equal(predecessor.status,'OPENCODE_SEMANTIC_STEP_HELD');assert.equal(predecessor.stages.length,4);assert.equal(predecessor.stages[3].admission.consumed,false);assert.equal(predecessor.stages[3].events.length,0);
 const audit=(await readFile(resolve(root,'docs/OPENCODE_THREE_STEPS_INDEPENDENT_20261020.jsonl'),'utf8')).trim().split('\\n').map(JSON.parse).at(-1);assert.equal(audit.type,'completed');
 const track={id:predecessor.ownTrackId};assert.equal(track.id,'19cd0ca0-7bec-48b0-87d9-3db675005ab8');report.ownTrackId=track.id;report.previousThreeVerifiedModelSteps='docs/OPENCODE_STEPWISE_PRODUCTION_RESULT_20261020.json';
`+s.slice(end);
s=s.replace("import {createExactToolAdmission}","import {completedSemanticToolProof} from './opencode-semantic-tool-proof.mjs';\nimport {createExactToolAdmission}");
const old="const r=completed?objects(p.state.output).find(r=>r.success===true&&r.verified===true):null;";assert.ok(s.includes(old));
s=s.replace(old,"const proof=completedSemanticToolProof(p,tool);const r=completed&&proof.confirmed?proof.result:null;");
await writeFile(new URL('./continue-opencode-production-local9b.mjs',import.meta.url),s,{flag:'wx'});
console.log(JSON.stringify({separateContinuationPrepared:true,repeatsCreatedTrack:false,priorUnsentInsertProven:true}));
