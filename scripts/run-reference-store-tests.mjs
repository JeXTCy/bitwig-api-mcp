import {spawn} from 'node:child_process';
import {readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
const root=resolve(import.meta.dirname,'..'),deps=join(root,'checks/reference-browser-runtime-dependencies'),docs=join(root,'docs');
const suffix=process.argv[2]??'';if(!/^(?:-[a-z0-9-]+)?$/.test(suffix))throw Error('INVALID_REFERENCE_RUN_SUFFIX');
const base=join(docs,'BEAT_TWIN_STORE_REFERENCE_TESTS_20261012'+suffix),log=base+'.log',result=base+'-vitest.json',imports=base+'-source-imports.jsonl';
await writeFile(log,'',{flag:'wx'});await writeFile(result,'',{flag:'wx'});await writeFile(imports,'',{flag:'wx'});
const env=Object.fromEntries(['Path','PATH','SystemRoot','WINDIR','TEMP','TMP'].filter(k=>process.env[k]).map(k=>[k,process.env[k]]));env.BT_REFERENCE_STORE_TESTS='1';env.BT_REFERENCE_SOURCE_EVIDENCE=imports;env.BT_REFERENCE_VITEST_RESULT=result;
let output='';const child=spawn(process.execPath,[join(deps,'node_modules/vitest/vitest.mjs'),'run','--config',join(deps,'vitest.config.mjs')],{cwd:deps,env,stdio:['ignore','pipe','pipe'],windowsHide:true});for(const s of [child.stdout,child.stderr])s.on('data',chunk=>{output+=chunk;});
const code=await new Promise((ok,no)=>{child.once('error',no);child.once('close',ok);});output=output.replace(/\b(?:btp_|btc_)[a-zA-Z0-9_-]+/g,'[synthetic-token-redacted]');await writeFile(log,output);
let report={};try{report=JSON.parse(await readFile(result,'utf8'));}catch{}
const tests=(report.testResults??[]).flatMap(f=>(f.assertionResults??[]).filter(t=>t.status==='passed').map(t=>t.fullName));
const dependencies={};for(const name of ['vitest','vite','jsdom','midi-file','zustand'])dependencies[name]=JSON.parse(await readFile(join(deps,'node_modules',name,'package.json'),'utf8')).version;
const summary={status:code===0&&report.success?'REFERENCE_BROWSER_VITEST_SOURCE_TEST_PASS':'REFERENCE_BROWSER_VITEST_SOURCE_TEST_FAILED',exitCode:code,passed:report.numPassedTests??0,failed:report.numFailedTests??0,pending:report.numPendingTests??0,uniqueTopLevelPassedNames:new Set(tests).size,topLevelPassedNames:tests,sourceTests:(report.testResults??[]).map(f=>f.name.replaceAll('\\','/').split('/research/beat-twin/')[1]),log,vitestResult:result,sourceImportsEvidence:imports,sourceLoader:'vite_original_source_aliases',dependencies,standardPackageBuildPerformed:false,referenceCheckoutModified:false,nativeBitwigContactAllowed:false,paidProviderContactAllowed:false,environmentSecretsInherited:false,networkScope:'test_worker_network_forbidden',browserEnvironment:'jsdom',actualBrowserOrAudioDeviceContact:false};await writeFile(base+'.json',JSON.stringify(summary,null,2)+'\n');console.log(JSON.stringify({...summary,topLevelPassedNames:undefined}));if(code!==0||!report.success)process.exitCode=1;
