import {readFile,writeFile,mkdir,cp,readdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {spawn} from 'node:child_process';
const sha=s=>createHash('sha256').update(s).digest('hex'),root=resolve(import.meta.dirname,'..');
const integrationOnly=process.argv.includes('--integration-only');if(process.argv.slice(2).some(a=>a!=='--integration-only'))throw Error('Unbekannte Preview-Option.');
const old=JSON.parse(await readFile('docs/ERROR_CONTRACT_PREVIEW_VERIFICATION.json','utf8'));
const native=JSON.parse((await readFile('docs/NATIVE_EVENT_PREVIEW_JAVA_VERIFICATION.json','utf8')).replace(/^\uFEFF/,''));
if(old.status!=='ERROR_CONTRACT_SOURCE_PREVIEW_TESTS_PASS'||native.status!=='NATIVE_EVENT_PREVIEW_JAVA_PASS')throw Error('Geprüfte Fehler-/Java-Previews fehlen.');
let server=await readFile(join(old.previewDirectory,'src/server.mjs'),'utf8');if(sha(server)!==old.previewServerSha256)throw Error('Fehlerpreview geaendert.');
for(const name of await readdir('src'))if(name!=='server.mjs'){
 if(sha(await readFile(join('src',name)))!==sha(await readFile(join(old.previewDirectory,'src',name))))throw Error('Produktionsmodul passt nicht zur geprüften Preview.');
}
for(const[from,to]of [['errors.mjs','error-contract-errors.mjs'],['adapter.mjs','error-contract-adapter.mjs'],['logger.mjs','error-contract-logger.mjs'],['sessions.mjs','error-contract-sessions.mjs'],['protocol.mjs','error-contract-protocol.mjs']]){
 const original=(await readFile('drafts/error-contract/'+from,'utf8')).replace("'../../src/core.mjs'","'./core.mjs'").replace("'./errors.mjs'","'./error-contract-errors.mjs'").replace("'./protocol.mjs'","'./error-contract-protocol.mjs'");
 if(original!==await readFile(join(old.previewDirectory,'src',to),'utf8'))throw Error('Fehlerentwurf passt nicht zur Preview.');
}
const dir=join(root,'build','combined-event-preview-'+randomUUID());await mkdir(dir,{recursive:true});
await cp(join(old.previewDirectory,'src'),join(dir,'src'),{recursive:true});await cp('test',join(dir,'test'),{recursive:true});await cp(join(old.previewDirectory,'docs'),join(dir,'docs'),{recursive:true});await cp('build-info.json',join(dir,'build-info.json'));
await mkdir(join(dir,'src/semantic-events'),{recursive:true});
for(const name of ['projector.mjs','sse.mjs','feed.mjs'])await cp('drafts/realtime-events/'+name,join(dir,'src/semantic-events',name));
function replace(before,after){if(server.split(before).length!==2)throw Error('Kombinationsanker fehlt/mehrdeutig.');server=server.replace(before,after);}
server="import {mountSemanticEvents} from './semantic-events/sse.mjs';\nimport {createSemanticFeed} from './semantic-events/feed.mjs';\n"+server;
replace('  const streams = new Set();','  const semanticEvents=mountSemanticEvents(app);\n  const semanticFeed=createSemanticFeed({bridge,service,stream:semanticEvents});\n  const streams = new Set();');
replace('return { server, service, close: async () => { bridge.close?.();','return { server, service, semanticEvents, semanticFeed, close: async () => { bridge.close?.(); await semanticFeed.close(); semanticEvents.close();');
await writeFile(join(dir,'src/server.mjs'),server);
const fixtures=await readFile(native.fixtures,'utf8');if(sha(fixtures)!==native.fixtureSha256)throw Error('Native Fixtures geaendert.');await writeFile(join(dir,'docs/native-event-fixtures.json'),fixtures);
await cp('drafts/realtime-events/combined-http.test.mjs',join(dir,'test/semantic-integration.test.mjs'));
const tests=(await readdir(join(dir,'test'))).filter(f=>integrationOnly?f==='semantic-integration.test.mjs':f.endsWith('.test.mjs')).map(f=>join(dir,'test',f));
let output='';const child=spawn(process.execPath,['--test',...tests],{cwd:dir,stdio:['ignore','pipe','pipe'],windowsHide:true});
for(const stream of [child.stdout,child.stderr])stream.on('data',chunk=>{output+=chunk.toString();});
const exitCode=await new Promise((resolve,reject)=>{child.once('error',reject);child.once('exit',resolve);});const expected=integrationOnly?1:134;
const passed=exitCode===0&&new RegExp('tests '+expected+'\\b').test(output)&&new RegExp('pass '+expected+'\\b').test(output)&&/fail 0/.test(output);
const log=integrationOnly?'logs/combined-event-current-fixture-tests.log':'logs/combined-event-preview-tests.log';await writeFile(log,output);
const report={timestamp:new Date().toISOString(),status:passed?(integrationOnly?'CURRENT_JAVA_EVENT_HTTP_PREVIEW_PASS':'COMBINED_ERROR_SESSION_EVENT_PREVIEW_PASS'):'INCOMPLETE',exitCode,previewDirectory:dir,previewServerSha256:sha(server),sourceBuildId:old.sourceBuildId,existingSourceTests:integrationOnly?0:133,newCombinedHttpIntegrationTests:1,allLocalTests:expected,nativeFixtureSha256:native.fixtureSha256,testLog:log,testLogSha256:sha(output),publishedSourceIntegrated:false,liveBitwigVerified:false,scope:integrationOnly?'Current Java interface-mock frames through copied combined HTTP source; exactly one real loopback SSE/auth/origin integration test. Existing133 Source tests not repeated. No real Bitwig connection.':'Copied production Source/tests with previously tested common error/audit/sessions adapter plus semantic SSE/feed. Existing133 tests plus actual loopback HTTP SSE with Java-generated public-interface mock payloads and auth/origin guards. Fake native bridge; no real Bitwig connection or process replacement.'};
await writeFile(integrationOnly?'docs/COMBINED_EVENT_CURRENT_FIXTURE_VERIFICATION.json':'docs/COMBINED_EVENT_PREVIEW_VERIFICATION.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));if(!passed){console.error(output.slice(-6000));process.exitCode=1;}
