import { DomainError, failure, matches, parseNatural, parseDisplayNatural, validateDisplay } from './core.mjs';

const numeric=r=>r.value??r.normalized??r.actual;
const unknownExecution=r=>!r||r.executed!==true&&r.executed!==false||r.executionUnknown===true||r.executionUncertain===true||r.state==='EXECUTION_UNKNOWN';
function observed(display,unit,displayConvention){
  const infinity=String(display).trim().match(/^([+-]?)(?:∞|inf(?:inity)?)\s*(dB|Hz|ms|:1)$/i);
  if(infinity){if(infinity[2].toLowerCase()!==unit)throw new DomainError('UNIT_CONVERSION_UNAVAILABLE','Display-Einheit stimmt nicht.');return infinity[1]==='-'?-Infinity:Infinity;}
  const parsed=parseDisplayNatural(display,displayConvention);if(parsed.unit!==unit)throw new DomainError('UNIT_CONVERSION_UNAVAILABLE','Parameter-Display hat eine andere Einheit.');return parsed.amount;
}

/** Inverts observed displays, never a guessed device curve. Caller owns serialization and target guards. */
export async function resolveNaturalValue({read,write,guard,requested,displayConvention='input:output',dryRun=false,maxProbes=24,timeoutMs=20000}){
  const wanted={...parseNatural(requested),displayConvention};if(!Number.isFinite(wanted.amount)||wanted.unit==='%')throw new DomainError('INVALID_VALUE','Endlicher physikalischer Zielwert erforderlich. Prozentwerte direkt normalisieren.');
  const original=await read();if(!original.success||original.verified!==true)throw new DomainError('READBACK_FAILED','Parameter-Vorwert fehlt.');
  const previous=numeric(original);if(!Number.isFinite(previous)||previous<0||previous>1)throw new DomainError('READBACK_FAILED','Normalisierter Vorwert fehlt.');
  if(dryRun)return{success:true,verified:false,executed:false,state:'DRY_RUN',previous,previousDisplay:original.display,requested,plan:{operation:'observed_display_search',maxProbes,timeoutMs,restoreOnFailure:true,requirements:['confirm=true','Zieltrack bereits stumm','Arranger-/Launcher-Automationsaufnahme aus','frischer Zielkontext']}};
  await guard('inspect');
  if(validateDisplay(original.display,wanted))return{...original,success:true,verified:true,executed:false,state:'TARGET_STATE_VERIFIED',previous,requestedNatural:requested,actual:previous,verification:'numeric_display',physicalAccuracy:'display_precision_only',probes:[]};
  await guard('probe');
  const deadline=Date.now()+timeoutMs;const probes=[];let last=previous,lastDisplay=original.display;let changed=false,executionUncertain=false,attempts=0;
  const sample=async normalized=>{
    if(probes.length>=maxProbes||Date.now()>deadline)throw new DomainError('UNIT_RESOLUTION_TIMEOUT','Begrenzte Display-Suche hat den Zielwert nicht bestätigt.');
    await guard('probe');let result;attempts++;try{result=await write(normalized,last);}catch(e){executionUncertain=true;throw e;}
    if(unknownExecution(result)){executionUncertain=true;throw new DomainError('EXECUTION_UNKNOWN','Ausgang der Parameterprobe ist unbekannt. Keine weiteren Proben oder automatische Wiederherstellung.',{result});}
    changed ||= result.executed===true;
    if(result.context&&original.context&&result.context!==original.context)throw new DomainError('STALE_TARGET','Parameter-Kontext geändert.');
    if(Number.isFinite(numeric(result)))last=numeric(result);
    if(result.display!==undefined)lastDisplay=result.display;
    if(!result.success||result.verified!==true)throw new DomainError('READBACK_MISMATCH','Probe nicht durch Bitwig bestätigt.',{result});
    const actual=await read();if(!actual.success||actual.verified!==true||original.context&&actual.context!==original.context||!matches(numeric(actual),last))throw new DomainError('CONCURRENT_CHANGE','Unabhängiger Proben-Readback stimmt nicht.');
    last=numeric(actual);lastDisplay=actual.display;const amount=observed(actual.display,wanted.unit,displayConvention);const entry={normalized:last,display:actual.display,amount};probes.push(entry);
    return{actual,entry,found:validateDisplay(actual.display,wanted)};
  };
  const finish=actual=>({...actual,success:true,verified:true,executed:changed,state:'TARGET_STATE_VERIFIED',previous,previousDisplay:original.display,requestedNatural:requested,actual:numeric(actual),verification:'numeric_display',physicalAccuracy:'display_precision_only',probes});
  try{
    const low=await sample(0);if(low.found)return finish(low.actual);const high=await sample(1);if(high.found)return finish(high.actual);
    const direction=Math.sign(high.entry.amount-low.entry.amount);if(!direction||Number.isNaN(direction))throw new DomainError('UNIT_CONVERSION_UNAVAILABLE','Display liefert keine numerisch unterscheidbare Skala.');
    if(wanted.amount<Math.min(low.entry.amount,high.entry.amount)||wanted.amount>Math.max(low.entry.amount,high.entry.amount))throw new DomainError('VALUE_OUT_OF_RANGE','Ziel außerhalb der beobachteten Endpunkte.');
    for(const point of [0.25,0.5,0.75]){const current=await sample(point);if(current.found)return finish(current.actual);}
    while(probes.length<maxProbes){
      const ordered=[...probes].sort((a,b)=>a.normalized-b.normalized);
      for(let i=1;i<ordered.length;i++)if(direction*(ordered[i].amount-ordered[i-1].amount)<0)throw new DomainError('NON_MONOTONIC_PARAMETER','Beobachtete Parameter-Skala ist nicht monoton.');
      let lower=ordered[0],upper=ordered.at(-1);for(const p of ordered){if(direction*(p.amount-wanted.amount)<0&&p.normalized>=lower.normalized)lower=p;if(direction*(p.amount-wanted.amount)>0&&p.normalized<=upper.normalized)upper=p;}
      const mid=(lower.normalized+upper.normalized)/2;if(upper.normalized-lower.normalized<1e-7)break;
      const current=await sample(mid);if(current.found)return finish(current.actual);
    }
    throw new DomainError('UNIT_RESOLUTION_FAILED','Bitwigs Display bestätigt den angeforderten Wert nicht.');
  }catch(error){
    let restore={success:false,verified:false,state:'RESTORE_NOT_CONFIRMED'};
    if(executionUncertain)restore={success:false,verified:false,executed:false,state:'RESTORE_SKIPPED_UNKNOWN_EXECUTION',noAutomaticRetry:true};
    else if(changed){try{
      await guard('restore');const current=await read();if(original.context&&current.context!==original.context||!matches(numeric(current),last))throw new DomainError('CONCURRENT_CHANGE','Manuelle Änderung oder anderes Ziel; nicht überschreiben.');
      let result;try{result=await write(previous,last);}catch(e){executionUncertain=true;throw e;}
      if(unknownExecution(result)){executionUncertain=true;throw new DomainError('EXECUTION_UNKNOWN','Ausgang der Wiederherstellung ist unbekannt. Nicht erneut schreiben.',{result});}
      const actual=await read();const verified=result.success&&result.verified&&actual.success&&actual.verified&&matches(numeric(actual),previous)&&(!original.context||actual.context===original.context);
      restore={success:!!verified,verified:!!verified,state:verified?'RESTORED':'RESTORE_NOT_CONFIRMED',actual:numeric(actual),display:actual.display};
    }catch(e){restore={...failure(e),...(executionUncertain?{executed:null,executionUnknown:true,noAutomaticRetry:true}:{} )};}}
    else restore={success:true,verified:true,state:'NO_CONFIRMED_CHANGE'};
    return{...failure(error),executed:executionUncertain?null:changed,executionUncertain,executionUnknown:executionUncertain,noAutomaticRetry:executionUncertain,attempts,previous,previousDisplay:original.display,requestedNatural:requested,currentStateKnown:restore.verified,actual:restore.verified?(restore.actual??previous):null,display:restore.verified?(restore.display??original.display):null,lastObserved:{normalized:last,display:lastDisplay},probes,restore};
  }
}
