// File-only evidence readback. No CLI, model, MCP or Bitwig request.
import assert from 'node:assert/strict';
import { readFile, writeFile, lstat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
const root=resolve(import.meta.dirname,'..'),own=resolve(root,'drafts/opencode-resolved-isolation-20261027');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
async function bytes(path){const before=await lstat(path);assert.ok(before.isFile()&&!before.isSymbolicLink()&&before.size<16*1024*1024);const data=await readFile(path),after=await lstat(path);assert.equal(data.length,before.size);assert.equal(after.size,before.size);assert.equal(after.mtimeMs,before.mtimeMs);return data;}
const json=async path=>JSON.parse((await bytes(path)).toString('utf8'));
const regression=resolve(own,'runs/2026-10-26T23-26-52.570Z-regression/ROUTER_REGRESSION.txt'),output=(await bytes(regression)).toString('utf8');
for(const text of ['tests 175','pass 175','fail 0','cancelled 0','skipped 0'])assert.ok(output.includes(text),'REGRESSION_SUMMARY_MISSING');
const cli=resolve(own,'runs/2026-10-26T23-26-32.891Z-5b857876'),positivePath=resolve(cli,'RESOLVED_CONFIG_RESULT.json'),negativePath=resolve(cli,'INHERITED_MCP_REJECTION.json'),positive=await json(positivePath),negative=await json(negativePath);
assert.equal(positive.status,'ACTUAL_OPENCODE_RESOLVED_CONFIG_ISOLATION_PASS');assert.equal(positive.exitCode,0);assert.equal(positive.proof.activeMcpCount,1);assert.equal(positive.proof.allowedRouterTools,4);assert.equal(positive.proof.routerManifestBindingVerified,true);
assert.equal(negative.status,'ACTUAL_INHERITED_EXTRA_MCP_REJECTED_BEFORE_MODEL');assert.equal(negative.rejectionCode,'RESOLVED_CONFIG_UNEXPECTED_ACTIVE_MCP');for(const value of [positive,negative]){assert.equal(value.modelRequests,0);assert.equal(value.nativeRequests,0);assert.equal(value.syntheticMcpNotStarted,true);assert.equal(value.rawConfigurationPersisted,false);}
await assert.rejects(lstat(resolve(cli,'MCP_STARTED_UNEXPECTEDLY')),error=>error.code==='ENOENT');
const protectedArtifacts=[];
for(const relative of ['drafts/normal-client-token-count-20261021/AUTHORIZED_CAPACITY_ATTEMPT/INDEPENDENT_OUTCOME_AUDIT.json','drafts/normal-client-capacity-total-deadline-20261021/AUTHORIZED_CAPACITY_ATTEMPT/INDEPENDENT_OUTCOME_AUDIT.json']){
 const path=resolve(root,relative),audit=await json(path);assert.equal(audit.serverCompletionVerified,false);
 for(const artifact of audit.artifacts){assert.equal(sha(await bytes(artifact.path)),artifact.sha256,'HISTORICAL_CAPACITY_ARTIFACT_CHANGED');protectedArtifacts.push(artifact);}
 protectedArtifacts.push({path,sha256:sha(await bytes(path))});
}
const nativePath=resolve(root,'drafts/opencode-dynamic-tool-router-20261021/runs/receiptfix-scene1-four-note-20261024T182204356Z-7d0c44cf/RESULT.json');assert.equal(sha(await bytes(nativePath)),'98ef163305d6f432c108e15f07065ad49dde20eb4ae973cdb3679d5f8f145b0c');protectedArtifacts.push({path:nativePath,sha256:sha(await bytes(nativePath))});
const sourcePaths=['src/opencode-slim-resolved-config.mjs','src/opencode-slim-live-cli-session.mjs','scripts/run-opencode-slim-live-session.mjs','checks/opencode-slim-resolved-config.test.mjs','checks/opencode-slim-live-cli-session.test.mjs','scripts/probe-opencode-slim-resolved-config-20261027.mjs','scripts/verify-opencode-resolved-isolation-20261027.mjs','package.json'];
const sources=[];for(const relative of sourcePaths){const path=resolve(root,relative),data=await bytes(path);sources.push({path,bytes:data.length,sha256:sha(data)});}
const entry=(await bytes(resolve(root,'scripts/run-opencode-slim-live-session.mjs'))).toString('utf8');assert.ok(entry.indexOf("activeStage = 'RESOLVED_CONFIG_GATE'")<entry.indexOf("activeStage = 'MODEL_RUN'"));assert.ok(entry.includes('const resolvedConfigProof = await gateSlimModelStart('));
const sync=await json(resolve(own,'SECOND_BRAIN_SYNC.json'));assert.equal(sync.writtenAndReadBack,true);assert.ok((await bytes(sync.target)).toString('utf8').includes('resolved-opencode-isolation-20261027:start'));
const docPaths=['HANDOVER.md','PROGRESS.md','TEST_RESULTS.md','ROADMAP.md','docs/OPENCODE_REVIEWED_CONNECTION_20261021.md','drafts/opencode-dynamic-tool-router-20261021/HANDOVER.md','drafts/opencode-resolved-isolation-20261027/HANDOVER.md',sync.target],documents=[];for(const relative of docPaths){const path=resolve(root,relative),data=await bytes(path);documents.push({path,bytes:data.length,sha256:sha(data)});}
const proof={timestamp:new Date().toISOString(),status:'OPENCODE_RESOLVED_ISOLATION_OFFLINE_AND_ACTUAL_CLI_VERIFIED',goalTurnClassification:'PROGRESS',tests:175,passed:175,failed:0,testProcessExitCode:0,regression:{path:regression,sha256:sha(await bytes(regression))},positive:{path:positivePath,sha256:sha(await bytes(positivePath))},negative:{path:negativePath,sha256:sha(await bytes(negativePath))},actualCliModelAndManifestSynthetic:true,liveManifestValidityVerified:false,modelRequests:0,backendRequests:0,nativeRequests:0,globalConfigurationChanged:false,runtimeCandidatePromoted:false,currentBitwigStateRefreshed:false,secondBrainWrittenAndReadBack:true,sources,protectedArtifacts,documents};
const file=resolve(own,'FINAL_READBACK.json');await writeFile(file,JSON.stringify(proof,null,2)+'\n',{flag:'wx'});assert.equal((await json(file)).sources.length,sources.length);console.log(JSON.stringify({status:proof.status,tests:175,passed:175,failed:0,sourceFiles:sources.length,historicalArtifactsVerified:protectedArtifacts.length,documentsReadBack:documents.length,secondBrainWrittenAndReadBack:true,nativeRequests:0,file}));
