import {readFile,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {verifyProtocolAudit} from './browser-budget-verification-core.mjs';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex'),json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const reportPath=join(root,'docs/BROWSER_BUDGET_NATIVE_PROTOCOL_READBACK.json');assert.equal(await readFile(reportPath).then(()=>true,e=>{if(e.code==='ENOENT')return false;throw e;}),false,'Vorhandenen nativen Beleg nicht überschreiben');
execFileSync(process.execPath,[join(root,'scripts/check-current-release.mjs')],{stdio:'pipe'});
const release=await json(join(root,'docs/CURRENT_RELEASE.json')),candidate=await json(join(root,'docs/BROWSER_BUDGET_FINAL_CANDIDATE_VERIFICATION.json'));
assert.equal(sha(await readFile(release.extensionDestination)),release.archiveSha256);
const headers=process.env.BITWIG_MCP_TOKEN?{Authorization:'Bearer '+process.env.BITWIG_MCP_TOKEN}:{},endpoint=new URL(release.endpoint);
assert.equal(endpoint.protocol,'http:');assert.equal(endpoint.hostname,'127.0.0.1');assert.equal(endpoint.pathname,'/mcp');
const auditPath=join(release.releaseDirectory,'logs/audit.jsonl');
const report=await verifyProtocolAudit({release,candidate,
 health:async()=>{const r=await fetch(new URL('/health',endpoint),{headers,signal:AbortSignal.timeout(5000)});assert.equal(r.status,200);return r.json();},
 post:async body=>{const r=await fetch(endpoint,{method:'POST',headers:{...headers,'Content-Type':'application/json',Accept:'application/json, text/event-stream'},body,signal:AbortSignal.timeout(10000)});return{status:r.status,body:await r.json()};},
 readAuditRows:async requestId=>{
  const rows=[];for(const suffix of ['', '.1','.2','.3','.4']){const bytes=await readFile(auditPath+suffix,'utf8').catch(e=>{if(e.code==='ENOENT')return '';throw e;});for(const line of bytes.split('\n').filter(Boolean)){const row=JSON.parse(line);if(row.requestId===requestId)rows.push(row);}}return rows;
 }
});
report.timestamp=new Date().toISOString();report.auditFile=auditPath;report.auditWriterSourceSha256=sha(await readFile(join(release.releaseDirectory,'src/error-contract-logger.mjs')));report.matchedAuditRowsSha256=sha(JSON.stringify(report.checks.map(c=>c.audit)));report.driverSha256=sha(await readFile(new URL(import.meta.url)));report.coreSha256=sha(await readFile(join(root,'scripts/browser-budget-verification-core.mjs')));
await writeFile(reportPath,JSON.stringify(report,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify({status:report.status,buildId:report.buildId,actualProtocolHttpChecks:report.actualProtocolHttpChecks,dawCommands:0,fullGoalComplete:false}));
