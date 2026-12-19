import {isDeepStrictEqual} from 'node:util';
export function createExactToolAdmission(tool,expected){
 let consumed=false;const admitted=[],rejected=[];
 return{admit(rpc){
  if(rpc?.method!=='tools/call')return ['initialize','notifications/initialized','tools/list','ping'].includes(rpc?.method);
  if(consumed||rpc.params?.name!==tool||!isDeepStrictEqual(rpc.params.arguments,expected)){
   rejected.push({tool:rpc.params?.name??null,reason:consumed?'ONE_SHOT_ALREADY_CONSUMED':'EXACT_ARGUMENTS_REQUIRED'});return false;
  }
  consumed=true;admitted.push({tool,executionId:expected.executionId});return true;
 },status(){return{consumed,admitted:[...admitted],rejected:[...rejected]};}};
}
export const createExactBatchAdmission=expected=>createExactToolAdmission('bitwig_batch',expected);
