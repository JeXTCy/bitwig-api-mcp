import {Bridge}from'../src/bridge.mjs';import{readFile,writeFile}from'node:fs/promises';
const build=JSON.parse(await readFile(new URL('../build-info.json',import.meta.url),'utf8')),bridge=new Bridge(),actions=[],checks={};bridge.expectedBuildId=build.buildId;
// Run only while this project's normal Node server is stopped: the native bridge has one client.
if(await fetch('http://127.0.0.1:8875/health').then(()=>true,()=>false))throw Error('Eigenen HTTP-Server zuerst kontrolliert stoppen; keine zweite Brückenverbindung.');
const ok=r=>{if(!r?.success)throw Error(r?.error?.code||r?.state);return r;},call=r=>bridge.call(r),read=async path=>ok(await call({op:'read',path})).value;
try{
 bridge.connect();const deadline=Date.now()+15000;while(!bridge.compatible&&Date.now()<deadline)await new Promise(r=>setTimeout(r,100));if(!bridge.compatible)throw Error('Identischer Host-Build nicht verbunden.');
 const identity=ok(await call({op:'projectIdentity'})).data;if(identity.project!=='New 1'||identity.projectRootId!=='198e92c4-0729-43aa-bdd3-e39418ab12df'||await read('transport.isPlaying')!==false)throw Error('Freigegebene Projektidentität fehlt.');
 const count=await read('scenes.itemCount'),scroll=await read('scenes.scrollPosition');if(count!==8||scroll!==0)throw Error('Acht Originalscenes und Scene-Fenster 0 erforderlich.');
 const inventory=()=>call({op:'launcherItems',kind:'scenes',offset:0,limit:8,expectedCount:8});const before=ok(await inventory()).data;
 const preconditions=[];for(const path of ['application.projectName','scenes.itemCount','transport.isPlaying',...['exists','sceneIndex','name','color','clipCount'].map(f=>'scenes.0.'+f)])preconditions.push({path,value:await read(path)});
 for(const action of ['create','rename','color','delete'])for(const mode of ['stale','missing']){
  const request={op:'sceneMutation',...identity,projectRootId:mode==='stale'?'stale-test-project-root':undefined,action,expectedCount:count,path:'scenes.0',sceneIndex:0,newName:'MCP forbidden identity probe',color:[1,0,0,1],confirm:true,preconditions};const result=await call(request);actions.push({action,mode,result});
  checks[action+'_'+mode]=result.success===false&&result.verified===false&&result.error?.code===(mode==='stale'?'STALE_TARGET':'INVALID_PRECONDITIONS');
 }
 // Separate scoped snapshots must carry the actual public project root identity.
 await call({op:'set',path:'sceneSource.bank.scrollPosition',value:0,confirm:true});await call({op:'set',path:'sceneTarget.bank.scrollPosition',value:1,confirm:true});
 let source,target;for(let i=0;i<30;i++){const a=await call({op:'sceneScopeState',scope:'sceneSource'}),b=await call({op:'sceneScopeState',scope:'sceneTarget'});if(a.success&&b.success&&a.data.sceneIndex===0&&b.data.sceneIndex===1){source=a.data;target=b.data;break;}await new Promise(r=>setTimeout(r,100));}
 if(!source||!target)throw Error('Separate Scene-Snapshots nicht rechtzeitig bestätigt.');checks.scopedIdentity=source.projectRootId===identity.projectRootId&&target.projectRootId===identity.projectRootId;
 for(const action of ['copy','move']){const result=await call({op:'mutateSceneStructure',action,confirm:true,beforeSource:{...source,projectRootId:'stale-test-project-root'},beforeTarget:target});actions.push({action,mode:'stale',result});checks[action+'_stale']=result.executed===false&&result.error?.code==='STALE_TARGET';}
 const dry=await call({op:'validateSceneAppend',confirm:true,beforeSource:{...source,projectRootId:'stale-test-project-root'}});actions.push({action:'validateSceneAppend',result:dry});checks.appendStale=dry.success===false&&dry.error?.code==='STALE_TARGET';
 const after=ok(await inventory()).data;checks.originalSceneInventoryUnchanged=JSON.stringify(before)===JSON.stringify(after);checks.stopped=await read('transport.isPlaying')===false;checks.identityUnchanged=JSON.stringify(identity)===JSON.stringify(ok(await call({op:'projectIdentity'})).data);
 const report={timestamp:new Date().toISOString(),testedBuildId:build.buildId,status:Object.values(checks).every(v=>v===true)?'LIVE_NATIVE_PROJECT_IDENTITY_GUARD_PASS':'INCOMPLETE',scope:'Deliberately stale or missing requested root UUID; actual project was not switched. Public native guards reject before scene mutation.',identity,checks,actions,before,after};await writeFile(new URL('../docs/RUNTIME_PROJECT_IDENTITY_NATIVE.json',import.meta.url),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,checks}));if(report.status.endsWith('INCOMPLETE'))process.exitCode=1;
}finally{bridge.close();}

