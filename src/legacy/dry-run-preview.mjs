import {requestedTarget} from './error-contract-errors.mjs';
// Only direct bound-handle operations in this allowlist avoid semantic cursor
// resolution. Other tools may page/select while preparing a target or plan.
const direct=new Set(['bitwig_scroll_track_bank_window','bitwig_api_read','bitwig_api_set_value','bitwig_api_invoke','bitwig_api_query','bitwig_midi','bitwig_transport_automation','bitwig_batch','bitwig_build_production','bitwig_group_tracks','bitwig_clip_play_range','bitwig_export_note_window']);
export function withDryRunPreview(definition,args,result){
 if(args?.dryRun!==true&&args?.request?.dryRun!==true)return result;
 const navigation=direct.has(definition.name)?'NOT_EXPECTED':'POSSIBLE';
 const risks=[];
 if(!definition.readOnly)risks.push({code:'TARGET_CHANGE_ON_EXECUTION',message:'Ein echter Lauf kann Zielwerte oder Inhalte ändern.'});
 if(definition.destructive)risks.push({code:'DESTRUCTIVE_ON_EXECUTION',message:'Ein echter Lauf kann vorhandene Inhalte entfernen oder ersetzen.'});
 if(navigation==='POSSIBLE')risks.push({code:'PREPARATION_NAVIGATION',message:'Zielauflösung kann bereits Cursor, Auswahl oder Bankfenster bewegen; DryRun ist keine Garantie für eine unveränderte Oberfläche.'});
 if(args.resolveNatural===true)risks.push({code:'NATURAL_VALUE_PROBES_ON_EXECUTION',message:'Eine echte Display-Suche kann mehrere begrenzte Parameterproben benötigen. Die Vorschau bestätigt keine physikalische Skala.'});
 if(definition.name.startsWith('bitwig_browser_'))risks.push({code:'AUDITION_ON_EXECUTION',message:'Browser-Vorhören kann bei echten Browseränderungen hörbar werden; Auditionzustand und Ziel vorher prüfen.'});
 if(definition.name==='bitwig_midi')risks.push({code:'MIDI_DESTINATION_UNVERIFIED',message:'Ein echter MIDI-API-Aufruf bestätigt keine Zustellung am Hardware- oder Instrumentenziel.'});
 return {...result,preview:{requested:true,target:requestedTarget(args),targetEvidence:'REQUEST_SELECTOR_ONLY',mainApiExecutionReported:[true,false,null].includes(result?.executed)?result.executed:null,targetMutationVerifiedByPreview:false,currentStateReadbackReported:result?.verified===true,preparationNavigation:navigation,ambiguity:typeof result?.error?.code==='string'&&result.error.code.startsWith('AMBIGUOUS_')?'REJECTED':'NO_AMBIGUITY_REPORTED',risks,riskCoverage:'TOOL_DECLARATION_AND_PREPARATION_ONLY',atomic:false,rollbackGuarantee:'NONE'}};
}
