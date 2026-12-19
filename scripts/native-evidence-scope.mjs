export function nativeEvidenceScope(proof,release,health){
 const buildMatches=typeof proof?.buildId==='string'&&proof.buildId===release?.buildId;
 const instanceMatches=typeof proof?.extensionInstanceId==='string'&&proof.extensionInstanceId===health?.state?.extensionInstanceId;
 const current=buildMatches&&instanceMatches&&health?.bitwigConnected===true&&health?.buildMatches===true&&health?.state?.buildId===release?.buildId;
 return {buildMatches,instanceMatches,currentNativeInstance:current,proofIsHistorical:!current,verificationDoesNotPersistAcrossInstances:true};
}
