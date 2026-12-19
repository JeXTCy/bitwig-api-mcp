import {readFile,writeFile,mkdir,readdir,access} from 'node:fs/promises';
import {createHash} from 'node:crypto';import {resolve,join} from 'node:path';import assert from 'node:assert/strict';
const sha=b=>createHash('sha256').update(b).digest('hex'),json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const dev=resolve('release-candidates/note-preflight-evidence-20261010');
const c=await json('docs/BB38_LOOP_MIXER_TRANSPORT_CURRENT_CHECKPOINT_20261016.json');
const discard=await json('docs/BB38_PLAY_STOP_AUTHORIZED_DISCARD_20261016.json'),closed=await json('docs/BB38_LOOP_MIXER_HOST_CLOSED_20261016.json');
assert.equal(discard.appProcessEnded,true);assert.equal(closed.lastKnownInstance,c.extensionInstanceId);assert.equal(closed.metrics.closed,true);
for(const f of discard.files)assert.equal(sha(await readFile(f.path)),f.sha256);
const protection=await json('docs/LAUNCHER_SURVEY_CLUSTER_BUILD_PRESTART_20261016.json');
for(const f of protection.protectedFiles)assert.equal(sha(await readFile(f.path)),f.sha256);
const install=await json('docs/BB38_INSTALLED_HASH_READBACK_20261016.json');
assert.equal(sha(await readFile(install.target)),install.archiveSha256);assert.equal(sha(await readFile(install.source)),install.archiveSha256);
const digest=createHash('sha256'),sourceFiles=[];
async function walk(folder){for(const e of(await readdir(folder,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const p=join(folder,e.name);if(e.isDirectory())await walk(p);else if(/\.(java|mjs|json)$/.test(e.name)){const b=await readFile(p);digest.update(p.slice(dev.length));digest.update(b);sourceFiles.push({path:p,sha256:sha(b),bytes:b.length});}}}
await walk(join(dev,'src'));await walk(join(dev,'extension'));const lock=await readFile(join(dev,'package-lock.json'));digest.update(lock);assert.equal(digest.digest('hex'),c.buildId);assert.equal(sourceFiles.length+1,392);
const dir='builds/bb38-ranged-takeover-cluster-prechange-20261016';await mkdir(dir,{recursive:false});
const proposed=await json('checks/bb38-accent-takeover-proposal-20261016/proposal-manifest.json'),cluster=await json('checks/bb38-accent-takeover-proposal-20261016/cluster-manifest.json');
const changes=[{original:proposed.original.path,originalSha256:proposed.original.sha256,proposal:proposed.proposal.path,proposalSha256:proposed.proposal.sha256},{original:proposed.fixture.path,originalSha256:proposed.fixture.sha256,proposal:proposed.model.path,proposalSha256:proposed.model.sha256},...cluster.files];
for(const f of changes){assert.equal(sha(await readFile(f.original)),f.originalSha256);assert.equal(sha(await readFile(f.proposal)),f.proposalSha256);}
const buildPath=join(dev,'build.ps1'),build=await readFile(buildPath,'utf8');
const marker="  if($LASTEXITCODE){throw 'ClipPlaybackSettingsTest fehlgeschlagen'}";assert.equal(build.split(marker).length,2);
const patchedBuild=build.replace(marker,marker+"\n  & (Join-Path $JdkHome 'bin\\java.exe') -classpath ($testClasses+';'+$classes+';'+$cp) de.jextcy.bitwigmcp.RangedTakeoverStrategyTest 'docs/ranged-takeover-strategy-fixtures.json'\n  if($LASTEXITCODE){throw 'RangedTakeoverStrategyTest fehlgeschlagen'}");
changes.push({original:buildPath,originalSha256:sha(build),content:patchedBuild});
const newTest=join(dev,'extension/src/test/java/de/jextcy/bitwigmcp/RangedTakeoverStrategyTest.java');
await access(newTest).then(()=>{throw Error('NEW_TEST_ALREADY_EXISTS');},e=>{if(e.code!=='ENOENT')throw e;});
const backups=[];
for(const f of changes){const b=await readFile(f.original);const target=join(dir,f.original.slice(f.original.lastIndexOf('/')+1).replaceAll('\\','_'));await writeFile(target,b,{flag:'wx'});backups.push({path:f.original,sha256:sha(b),backup:target});}
await writeFile(join(dir,'Bitwig-API-MCP.bwextension'),await readFile(install.source),{flag:'wx'});
await writeFile(join(dir,'build-info.json'),await readFile(join(dev,'build-info.json')),{flag:'wx'});
await writeFile(join(dir,'source-manifest.json'),JSON.stringify({buildId:c.buildId,sourceFiles,lockSha256:sha(lock),protectedFiles:protection.protectedFiles},null,2)+'\n',{flag:'wx'});
for(const f of changes)await writeFile(f.original,f.content??await readFile(f.proposal));
await writeFile(newTest,await readFile('checks/bb38-accent-takeover-proposal-20261016/RangedTakeoverStrategyTest.java'),{flag:'wx'});
const result={timestamp:new Date().toISOString(),status:'RANGED_TAKEOVER_THREE_PATH_FIX_APPLIED_WITH_ORIGINAL_BB38_FALLBACK',previousBuildId:c.buildId,previousArchiveSha256:install.archiveSha256,backupDirectory:dir,changes:await Promise.all(changes.map(async f=>({path:f.original,sha256:sha(await readFile(f.original)),previousSha256:f.originalSha256}))),newTest:{path:newTest,sha256:sha(await readFile(newTest))},backups,productChange:'Only three exact normalized ranged setter dispatches now use setImmediately; guards, readback, epoch requirements and uncertainty latches unchanged.',actualTakeoverMode:'UNKNOWN',nativeRootCauseConfirmed:false,fullBuildStarted:false,installed:false,nativeVerified:false,fullGoalComplete:false,secondBrainSynced:false};
await writeFile('docs/RANGED_TAKEOVER_CLUSTER_APPLIED_20261016.json',JSON.stringify(result,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:result.status,changedFiles:changes.length,newTests:1,installed:false}));
