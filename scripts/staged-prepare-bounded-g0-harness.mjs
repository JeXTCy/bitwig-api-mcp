import assert from'node:assert/strict';import{readFile,writeFile,mkdir,copyFile,constants}from'node:fs/promises';import{resolve,basename}from'node:path';import{pathToFileURL}from'node:url';import{createHash}from'node:crypto';
import{Client}from'@modelcontextprotocol/sdk/client/index.js';import{InMemoryTransport}from'@modelcontextprotocol/sdk/inMemory.js';
import{g0SdkRuntimePaths}from'./check-controlled-g0-mcp-sources-20261019.mjs';
const root=resolve(import.meta.dirname,'..'),dir=resolve(root,'drafts/bounded-observation-queue-review-20261020'),out=resolve(dir,'native-harness');await mkdir(out);
const hash=b=>createHash('sha256').update(b).digest('hex'),json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const candidate=await json(resolve(dir,'REVIEW_CANDIDATE.json')),transition=await json(resolve(dir,'TRANSITION_REVIEW_PLAN.json')),approval=await json(resolve(dir,'DIRECT_HUMAN_APPROVAL.json'));
assert.equal(approval.approved,true);assert.equal(approval.buildId,candidate.buildId);assert.equal(approval.planSha256,hash(await readFile(resolve(dir,'TRANSITION_REVIEW_PLAN.json'))));
const copies=['controlled-host-scope-20261019.mjs','controlled-g0-assessment-20261019.mjs','controlled-g0-collector-20261019.mjs','controlled-g0-attempt-journal-20261019.mjs','controlled-g0-journal-readback-20261019.mjs','controlled-g0-session-runner-20261019.mjs','controlled-g0-mcp-adapter-20261019.mjs'];
const originals=[];
for(const name of copies){const source=resolve(root,'scripts',name),original=await readFile(source,'utf8');let next=original;
 if(name==='controlled-host-scope-20261019.mjs')next=next.replaceAll('cc53b711f479ddc441e797059aab7adfa6c03869f18a71a1aafa6735be3f5824',candidate.buildId).replaceAll('2c075c66dc0b3d75942371c7a2aaf93a8a080426c2b99de397dc78cfa8ba896b',candidate.archiveSha256).replaceAll('CONDITIONAL_NATIVE_RELEASE_READY_CONFIRMED','DIRECT_USER_APPROVED_BOUNDED_CANDIDATE_20261020');
 next=next.replace(/from (['"])([^'"\r\n]+)\1/g,(_all,q,spec)=>{if(spec.startsWith('node:'))return'from '+JSON.stringify(spec);const name=basename(spec);return'from '+JSON.stringify(copies.includes(name)?'./'+name:name==='check-controlled-g0-mcp-sources-20261019.mjs'?'./candidate-g0-source-audit.mjs':pathToFileURL(resolve(root,'scripts',spec)).href);});
 // Keep the actual original SDK imports pointing at their verified files.
 next=next.replace(/import\((['"])(\.\.\/release-candidates\/[^'"\r\n]+)\1\)/g,(_all,q,spec)=>'import('+JSON.stringify(pathToFileURL(resolve(root,'scripts',spec)).href)+')');
 await writeFile(resolve(out,name),next,{flag:'wx'});originals.push({path:source,sha256:hash(original)});
}
const audit=`import assert from 'node:assert/strict';import{readFile}from'node:fs/promises';import{createHash}from'node:crypto';\nexport async function auditControlledG0McpSources(plan){const path=${JSON.stringify(resolve(out,'SOURCE_BINDING.json'))};const bytes=await readFile(path);assert.equal(createHash('sha256').update(bytes).digest('hex'),plan.controlledG0McpAdapterPreparation.sha256);const m=JSON.parse(bytes);assert.equal(m.candidateBuildId,plan.candidateBuildId);for(const f of m.runtimeSources)assert.equal(createHash('sha256').update(await readFile(f.path)).digest('hex'),f.sha256,f.path);const tools=JSON.parse(await readFile(${JSON.stringify(resolve(out,'contracts.json'))},'utf8'));assert.equal(tools.length,191);return{status:'NEW_CANDIDATE_G0_SOURCES_BOUND',expectedTools:tools,nativeCalls:0};}\n`;
await writeFile(resolve(out,'candidate-g0-source-audit.mjs'),audit,{flag:'wx'});
const {createMcp,createService}=await import(pathToFileURL(resolve(dir,'server.mjs')));const service=createService({connected:false,state:{},call(){throw Error('OFFLINE_NO_NATIVE');}});const mcp=createMcp(service),client=new Client({name:'new-candidate-g0-catalog',version:'1'}),[a,b]=InMemoryTransport.createLinkedPair();await mcp.connect(a);await client.connect(b);let tools;try{tools=(await client.listTools()).tools;}finally{await client.close();await mcp.close();}assert.equal(tools.length,191);await writeFile(resolve(out,'contracts.json'),JSON.stringify(tools,null,2)+'\n',{flag:'wx'});
const files=[...copies.map(n=>resolve(out,n)),resolve(out,'candidate-g0-source-audit.mjs'),resolve(out,'contracts.json'),...originals.map(f=>f.path),...candidate.sourceComponents.map(f=>f.path),...await g0SdkRuntimePaths().then(p=>p.map(x=>resolve(root,x)))];
const runtimeSources=[];for(const path of [...new Set(files)].sort())runtimeSources.push({path,sha256:hash(await readFile(path))});
const binding={candidateBuildId:candidate.buildId,runtimeSources};const bindingText=JSON.stringify(binding,null,2)+'\n';await writeFile(resolve(out,'SOURCE_BINDING.json'),bindingText,{flag:'wx'});
const oldPlan=await json(resolve(root,'docs/FOCUS_SAFE_NATIVE_E2E_PLAN_20261020.json'));
const plan={...oldPlan,timestamp:new Date().toISOString(),decision:'DIRECT_USER_APPROVED_BOUNDED_CANDIDATE_20261020',userDecision:'DIRECT_USER_APPROVED_BOUNDED_CANDIDATE_20261020',
 candidateBuildId:candidate.buildId,candidateArchiveSha256:candidate.archiveSha256,extensionReplacementAllowed:true,nativeActionsAllowed:true,personalWorkReadyConfirmed:true,
 controlledHostStartTarget:transition.ownTest,controlledG0McpAdapterPreparation:{path:resolve(out,'SOURCE_BINDING.json'),sha256:hash(bindingText)},
 controlledHostStartImplementation:undefined,priorHeldScope:oldPlan.priorHeldScope,priorProductionHold:oldPlan.priorProductionHold,
 priorInsertHold:{proof:resolve(root,'docs/FOCUS_SAFE_INSERT_HOLD_FINAL_HASH_20261020.json'),sha256:hash(await readFile(resolve(root,'docs/FOCUS_SAFE_INSERT_HOLD_FINAL_HASH_20261020.json'))),held:true,nativeRequestsAllowed:false},
 reviewPlanSha256:approval.planSha256,directApprovalSha256:hash(await readFile(resolve(dir,'DIRECT_HUMAN_APPROVAL.json'))),
 sources:runtimeSources,run:{directory:'logs/bounded-queue-transition-20261020/native',bridgeJournal:'docs/BOUNDED_QUEUE_NATIVE_BRIDGE_20261020.ndjson'},
 personalPreservation:oldPlan.personalPreservation,formerTestPreservation:await json(resolve(dir,'CURRENT_TEST_PRESERVED.json'))};
// Validator expects the legacy target field name, with the new exact candidate.
plan.controlledHostStartTarget={...transition.ownTest};plan.controlledHostStartTarget.expectedProjectName='MCP TEST Bounded Queue 20261020';
const planText=JSON.stringify(plan,null,2)+'\n';await writeFile(resolve(out,'NATIVE_PLAN.json'),planText,{flag:'wx'});
console.log(JSON.stringify({status:'FRESH_APPROVED_CANDIDATE_G0_HARNESS_PREPARED',buildId:candidate.buildId,sourceFiles:runtimeSources.length,planSha256:hash(planText),nativeCalls:0}));
