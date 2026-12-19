import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createExecutionPlan} from '../drafts/track-structure-settle-20261020/native-harness/execution-plan.mjs';
import {decision} from '../drafts/track-structure-settle-20261020/native-harness/authorization.mjs';
import {frames as predecessorFrames} from './controlled-g0-fixture-20261019.mjs';
const dir=new URL('../drafts/track-structure-settle-20261020/',import.meta.url);
export async function contextFixture(){
 const review=JSON.parse(await readFile(new URL('NATIVE_REVIEW_PLAN.json',dir))),bytes=await readFile(new URL('native-harness/RUNTIME_BINDING.json',dir)),binding=JSON.parse(bytes);
 const bindings={reviewPlanSha256:binding.reviewPlanSha256,nodeManifestSha256:binding.nodeManifestSha256,harnessManifestSha256:createHash('sha256').update(bytes).digest('hex')};
 const approval={source:'DIRECT_HUMAN_MESSAGE_CURRENT_CHAT',approved:true,decision,...bindings,nativeBuildId:review.candidate.nativeBuildId,archiveSha256:review.archive.sha256,issuedAt:new Date(Date.now()-1000).toISOString(),permissions:{startNewReadOnlyHost:true,freshOwnTestAndG0:true,allowOneInstrumentCreate:true,installExtension:false,restartBitwig:false,reuseHeldScope:false}};
 return{review,binding,bindings,approval};
}
export async function runtimeFixture(){
 const context=await contextFixture(),target={file:context.review.proposedArtifacts.projectFile,sha256:context.review.baseline.sha256,expectedProjectName:'MCP TEST Structure Settle 20261020'},plan=await createExecutionPlan(context,target);
 const frames=predecessorFrames();
 for(const f of frames){for(const h of[f.healthBefore,f.healthAfter]){h.state.buildId=plan.candidateBuildId;h.state.projectName=target.expectedProjectName;}
  const r=f.response.structuredContent;if(f.request.name==='bitwig_api_read'&&f.request.arguments.path==='application.projectName')r.value=target.expectedProjectName;
  if(r.actual){r.actual.project=target.expectedProjectName;r.actual.buildId=plan.candidateBuildId;r.executionUnknown=false;}
 }
 const health=frames[0].healthBefore;
 const scope={project:target.expectedProjectName,buildId:plan.candidateBuildId,extensionInstanceId:health.state.extensionInstanceId,projectRootId:'synthetic-root',connectionGeneration:1,scopeGeneration:0};
 const native={...context.bindings,receipts:frames.map(f=>{
  const r=f.response.structuredContent,isRead=f.request.name==='bitwig_api_read',request=isRead?{op:'read',path:f.request.arguments.path}:{op:{bitwig_get_capabilities:'capabilities',bitwig_get_track_bank_window:'trackBankWindow',bitwig_list_actions:'actions'}[f.request.name]};
  return{request,result:structuredClone(request.op==='capabilities'?r.runtime:r),ownScopeBefore:true,ownScopeAfter:true,resultReceived:true,extensionInstanceId:scope.extensionInstanceId,connectionGeneration:1,scopeGeneration:0};
 })};
 return{context,target,plan,frames,scope,native};
}
