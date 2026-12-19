// No IO or provider construction. Capability gate stays outside lifecycle.
import {isDeepStrictEqual} from 'node:util';
import {protectControlledHostBridge} from './a1-native-scope-20261019.mjs';
import {allowReopenReadCommand} from './cc53b7-reopen-readonly-policy-20261019.mjs';
export function createA1NativeBoundary({bridge,target,markerName,record,makeError,makeGateError}){
  const guarded=protectControlledHostBridge(bridge,target,record,makeError,makeGateError),delegate=guarded.call.bind(guarded);
  let mode='G0_READ_ONLY',scope=null,lease=null,held=false,createdIndex=null,renameVerified=false;
  const counts={reads:0,create:0,rename:0,saveState:0,admit:0,save:0};
  const deny=code=>{throw makeGateError(code,'A1 bounded native request rejected before dispatch.');};
  guarded.call=async(command,...rest)=>{
    if(held)deny('A1_NATIVE_SCOPE_HELD');
    const c=command??{};let phase='read';
    if(c.op==='cueStructure'&&c.action==='create'){
      if(mode!=='G7_BOUNDED'||counts.create||!isDeepStrictEqual(c.expectedScope,scope)||c.confirm!==true||c.dryRun===true||!Number.isFinite(c.expectedPositionBeats)||c.expectedPositionBeats<0)deny('A1_MARKER_CREATE_NOT_ADMITTED');
      counts.create++;phase='create';
    }else if(c.op==='cueMarkers'&&c.action==='rename'){
      if(mode!=='G7_BOUNDED'||counts.rename||createdIndex===null||c.index!==createdIndex||c.value!==markerName||c.confirm!==true||c.dryRun===true)deny('A1_MARKER_RENAME_NOT_ADMITTED');
      counts.rename++;phase='rename';
    }else if(c.op==='projectSaveObservation'){
      if(mode!=='G7_BOUNDED'||!lease||!['state','admit','save'].includes(c.action))deny('A1_SAVE_NOT_ADMITTED');
      if(c.action==='state'){if(counts.saveState++)deny('A1_SAVE_STATE_BUDGET');}
      if(c.action==='admit'){if(counts.saveState!==1||counts.admit++||c.admissionId!==lease)deny('A1_SAVE_ADMISSION_BUDGET');}
      if(c.action==='save'){if(counts.save++||counts.admit!==1||c.admissionId!==lease||!isDeepStrictEqual(c.expectedScope,scope)||c.expectedAction?.id!=='Save'||c.confirm!==true)deny('A1_SAVE_BUDGET');}
      phase=c.action==='save'?'save':'save_'+c.action;
    }else{
      try{if(!(c.op==='master'&&c.action===undefined&&c.navigate===undefined)&&!(mode==='G7_BOUNDED'&&c.op==='transportNavigation'&&c.action==='state'))allowReopenReadCommand(c);}catch{deny('A1_NATIVE_CAPABILITY_DENIED');}
      if(++counts.reads>1200)deny('A1_NATIVE_READ_BUDGET');
    }
    let result;
    try{result=await delegate(c,...rest);}catch(error){held=true;throw error;}
    if(result?.executionUnknown===true||result?.guardExecutionUnknown===true||result?.executed===null||result?.nativeScopeHeld===true||result?.executed===true&&result?.verified!==true)held=true;
    if(phase==='create'&&result?.success===true&&result.verified===true&&Number.isSafeInteger(result.index)&&result.index>=0)createdIndex=result.index;
    if(phase==='rename')renameVerified=result?.success===true&&result?.verified===true&&result?.executed===true;
    return result;
  };
  return Object.freeze({bridge:guarded,
    enableG7(expected){if(held||mode!=='G0_READ_ONLY'||expected?.buildId!==bridge.state?.buildId||expected?.extensionInstanceId!==bridge.state?.extensionInstanceId||expected?.project!==target.expectedProjectName||typeof expected?.projectRootId!=='string'||!expected.projectRootId)deny('A1_G7_SCOPE_NOT_READY');scope=structuredClone(expected);mode='G7_BOUNDED';},
    enableSave(admissionId){if(held||mode!=='G7_BOUNDED'||counts.create!==1||counts.rename!==1||!renameVerified||lease!==null||typeof admissionId!=='string')deny('A1_SAVE_LEASE_NOT_READY');lease=admissionId;},
    hold(){held=true;},status:()=>({mode,held,counts:{...counts},scope:scope?structuredClone(scope):null,automaticRecoveryAllowed:false})});
}
