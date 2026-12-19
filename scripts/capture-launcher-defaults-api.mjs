import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const base='C:/Program Files/Bitwig Studio/resources/doc/control-surface/api/com/bitwig/extension/controller/api/';
const sha=b=>createHash('sha256').update(b).digest('hex');
const plain=s=>s.replace(/<[^>]+>/g,' ').replace(/&nbsp;/g,' ').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&').replace(/\s+/g,' ').trim();
const selections={ControllerHost:['createTransport()'],Transport:['defaultLaunchQuantization()','clipLauncherPostRecordingAction()','getClipLauncherPostRecordingTimeOffset()'],EnumValue:['get()'],SettableEnumValue:['set(java.lang.String)'],DoubleValue:['get()'],SettableDoubleValue:['set(double)'],CueMarker:['launch(boolean)','getColor()'],ColorValue:['red()','green()','blue()','alpha()']};
const files=[];
for(const [type,ids] of Object.entries(selections)){
 const path=base+type+'.html',bytes=await readFile(path),html=bytes.toString('utf8'),members=[];
 const detailIds=[...html.matchAll(/<section class="detail" id="([^"]+)"/g)].map(m=>m[1]);
 for(const id of ids){const start=html.indexOf('<section class="detail" id="'+id+'">');assert.ok(start>=0,type+'.'+id);const end=html.indexOf('</section>',start),section=html.slice(start,end+10);const signature=section.match(/<div class="member-signature">([\s\S]*?)<\/div>/)?.[1];assert.ok(signature);
  members.push({id,signature:plain(signature),since:plain(section.match(/<dt>Since:<\/dt>\s*<dd>([\s\S]*?)<\/dd>/)?.[1]??'not stated'),deprecated:/deprecation-block/.test(section),betaAnnotated:/@Beta|class="annotations"[^]*?>[^]*?\bBeta\b/.test(section.split('<div class="block">')[0]),sectionSha256:sha(section),documentation:plain(section)});
 }
 files.push({path,sha256:sha(bytes),bytes:bytes.length,type,allDeclaredMemberIds:detailIds,members});
}
const report={status:'LAUNCHER_DEFAULTS_INSTALLED_API_EXACT_MEMBER_CAPTURE_PASS',date:new Date().toISOString(),requiredApiVersionUnchanged:25,route:'Existing init-bound Transport -> default launch quantization, post-recording enum and beat offset values; no runtime factories, playback or recording dispatch. CueMarker launch/color signatures additionally captured to reject unsupported silent-navigation/color-setter assumptions.',files,cueMarkerDocumentedColorSetterSupported:false,cueLaunchIsPlayback:true,verificationLimit:'Exact installed Javadoc signatures and existing source route only. Not native playback, grid-origin, full API reachability, or live execution proof.'};
await writeFile('docs/LAUNCHER_DEFAULTS_INSTALLED_API_20261012.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,types:files.length,members:files.reduce((n,f)=>n+f.members.length,0)}));
