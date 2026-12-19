// Explicit reviewed identity, metadata only. Never starts a host or calls a tool.
import {readFile,lstat,realpath} from 'node:fs/promises';
import {resolve} from 'node:path';
import {homedir} from 'node:os';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {inspectConfig,probeMetadata} from './check-opencode-connection.mjs';

const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const need=(ok,code)=>{if(!ok)throw Error(code);};
async function regular(path){const s=await lstat(path);need(s.isFile()&&!s.isSymbolicLink(),'REVIEW_FILE_NOT_REGULAR');need((await realpath(path)).toLowerCase()===resolve(path).toLowerCase(),'REVIEW_FILE_REDIRECTED');return readFile(path);}
export async function readReviewedProfile(directory,expectedBinding){
 need(/^[a-f0-9]{64}$/.test(expectedBinding??''),'EXPLICIT_RUNTIME_BINDING_REQUIRED');
 const bytes=await regular(resolve(directory,'RUNTIME_BINDING.json'));need(hash(bytes)===expectedBinding,'RUNTIME_BINDING_MISMATCH');
 const binding=JSON.parse(bytes),planBytes=await regular(resolve(directory,'EXECUTION_REVIEW_PLAN.json'));need(hash(planBytes)===binding.reviewPlanSha256,'REVIEW_PLAN_MISMATCH');
 const plan=JSON.parse(planBytes);need(plan.nativeActionsAllowed===false&&plan.approvalGranted===false,'REVIEW_IS_NOT_AUTHORIZATION');
 need(/^[a-f0-9]{64}$/.test(plan.nativeBuildId??''),'REVIEW_BUILD_REQUIRED');need(plan.candidate?.nativeBuildId===plan.nativeBuildId,'REVIEW_BUILD_CONFLICT');
 need(typeof plan.candidate.nodePatch==='string'&&/^[a-f0-9]{64}$/.test(plan.candidate.nodeEntrySha256??''),'REVIEW_NODE_IDENTITY_REQUIRED');
 need(Array.isArray(binding.files)&&binding.files.length>0,'REVIEW_SOURCES_REQUIRED');
 const seen=new Set();for(const f of binding.files){const p=resolve(f.path);need(!seen.has(p.toLowerCase()),'DUPLICATE_REVIEW_SOURCE');seen.add(p.toLowerCase());need(hash(await regular(p))===f.sha256,'REVIEW_SOURCE_CHANGED');}
 need(binding.files.some(f=>f.sha256===plan.candidate.nodeEntrySha256&&f.path.endsWith('.mjs')),'NODE_ENTRY_NOT_BOUND');
 const candidates=binding.files.filter(f=>/[\\/]native-harness[\\/]contracts\.json$/.test(f.path));need(candidates.length===1,'REVIEW_CATALOG_AMBIGUOUS');
 const catalogBytes=await regular(candidates[0].path);need(hash(catalogBytes)===candidates[0].sha256,'REVIEW_SOURCE_CHANGED');const tools=JSON.parse(catalogBytes);need(Array.isArray(tools)&&tools.length===191,'REVIEW_CATALOG_REQUIRED');
 return{runtimeBindingSha256:expectedBinding,reviewPlanSha256:binding.reviewPlanSha256,nativeBuildId:plan.nativeBuildId,nodePatch:plan.candidate.nodePatch,nodeEntrySha256:plan.candidate.nodeEntrySha256,tools,sourceFilesChecked:binding.files.length};
}
export async function probeReviewedMetadata(profile,{fetchImpl=globalThis.fetch,timeoutMs=10000}={}){
 let versionFailure=null;
 const fetchReviewed=async(input,init)=>{
  const response=await fetchImpl(input,init);
  if(new URL(input).pathname==='/version'&&response.ok){
   let v;try{v=await response.clone().json();}catch{versionFailure='HTTP_VERSION_INVALID';throw Error(versionFailure);}
   for(const [key,wanted]of Object.entries({buildId:profile.nativeBuildId,nativeExtensionBuildId:profile.nativeBuildId,nodePatch:profile.nodePatch,nodeSourceSha256:profile.nodeEntrySha256}))if(v[key]!==wanted){versionFailure='REVIEWED_HTTP_IDENTITY_MISMATCH';throw Error(versionFailure);}
  }
  return response;
 };
 const old=await probeMetadata({expected:{candidateBuildId:profile.nativeBuildId,tools:profile.tools},checkpoint:{currentScopeHeld:true},fetchImpl:fetchReviewed,timeoutMs});
 const report={status:old.status,stage:old.stage,runtimeBindingSha256:profile.runtimeBindingSha256,reviewedBuildId:profile.nativeBuildId,rpcMethods:old.rpcMethods,nativeCalls:0,nativeControlVerified:false,writePermissionVerified:false,openCodeE2EVerified:false,metadataDoesNotAuthorizeNativeCalls:true};
 if(old.reason)report.reason=versionFailure??(old.reason==='CATALOG_DIFFERS_FROM_CC53B7'?'CATALOG_DIFFERS_FROM_REVIEW':old.reason);
 if(old.mcpHandshakeVerified)report.mcpHandshakeVerified=true;
 if(old.catalog)report.catalog={toolCount:old.catalog.toolCount,schemasCompiled:old.catalog.schemasCompiled,matchesReviewedCatalog:true,catalogSha256:old.catalog.catalogSha256};
 if(old.cachedHealth)report.cachedHealth=old.cachedHealth;
 return report;
}
export async function runReviewedConnectionCheck({runtimeDirectory,expectedBinding,configFile=resolve(homedir(),'.config/opencode/opencode.json'),metadata=false,fetchImpl,timeoutMs}={}){
 const report={timestamp:new Date().toISOString(),status:'FAIL',nativeCalls:0,nativeControlVerified:false,writePermissionVerified:false,openCodeE2EVerified:false};
 try{
  const profile=await readReviewedProfile(runtimeDirectory,expectedBinding);report.runtimeBindingSha256=profile.runtimeBindingSha256;report.reviewedBuildId=profile.nativeBuildId;report.sourceFilesChecked=profile.sourceFilesChecked;
  const config=inspectConfig(JSON.parse(await regular(configFile)));need(config.modelBindingInMcpEntry===false,'MCP_ENTRY_MUST_BE_MODEL_INDEPENDENT');need(config.legacyBitwigApiEnabled===false,'LEGACY_BITWIG_API_STILL_ENABLED');report.config=config;
  if(!metadata){report.status='PASS_CONFIG_AND_REVIEW_ONLY';return report;}
  report.transport=await probeReviewedMetadata(profile,{fetchImpl,timeoutMs});report.status=report.transport.status;
 }catch(e){report.reason=/^[A-Z][A-Z0-9_]{3,100}$/.test(e.message)?e.message:'LOCAL_REVIEW_CHECK_FAILED';}
 return report;
}
if(import.meta.url===pathToFileURL(process.argv[1]||'').href){
 const args=process.argv.slice(2),options={};let valid=true;for(let i=0;i<args.length;i++){const a=args[i];if(a==='--metadata'&&!options.metadata)options.metadata=true;else if(['--runtime','--binding','--config'].includes(a)&&args[i+1]&&!Object.hasOwn(options,a)){options[a]=args[++i];}else{valid=false;break;}}
 const result=valid&&options['--runtime']&&options['--binding']?await runReviewedConnectionCheck({runtimeDirectory:options['--runtime'],expectedBinding:options['--binding'],...(options['--config']?{configFile:options['--config']}:{}),metadata:options.metadata===true}):{status:'FAIL',reason:'EXPLICIT_RUNTIME_AND_BINDING_REQUIRED',nativeCalls:0};
 console.log(JSON.stringify(result,null,2));process.exitCode=result.status.startsWith('PASS_')?0:1;
}
