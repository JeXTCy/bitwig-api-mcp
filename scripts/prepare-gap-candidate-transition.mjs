import assert from'node:assert/strict';import{readFile,writeFile,mkdir,copyFile,constants}from'node:fs/promises';import{resolve}from'node:path';import{createHash}from'node:crypto';
const dir=resolve('drafts/opencode-gap-dispatch-20261020'),json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const candidate=await json(resolve(dir,'REVIEW_CANDIDATE.json')),archive=await json(resolve(dir,'ARCHIVE_VERIFIED.json'));
assert.equal(archive.buildId,candidate.buildId);assert.equal(archive.archiveSha256,candidate.archiveSha256);
const hash=async p=>createHash('sha256').update(await readFile(p)).digest('hex');
const transition=resolve('logs/opencode-gap-transition-20261020');await mkdir(transition);
const installed='C:/Users/JeXTCy-Razer/Documents/Bitwig Studio/Extensions/Bitwig-API-MCP.bwextension';
const fallback=resolve(transition,'Bitwig-API-MCP.cc53b7.verified-fallback.bwextension');await copyFile(installed,fallback,constants.COPYFILE_EXCL);assert.equal(await hash(fallback),candidate.parentArchiveSha256);
const file=resolve(transition,'MCP TEST Gap Dispatch 20261020.bwproject');
const saved='logs/opencode-transition-20261020/MCP TEST OpenCode E2E 20261020/MCP TEST OpenCode E2E 20261020.bwproject';
const ownFileSha='c66ffe46b7cca43dd1cb9c8ae750cbd0d5f3af0b95c91cd0471cb46713013d08';assert.equal(await hash(saved),ownFileSha);await copyFile(saved,file,constants.COPYFILE_EXCL);assert.equal(await hash(file),ownFileSha);
const holds=[];for(const p of ['docs/CC53B7_REOPEN_READONLY_BRIDGE_20261019.ndjson','docs/OPENCODE_PRODUCTION2_SAFETY_HOLD_20261020.json','docs/OPENCODE_PRODUCTION2_BRIDGE_20261020.ndjson','docs/FOCUS_SAFE_INSERT_POSTWRITE_HOLD_20261020.json','docs/FOCUS_SAFE_NATIVE_BRIDGE_20261020.ndjson'])holds.push({path:resolve(p),sha256:await hash(p),noFurtherNativeRequests:true});
const plan={timestamp:new Date().toISOString(),status:'REVIEWABLE_NEW_CANDIDATE_TRANSITION_AWAITING_DIRECT_HUMAN_APPROVAL',approvalGranted:false,nativeActionsAllowed:false,
 candidateManifest:resolve(dir,'REVIEW_CANDIDATE.json'),candidateBuildId:candidate.buildId,candidateArchive:candidate.archive,candidateArchiveSha256:candidate.archiveSha256,
 installedTarget:installed,expectedInstalledBeforeSha256:candidate.parentArchiveSha256,fallback,fallbackSha256:candidate.parentArchiveSha256,
 ownTest:{file,sha256:ownFileSha,expectedProjectName:'MCP TEST Gap Dispatch 20261020'},
 priorHeldScopes:holds,oldScopeReuseAllowed:false,automaticRetryAllowed:false,automaticRollbackAllowed:false,
 beforeInstall:{bitwigRegularlyClosedRequired:true,noAudioEngineOrDriverChanges:true,ownPorts8875And8876FreeRequired:true,preserveCurrentOwnTestBeforeRegularClose:true,personalProjectMutationAllowed:false},
 permittedAfterSeparateFreshG0:['one new OpenCode test instrument track','Polysynth insert once','one Launcher MIDI clip','four notes and independent readback','bounded note edits','bounded marker and tempo tests'],
 excluded:['personal project writes','old held scope reuse','unconfirmed insert retry','extension hot swap while Bitwig runs','global audio/security changes','paid model calls','unproven Arranger placement'],
 rollbackIsSeparateDecision:true,offlineProvenOnly:true};
const text=JSON.stringify(plan,null,2)+'\n';await writeFile(resolve(dir,'TRANSITION_REVIEW_PLAN.json'),text,{flag:'wx'});
console.log(JSON.stringify({status:plan.status,planSha256:createHash('sha256').update(text).digest('hex'),fallbackVerified:true,ownTestFileVerified:true,nativeActionsAllowed:false}));
