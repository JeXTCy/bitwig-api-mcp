import assert from'node:assert/strict';import{readFile,writeFile}from'node:fs/promises';import{spawn}from'node:child_process';import{resolve}from'node:path';
const r=JSON.parse(await readFile('release-candidates/note-preflight-evidence-20261010/docs/device-bank-window-runtime.json','utf8'));
const cp=resolve('checks/opencode-observation-diagnostics-20261020')+';'+r.classpath,results=[];
for(const main of ['TrackBankWindowTest','NativeEventsTest']){
 const child=spawn(r.java,['-cp',cp,'de.jextcy.bitwigmcp.'+main],{windowsHide:true,stdio:['ignore','pipe','pipe']});let output='',errors='';child.stdout.on('data',x=>output+=x);child.stderr.on('data',x=>errors+=x);
 const exit=await new Promise((yes,no)=>{child.once('error',no);child.once('close',yes);});assert.equal(exit,0,errors);assert.ok(output.includes('PASS'));results.push({main,exit,output:output.trim()});
}
await writeFile('docs/OPENCODE_OBSERVATION_DIAGNOSTICS_REGRESSIONS_20261020.json',JSON.stringify({timestamp:new Date().toISOString(),nativeBitwigVerified:false,installed:false,results},null,2)+'\n',{flag:'wx'});console.log(JSON.stringify({status:'TWO_EXISTING_PRODUCTION_JAVA_REGRESSION_MAINS_PASSED_ON_DIAGNOSTIC_SHADOW',results}));
