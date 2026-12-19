// Private supervisor interface only. Never registered as an MCP/HTTP tool.
import {isDeepStrictEqual} from 'node:util';
import {validateAssignedTestWitness,validateAssignedTestG0} from '../builds/project-save-integration-workspace-20261019/src/assigned-test-witness.mjs';
import {a1BuildId,a1ArchiveSha256,assertA1NativeReady} from './a1-native-readiness-20261019.mjs';
export function createA1TrustedControl({plan,checkpoint,runtime,boundary,loadAdmission,verifyEvidence,now=Date.now}){
  assertA1NativeReady(plan,checkpoint);let accepted=null,issued=false;
  const candidate={buildId:a1BuildId,archiveSha256:a1ArchiveSha256};
  const identity=()=>({connectionGeneration:runtime.service.bridge.connectionGeneration,scopeGeneration:runtime.service.bridge.scopeGeneration});
  async function checked(hash){
    if(typeof hash!=='string'||!/^[a-f0-9]{64}$/.test(hash))throw Error('A1_CONTROL_HASH_REQUIRED');
    runtime.service.nativeSafety.assertDispatch();
    const a=await loadAdmission(hash); // Fixed own path, exact input SHA.
    if(a.currentScopeHeld!==false||!isDeepStrictEqual(a.plan.controlledHostStartTarget,plan.target)||a.expectedScope?.project!==plan.target.expectedProjectName)throw Error('A1_CONTROL_SCOPE_MISMATCH');
    const state=runtime.service.bridge.state;
    if(state?.projectName!==a.expectedScope.project||state?.buildId!==a.expectedScope.buildId||state?.extensionInstanceId!==a.expectedScope.extensionInstanceId||runtime.service.bridge.connected!==true||runtime.service.bridge.compatible!==true)throw Error('A1_CURRENT_NATIVE_IDENTITY_MISMATCH');
    validateAssignedTestWitness(a.plan,a.witness,a.host,now(),candidate);
    validateAssignedTestG0(a.g0,a.expectedScope,identity(),now());
    if(await verifyEvidence(a)!==true)throw Error('A1_CONTROL_EVIDENCE_NOT_VERIFIED');
    runtime.service.nativeSafety.assertDispatch();
    validateAssignedTestG0(a.g0,a.expectedScope,identity(),now());
    const finalState=runtime.service.bridge.state;
    if(finalState?.projectName!==a.expectedScope.project||finalState?.buildId!==a.expectedScope.buildId||finalState?.extensionInstanceId!==a.expectedScope.extensionInstanceId||runtime.service.bridge.connected!==true||runtime.service.bridge.compatible!==true)throw Error('A1_CURRENT_NATIVE_IDENTITY_MISMATCH');
    return a;
  }
  return async command=>{
    if(!command||Object.keys(command).sort().join(',')!=='action,sha256'||!['accept-g0','issue-save'].includes(command.action))throw Error('A1_PRIVATE_CONTROL_INVALID');
    const a=await checked(command.sha256);
    if(command.action==='accept-g0'){
      if(accepted!==null)throw Error('A1_G0_ALREADY_ACCEPTED');
      accepted=structuredClone(a.expectedScope);boundary.enableG7(accepted);
      return{status:'A1_G0_ACCEPTED_BOUNDED_MARKER_GROUP_ENABLED',scope:accepted,nativeWritesByControl:0};
    }
    if(issued||!isDeepStrictEqual(a.expectedScope,accepted))throw Error('A1_SAVE_CONTROL_NOT_READY');
    const m=a.markerReadbacks;
    if(!m||!Array.isArray(m.beforeRows)||m.beforeRows.length!==0||!Array.isArray(m.afterSamples)||m.afterSamples.length!==2||!isDeepStrictEqual(m.afterSamples[0],m.afterSamples[1])||m.afterSamples[0].length!==1||m.afterSamples[0][0].name!==plan.markerName||!Number.isFinite(m.afterSamples[0][0].positionBeats)||m.afterSamples[0][0].positionBeats<0)throw Error('A1_MARKER_DOUBLE_READBACK_REQUIRED');
    issued=true; // Never issue a second lease, including a later local failure.
    const admissionId=await runtime.service.assignedProjectSave.issue(a);
    try{boundary.enableSave(admissionId);}catch(error){boundary.hold();throw error;}
    return{status:'A1_SINGLE_SAVE_ADMISSION_ISSUED',admissionId,scope:accepted,maxSaveActions:1,nativeWritesByControl:0};
  };
}
