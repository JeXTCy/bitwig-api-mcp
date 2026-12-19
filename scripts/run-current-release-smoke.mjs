import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {createSmokeClient} from './smoke-client-adapter.mjs';
const root=resolve(import.meta.dirname,'..');
// The standalone checker treats argv[2] as a manifest path. Run it with explicit
// arguments so --write cannot become a filesystem path through an import.
const sourceCheck=JSON.parse(execFileSync(process.execPath,[join(root,'scripts/check-current-release.mjs'),join(root,'docs/CURRENT_RELEASE.json')],{encoding:'utf8',windowsHide:true}));
const release=JSON.parse(await readFile(join(root,'docs/CURRENT_RELEASE.json'),'utf8'));
const {runSmoke}=await import(pathToFileURL(join(release.releaseDirectory,'src/smoke.mjs')));
const {ownedSession}=await import(pathToFileURL(join(release.releaseDirectory,'scripts/owned-session.mjs')));
const {createQuietHealthReader}=await import(pathToFileURL(join(release.releaseDirectory,'scripts/quiet-health.mjs')));
const headers=process.env.BITWIG_MCP_TOKEN?{Authorization:'Bearer '+process.env.BITWIG_MCP_TOKEN}:{};
const endpoint=process.env.BITWIG_MCP_URL||release.endpoint;
if(endpoint!==release.endpoint)throw Error('CURRENT_RELEASE_ENDPOINT_MISMATCH');
const client=new Client({name:'current-release-root-smoke',version:'1'}),transport=new StreamableHTTPClientTransport(new URL(endpoint),{requestInit:{headers}}),owned=ownedSession(client,transport);
const quiet=createQuietHealthReader({read:async()=>{const r=await fetch(new URL('/health',endpoint),{headers,signal:AbortSignal.timeout(5000)});if(!r.ok)throw Error('HEALTH_FAILED');return r.json();}});
let report={status:'INCOMPLETE',fullSmokeVerified:false,errors:[{code:'SMOKE_CONNECTION_OR_CONFIGURATION_FAILED'}]};
try{
 await client.connect(transport);
 report=await runSmoke({client:createSmokeClient(client,owned),health:quiet.health,expectedBuildId:release.buildId,write:process.argv.includes('--write'),expectedProject:process.env.BITWIG_SMOKE_PROJECT||undefined,trackId:process.env.BITWIG_SMOKE_TRACK_ID||undefined});
}catch{/* Never print transport errors that could contain credentials. */}
finally{
 report.quietHealthReadback={...quiet.evidence};
 try{report.sessionLifecycle=await owned.close();}catch{report.status='INCOMPLETE';report.fullSmokeVerified=false;report.errors.push({code:'SMOKE_CLOSE_FAILED'});}
 report.timestamp=new Date().toISOString();report.buildId=release.buildId;report.endpoint=endpoint;report.entrypoint='scripts/run-current-release-smoke.mjs';report.pinnedSourceCheck=sourceCheck;
 await mkdir(join(root,'docs'),{recursive:true});report.reportPath=join(root,'docs','CURRENT_RELEASE_SMOKE_'+report.timestamp.replace(/[:.]/g,'-')+'.json');
 await writeFile(report.reportPath,JSON.stringify(report,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify(report,null,2));
 if(!['WRITE_READBACK_RESTORE_PASS','READ_ONLY_PASS_FULL_SMOKE_INCOMPLETE'].includes(report.status))process.exitCode=1;
}
