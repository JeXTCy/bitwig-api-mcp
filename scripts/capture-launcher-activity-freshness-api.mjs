import {readFile,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..'),dev=join(root,'release-candidates/note-preflight-evidence-20261010'),sha=b=>createHash('sha256').update(b).digest('hex'),inventory=JSON.parse(await readFile(join(dev,'docs/api-inventory.json'),'utf8')),files=[];
for(const [type,names]of Object.entries({Value:['addValueObserver'],BooleanValue:['get'],IntegerValue:['get'],StringValue:['get'],Bank:['getSizeOfBank','getCapacityOfBank','getItemAt'],Project:['getRootTrackGroup','createSceneFromPlayingLauncherClips']})){
 const path='C:/Program Files/Bitwig Studio/resources/doc/control-surface/api/com/bitwig/extension/controller/api/'+type+'.html',b=await readFile(path),members=[];
 for(const method of names){assert.ok(b.toString().includes('id="'+method+'('),type+'.'+method);const rows=inventory.methods.filter(x=>x.type==='com.bitwig.extension.controller.api.'+type&&x.method===method);assert.ok(rows.length,type+'.'+method);assert.ok(rows.every(x=>x.deprecated===false&&!/Beta API/.test(x.description??'')));members.push(...rows);}
 files.push({path,sha256:sha(b),bytes:b.length,members});
}
const callbacks=[];for(const name of ['BooleanValueChangedCallback','IntegerValueChangedCallback','StringValueChangedCallback']){const path='C:/Program Files/Bitwig Studio/resources/doc/control-surface/api/com/bitwig/extension/callback/'+name+'.html',b=await readFile(path);callbacks.push({path,sha256:sha(b),bytes:b.length});}
const path='C:/Program Files/Bitwig Studio/bin/bitwig.jar',b=await readFile(path),report={status:'LAUNCHER_ACTIVITY_OWN_CALLBACK_INSTALLED_API_CAPTURED',timestamp:new Date().toISOString(),buildId:JSON.parse(await readFile(join(dev,'build-info.json'),'utf8')).buildId,requiredApiVersion:25,installedApiFiles:files,callbackApiFiles:callbacks,installedJar:{path,sha256:sha(b),bytes:b.length},newFactories:0,newMcpTools:0,nativeVerified:false};await writeFile(join(root,'docs/LAUNCHER_ACTIVITY_FRESHNESS_API_20261012.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,files:files.length,members:files.reduce((n,x)=>n+x.members.length,0),callbackFiles:callbacks.length}));
