import assert from 'node:assert/strict';
import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {createHash, randomUUID} from 'node:crypto';
import {join, resolve} from 'node:path';
const root=resolve(import.meta.dirname,'..');
const sha=b=>createHash('sha256').update(b).digest('hex');
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const save=async(p,v)=>writeFile(p,JSON.stringify(v,null,2)+'\n');
const reportPath=join(root,'docs/HTTP_RUNTIME_RECOVERY_DOCUMENTATION.json');
const phase=process.argv[2];assert.ok(['stage','finalize'].includes(phase));
const release=await json(join(root,'docs/CURRENT_RELEASE.json'));
const docPath=join(root,'docs/CURRENT_RELEASE_DOCUMENTATION_VERIFICATION.json');
const doc=await json(docPath), vaultPath=join(root,'docs/CURRENT_RELEASE_VAULT_READBACK.json');
const vault=await json(vaultPath);
if(phase==='stage'){
 const start=await json(join(root,'docs/CURRENT_RELEASE_HTTP_START.json'));
 const deployment=await json(join(root,'docs/CURRENT_RELEASE_DEPLOYMENT_FINAL.json'));
 const http=await json(join(root,'docs/CURRENT_RELEASE_REAL_HTTP_VERIFICATION.json'));
 assert.equal(start.expectedBuildId,release.buildId);assert.equal(deployment.buildId,release.buildId);
 assert.equal(start.pid,deployment.pid);assert.equal(deployment.processIdentityVerified,true);
 assert.equal(deployment.pendingCommands,0);assert.equal(http.toolCount,72);
 const backup=join(root,'docs/http-recovery-document-backups',randomUUID());await mkdir(backup,{recursive:true});
 const entries=[];
 const preserve=async p=>{const b=await readFile(p);const target=join(backup,'entry-'+entries.length);await writeFile(target,b,{flag:'wx'});assert.equal(sha(await readFile(target)),sha(b));entries.push({path:p,backup:target,sha256:sha(b)});};
 for(const p of [docPath,vaultPath,join(root,'docs/NATIVE_NETWORK_DOCUMENTATION_VERIFICATION.json'),join(root,'docs/NATIVE_NETWORK_VAULT_READBACK.json'),join(root,'docs/REQUIRED_DOC_REFRESH_HANDOVER_VERIFICATION.json')])await preserve(p);
 for(const e of doc.artifacts){assert.equal(sha(await readFile(e.path)),e.sha256);await preserve(e.path);}
 assert.equal(sha(await readFile(vault.target)),vault.sha256);await preserve(vault.target);
 const paragraph=`Aktueller HTTP-Zustand ${deployment.timestamp}: Der frühere eigene PID 110040 war bei erneuter CIM-Inventur abwesend und beide Ports 8875/8876 frei. Sein altes Log enthält keinen Fehler; die Ursache seines Endes ist unbekannt. Nach geprüftem Release-/Installationshash wurde ausschließlich unser HTTP-Server neu gestartet, ohne einen Prozess zu beenden. Aktueller PID ${start.pid}, Erstellung ${start.processCreation}, eigener Loopbacklistener und Build ${release.buildId} unabhängig bestätigt. Eine neue echte SDK-Sitzung bestätigt 72 Tools, zwei Resources und 1.583 statische API-Methoden; HTTP-Sicherheitsprüfungen 14/14 plus sechs isolierte Auth-Fixtureprüfungen bestehen. Bitwig-Prozesse ${deployment.bitwigProcessCount}, Native-Verbindung ${deployment.bitwigConnected}, Pending 0. Frühere PID-/Runtime-Angaben unten sind datierte Befunde. Keine DAW-Schreibbefehle, kein Start von Bitwig und keine Sicherheitsänderung. Live-EQ-/Compressor-/Clip-Abnahme benötigt weiterhin das vom Benutzer geöffnete, zuvor freigegebene Testprojekt New 1. Details: CURRENT_RELEASE_HTTP_START.json, CURRENT_RELEASE_DEPLOYMENT_FINAL.json, CURRENT_RELEASE_REAL_HTTP_VERIFICATION.json; alte Berichte sind unter docs/http-recovery-backups/fdd9328c-32f9-48e0-81ae-0e884120d5b9 bytegetreu gesichert.\n\n`;
 for(const e of doc.artifacts){const old=await readFile(e.path,'utf8');assert.ok(old.includes('# Work Performed\n'));const next=old.replace('# Work Performed\n','# Work Performed\n'+paragraph);await writeFile(e.path,next);e.sha256=sha(Buffer.from(next));}
 assert.equal(doc.artifacts[0].sha256,doc.artifacts[1].sha256);
 await save(reportPath,{timestamp:new Date().toISOString(),status:'HTTP_RECOVERY_HANDOVER_STAGED',buildId:release.buildId,pid:start.pid,backupDirectory:backup,backupEntries:entries,artifacts:doc.artifacts,vault:{target:vault.target,backup:entries.at(-1).backup,beforeSha256:vault.sha256,wantedSha256:doc.artifacts[0].sha256},vaultWritten:false,processesStopped:0,nativeBitwigWrites:0,fullGoalComplete:false});
 console.log(JSON.stringify({status:'HTTP_RECOVERY_HANDOVER_STAGED',pid:start.pid,backupDirectory:backup}));
}else{
 const report=await json(reportPath);assert.equal(report.status,'HTTP_RECOVERY_HANDOVER_STAGED');assert.equal(report.buildId,release.buildId);
 for(const e of report.backupEntries)assert.equal(sha(await readFile(e.backup)),e.sha256);
 for(const e of report.artifacts)assert.equal(sha(await readFile(e.path)),e.sha256);
 assert.equal(sha(await readFile(report.vault.target)),report.vault.wantedSha256);
 const now=new Date().toISOString();
 doc.artifacts=report.artifacts;doc.timestamp=now;doc.vaultWritten=true;doc.vaultHash=report.vault.wantedSha256;doc.vaultBeforeSha256=report.vault.beforeSha256;doc.vaultBackup=report.vault.backup;
 await save(docPath,doc);
 await save(vaultPath,{timestamp:now,status:'CURRENT_RELEASE_VAULT_HASH_VERIFIED',target:report.vault.target,sha256:report.vault.wantedSha256,regularCopy:true,backup:report.vault.backup,beforeSha256:report.vault.beforeSha256,securityChanged:false});
 const nativeDocPath=join(root,'docs/NATIVE_NETWORK_DOCUMENTATION_VERIFICATION.json'),nativeDoc=await json(nativeDocPath);
 nativeDoc.currentHandoverArtifacts=report.artifacts;nativeDoc.currentVault.wantedSha256=report.vault.wantedSha256;nativeDoc.currentHandoverReferencesRefreshedAt=now;await save(nativeDocPath,nativeDoc);
 const nativeVaultPath=join(root,'docs/NATIVE_NETWORK_VAULT_READBACK.json'),nativeVault=await json(nativeVaultPath);
 nativeVault.currentSha256=report.vault.wantedSha256;nativeVault.currentHandoverReferencesRefreshedAt=now;await save(nativeVaultPath,nativeVault);
 const requiredPath=join(root,'docs/REQUIRED_DOC_REFRESH_HANDOVER_VERIFICATION.json'),required=await json(requiredPath);
 required.artifacts=report.artifacts;required.vault.wantedSha256=report.vault.wantedSha256;required.currentHandoverReferencesRefreshedAt=now;await save(requiredPath,required);
 report.timestamp=now;report.status='HTTP_RECOVERY_HANDOVER_AND_VAULT_VERIFIED';report.vaultWritten=true;await save(reportPath,report);
 console.log(JSON.stringify({status:report.status,pid:report.pid,vaultWritten:true}));
}
