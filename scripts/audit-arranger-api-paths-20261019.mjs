// Official installed API docs only; no provider, native command or project IO.
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
const api='C:/Program Files/Bitwig Studio/resources/doc/control-surface/api/com/bitwig/extension/controller/api';
const clean=s=>s.replace(/<[^>]*>/g,'').replaceAll('&nbsp;',' ').replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&amp;','&').replace(/\s+/g,' ').trim();
const classes=[];
for(const name of ['ControllerHost','Track','Channel','Clip','CursorClip','PinnableCursorClip','Arranger','InsertionPoint','ClipLauncherSlot','ClipLauncherSlotOrScene','Application']){
  const path=resolve(api,name+'.html'),bytes=await readFile(path),text=bytes.toString('utf8'),methods=[];
  for(const m of text.matchAll(/<section class="detail" id="([^"]+)">([\s\S]*?)<\/section>/g)){
    const signature=/<div class="member-signature">([\s\S]*?)<\/div>/.exec(m[2]),description=/<div class="block">([\s\S]*?)<\/div>/.exec(m[2]);
    if(signature)methods.push({memberId:m[1],signature:clean(signature[1]),description:description?clean(description[1]):''});
  }
  classes.push({name,path,sha256:createHash('sha256').update(bytes).digest('hex'),declaredMethods:methods});
}
const relevant=classes.flatMap(c=>c.declaredMethods.filter(m=>['Arranger','InsertionPoint'].includes(c.name)||/arranger|insertion|paste|copyFrom|moveTo|createEmptyClip/i.test(m.signature)).map(m=>({type:c.name,...m})));
const result={timestamp:new Date().toISOString(),status:'INSTALLED_API25_ARRANGER_RELEVANT_PATHS_RECHECKED',nativeCalls:0,classes,relevant,
  scope:'Only these11 documented public interfaces and their declared methods; not a proof that every possible UI/Action workflow is impossible.',
  directAbsoluteArrangerPlacementImplemented:false,directAbsoluteArrangerPlacementNativeVerified:false,
  next:'Match actual documented receivers and insertion payload types; no launcher-to-arranger or absolute timeline insertion invented from generic InsertionPoint names.'};
await writeFile(resolve(import.meta.dirname,'../docs/ARRANGER_DIRECT_API_PATHS_RECHECK_20261019.json'),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify(relevant.map(({type,signature})=>({type,signature}))));
