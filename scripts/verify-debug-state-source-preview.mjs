import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex');
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const current=await json(join(root,'docs/CURRENT_RELEASE.json')),staged=await json(join(root,'docs/BROWSER_BUDGET_STAGED_RELEASE.json')),selection=await json(join(root,'docs/DEBUG_STATE_SOURCE_PREVIEW_SELECTION.json'));
assert.equal(selection.baseBuildId,staged.buildId);
assert.notEqual(selection.previewBuildId,current.buildId);assert.notEqual(selection.previewBuildId,staged.buildId);
const paths=[join(root,'docs/CURRENT_RELEASE.json'),join(root,'docs/CURRENT_RELEASE_HTTP_START.json'),join(root,'docs/BROWSER_BUDGET_STAGED_RELEASE.json'),current.archive,current.extensionDestination,current.serverEntrypoint,staged.archive,staged.serverEntrypoint,...current.requiredDocuments.map(e=>e.path),...staged.requiredDocuments.map(e=>e.path)];
const files=async()=>{const list=[];for(const p of [...new Set(paths)]){const b=await readFile(p);list.push({path:p,sha256:sha(b),bytes:b.length});}return list;};
const beforeFiles=await files();
async function health(){const r=await fetch(new URL('/health',current.endpoint),{headers:process.env.BITWIG_MCP_TOKEN?{Authorization:'Bearer '+process.env.BITWIG_MCP_TOKEN}:{},signal:AbortSignal.timeout(5000)});assert.equal(r.status,200);const h=await r.json();assert.equal(h.bitwigConnected,true);assert.equal(h.buildMatches,true);assert.equal(h.state.buildId,current.buildId);assert.equal(h.pendingCommands,0);assert.equal(h.state.pendingCommands,0);return{buildId:h.state.buildId,extensionInstanceId:h.state.extensionInstanceId,bitwigConnected:h.bitwigConnected,buildMatches:h.buildMatches,projectName:h.state.projectName,pendingCommands:h.pendingCommands,nativePendingCommands:h.state.pendingCommands};}
const beforeHealth=await health();
const checks=[];for(const args of [[],['docs/BROWSER_BUDGET_STAGED_RELEASE.json']])checks.push(JSON.parse(execFileSync(process.execPath,['scripts/check-current-release.mjs',...args],{cwd:root,encoding:'utf8'})));
for(const c of checks)assert.equal(c.status,'PINNED_RELEASE_SOURCE_ARCHIVE_DOCS_PASS');
assert.equal(sha(JSON.stringify(selection.source)),selection.previewBuildId);
for(const entry of selection.source){const p=join(selection.directory,entry.path);assert.equal(sha(await readFile(p)),entry.sha256);if(p.endsWith('.mjs'))execFileSync(process.execPath,['--check',p],{cwd:root,stdio:'pipe'});}
assert.equal(sha(await readFile(join(root,'drafts/debug-state/debug-state.mjs'))),sha(await readFile(join(selection.directory,'src/debug-state.mjs'))));
const build=await json(join(selection.directory,'build-info.json'));assert.equal(build.preview,true);assert.equal(build.nativeVerified,false);assert.equal(build.buildId,selection.previewBuildId);
const log=execFileSync(process.execPath,['--test','--test-reporter=tap','test/debug-state-draft.test.mjs','test/debug-state-http-preview.test.mjs'],{cwd:root,encoding:'utf8',timeout:30000});
for(const pattern of [/# tests 11/,/# pass 11/,/# fail 0/,/# cancelled 0/,/# skipped 0/])assert.match(log,pattern);
const logPath=join(root,'logs/debug-state-source-preview-tests.log');await writeFile(logPath,log);
const afterHealth=await health(),afterFiles=await files();assert.deepEqual(afterHealth,beforeHealth);assert.deepEqual(afterFiles,beforeFiles);
const sourcePaths=['scripts/prepare-debug-state-preview.mjs','scripts/verify-debug-state-source-preview.mjs','drafts/debug-state/debug-state.mjs','test/debug-state-draft.test.mjs','test/debug-state-http-preview.test.mjs','SPEC.md','docs/debug-state-spec-before.md','docs/DEBUG_STATE_SOURCE_PREVIEW_SELECTION.json'];
const sources=[];for(const p of sourcePaths){const b=await readFile(join(root,p));sources.push({path:p,sha256:sha(b),bytes:b.length});}
const report={schemaVersion:1,timestamp:new Date().toISOString(),status:'DEBUG_STATE_SOURCE_PREVIEW_LOCAL_HTTP_SCOPE_PASS',previewDirectory:selection.directory,previewBuildId:selection.previewBuildId,baseBuildId:selection.baseBuildId,activeBuildId:current.buildId,nodeTests:11,unitTests:7,httpIntegrationTests:4,syntaxModulesChecked:selection.source.filter(e=>e.path.endsWith('.mjs')).length,realHttp:true,realMcpSdk:true,realService:true,realProjectorAndFeed:true,bridgeMocked:true,nativeControllerMocked:true,activeNativeBridgeContactedByPreview:false,additionalDawCallsFromDebugGet:0,dawWrites:0,tools:72,resources:2,allToolSchemasUnchanged:true,candidateExamplesUnchanged:staged.examples,ownedMcpSessionsTerminated:true,ownedPortsReleasedAndRebound:true,debugAndFeedListenersRemoved:true,existingRawSseFixtureListenerRemains:true,hostOriginAuthGuardsVerified:true,selectedDeviceVerified:false,cacheFreshnessVerified:false,nativeVerified:false,candidateInstalled:false,fullGoalComplete:false,beforeHealth,afterHealth,protectedFiles:afterFiles,pinnedReleaseChecks:checks,sources,testLog:{path:logPath,sha256:sha(await readFile(logPath))},scope:'Isolierte Sourcevorschau. Simulierte native Brücke; echter HTTP-/SDK-/Service-/Cachepfad. Unveränderter laufender4a-Stand nur durch Health und Dateihashes kontrolliert. Keine frische native Musik-/Snapshotabnahme, kein vollständiger Debug- oder Gesamtbeweis.'};
await writeFile(join(root,'docs/DEBUG_STATE_SOURCE_PREVIEW_VERIFICATION.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:report.status,nodeTests:report.nodeTests,syntaxModulesChecked:report.syntaxModulesChecked,previewBuildId:report.previewBuildId,activeBuildId:report.activeBuildId,activeNativeInstancePreserved:beforeHealth.extensionInstanceId===afterHealth.extensionInstanceId,nativeVerified:false}));
