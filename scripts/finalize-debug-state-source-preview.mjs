import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir,cp,readdir} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {resolve,join} from 'node:path';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex'),json=async p=>JSON.parse(await readFile(p,'utf8'));
const proof=await json(join(root,'docs/DEBUG_STATE_SOURCE_PREVIEW_VERIFICATION.json')),documentation=await json(join(root,'docs/DEBUG_STATE_SOURCE_PREVIEW_DOCUMENTATION.json')),audit=await json(join(root,'docs/FULL_GOAL_AUDIT.json'));
assert.equal(sha(await readFile(documentation.proofPath)),documentation.proofSha256);assert.equal(documentation.status,'DEBUG_STATE_SOURCE_PREVIEW_DOCUMENTATION_READBACK_PASS');
for(const e of proof.sources)assert.equal(sha(await readFile(join(root,e.path))),e.sha256);
for(const e of proof.protectedFiles)assert.equal(sha(await readFile(e.path)),e.sha256);
for(const e of documentation.artifacts)assert.equal(sha(await readFile(e.path)),e.sha256);
assert.equal(audit.totalSections,51);assert.equal(audit.totalExtractedItems,729);assert.equal(audit.status,'FULL_GOAL_COMPLETION_NOT_PROVEN');assert.equal(audit.debugStateSourcePreview.nativeVerified,false);assert.equal(audit.debugStateSourcePreview.previewBuildId,proof.previewBuildId);
const evidence=new Map(audit.sections.flatMap(s=>s.evidence).map(e=>[e.path,e]));
for(const e of evidence.values()){assert.equal(e.exists,true);assert.equal(sha(await readFile(join(root,e.path),'utf8')),e.contentHash);}
assert.equal(evidence.size,402);
const sourceBackup=join(root,'docs/debug-state-audit-backup-7c46631c-5e63-40a9-9ad3-ca3818eacb34');assert.equal((await readdir(sourceBackup)).length,3);
const beforeDocs=join(root,'docs','debug-state-documentation-backup-'+randomUUID());await mkdir(beforeDocs);
await cp(join(root,'docs/DEBUG_STATE_SOURCE_PREVIEW_DOCUMENTATION.json'),join(beforeDocs,'documentation.json'),{errorOnExist:true});
const artifacts=[];
for(const [i,e]of documentation.artifacts.entries()){
 const previous=await readFile(e.path),backup=join(beforeDocs,'note-'+i+'.md');await writeFile(backup,previous,{flag:'wx'});assert.equal(sha(await readFile(backup)),e.sha256);
 const updated=previous.toString('utf8')+`\nAbschließender Vollauftrag-Audit:51Abschnitte/729Punkte/402Evidenzdateien, keine fehlende Datei. Alle402Contenthashes unabhängig gelesen. Neue lokale Debug-Evidenz in Abschnitten4/36/40/43/45/47/49/50 erfasst; Gesamtstatus FULL_GOAL_COMPLETION_NOT_PROVEN. Vorheriger Auditquellstand und beide Berichte gesichert unter ${sourceBackup}. Handover/Vault-Vorwerte unter ${beforeDocs}. Keine breite Anforderung durch Vorschau auf nativVERIFIED gesetzt.\n`;
 await writeFile(e.path,updated);const b=await readFile(e.path);assert.equal(b.toString('utf8'),updated);artifacts.push({path:e.path,sha256:sha(b),bytes:b.length});
}
const updatedDocumentation={...documentation,finalAuditReadbackAt:new Date().toISOString(),artifacts,previousDocumentationBackup:beforeDocs,auditSections:51,auditItems:729,auditEvidenceFiles:402,auditStatus:audit.status};
await writeFile(join(root,'docs/DEBUG_STATE_SOURCE_PREVIEW_DOCUMENTATION.json'),JSON.stringify(updatedDocumentation,null,2)+'\n');
// Documentation is audit evidence: regenerate after its final write, then
// verify every new content hash before sealing the final readback.
execFileSync(process.execPath,['scripts/audit-full-goal.mjs'],{cwd:root,stdio:'pipe'});
const refreshedAudit=await json(join(root,'docs/FULL_GOAL_AUDIT.json'));
const refreshedEvidence=new Map(refreshedAudit.sections.flatMap(s=>s.evidence).map(e=>[e.path,e]));
assert.equal(refreshedEvidence.size,402);assert.equal(refreshedAudit.status,'FULL_GOAL_COMPLETION_NOT_PROVEN');
for(const e of refreshedEvidence.values()){assert.equal(e.exists,true);assert.equal(sha(await readFile(join(root,e.path),'utf8')),e.contentHash);}
const finalPaths=['scripts/audit-full-goal.mjs','scripts/finalize-debug-state-source-preview.mjs','docs/FULL_GOAL_AUDIT.json','docs/FULL_GOAL_AUDIT.md','docs/DEBUG_STATE_SOURCE_PREVIEW_DOCUMENTATION.json'];const finalArtifacts=[];
for(const p of finalPaths)finalArtifacts.push({path:p,sha256:sha(await readFile(join(root,p)))});
const r=await fetch('http://127.0.0.1:8875/health',{headers:process.env.BITWIG_MCP_TOKEN?{Authorization:'Bearer '+process.env.BITWIG_MCP_TOKEN}:{},signal:AbortSignal.timeout(5000)});assert.equal(r.status,200);const h=await r.json();assert.equal(h.bitwigConnected,true);assert.equal(h.buildMatches,true);assert.equal(h.state.buildId,proof.activeBuildId);assert.equal(h.state.extensionInstanceId,proof.afterHealth.extensionInstanceId);assert.equal(h.pendingCommands,0);assert.equal(h.state.pendingCommands,0);
const record={timestamp:new Date().toISOString(),status:'DEBUG_STATE_SOURCE_PREVIEW_FINAL_READBACK_PASS',scope:'Local HTTP/source preview only; native runtime unchanged and read-only Health checked. No native debug acceptance.',nodeTests:11,syntaxModules:38,auditEvidenceFiles:402,protectedFilesVerified:proof.protectedFiles.length,artifacts,finalArtifacts,sourceBackup,documentationBackup:beforeDocs,activeBuildId:h.state.buildId,activeExtensionInstanceId:h.state.extensionInstanceId,dawWrites:0,nativeVerified:false,fullGoalComplete:false};
await writeFile(join(root,'docs/DEBUG_STATE_SOURCE_PREVIEW_FINAL_READBACK.json'),JSON.stringify(record,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:record.status,auditEvidenceFiles:402,protectedFiles:record.protectedFilesVerified,documents:artifacts.length,nativeVerified:false,fullGoalComplete:false}));
