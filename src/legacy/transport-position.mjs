import {DomainError} from './core.mjs';

/** Preserve the normal setter; prime only a stopped play-start/current-position divergence. */
export async function setTransportPosition(s, requested, options={}, {signal}={}) {
 const checkCancellation=()=>{if(signal?.aborted)throw new DomainError('REQUEST_CANCELLED','Positionsänderung abgebrochen; keine weiteren Schritte.');};
 const read=async path=>{checkCancellation();const result=await s.read(path);checkCancellation();return result;};
 const unknown=r=>r?.executionUnknown===true||r?.executionUncertain===true||!r||![true,false].includes(r.executed)||(r.success===true&&r.verified===true&&r.executed!==true);
 const uncertain=(r,proof)=>({...r,success:false,verified:false,executed:null,executionUnknown:true,state:'EXECUTION_UNKNOWN',transportPositionPriming:proof,noAutomaticRetry:true,error:{code:'EXECUTION_UNKNOWN',message:'Positionsschritt ohne eindeutigen Ausführungsnachweis; keine weitere Abfrage oder Wiederholung.'}});
 checkCancellation();
 if(typeof requested!=='number'||!Number.isFinite(requested))throw new DomainError('INVALID_VALUE','Position muss eine endliche Beat-Zahl sein.');
 const direct=()=>{checkCancellation();return s.invoke('transport','setPosition',[requested],'transport.playPosition',requested,options);};
 if(options.dryRun)return direct();
 const playing=await read('transport.isPlaying');
 if(playing.value===true)return direct();
 if(playing.verified!==true||playing.value!==false)throw new DomainError('READBACK_FAILED','Transportzustand nicht bestätigt.');
 const current=await read('transport.playPosition'),start=await read('transport.playStartPosition');
 if(current.verified!==true||start.verified!==true||typeof current.value!=='number'||!Number.isFinite(current.value)||typeof start.value!=='number'||!Number.isFinite(start.value))throw new DomainError('READBACK_FAILED','Numerische Positionsgetter nicht bestätigt.');
 if(start.value!==requested||current.value===requested)return direct();
 if(options.transactionId)throw new DomainError('TRANSACTION_POSITION_PRIMING_UNSUPPORTED','Die nötige zweistufige Positionsänderung ist noch nicht im Transaktionsjournal abgebildet; keine Änderung ausgeführt.');
 const instance=s.bridge.state?.extensionInstanceId,buildId=s.bridge.state?.buildId;
 const guarded=()=>{
  if(!s.bridge.connected||s.bridge.compatible!==true||!instance||!buildId||s.bridge.state?.extensionInstanceId!==instance||s.bridge.state?.buildId!==buildId)throw new DomainError('STALE_TARGET','Extension-Instanz während Positionsänderung gewechselt.');
 };
 guarded();
 const paths=['project.getRootTrackGroup.channelId','transport.isPlaying','transport.isArrangerRecordEnabled','transport.isArrangerAutomationWriteEnabled','transport.isClipLauncherAutomationWriteEnabled','transport.playPosition','transport.playStartPosition'];
 const conditions=[];
 for(const path of paths){const r=await read(path);if(r.verified!==true)throw new DomainError('READBACK_FAILED','Positionsvorbedingung nicht bestätigt.');if(path.includes('Enabled')||path==='transport.isPlaying'){if(r.value!==false)throw new DomainError('TRANSPORT_WRITE_ACTIVE','Positions-Priming bei Wiedergabe oder Record-/Automation-Freigabe gesperrt.');}conditions.push({path,value:r.value,context:r.context});}
 const position=conditions.find(c=>c.path==='transport.playPosition'),playStart=conditions.find(c=>c.path==='transport.playStartPosition');
 if(position.value!==current.value||playStart.value!==start.value)throw new DomainError('CONCURRENT_CHANGE','Position während Vorprüfung verändert.');
 guarded();checkCancellation();
 const preparation={requested,current:current.value,previousStart:start.value,completed:false};
 let primed;
 try{primed=await s.set('transport.playStartPosition',current.value,{...options,expectedCurrent:start.value,expectedExtensionInstanceId:instance,preconditions:conditions});}
 catch{return uncertain(undefined,preparation);}
 if(unknown(primed))return uncertain(primed,{...preparation,priming:primed});
 if(primed.success!==true||primed.verified!==true)return {...primed,transportPositionPriming:{requested,current:current.value,previousStart:start.value,completed:false},noAutomaticRetry:true};
 const proof={previousStart:start.value,temporaryStart:current.value,priming:primed};
 let invocationPending=false,command;
 try {
 guarded();checkCancellation();
 const next=conditions.map(c=>c.path==='transport.playStartPosition'?{...c,value:current.value}:c);
 invocationPending=true;
 const result=await s.invoke('transport','setPosition',[requested],'transport.playPosition',requested,{...options,preconditions:next});
 invocationPending=false;command=result;
 if(unknown(result))return uncertain(result,proof);
 if(result.success!==true||result.verified!==true)return {...result,executed:result.executed===null||result.executionUnknown===true?null:true,finalStepExecuted:result.executed,transportPositionPriming:proof,noAutomaticRetry:true};
 checkCancellation();
 const passes=[];
 for(let pass=0;pass<2;pass++){
  guarded();const values={};for(const path of ['project.getRootTrackGroup.channelId','transport.getPosition','transport.playPosition','transport.playStartPosition','transport.isPlaying']){const r=await read(path);if(r.verified!==true)throw new DomainError('READBACK_FAILED','Getrennte Positionsgetter nicht bestätigt.');values[path]=r.value;}
  passes.push(values);
  if(values['project.getRootTrackGroup.channelId']!==conditions[0].value||values['transport.isPlaying']!==false||['transport.getPosition','transport.playPosition','transport.playStartPosition'].some(p=>typeof values[p]!=='number'||!Number.isFinite(values[p])||Math.abs(values[p]-requested)>(options.tolerance??1e-6)))return {...result,success:false,verified:false,state:'READBACK_MISMATCH',actual:values,transportPositionPriming:proof,positionGetterPasses:passes,noAutomaticRetry:true,error:{code:'READBACK_MISMATCH',message:'Unabhängige Positionsgetter bestätigen den zweistufigen Ablauf nicht.'}};
 }
 guarded();return {...result,transportPositionPriming:proof,positionGetterPasses:passes};
 } catch(error) {
  return {success:false,verified:false,executed:invocationPending?null:true,executionUnknown:invocationPending,state:invocationPending?'EXECUTION_UNKNOWN':'PARTIAL_EXECUTION',transportPositionPriming:proof,...(command?{transportPositionCommand:command}:{}),noAutomaticRetry:true,error:{code:invocationPending?'EXECUTION_UNKNOWN':error.code??'READBACK_FAILED',message:'Priming ausgeführt; nachfolgender Positionsablauf nicht bestätigt. Aktuelle Werte separat lesen; nicht wiederholen.'}};
 }
}
