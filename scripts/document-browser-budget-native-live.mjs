import {readFile,writeFile,mkdir,open,rename,unlink,access} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {requireLiveDocumentationInputs,renderLiveDocumentation,writeBackedDocumentation} from './browser-budget-live-documentation-core.mjs';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex'),json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const selectedPath=join(root,'docs/CURRENT_RELEASE_DOCUMENTATION_VERIFICATION.json'),vaultReadbackPath=join(root,'docs/CURRENT_RELEASE_VAULT_READBACK.json'),reportPath=join(root,'docs/BROWSER_BUDGET_NATIVE_DOCUMENTATION.json'),lockPath=reportPath+'.lock';let lock;
try{
 const manifestPath=join(root,'docs/CURRENT_RELEASE.json'),manifestBytes=await readFile(manifestPath),release=JSON.parse(manifestBytes.toString('utf8').replace(/^\uFEFF/,'')),candidate=await json(join(root,'docs/BROWSER_BUDGET_FINAL_CANDIDATE_VERIFICATION.json'));
 assert.equal(release.localBuildEvidence,'docs/BROWSER_BUDGET_FINAL_CANDIDATE_VERIFICATION.json');assert.equal(release.buildId,candidate.buildId,'Kandidat noch nicht ausgewählt; Dokumentationsabschluss abweisen');
 execFileSync(process.execPath,[join(root,'scripts/check-current-release.mjs')],{stdio:'pipe'});assert.equal(sha(await readFile(release.extensionDestination)),candidate.archiveSha256);
 assert.equal(await access(reportPath).then(()=>true,e=>{if(e.code==='ENOENT')return false;throw e;}),false,'Abgeschlossenen Beleg nicht überschreiben');
 const paths={snapshot:'docs/BROWSER_BUDGET_SNAPSHOT_NATIVE_READBACK.json',protocol:'docs/BROWSER_BUDGET_NATIVE_PROTOCOL_READBACK.json',browser:'docs/BROWSER_BUDGET_NATIVE_READBACK.json',deployment:'docs/CURRENT_RELEASE_DEPLOYMENT_FINAL.json',http:'docs/CURRENT_RELEASE_REAL_HTTP_VERIFICATION.json',security:'docs/CURRENT_RELEASE_SECURITY_VERIFICATION.json',listener:'docs/CURRENT_RELEASE_SECURITY_LISTENER_READBACK.json'};
 const bundle={release,candidate},inputEvidence=[];for(const [key,p]of Object.entries(paths)){const bytes=await readFile(join(root,p));bundle[key]=JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/,''));inputEvidence.push({path:join(root,p),sha256:sha(bytes)});}
 for(const [proof,driver]of [[bundle.snapshot,'scripts/verify-browser-budget-snapshot-native.mjs'],[bundle.protocol,'scripts/verify-browser-budget-protocol-native.mjs']]){assert.equal(proof.driverSha256,sha(await readFile(join(root,driver))));assert.equal(proof.coreSha256,sha(await readFile(join(root,'scripts/browser-budget-verification-core.mjs'))));}
 for(const [path,hash]of [[bundle.browser.journalPath,bundle.browser.journalSha256],[join(root,'scripts/browser-budget-native-driver.mjs'),bundle.browser.driverSha256],[join(root,'scripts/acceptance-browser-budget-stage.mjs'),bundle.browser.cliSha256]])assert.equal(sha(await readFile(path)),hash);
 assert.equal(bundle.protocol.auditWriterSourceSha256,sha(await readFile(join(release.releaseDirectory,'src/error-contract-logger.mjs'))));assert.equal(bundle.protocol.matchedAuditRowsSha256,sha(JSON.stringify(bundle.protocol.checks.map(c=>c.audit))));
 for(const e of bundle.security.sourceEvidence)assert.equal(sha(await readFile(e.path)),e.sha256);assert.equal(bundle.listener.securityReportSha256,sha(await readFile(join(root,paths.security))));
 const headers=process.env.BITWIG_MCP_TOKEN?{Authorization:'Bearer '+process.env.BITWIG_MCP_TOKEN}:{},{createQuietHealthReader}=await import(pathToFileURL(join(candidate.directory,'scripts/quiet-health.mjs')));
 const health=createQuietHealthReader({read:async()=>{const r=await fetch(new URL('/health',release.endpoint),{headers,signal:AbortSignal.timeout(5000)});assert.equal(r.status,200);return r.json();}}).health;
 bundle.health=await health();const identity=requireLiveDocumentationInputs(bundle);
 lock=await open(lockPath,'wx');await lock.writeFile(JSON.stringify({pid:process.pid,timestamp:new Date().toISOString()})+'\n');await lock.sync();
 const timestamp=new Date().toISOString(),backupDirectory=join(root,'docs/browser-budget-native-document-backups',randomUUID());await mkdir(backupDirectory,{recursive:true});
 const vault='C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub/06_Musik/Bitwig API MCP Current Release.md',additionalVault='C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub/06_Musik/Bitwig API MCP Browser Audit Native Acceptance.md',handover=join(root,'docs/BROWSER_BUDGET_NATIVE_HANDOVER.md'),currentHandover=join(root,'docs/CURRENT_RELEASE_HANDOVER.md');
 for(const p of [additionalVault,handover])assert.equal(await access(p).then(()=>true,e=>{if(e.code==='ENOENT')return false;throw e;}),false,'Vorhandene neue Übergabe nicht überschreiben');
 const read=async p=>readFile(p).catch(e=>{if(e.code==='ENOENT')return null;throw e;});
 const replace=async(p,bytes)=>{const temp=p+'.'+randomUUID()+'.tmp',h=await open(temp,'wx');try{await h.writeFile(bytes);await h.sync();}finally{await h.close();}await rename(temp,p);};
 const io={read,sha,replace,writeExclusive:async(p,b)=>{const h=await open(p,'wx');try{await h.writeFile(b);await h.sync();}finally{await h.close();}}};
 // Preserve selection/readback metadata too, before any current-note update.
 const metadataBackups=[];for(const [i,path]of [selectedPath,vaultReadbackPath].entries()){const old=await readFile(path),backup=join(backupDirectory,'metadata-'+i+'.bak');await io.writeExclusive(backup,old);assert.deepEqual(await readFile(backup),old);metadataBackups.push({path,backup,sha256:sha(old)});}
 const note=Buffer.from(renderLiveDocumentation({identity,timestamp,baselineTransport:bundle.browser.baselineTransport}));
 const written=await writeBackedDocumentation({targets:[currentHandover,handover,vault,additionalVault].map(path=>({path,bytes:note})),backupDirectory,io});
 // Health, input reports and immutable candidate are rechecked before commit.
 bundle.health=await health();assert.deepEqual(requireLiveDocumentationInputs(bundle),identity);for(const e of inputEvidence)assert.equal(sha(await readFile(e.path)),e.sha256);assert.equal(sha(await readFile(manifestPath)),sha(manifestBytes));assert.equal(sha(await readFile(release.extensionDestination)),candidate.archiveSha256);execFileSync(process.execPath,[join(root,'scripts/check-current-release.mjs')],{stdio:'pipe'});
 for(const e of metadataBackups)assert.equal(sha(await readFile(e.path)),e.sha256,'Dokumentationsmetadaten inzwischen fremd geändert');
 const report={timestamp,status:'BROWSER_BUDGET_NATIVE_HANDOVER_AND_VAULT_VERIFIED',buildId:identity.buildId,extensionInstanceId:identity.extensionInstanceId,backups:[...metadataBackups,...written.backups],artifacts:written.artifacts.filter(e=>e.path===currentHandover||e.path===handover),vaults:written.artifacts.filter(e=>e.path===vault||e.path===additionalVault),requiredDocuments:release.requiredDocuments,currentManifestSha256:sha(manifestBytes),nativeInputEvidence:inputEvidence,driverSha256:sha(await readFile(new URL(import.meta.url))),coreSha256:sha(await readFile(join(root,'scripts/browser-budget-live-documentation-core.mjs'))),candidateDocumentsUnchanged:true,vaultWritten:true,loadedCandidateVerified:true,nativeBrowserCoverage:identity.coverage,currentElevenStageSmokeVerified:false,currentEqClipAcceptanceVerified:false,fullGoalComplete:false,dawCommands:0,securityChanged:false};
 await io.writeExclusive(reportPath,Buffer.from(JSON.stringify(report,null,2)+'\n'));
 const vaultEntry=report.vaults.find(e=>e.path===vault),oldVault=report.backups.find(e=>e.path===vault);
 await io.replace(vaultReadbackPath,Buffer.from(JSON.stringify({timestamp,status:'CURRENT_RELEASE_VAULT_HASH_VERIFIED',buildId:release.buildId,target:vault,sha256:vaultEntry.sha256,backup:oldVault?.backup,securityChanged:false},null,2)+'\n'));
 assert.equal(sha(await readFile(selectedPath)),metadataBackups.find(e=>e.path===selectedPath).sha256,'Aktive Dokumentationsauswahl inzwischen geändert');
 await io.replace(selectedPath,Buffer.from(JSON.stringify({timestamp,status:'CURRENT_RELEASE_HANDOVER_AND_VAULT_VERIFIED',buildId:release.buildId,artifacts:report.artifacts,vaultTarget:vault,backupDirectory,documentationEvidence:'docs/BROWSER_BUDGET_NATIVE_DOCUMENTATION.json',fullGoalComplete:false},null,2)+'\n'));
 for(const e of [...report.backups,...report.artifacts,...report.vaults])assert.equal(sha(await readFile(e.backup??e.path)),e.sha256);assert.equal((await json(selectedPath)).documentationEvidence,'docs/BROWSER_BUDGET_NATIVE_DOCUMENTATION.json');
 console.log(JSON.stringify({status:report.status,buildId:release.buildId,candidateDocumentsUnchanged:true,vaults:2,dawCommands:0,fullGoalComplete:false}));
}catch{console.error('Nativer Dokumentationsabschluss abgewiesen oder unvollständig. Build, Instanz, echte Abnahmebelege und gegebenenfalls gesicherte Dokumentvorwerte prüfen.');process.exitCode=1;}
finally{if(lock){await lock.close();await unlink(lockPath);}}
