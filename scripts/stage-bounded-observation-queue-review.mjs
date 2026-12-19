// Separate offline proposal: no installed candidate/source binding is modified.
import assert from'node:assert/strict';import{readFile,writeFile,mkdir}from'node:fs/promises';import{resolve}from'node:path';import{createHash}from'node:crypto';
const root=resolve(import.meta.dirname,'..'),dir=resolve(root,'drafts/bounded-observation-queue-review-20261020'),hash=b=>createHash('sha256').update(b).digest('hex');
await mkdir(dir);
const parent=resolve(root,'drafts/opencode-gap-dispatch-20261020/Graph.java'),original=await readFile(parent,'utf8');
assert.equal(hash(original),'e0fb7bd686a2ac40f63cf0eaaba803d2212741d3e0c419417b20315470dd27f2');
let next=original.replace('    // Diagnostic counters only: existing 2048-path bound and gap guard retained.','    // Bounded for registered callback paths plus one direct-parameter-list path\n    // per registered device and the two explicit note observer paths. Drain rate,\n    // revision tracking and real overflow failure remain unchanged.\n    static final int EVENT_PATH_CAPACITY=2*MAX_HANDLES+2;');
next=next.replace('"capacity",2048','"capacity",EVENT_PATH_CAPACITY').replace('changed.size()<2048','changed.size()<EVENT_PATH_CAPACITY');
assert.notEqual(next,original);assert.equal((next.match(/EVENT_PATH_CAPACITY/g)||[]).length,3);
await writeFile(resolve(dir,'Graph.java'),next,{flag:'wx'});
await writeFile(resolve(dir,'PROPOSAL.json'),JSON.stringify({timestamp:new Date().toISOString(),status:'OFFLINE_CAPACITY_PROPOSAL_NOT_INSTALLED',parent,path:resolve(dir,'Graph.java'),parentSha256:hash(original),sha256:hash(next),oldCapacity:2048,newCapacity:72002,capacityDerivation:'2*MAX_HANDLES+2: registered paths, at most one direct-parameter-list path per registered device, two explicit note paths. Unknown future paths may still overflow and fail closed.',eventDrainRateChanged:false,semanticGuardsChanged:false,pendingOrderChanged:false,installed:false,nativeVerified:false,tradeoff:'Higher bounded pending memory and potentially longer event delivery backlog; not a full event delivery or real-time guarantee.'},null,2)+'\n',{flag:'wx'});
console.log('BOUNDED_QUEUE_REVIEW_SOURCE_STAGED_NOT_INSTALLED');
