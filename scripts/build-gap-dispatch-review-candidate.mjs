import assert from'node:assert/strict';import{readFile,writeFile,readdir,mkdir,copyFile,constants}from'node:fs/promises';import{resolve,dirname}from'node:path';import{createHash}from'node:crypto';import{spawn}from'node:child_process';
const out=resolve('drafts/opencode-gap-dispatch-20261020'),runtime=resolve(out,'runtime');
const hash=b=>createHash('sha256').update(b).digest('hex'),json=async p=>JSON.parse(await readFile(p,'utf8'));
const base='release-candidates/note-preflight-evidence-20261010',originalArchive=resolve('C:/Users/JeXTCy-Razer/Documents/Bitwig Studio/Extensions/Bitwig-API-MCP.bwextension');
const parentHash='2c075c66dc0b3d75942371c7a2aaf93a8a080426c2b99de397dc78cfa8ba896b';assert.equal(hash(await readFile(originalArchive)),parentHash);
const result=await json('docs/OPENCODE_GAP_DISPATCH_OFFLINE_TEST_20261020-attempt3.json');assert.equal(result.status,'OFFLINE_GAP_DISPATCH_CANDIDATE_VERIFIED');
const components=[];async function component(path){const bytes=await readFile(path);components.push({path:resolve(path),sha256:hash(bytes)});}
for(const f of ['Graph.java','Extension.java','server.mjs'])await component(resolve(out,f));
for(const f of ['src/track-focus.mjs','src/explicit-object-union.mjs','src/model-object-schema.mjs'])await component(f);
for(const f of (await readdir(resolve(base,'src'))).filter(n=>n.endsWith('.mjs')).sort())await component(resolve(base,'src',f));
await component(resolve(base,'package-lock.json'));await component(resolve(base,'docs/api-inventory.json'));
const buildId=hash(JSON.stringify({parentArchiveSha256:parentHash,components}));
const buildInfo={...(await json(resolve(base,'build-info.json'))),buildId,buildDate:new Date().toISOString(),parentBuildId:'cc53b711f479ddc441e797059aab7adfa6c03869f18a71a1aafa6735be3f5824',candidatePurpose:'gap-aware dispatch and explicit device-source schema; offline verified; native acceptance pending'};
await writeFile(resolve(runtime,'build-info.json'),JSON.stringify(buildInfo,null,2)+'\n',{flag:'wx'});await mkdir(resolve(runtime,'docs'),{recursive:true});
await copyFile(resolve(base,'docs/api-inventory.json'),resolve(runtime,'docs/api-inventory.json'),constants.COPYFILE_EXCL);
const staging=resolve(out,'archive-overlay'),classTarget=resolve(staging,'de/jextcy/bitwigmcp');await mkdir(classTarget,{recursive:true});
const compiled=resolve('checks/gap-dispatch-candidate-20261020-attempt3/de/jextcy/bitwigmcp');
const classes=(await readdir(compiled)).filter(n=>/^(Graph|Extension)(\$.*)?\.class$/.test(n)).sort();assert.ok(classes.includes('Graph.class')&&classes.includes('Extension.class'));assert.equal(classes.length,4);
for(const f of classes)await copyFile(resolve(compiled,f),resolve(classTarget,f),constants.COPYFILE_EXCL);
await copyFile(resolve(runtime,'build-info.json'),resolve(staging,'build-info.json'),constants.COPYFILE_EXCL);
const archive=resolve(runtime,'Bitwig-API-MCP.bwextension');await copyFile(originalArchive,archive,constants.COPYFILE_EXCL);
const javaRuntime=await json(resolve(base,'docs/device-bank-window-runtime.json'));
const child=spawn(resolve(dirname(javaRuntime.java),'jar.exe'),['--update','--file',archive,'-C',staging,'.'],{windowsHide:true,stdio:['ignore','pipe','pipe']});let stderr='';child.stderr.on('data',b=>stderr+=b);child.stdout.on('data',()=>{});const exit=await new Promise((yes,no)=>{child.once('error',no);child.once('close',yes);});assert.equal(exit,0,stderr);
const archiveSha256=hash(await readFile(archive));assert.notEqual(archiveSha256,parentHash);
const metadata=await json(resolve(out,'NODE_MANIFEST.json'));metadata.serverSha256=hash(await readFile(resolve(out,'server.mjs')));metadata.catalogAdapterDefinedAtRegistry=true;await writeFile(resolve(out,'NODE_MANIFEST.json'),JSON.stringify(metadata,null,2)+'\n');
const proof={timestamp:new Date().toISOString(),status:'REVIEW_CANDIDATE_ARCHIVE_BUILT_NOT_INSTALLED',buildId,archive,archiveSha256,parentArchiveSha256:parentHash,classes,
 sourceComponents:components,server:resolve(out,'server.mjs'),runtimeRoot:runtime,installed:false,nativeCalls:0,nativeAcceptancePassed:false,
 changes:['defer undispatched commands during preexisting event gap; no retry','diagnostic counters only; original 2048 bound and gap guards','skip redundant cursor selection','explicit object source metadata; original validators preserved']};
await writeFile(resolve(out,'REVIEW_CANDIDATE.json'),JSON.stringify(proof,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify({status:proof.status,buildId,archiveSha256,classes:classes.length,sourceComponents:components.length,installed:false}));
