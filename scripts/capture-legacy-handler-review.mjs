import {readFile,writeFile,mkdir,copyFile,readdir} from 'node:fs/promises';
import {resolve,join,dirname} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex');
const get=async p=>JSON.parse((await readFile(join(root,p),'utf8')).replace(/^\uFEFF/,''));
const previous=await get('docs/LEGACY_CONTINUATION_DOCUMENTATION_READBACK_20261013.json');
assert.equal(previous.status,'LEGACY_WIGAI_READ_ONLY_DELTA_DOCUMENTS_PRESERVATION_READBACK_PASS');
const checkpoint=join(root,'builds/legacy-handler-review-aac9eb771cba-20261013');
await mkdir(checkpoint,{recursive:false});
const backup=[];
for(const path of [...previous.rootDocuments.map(f=>f.path),join(root,'docs/LEGACY_WIGAI_COMPARISON.md'),join(root,'docs/LEGACY_CONTINUATION_DOCUMENTATION_READBACK_20261013.json')]){
 const bytes=await readFile(path),destination=join(checkpoint,path.slice(root.length+1));
 await mkdir(dirname(destination),{recursive:true});await copyFile(path,destination);
 assert.equal(sha(await readFile(destination)),sha(bytes));backup.push({path,backup:destination,sha256:sha(bytes)});
}
// A lexical brace walk handles Java comments, quoted strings, characters and text blocks.
// It only extracts source evidence; no legacy code or binaries are executed.
function method(text,name){
 const escaped=name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 const match=new RegExp('^    (?:public|private|protected) [^\\n]*?\\b'+escaped+'\\(', 'm').exec(text);
 if(!match)return null;
 const start=match.index,open=text.indexOf('{',start);let depth=0,state='code';
 for(let i=open;i<text.length;i++){
  const c=text[i],n=text[i+1];
  if(state==='line'){if(c==='\n')state='code';continue;}
  if(state==='block'){if(c==='*'&&n==='/'){state='code';i++;}continue;}
  if(state==='text'){if(text.startsWith('"""',i)){state='code';i+=2;}continue;}
  if(state==='string'||state==='char'){if(c==='\\'){i++;continue;}if(c===(state==='string'?'"':"'"))state='code';continue;}
  if(c==='/'&&n==='/'){state='line';i++;continue;}if(c==='/'&&n==='*'){state='block';i++;continue;}
  if(text.startsWith('"""',i)){state='text';i+=2;continue;}
  if(c==='"'){state='string';continue;}if(c==="'"){state='char';continue;}
  if(c==='{')depth++;else if(c==='}'&&--depth===0){const body=text.slice(start,i+1);return {startLine:text.slice(0,start).split('\n').length,endLine:text.slice(0,i+1).split('\n').length,sha256:sha(body),body};}
 }
 throw Error('Unclosed Java method '+name);
}
const registry=await get('docs/LEGACY_WIGAI_REGISTRIES_20261013.json');
const names=['getDeviceChain','browserOpen','selectBrowserContentType','requireBrowserOpen','browserState','browserSetContentType','browserSetFilter','browserNavigate','browserCommit','browserCancel','browserFind','browserSearch','applyBrowserFilterQuiet','browserSelectResult','browserLoadPreset','deviceControl','importAudioFile','importAudioFileToArranger','writeAutomationShape','getParameterAutomationStatus','clearParameterAutomation','controlSelectedDevice'];
const projects=[];
for(const project of registry.projects){
 const facadePath=join(project.path,'src/main/java/io/github/fabb/wigai/bitwig/BitwigApiFacade.java'),bytes=await readFile(facadePath),text=bytes.toString();
 const methods=names.map(name=>({name,...method(text,name)}));assert.ok(methods.every(m=>m.body));
 const initialization=text.split('\n').slice(229,264).join('\n');
 projects.push({name:project.name,path:project.path,facadePath,facadeSha256:sha(bytes),methods,initialization:{startLine:230,endLine:264,sha256:sha(initialization),body:initialization},sourceExecuted:false,nativeVerified:false});
}
const methodComparisons=names.map(name=>({name,equal:projects[0].methods.find(m=>m.name===name).sha256===projects[1].methods.find(m=>m.name===name).sha256}));
const supporting=[];
for(const relative of ['src/main/java/io/github/fabb/wigai/mcp/tool/ExpandedWorkflowTool.java','src/main/java/io/github/fabb/wigai/mcp/tool/SelectedDeviceControlTool.java','src/main/java/io/github/fabb/wigai/features/DeviceController.java','src/main/java/io/github/fabb/wigai/mcp/McpErrorHandler.java','src/test/java/io/github/fabb/wigai/mcp/tool/SelectedDeviceControlToolTest.java']){
 const path=join(registry.projects[1].path,relative),bytes=await readFile(path);supporting.push({path,sha256:sha(bytes),bytes:bytes.length,executed:false});
}
const apiRoot='C:/Program Files/Bitwig Studio/resources/doc/control-surface/api/com/bitwig/extension/controller/api';
const wanted={PopupBrowser:['commit()','cancel()','resultsColumn()','selectedContentTypeIndex()'],Device:['sampleName()','hasDrumPads()','createDrumPadBank(int)','createLayerBank(int)','replaceDeviceInsertionPoint()','switchToNextPreset()','switchToPreviousPreset()','loadPreset(int)'],InsertionPoint:['insertFile(java.lang.String)','browse()'],Parameter:['hasAutomation()','deleteAllAutomation()','restoreAutomationControl()','touch(boolean)'],CursorClip:['selectClip(com.bitwig.extension.controller.api.Clip)']};
const apiFiles=[],apiMethods=[];
for(const [owner,ids] of Object.entries(wanted)){
 const path=join(apiRoot,owner+'.html'),bytes=await readFile(path),html=bytes.toString();apiFiles.push({path,sha256:sha(bytes)});
 for(const id of ids){const start=html.indexOf('<section class="detail" id="'+id+'">');assert.ok(start>0,owner+'.'+id);const fragment=html.slice(start,html.indexOf('</section>',start)+10);apiMethods.push({owner,id,fragmentSha256:sha(fragment),deprecated:fragment.includes('deprecated-label'),sinceApi:Number(fragment.match(/API version (\d+)/)?.[1])||null,documentation:fragment.replace(/<[^>]*>/g,' ').replace(/&nbsp;/g,' ').replace(/\s+/g,' ').trim()});}
}
const fac=projects[1].methods,body=name=>fac.find(m=>m.name===name).body;
assert.ok(body('browserLoadPreset').includes('found[0]')&&body('browserLoadPreset').includes('1700L'));
assert.ok(body('importAudioFileToArranger').includes('slot.deleteObject()')&&body('importAudioFileToArranger').includes('5000L'));
assert.ok(body('controlSelectedDevice').includes('ErrorCode.UNSUPPORTED_OPERATION'));
assert.ok(apiMethods.find(m=>m.owner==='Device'&&m.id==='switchToNextPreset()').deprecated);
assert.ok(apiMethods.find(m=>m.owner==='InsertionPoint'&&m.id==='insertFile(java.lang.String)').documentation.includes('does nothing'));
const methodInventory=[];
for(const name of (await readdir(apiRoot)).filter(n=>n.endsWith('.html')).sort()){
 const path=join(apiRoot,name),bytes=await readFile(path),ids=[...bytes.toString().matchAll(/<section class="detail" id="([^"]+)">/g)].map(m=>m[1]);
 methodInventory.push({path,sha256:sha(bytes),owner:name.slice(0,-5),ids});
}
const toolContracts=(await get('docs/CUE_LAUNCH_DEVELOPMENT_SNAPSHOT_20261013.json')).toolContracts;
const evidence={status:'LEGACY_WIGAI_FOCUSED_HANDLER_SOURCE_AND_INSTALLED_API_CAPTURE',timestamp:new Date().toISOString(),buildId:previous.buildId,tools:186,checkpoint,backup,projects,methodComparisons,supporting,apiFiles,apiMethods,installedApiMethodInventory:methodInventory,toolContracts:toolContracts.map(t=>({name:t.name,description:t.description})),sourceExecuted:false,nativeVerified:false,newTools:0,fullSemanticReviewComplete:false,secondBrainSynced:false,fullGoalComplete:false};
await writeFile(join(root,'docs/LEGACY_HANDLER_SOURCE_EVIDENCE_20261013.json'),JSON.stringify(evidence,null,2)+'\n');
console.log(JSON.stringify({status:evidence.status,methodsPerMainProject:names.length,equalMethodBodies:methodComparisons.filter(m=>m.equal).length,differentMethods:methodComparisons.filter(m=>!m.equal).map(m=>m.name),apiMethods:apiMethods.length,apiFilesInventoried:methodInventory.length,checkpointFiles:backup.length}));
