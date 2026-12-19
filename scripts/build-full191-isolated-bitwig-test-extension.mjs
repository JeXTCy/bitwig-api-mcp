import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {access,cp,lstat,mkdir,readdir,readFile,rm,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {createServer} from 'node:net';
import {join,relative,resolve} from 'node:path';
import {hashFull191RuntimeSources} from './full191-runtime-source-binding.mjs';

const root=resolve(import.meta.dirname,'..');
const bitwigHome='C:/Program Files/Bitwig Studio';
const jdkHome='C:/Users/JeXTCy-Razer/.jdks/dragonwell-ex-21.0.10';
const templateArchive=join(root,'release-candidates/note-preflight-evidence-20261010/dist/Bitwig-API-MCP.bwextension');
// The Full191 backend imports the matching note-preflight implementation.
// The top-level `extension/` tree is an older 21-file branch and lacks several
// dispatches used by that backend (including trackBankWindow).
const sourceNamespace='release-candidates/note-preflight-evidence-20261010/extension/src/main/java';
const sourceRoot=join(root,sourceNamespace);
const definitionRelative=`${sourceNamespace}/de/jextcy/bitwigmcp/Definition.java`;
const extensionRelative=`${sourceNamespace}/de/jextcy/bitwigmcp/Extension.java`;
const liveBackendOperationPaths=['src/opencode-full191-backend.mjs','src/opencode-slim-bitwig-binding.mjs','src/opencode-slim-live-binding.mjs'];
const forbiddenPorts=new Set([8876,8877,9876,9877,52390,57860]);

async function collectJava(directory){
  const output=[];
  for(const entry of (await readdir(directory,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){
    const absolute=join(directory,entry.name);
    if(entry.isDirectory())output.push(...await collectJava(absolute));
    else if(entry.isFile()&&entry.name.endsWith('.java'))output.push(absolute);
  }
  return output;
}

async function collectClassFiles(directory){
  const output=[];
  for(const entry of (await readdir(directory,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){
    const absolute=join(directory,entry.name);
    if(entry.isDirectory())output.push(...await collectClassFiles(absolute));
    else if(entry.isFile()&&entry.name.endsWith('.class'))output.push(absolute);
  }
  return output;
}

async function freeLoopbackPort(){
  for(let attempt=0;attempt<12;attempt++){
    const server=createServer();
    const port=await new Promise((resolvePort,reject)=>{
      server.once('error',reject);
      server.listen(0,'127.0.0.1',()=>resolvePort(server.address().port));
    });
    await new Promise((resolveClose,reject)=>server.close(error=>error?reject(error):resolveClose()));
    if(!forbiddenPorts.has(port))return port;
  }
  throw new Error('NO_SAFE_EPHEMERAL_LOOPBACK_PORT');
}

const bridgePort=await freeLoopbackPort();
const extensionId=randomUUID();
const buildTag=new Date().toISOString().replaceAll('-','').replaceAll(':','').replaceAll('.','').replace('T','T').replace('Z','Z');
const extensionName=`Bitwig API MCP OpenCode Full191 TEST ${buildTag}`;
const buildDirectory=join(root,`drafts/opencode-dynamic-tool-router-20261021/full191-isolated-test-${buildTag}-${randomUUID().slice(0,8)}`);
const parentDirectory=resolve(root,'drafts/opencode-dynamic-tool-router-20261021');
assert.ok(buildDirectory.startsWith(parentDirectory+ (process.platform==='win32'?'\\':'/')),'BUILD_PATH_OUTSIDE_DRAFTS');
await mkdir(parentDirectory,{recursive:true});
await mkdir(buildDirectory,{recursive:false});

const sourceOverlay=join(buildDirectory,'source-overlay');
const classesDirectory=join(buildDirectory,'classes');
const metadataDirectory=join(buildDirectory,'metadata');
const verifyDirectory=join(buildDirectory,'verify');
const packageDirectory=join(buildDirectory,'package');
await Promise.all([mkdir(sourceOverlay,{recursive:true}),mkdir(classesDirectory),mkdir(metadataDirectory),mkdir(verifyDirectory),mkdir(packageDirectory)]);

const baselineBytes=await readFile(templateArchive);
const templateArchiveSha256=createHash('sha256').update(baselineBytes).digest('hex');
const originalDefinition=await readFile(join(root,definitionRelative),'utf8');
const originalExtension=await readFile(join(root,extensionRelative),'utf8');
assert.equal((originalDefinition.match(/806d1fae-533b-4b2c-9d78-e58d7761f124/g)??[]).length,1,'FULL191_DEFINITION_ID_MARKER_CHANGED');
assert.equal((originalDefinition.match(/return "Bitwig API MCP";/g)??[]).length,2,'FULL191_EXTENSION_NAME_MARKERS_CHANGED');
assert.equal((originalExtension.match(/network\.start\(8876\)/g)??[]).length,1,'FULL191_BRIDGE_PORT_MARKER_CHANGED');
assert.ok(originalExtension.includes('loopback bridge 8876 ready'),'FULL191_BRIDGE_READY_MARKER_CHANGED');
assert.ok(originalExtension.includes('bridge bind failed; check port 8876'),'FULL191_BRIDGE_FAILURE_MARKER_CHANGED');

const backendSources=await Promise.all(liveBackendOperationPaths.map(path=>readFile(join(root,path),'utf8')));
const backendOperations=new Set(backendSources.flatMap(source=>[...source.matchAll(/\bop\s*:\s*(['"])([A-Za-z0-9_]+)\1/g)].map(match=>match[2])));
const extensionOperations=new Set([...originalExtension.matchAll(/\bcase\s+([^\n]+?)\s*->/g)].flatMap(match=>[...match[1].matchAll(/"([^"]+)"/g)].map(value=>value[1])));
const unsupportedOperations=[...backendOperations].filter(operation=>!extensionOperations.has(operation)).sort();
assert.deepEqual(unsupportedOperations,[],'FULL191_BACKEND_CALLS_UNSUPPORTED_BY_EXTENSION_DISPATCH');
assert.ok(extensionOperations.has('trackBankWindow'),'FULL191_TRACK_BANK_WINDOW_HANDLER_MISSING');
assert.ok(originalExtension.includes('TrackBankWindow.Operation'),'FULL191_TRACK_BANK_WINDOW_OPERATION_MISSING');

const definition=originalDefinition
  .replaceAll('"Bitwig API MCP"',JSON.stringify(extensionName))
  .replace('806d1fae-533b-4b2c-9d78-e58d7761f124',extensionId);
const extensionSource=originalExtension
  .replace('network.start(8876)',`network.start(${bridgePort})`)
  .replaceAll('loopback bridge 8876',`loopback bridge ${bridgePort}`)
  .replace('bridge bind failed; check port 8876',`bridge bind failed; check port ${bridgePort}`);
assert.ok(definition.includes(extensionId),'UNIQUE_CONTROLLER_ID_NOT_WRITTEN');
assert.ok(definition.includes(extensionName),'UNIQUE_CONTROLLER_NAME_NOT_WRITTEN');
assert.ok(extensionSource.includes(`network.start(${bridgePort})`),'ISOLATED_PORT_NOT_WRITTEN');
assert.ok(!extensionSource.includes('8876'),'HELD_BASE_PORT_REMAINS');

const overlayFiles=new Map([[definitionRelative,Buffer.from(definition)],[extensionRelative,Buffer.from(extensionSource)]]);
for(const [relativePath,contents] of overlayFiles){
  const destination=join(buildDirectory,'source-overlay',relative(root,join(root,relativePath)));
  await mkdir(resolve(destination,'..'),{recursive:true});
  await writeFile(destination,contents,{flag:'wx'});
}

const javaSources=await collectJava(sourceRoot);
assert.ok(javaSources.length>=100,'FULL191_EXTENSION_SOURCE_SET_INCOMPLETE');
assert.ok(javaSources.some(path=>relative(sourceRoot,path).replaceAll('\\','/').endsWith('/TrackBankWindow.java')),'TRACK_BANK_WINDOW_SOURCE_MISSING');
const sourceHash=createHash('sha256');
for(const absolutePath of javaSources){
  const relativePath=relative(root,absolutePath).replaceAll('\\','/');
  const bytes=overlayFiles.get(relativePath)??await readFile(absolutePath);
  sourceHash.update(relativePath);sourceHash.update('\0');sourceHash.update(bytes);sourceHash.update('\0');
}
const sourceBuildId=sourceHash.digest('hex');
const runtimeBinding=await hashFull191RuntimeSources(root);
const liveBackendSha256=runtimeBinding.sha256;
const buildInfo={
  buildId:sourceBuildId,
  buildDate:new Date().toISOString(),
  buildCommit:null,
  sdkVersion:'Bitwig Control Surface API 25',
  version:'0.1.0',
  requiredApiVersion:25,
  candidatePurpose:'Offline package candidate for isolated OpenCode Full191 Bitwig TEST session',
  extensionName,
  extensionId,
  bridgeAddress:'127.0.0.1',
  bridgePort,
  javaSourceCount:javaSources.length,
  backendOperationCount:backendOperations.size,
  extensionOperationCount:extensionOperations.size,
  liveBackendSha256,
  templateArchiveSha256
};
await writeFile(join(metadataDirectory,'build-info.json'),JSON.stringify(buildInfo,null,2)+'\n',{flag:'wx'});
const runtimeBindingPath=join(metadataDirectory,'live-backend-binding.json');
await writeFile(runtimeBindingPath,JSON.stringify({
  schemaVersion:1,
  status:'OFFLINE_RUNTIME_BINDING_PASS',
  liveBackendSha256,
  sourceFiles:runtimeBinding.files,
  extensionId,
  extensionBuildId:sourceBuildId,
  extensionArchiveSha256:null
},null,2)+'\n',{flag:'wx'});

const archivePath=join(buildDirectory,'Bitwig-API-MCP-OpenCode-Full191-Test.bwextension');
const javaBin=join(jdkHome,'bin');
const javac=join(javaBin,'javac.exe');
const jar=join(javaBin,'jar.exe');
const javap=join(javaBin,'javap.exe');
const bitwigJar=join(bitwigHome,'bin/bitwig.jar');
const bitwigLibs=join(bitwigHome,'bin/libs.jar');
for(const path of [javac,jar,javap,bitwigJar,bitwigLibs])await access(path);
const classpath=[bitwigJar,bitwigLibs,join(bitwigHome,'bin'),templateArchive].join(';');
const compileSources=javaSources.map(absolutePath=>{
  const relativePath=relative(root,absolutePath).replaceAll('\\','/');
  return overlayFiles.has(relativePath)?join(sourceOverlay,relative(root,absolutePath)):absolutePath;
});
execFileSync(javac,['-proc:none','--release','21','-encoding','UTF-8','-classpath',classpath,'-d',classesDirectory,...compileSources],{stdio:'pipe'});

execFileSync(jar,['xf',templateArchive],{cwd:packageDirectory,stdio:'pipe'});
const oldPackageDirectory=join(packageDirectory,'de/jextcy/bitwigmcp');
const packagePrefix=resolve(packageDirectory)+(process.platform==='win32'?'\\':'/');
assert.ok(resolve(oldPackageDirectory).startsWith(packagePrefix),'PACKAGE_CLASS_PATH_OUTSIDE_STAGING');
const oldPackageStats=await lstat(oldPackageDirectory);
assert.ok(oldPackageStats.isDirectory()&&!oldPackageStats.isSymbolicLink(),'TEMPLATE_PACKAGE_ENTRY_NOT_DIRECTORY');
await rm(oldPackageDirectory,{recursive:true,force:false});
await cp(join(classesDirectory,'de/jextcy/bitwigmcp'),oldPackageDirectory,{recursive:true,errorOnExist:true,force:false});
await writeFile(join(packageDirectory,'build-info.json'),JSON.stringify(buildInfo,null,2)+'\n',{flag:'w'});
execFileSync(jar,['--create','--no-manifest','--file',archivePath,'-C',packageDirectory,'.'],{stdio:'pipe'});

const entries=execFileSync(jar,['tf',archivePath],{encoding:'utf8'}).split(/\r?\n/).filter(Boolean);
const packagedClassEntries=entries.filter(entry=>entry.startsWith('de/jextcy/bitwigmcp/')&&entry.endsWith('.class')).sort();
const compiledClassEntries=(await collectClassFiles(classesDirectory)).map(path=>relative(classesDirectory,path).replaceAll('\\','/')).filter(entry=>entry.startsWith('de/jextcy/bitwigmcp/')&&entry.endsWith('.class')).sort();
assert.deepEqual(packagedClassEntries,compiledClassEntries,'STALE_OR_MISSING_EXTENSION_CLASS_ENTRIES');
for(const expected of [
  'META-INF/services/com.bitwig.extension.ExtensionDefinition',
  'de/jextcy/bitwigmcp/Definition.class',
  'de/jextcy/bitwigmcp/Extension.class',
  'de/jextcy/bitwigmcp/Graph.class',
  'de/jextcy/bitwigmcp/TrackBankWindow.class',
  'de/jextcy/bitwigmcp/NativeEventEnvelope.class',
  'de/jextcy/bitwigmcp/NoteCursorScope.class',
  'build-info.json'
])assert.ok(entries.includes(expected),`PACKAGED_ENTRY_MISSING:${expected}`);
for(const entry of ['META-INF/services/com.bitwig.extension.ExtensionDefinition','de/jextcy/bitwigmcp/Definition.class','de/jextcy/bitwigmcp/Extension.class','build-info.json'])assert.equal(entries.filter(value=>value===entry).length,1,`DUPLICATE_ARCHIVE_ENTRY:${entry}`);

execFileSync(jar,['xf',archivePath,'META-INF/services/com.bitwig.extension.ExtensionDefinition','build-info.json'],{cwd:verifyDirectory,stdio:'pipe'});
const service=await readFile(join(verifyDirectory,'META-INF/services/com.bitwig.extension.ExtensionDefinition'),'utf8');
assert.ok(service.split(/\r?\n/).map(value=>value.trim()).includes('de.jextcy.bitwigmcp.Definition'),'EXTENSION_SERVICE_PROVIDER_MISSING');
assert.deepEqual(JSON.parse(await readFile(join(verifyDirectory,'build-info.json'),'utf8')),buildInfo,'PACKAGED_BUILD_INFO_MISMATCH');

const verifyClasspath=[bitwigJar,bitwigLibs,archivePath].join(';');
const javapOptions={encoding:'utf8',maxBuffer:32*1024*1024};
const definitionBytecode=execFileSync(javap,['-v','-classpath',verifyClasspath,'de.jextcy.bitwigmcp.Definition'],javapOptions);
const extensionBytecode=execFileSync(javap,['-v','-classpath',verifyClasspath,'de.jextcy.bitwigmcp.Extension'],javapOptions);
const eventEnvelopeBytecode=execFileSync(javap,['-v','-classpath',verifyClasspath,'de.jextcy.bitwigmcp.NativeEventEnvelope'],javapOptions);
assert.ok(definitionBytecode.includes(extensionId),'PACKAGED_CONTROLLER_ID_MISMATCH');
assert.ok(definitionBytecode.includes(extensionName),'PACKAGED_CONTROLLER_NAME_MISMATCH');
assert.match(extensionBytecode,new RegExp(`\\bInteger\\s+${bridgePort}\\b`),'PACKAGED_BRIDGE_PORT_MISMATCH');
assert.ok(extensionBytecode.includes(`loopback bridge ${bridgePort} ready`),'PACKAGED_BRIDGE_READY_MESSAGE_MISMATCH');
assert.ok(extensionBytecode.includes(`bridge bind failed; check port ${bridgePort}`),'PACKAGED_BRIDGE_FAILURE_MESSAGE_MISMATCH');
assert.equal(extensionBytecode.includes('loopback bridge 8876 ready'),false,'PACKAGED_EXTENSION_STILL_USES_TEMPLATE_PORT');
assert.ok(extensionBytecode.includes('extensionInstanceId'),'PACKAGED_EXTENSION_INSTANCE_SCOPE_MISSING');
assert.ok(extensionBytecode.includes('trackBankWindow'),'PACKAGED_FULL191_TRACK_BANK_DISPATCH_MISSING');
assert.ok(extensionBytecode.includes('NativeEventEnvelope'),'PACKAGED_NATIVE_EVENT_SCOPE_WRAPPER_MISSING');
assert.ok(eventEnvelopeBytecode.includes('extensionInstanceId'),'PACKAGED_NATIVE_EVENT_INSTANCE_SCOPE_MISSING');
assert.ok(eventEnvelopeBytecode.includes('buildId'),'PACKAGED_NATIVE_EVENT_BUILD_SCOPE_MISSING');

const finalTemplateSha256=createHash('sha256').update(await readFile(templateArchive)).digest('hex');
assert.equal(finalTemplateSha256,templateArchiveSha256,'TEMPLATE_ARCHIVE_CHANGED');
const archiveBytes=await readFile(archivePath);
const archiveSha256=createHash('sha256').update(archiveBytes).digest('hex');
const binding=JSON.parse(await readFile(runtimeBindingPath,'utf8'));
binding.extensionArchiveSha256=archiveSha256;
await writeFile(runtimeBindingPath,JSON.stringify(binding,null,2)+'\n',{flag:'w'});
const result={
  status:'OFFLINE_FULL191_EXTENSION_CANDIDATE_BUILT_AND_BYTECODE_VERIFIED',
  classification:'OFFLINE_PASS',
  extensionName,extensionId,bridgeAddress:'127.0.0.1',bridgePort,
  extensionBuildId:sourceBuildId,liveBackendSha256,
  runtimeBindingStatus:'OFFLINE_RUNTIME_BINDING_PASS',
  runtimeBinding:relative(root,runtimeBindingPath).replaceAll('\\','/'),
  runtimeSourceFileCount:runtimeBinding.files.length,
  javaSourceCount:javaSources.length,
  backendOperationCount:backendOperations.size,
  extensionOperationCount:extensionOperations.size,
  packagedClassCount:packagedClassEntries.length,
  templateArchive:relative(root,templateArchive).replaceAll('\\','/'),templateArchiveSha256,
  archive:relative(root,archivePath).replaceAll('\\','/'),archiveSha256,archiveBytes:archiveBytes.byteLength,
  buildInfo:relative(root,join(metadataDirectory,'build-info.json')).replaceAll('\\','/'),
  installed:false,bitwigStarted:false,bridgeContacted:false,projectWritten:false,g0Passed:false,
  nextGate:'Use only a new Bitwig process, new TEST project, fresh G0 and current operation-specific authorization; do not reuse held PID 81416 or ports 8876/8877.'
};
await writeFile(join(buildDirectory,'ISOLATED_FULL191_EXTENSION_BUILD.json'),JSON.stringify(result,null,2)+'\n',{flag:'wx'});
process.stdout.write(JSON.stringify(result,null,2)+'\n');
