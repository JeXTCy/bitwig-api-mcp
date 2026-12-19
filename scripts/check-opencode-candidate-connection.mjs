// Repeatable metadata-only probe for the separately reviewed current candidates.
// Does not start a host, clear a hold, or issue tools/call.
import{readFile}from'node:fs/promises';import{resolve}from'node:path';import{homedir}from'node:os';import{createHash}from'node:crypto';
import{inspectConfig,probeMetadata}from'./check-opencode-connection.mjs';
const root=resolve(import.meta.dirname,'..'),dirs={b7ff820b:'opencode-gap-dispatch-20261020','8fe31198':'bounded-observation-queue-review-20261020'},args=process.argv.slice(2),configOnly=args.includes('--config-only'),pos=args.filter(x=>x!=='--config-only');
let report={timestamp:new Date().toISOString(),status:'FAIL',nativeCalls:0,nativeControlVerified:false,writePermissionVerified:false,openCodeE2EVerified:false};
try{
 if(args.filter(x=>x==='--config-only').length>1||pos.length!==2||pos[0]!=='--candidate'||!dirs[pos[1]])throw Error('USAGE');
 const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,'')),dir=resolve(root,'drafts',dirs[pos[1]]),candidate=await json(resolve(dir,'REVIEW_CANDIDATE.json')),tested=await json(resolve(dir,'ARCHIVE_TESTED.json'));
 if(tested.buildId!==candidate.buildId||tested.archiveSha256!==candidate.archiveSha256)throw Error('CANDIDATE_PROOF_MISMATCH');
 if(createHash('sha256').update(await readFile(candidate.archive)).digest('hex')!==candidate.archiveSha256)throw Error('CANDIDATE_ARCHIVE_CHANGED');
 report.config=inspectConfig(await json(resolve(homedir(),'.config/opencode/opencode.json')));report.candidateBuildId=candidate.buildId;
 if(configOnly)report.status='PASS_CONFIG_AND_REVIEWED_REFERENCE_ONLY';
 else{
  const tools=await json(resolve(root,'drafts/opencode-gap-dispatch-20261020/native-harness/contracts.json'));
  const result=await probeMetadata({expected:{candidateBuildId:candidate.buildId,tools},checkpoint:{currentScopeHeld:true}});
  report={...report,status:result.status,stage:result.stage,...(result.reason?{reason:result.reason.replaceAll('CC53B7','EXPECTED_CANDIDATE')}:{})};
  report.rpcMethods=result.rpcMethods;report.mcpHandshakeVerified=result.mcpHandshakeVerified===true;
  if(result.catalog)report.catalog={toolCount:result.catalog.toolCount,schemasCompiled:result.catalog.schemasCompiled,matchesExpectedCandidate:true,catalogSha256:result.catalog.catalogSha256};
  if(result.cachedHealth)report.cachedHealth=result.cachedHealth;
 }
}catch(e){report.reason=['USAGE','CANDIDATE_PROOF_MISMATCH','CANDIDATE_ARCHIVE_CHANGED'].includes(e.message)?e.message:'LOCAL_CONFIGURATION_OR_REFERENCE_CHECK_FAILED';}
console.log(JSON.stringify(report,null,2));process.exitCode=report.status.startsWith('PASS_')?0:1;
