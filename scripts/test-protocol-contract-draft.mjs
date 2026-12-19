import {readFile,writeFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
const sha=b=>createHash('sha256').update(b).digest('hex');
const files=(await readdir('drafts/error-contract')).filter(f=>f.endsWith('.test.mjs')).map(f=>'drafts/error-contract/'+f);
let output='';const child=spawn(process.execPath,['--test',...files],{cwd:process.cwd(),stdio:['ignore','pipe','pipe'],windowsHide:true});
for(const stream of [child.stdout,child.stderr])stream.on('data',chunk=>output+=chunk.toString());
const exitCode=await new Promise((resolve,reject)=>{child.once('error',reject);child.once('exit',resolve);});
const passed=exitCode===0&&/tests 46\b/.test(output)&&/pass 46\b/.test(output)&&/fail 0\b/.test(output);
await writeFile('logs/protocol-contract-draft-tests.log',output);
const hashes={};for(const f of await readdir('drafts/error-contract'))if(f.endsWith('.mjs'))hashes['drafts/error-contract/'+f]=sha(await readFile('drafts/error-contract/'+f));
const report={timestamp:new Date().toISOString(),status:passed?'HTTP_PROTOCOL_CONTRACT_DRAFT_PASS':'INCOMPLETE',exitCode,allDraftTests:46,newProtocolTests:12,testLog:'logs/protocol-contract-draft-tests.log',testLogSha256:sha(output),draftHashes:hashes,sdkVersion:JSON.parse(await readFile('node_modules/@modelcontextprotocol/sdk/package.json')).version,nodeAdapterVersion:JSON.parse(await readFile('node_modules/@hono/node-server/package.json')).version,sourceBuildId:JSON.parse(await readFile('build-info.json')).buildId,publishedSourceIntegrated:false,liveBitwigVerified:false,scope:'Real ephemeral loopback HTTP and public SDK against fake/offline handlers. Host/origin/auth before single 1MiB parser; protocol/task/session and per-request/batch output/cancellation errors; known receipt preserved, unknown retained, audit IDs generated and credentials excluded. No real native bridge or DAW mutation.'};
await writeFile('docs/HTTP_PROTOCOL_CONTRACT_DRAFT_VERIFICATION.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));if(!passed){console.error(output.slice(-4000));process.exitCode=1;}
