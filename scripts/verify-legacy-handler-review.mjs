import {readFile,readdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..'),dev=join(root,'release-candidates/note-preflight-evidence-20261010'),sha=b=>createHash('sha256').update(b).digest('hex');
const get=async p=>JSON.parse((await readFile(join(root,p),'utf8')).replace(/^\uFEFF/,''));
const p=await get('docs/LEGACY_HANDLER_PROGRESS_20261013.json'),e=await get('docs/LEGACY_HANDLER_SOURCE_EVIDENCE_20261013.json'),r=await get('docs/LEGACY_HANDLER_REVIEW_20261013.json');
const previous=await get('docs/LEGACY_CONTINUATION_DOCUMENTATION_READBACK_20261013.json'),s=await get('docs/CUE_LAUNCH_DEVELOPMENT_SNAPSHOT_20261013.json'),registry=await get('docs/LEGACY_WIGAI_REGISTRIES_20261013.json');
assert.equal(previous.status,'LEGACY_WIGAI_READ_ONLY_DELTA_DOCUMENTS_PRESERVATION_READBACK_PASS');assert.equal(s.status,'CUE_LAUNCH_SOURCE_ARCHIVE_SDK_OFFLINE_READBACK_PASS');
assert.equal(p.tools,186);assert.equal(p.buildId,s.buildId);assert.equal(s.nodeTests,2709);assert.equal(s.javaTestClasses,121);assert.equal(s.all185SdkContractsPreserved,true);
for(const f of e.backup)assert.equal(sha(await readFile(f.backup)),f.sha256);
assert.equal(sha(await readFile(join(e.checkpoint,'docs/LEGACY_CONTINUATION_DOCUMENTATION_READBACK_20261013.json'))),sha(await readFile(join(root,'docs/LEGACY_CONTINUATION_DOCUMENTATION_READBACK_20261013.json'))));
const rootDocuments=[];
for(const f of p.previousRootDocuments){
 const bytes=await readFile(f.path),text=bytes.toString(),end='<!-- '+p.marker+':end -->\n\n',at=text.indexOf(end);
 assert.ok(text.startsWith('<!-- '+p.marker+':start -->'));assert.ok(at>0);
 const prefix=text.slice(0,at);for(const term of ['186 Tools','2709/2709','121 Java',p.buildId,'unbornHEAD','fullGoalComplete=false','secondBrainSynced=false','verify-legacy-handler-review.mjs'])assert.ok(prefix.includes(term),term);
 const restored=text.slice(at+end.length).replaceAll('legacy-wigai-historical-20261013','legacy-wigai-current-20261013');
 assert.equal(sha(restored),f.sha256);assert.equal(sha(restored),previous.rootDocuments.find(v=>v.path===f.path).sha256);
 assert.equal(restored,await readFile(e.backup.find(v=>v.path===f.path).backup,'utf8'));
 rootDocuments.push({path:f.path,sha256:sha(bytes)});
}
assert.equal(rootDocuments.length,8);for(const f of p.artifacts)assert.equal(sha(await readFile(f.path)),f.sha256);
const matrix=await readFile(join(root,'docs/LEGACY_WIGAI_COMPARISON.md'),'utf8'),oldMatrix=await readFile(join(e.checkpoint,'docs/LEGACY_WIGAI_COMPARISON.md'),'utf8');assert.ok(matrix.endsWith(oldMatrix));
assert.equal(matrix.slice(0,-oldMatrix.length).split('\n').filter(l=>l.startsWith('| WigAI')).length,48);
const sourceHash=createHash('sha256');let sourceCount=0;
async function walk(dir){for(const f of (await readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const path=join(dir,f.name);if(f.isDirectory())await walk(path);else if(/\.(java|mjs|json)$/.test(f.name)){sourceHash.update(path.slice(dev.length));sourceHash.update(await readFile(path));sourceCount++;}}}
await walk(join(dev,'src'));await walk(join(dev,'extension'));sourceHash.update(await readFile(join(dev,'package-lock.json')));assert.equal(sourceHash.digest('hex'),s.buildId);assert.equal(sourceCount+1,349);assert.equal(sha(await readFile(s.archive)),s.archiveSha256);
let referenceFiles=0;for(const project of registry.projects)for(const f of project.readOnlySourceManifest){assert.equal(sha(await readFile(f.path)),f.sha256);referenceFiles++;}assert.equal(referenceFiles,131);
for(const copy of registry.additionalCopies){assert.equal(sha(await readFile(copy.manager)),copy.managerSha256);for(const f of copy.registrations)assert.equal(sha(await readFile(f.path)),f.sourceSha256);}
for(const project of e.projects){
 const bytes=await readFile(project.facadePath),text=bytes.toString();assert.equal(sha(bytes),project.facadeSha256);assert.equal(project.methods.length,22);
 for(const m of project.methods){assert.equal(sha(m.body),m.sha256);const at=text.indexOf(m.body);assert.ok(at>=0);assert.equal(text.slice(0,at).split('\n').length,m.startLine);assert.equal(text.slice(0,at+m.body.length).split('\n').length,m.endLine);}
 const init=text.split('\n').slice(project.initialization.startLine-1,project.initialization.endLine).join('\n');assert.equal(sha(init),project.initialization.sha256);
 assert.equal(project.sourceExecuted,false);assert.equal(project.nativeVerified,false);
}
assert.equal(e.methodComparisons.length,22);for(const comparison of e.methodComparisons){assert.equal(comparison.equal,true);assert.equal(e.projects[0].methods.find(m=>m.name===comparison.name).sha256,e.projects[1].methods.find(m=>m.name===comparison.name).sha256);}
for(const f of e.supporting)assert.equal(sha(await readFile(f.path)),f.sha256);
for(const f of [...e.apiFiles,...e.installedApiMethodInventory])assert.equal(sha(await readFile(f.path)),f.sha256);
assert.equal(e.apiMethods.length,19);assert.equal(e.installedApiMethodInventory.length,211);
for(const m of e.apiMethods){const html=await readFile(e.apiFiles.find(f=>f.path.endsWith(m.owner+'.html')).path,'utf8'),at=html.indexOf('<section class="detail" id="'+m.id+'">');assert.ok(at>0);const fragment=html.slice(at,html.indexOf('</section>',at)+10);assert.equal(sha(fragment),m.fragmentSha256);assert.equal(fragment.includes('deprecated-label'),m.deprecated);}
assert.equal(e.apiMethods.find(m=>m.owner==='Parameter'&&m.id==='hasAutomation()').sinceApi,19);assert.equal(e.apiMethods.find(m=>m.owner==='Parameter'&&m.id==='deleteAllAutomation()').sinceApi,19);
assert.ok(e.apiMethods.find(m=>m.owner==='InsertionPoint'&&m.id==='insertFile(java.lang.String)').documentation.includes('does nothing'));
for(const id of ['switchToNextPreset()','switchToPreviousPreset()','loadPreset(int)'])assert.equal(e.apiMethods.find(m=>m.owner==='Device'&&m.id===id).deprecated,true);
const body=name=>e.projects[1].methods.find(m=>m.name===name).body;
assert.ok(body('importAudioFileToArranger').indexOf('2500L')<body('importAudioFileToArranger').indexOf('5000L'));
assert.ok(body('importAudioFileToArranger').includes('slot.deleteObject()'));assert.ok(body('importAudioFileToArranger').includes('catch (Exception e)'));
assert.ok(body('browserLoadPreset').includes('if (found[0])'));assert.ok(body('browserLoadPreset').includes('1700L'));
assert.ok(body('controlSelectedDevice').includes('ErrorCode.UNSUPPORTED_OPERATION'));
const testPath=e.supporting.find(f=>f.path.endsWith('SelectedDeviceControlToolTest.java')).path,test=await readFile(testPath,'utf8');assert.ok(test.includes('createSuccessResponse(responseData)'));assert.ok(test.includes('"next_preset"'));assert.ok(!test.includes('callHandler().apply'));
const actualNames=new Set(s.toolContracts.map(t=>t.name));assert.equal(r.rows.length,48);assert.equal(r.findings.length,14);
for(const row of r.rows){assert.ok(row.currentCounterparts.every(n=>actualNames.has(n)));assert.equal(row.nativeVerified,false);assert.equal(row.fullCallGraphReviewComplete,false);for(const m of row.sourceMethods)assert.equal(m.sha256,e.projects.find(p=>p.name===row.project).methods.find(v=>v.name===m.name).sha256);}
const install=await get('docs/EXTENSION_INSTALL_INVENTORY_20261013.json');for(const f of install.files)assert.equal(sha(await readFile(f.path)),f.sha256);
const native=await get('docs/NATIVE_ACCEPTANCE_RESULTS_20261013.json');assert.equal(native.rows.length,186);assert.ok(native.rows.every(v=>v.nativeStatus==='NOT_TESTED'));assert.equal(native.nativeWrites,0);
const req=await get('docs/LEGACY_CONTINUATION_REQUIREMENTS_20261013.json'),original=await get('docs/TRACK_BANK_CONTEXT_REQUIREMENTS_BEFORE_20261012.json');assert.equal(req.originalSections.length,20);assert.equal(req.supplementSections.length,8);assert.deepEqual(req.originalSections.map(v=>v.originalRequirementText),original.sections.map(v=>v.originalRequirementText));assert.equal(req.goalReset,false);
const stagedFiles=[];for(const path of p.stagedFiles){const bytes=await readFile(path);assert.ok(bytes.toString().includes(p.buildId));stagedFiles.push({path,sha256:sha(bytes)});}assert.equal(stagedFiles.length,4);assert.ok((await readFile(p.stagedFiles[3],'utf8')).endsWith(await readFile(p.parentStatus,'utf8')));
assert.equal(sha(await readFile(join(root,'docs/CURRENT_RELEASE.json'))),'7a9ccfce522ae0ffaeeec8eb71fe21ebe0e3df8b1b9b4b4f15cc26fe2e57a322');
assert.equal(sha(await readFile(join(root,'docs/REFERENCE_TOOL_COMPARISON.json'))),'0c6a2b5d44ce32e895b9132722b5e3565bb5c203d79528df7fd570b80ee72460');
assert.equal(sha(await readFile(join(root,'release-candidates/track-bank-context-20261012-cecab52189f6/dist/Bitwig-API-MCP.bwextension'))),'708dbdd7a241bf238f58229a71c28d2a03a66673e3cfa4b5c79eacb37e484fa8');
assert.equal(sha(await readFile('C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub/99_System/Agent_Status/AGENT_STATUS.md')),s.vaultStatusReadOnlySha256);
const git=args=>execFileSync('git',args,{cwd:root,encoding:'utf8',windowsHide:true}).trim();assert.equal(git(['branch','--show-current']),'codex/new-bitwig-api-mcp');assert.equal(git(['status','--porcelain']).split('\n').length,29);
assert.equal(execFileSync('git',['-C',registry.projects[1].path,'rev-parse','HEAD'],{encoding:'utf8',windowsHide:true}).trim(),registry.projects[1].commit);assert.equal(execFileSync('git',['-C',registry.projects[1].path,'status','--porcelain','--untracked-files=no'],{encoding:'utf8',windowsHide:true}).trim(),'');
for(const data of [p,e,r]){assert.equal(data.nativeVerified,false);assert.equal(data.secondBrainSynced,false);assert.equal(data.fullGoalComplete,false);}
const result={status:'LEGACY_HANDLER_SOURCE_API_DOCUMENTS_AND_PRESERVATION_READBACK_PASS',timestamp:new Date().toISOString(),buildId:p.buildId,tools:186,nodeTests:2709,javaTestClasses:121,productSourceFilesPlusLock:349,oldMainSourceFilesHashChecked:referenceFiles,facadeMethodsPerMainProject:22,identicalMethodBodies:22,reviewedToolRows:48,apiMembers:19,apiHtmlFilesInventoried:211,rootDocuments,stagedFiles,checkpointFiles:e.backup.length,olderComparisonRowsPreserved:446,installedExtensionFilesUnchanged:install.files.length,nativeToolsNotTested:186,newProductTools:0,legacyCodeExecuted:false,nativeVerified:false,secondBrainSynced:false,fullGoalComplete:false};
await writeFile(join(root,'docs/LEGACY_HANDLER_READBACK_20261013.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({status:result.status,tools:186,reviewedToolRows:48,identicalMethodBodies:22,apiMembers:19,productChanges:0,olderComparisonRowsPreserved:446}));
