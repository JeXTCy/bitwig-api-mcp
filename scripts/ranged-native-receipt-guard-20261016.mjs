// Evidence gate for native survey drivers. No network or implicit recovery.
export function classifyNativeReceipt(result,{write=false,dryRun=false}={}){
  if(!result)return {stop:true,unknown:true,reason:'MISSING_RECEIPT'};
  const nativeUnknown=result.executed===null||result.executionUnknown===true||result.guardExecutionUnknown===true||result.getterExecutionUnknown===true||result.executionUncertain===true||result.bindingContextReadEvidence?.executionUnknown===true||result.getterReadEvidence?.executionUnknown===true;
  const stale=result.success!==true&&/UNKNOWN|STALE|SCOPE|IDENTITY/.test(result.error?.code??'');
  const uncertain=result.clipSettingsWritesUncertain===true||result.writesUncertainUntilReload===true;
  if(nativeUnknown||stale||uncertain||write&&result.executed===true&&result.verified!==true)return {stop:true,unknown:true,reason:'UNKNOWN_OR_UNCONFIRMED_NATIVE_EFFECT'};
  if(result.success!==true){
    const e=result.nativeCallEvidence;
    const zeroEffect=write&&result.executed===false&&result.executionUnknown===false&&result.guardExecutionUnknown===false&&e?.entered===0&&e.untrackedMutationPossible===false;
    return {stop:true,unknown:false,zeroEffect,reason:result.error?.code??'NATIVE_FAILURE'};
  }
  if(dryRun)return result.executed===false&&result.verified===false&&['DRY_RUN','DRY_RUN_VALIDATED'].includes(result.state)?{stop:false,unknown:false}:{stop:true,unknown:true,reason:'DRY_RUN_CONTRADICTION'};
  if(result.verified!==true)return {stop:true,unknown:write,reason:'UNVERIFIED_READ'};
  if(write&&result.executed!==true)return {stop:true,unknown:false,zeroEffect:result.executed===false,reason:'NOOP_NOT_A_WRITE'};
  return {stop:false,unknown:false};
}

export function verifySingleImmediateRangedSetter(result){
  const e=result.nativeCallEvidence;
  return result.executed===true&&result.verified===true&&e?.entered===1&&e.returned===1&&e.untrackedMutationPossible===false&&e.effects?.length===1&&e.effects[0].apiCall==='SettableRangedValue.setImmediately(double)'&&e.effects[0].returned===true&&result.getterPasses>=2;
}
