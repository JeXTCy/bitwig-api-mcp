import {readFile,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..'),api='C:/Program Files/Bitwig Studio/resources/doc/control-surface/api/com/bitwig/extension/controller/api',sha=b=>createHash('sha256').update(b).digest('hex');
const lookup={
 Bank:['getSizeOfBank()','getCapacityOfBank()','getItemAt(int)','itemCount()','cursorIndex()','setSizeOfBank(int)','setSkipDisabledItems(boolean)'],
 Scrollable:['scrollPosition()','scrollIntoView(int)','scrollBy(int)','scrollByPages(int)','scrollForwards()','scrollBackwards()','scrollForwardsAction()','scrollBackwardsAction()','scrollPageForwards()','scrollPageBackwards()','scrollPageForwardsAction()','scrollPageBackwardsAction()','canScrollBackwards()','canScrollForwards()'],
 TrackBank:['sceneBank()','followCursorTrack(com.bitwig.extension.controller.api.CursorTrack)','setShouldShowClipLauncherFeedback(boolean)','setContentFilter(com.bitwig.extension.controller.api.TrackBankContentFilter)','setSupportsDeviceChainChannels(boolean)'],
 SettableIntegerValue:['set(int)','inc(int)'],
 RelativeHardwarControlBindable:['addBinding(com.bitwig.extension.controller.api.RelativeHardwareControl)','addBindingWithSensitivity(com.bitwig.extension.controller.api.RelativeHardwareControl,double)'],
 RelativeHardwareControl:['addBindingWithSensitivity(com.bitwig.extension.controller.api.RelativeHardwarControlBindable,double)','setBindingWithSensitivity(com.bitwig.extension.controller.api.RelativeHardwarControlBindable,double)']
};
const files=[],methods=[];
for(const [owner,ids]of Object.entries(lookup)){
 const path=join(api,owner+'.html'),bytes=await readFile(path),html=bytes.toString(),classSince=html.slice(0,html.indexOf('id="method-detail"')).match(/<dt>Since:<\/dt>\s*<dd>([^<]+)<\/dd>/)?.[1]??null;
 files.push({path,sha256:sha(bytes),bytes:bytes.length});
 for(const id of ids){
  const at=html.indexOf('id="'+id+'"');assert.ok(at>0,owner+'.'+id);
  const section=html.slice(html.lastIndexOf('<section',at),html.indexOf('</section>',at)+10),signature=section.match(/<div class="member-signature">([\s\S]*?)<\/div>/)?.[1].replace(/<[^>]*>/g,'').replaceAll('&nbsp;',' ').replace(/\s+/g,' ').trim(),methodSince=section.match(/<dt>Since:<\/dt>\s*<dd>([^<]+)<\/dd>/)?.[1]??null;
  assert.ok(signature,id);methods.push({owner,id,signature,methodSince,classSince,deprecated:/Deprecated|deprecated-label/.test(section),beta:/Beta|beta-label/.test(section),section});
 }
}
const jar='C:/Program Files/Bitwig Studio/bin/bitwig.jar',jarBytes=await readFile(jar),definition=join(root,'release-candidates/note-preflight-evidence-20261010/extension/src/main/java/de/jextcy/bitwigmcp/Definition.java'),definitionBytes=await readFile(definition);
assert.match(definitionBytes.toString(),/getRequiredAPIVersion\(\)[\s\S]{0,80}return 25/);
const report={status:'TRACK_BANK_GUARDS_INSTALLED_API_LOOKUP_PASS',timestamp:new Date().toISOString(),source:'installed_official_Bitwig_Java_API_docs_and_jar',requiredApiVersion:25,files,methods,installedJar:{path:jar,sha256:sha(jarBytes),bytes:jarBytes.length},definition:{path:definition,sha256:sha(definitionBytes)},methodSinceMissingMeansNotExplicitlyDocumented:true,newRuntimeFactories:false,nativeBitwigVerified:false};
await writeFile(join(root,'docs/TRACK_BANK_GUARDS_API_20261012.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({status:report.status,methods:methods.length,deprecated:methods.filter(m=>m.deprecated).length,beta:methods.filter(m=>m.beta).length}));
