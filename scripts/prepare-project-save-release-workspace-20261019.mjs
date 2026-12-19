// Files only. Does not install/start Bitwig or contact the held MCP host.
import assert from 'node:assert/strict';
import {readFile,writeFile,readdir,mkdir,copyFile,symlink,lstat,realpath} from 'node:fs/promises';
import {resolve,relative,dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const root=fileURLToPath(new URL('../',import.meta.url)),base=resolve(root,'release-candidates/note-preflight-evidence-20261010'),target=resolve(root,'builds/project-save-integration-workspace-20261019');
const digest=b=>createHash('sha256').update(b).digest('hex'),entries=[];
await mkdir(target); // Existing work is never overwritten/recreated.
async function copy(path){const from=resolve(base,path),to=resolve(target,path),bytes=await readFile(from);await mkdir(dirname(to),{recursive:true});await copyFile(from,to);assert.equal(digest(await readFile(to)),digest(bytes));entries.push({path,sha256:digest(bytes)});}
async function walk(folder){for(const e of await readdir(resolve(base,folder),{withFileTypes:true})){const path=join(folder,e.name);if(e.isDirectory())await walk(path);else if(e.isFile())await copy(path);else throw Error('UNEXPECTED_SOURCE_LINK');}}
for(const folder of ['src','extension','test','scripts','docs'])await walk(folder);
for(const file of ['package.json','package-lock.json','build-info.json','build.ps1'])await copy(file);
const dependencies=resolve(base,'node_modules');assert.equal((await lstat(dependencies)).isDirectory(),true);assert.equal((await realpath(dependencies)).toLowerCase(),dependencies.toLowerCase());await symlink(dependencies,resolve(target,'node_modules'),'junction');
const fromRoot=p=>readFile(resolve(root,p),'utf8'),put=(p,s)=>writeFile(resolve(target,p),s);
await put('extension/src/main/java/de/jextcy/bitwigmcp/Extension.java',await fromRoot('drafts/project-save-integration-20261019/overlay/Extension.java'));
await put('extension/src/main/java/de/jextcy/bitwigmcp/ProjectSaveObservation.java',(await fromRoot('drafts/project-save-20261019/ProjectSaveObservation.java')).replaceAll('STAGED_NOT_REGISTERED_NOT_INSTALLED','EXPERIMENTAL_FEATURE_NATIVE_ACCEPTANCE_PENDING'));
await put('extension/src/main/java/de/jextcy/bitwigmcp/ProjectSaveDispatcher.java',await fromRoot('drafts/project-save-integration-20261019/ProjectSaveDispatcher.java'));
for(const [folder,names]of [['project-save-20261019',['ProjectSaveObservationTest.java']],['project-save-integration-20261019',['ProjectSaveDispatcherTest.java','ProjectSaveStdioFixture.java']]])for(const name of names)await put('extension/src/test/java/de/jextcy/bitwigmcp/'+name,await fromRoot('drafts/'+folder+'/'+name));
let coordinator=await fromRoot('drafts/project-save-20261019/project-save-observer.mjs');
coordinator=coordinator.replace("import { checkControlledG0OpenWitness } from '../../scripts/controlled-g0-session-runner-20261019.mjs';\n",'').replaceAll('../../release-candidates/note-preflight-evidence-20261010/src/','./').replace('now=Date.now(), signal })','now=Date.now(), signal, validateWitness })').replace('checkControlledG0OpenWitness(admission.plan,admission.witness,admission.host,now);',"need(typeof validateWitness==='function','SAVE_TRUSTED_WITNESS_VALIDATOR_REQUIRED');\n    validateWitness(admission.plan,admission.witness,admission.host,now);").replaceAll('STAGED_NOT_REGISTERED_NOT_INSTALLED','EXPERIMENTAL_FEATURE_NATIVE_ACCEPTANCE_PENDING');
await put('src/project-save-observer.mjs',coordinator);
let registry=await fromRoot('drafts/project-save-integration-20261019/project-save-mcp.mjs');
registry=registry.replace("import {z} from '../../release-candidates/note-preflight-evidence-20261010/node_modules/zod/index.js';","import {z} from 'zod';").replaceAll('../../release-candidates/note-preflight-evidence-20261010/src/','./').replace("import {checkControlledG0OpenWitness} from '../../scripts/controlled-g0-session-runner-20261019.mjs';\n",'').replace("'../project-save-20261019/project-save-observer.mjs'","'./project-save-observer.mjs'").replace('inspectFile=stableLocalFileDigest})','inspectFile=stableLocalFileDigest,validateWitness})').replace("if(typeof bridge?.call!=='function'||typeof record!=='function')","if(typeof bridge?.call!=='function'||typeof record!=='function'||typeof validateWitness!=='function')").replace('checkControlledG0OpenWitness(a.plan,a.witness,a.host,now());','validateWitness(a.plan,a.witness,a.host,now());').replace('inspectFile,now:now(),signal});','inspectFile,now:now(),signal,validateWitness});');
await put('src/project-save-registry.mjs',registry);
for(const [source,name]of [['assigned-test-witness.product.mjs','assigned-test-witness.mjs'],['assigned-project-save-feature.product.mjs','assigned-project-save-feature.mjs']])await put('src/'+name,await fromRoot('drafts/project-save-integration-20261019/'+source));
let server=await readFile(resolve(target,'src/server.mjs'),'utf8');
function replace(a,b){assert.equal(server.split(a).length,2,a);server=server.replace(a,b);}
server="import {createAssignedProjectSaveFeature} from './assigned-project-save-feature.mjs';\n"+server;
replace('export function createMcp(service) {','export function createMcp(service) {\n  const activeDefinitions=service.assignedProjectSave?[...definitions,service.assignedProjectSave.definition]:definitions;');
replace('for (const d of definitions) mcp.registerTool','for (const d of activeDefinitions) mcp.registerTool');
replace('return installErrorContract(mcp, definitions, service,','return installErrorContract(mcp, activeDefinitions, service,');
replace('token = process.env.BITWIG_MCP_TOKEN } = {}) {','token = process.env.BITWIG_MCP_TOKEN, assignedProjectSave } = {}) {');
replace('  const service = createService(bridge);','  const service = createService(bridge);\n  if(assignedProjectSave)service.assignedProjectSave=createAssignedProjectSaveFeature(service,assignedProjectSave);');
await put('src/server.mjs',server);
const proof={timestamp:new Date().toISOString(),status:'SEPARATE_RELEASE_WORKSPACE_SOURCE_INTEGRATED_BUILD_PENDING',path:target,baseline:base,baselineFilesCopied:entries.length,baselineFiles:entries,dependencyMode:'existing exact project dependency directory junction; do not run npm ci/remove this junction recursively',productDefaultTools:191,optionalExperimentalSaveTool:1,installed:false,nativeActions:0,fullGoalComplete:false};
await writeFile(resolve(root,'docs/PROJECT_SAVE_RELEASE_WORKSPACE_PREPARED_20261019.json'),JSON.stringify(proof,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:proof.status,path:target,baselineFiles:entries.length}));
