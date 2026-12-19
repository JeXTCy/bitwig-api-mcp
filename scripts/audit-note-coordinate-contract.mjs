import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join,resolve} from 'node:path';
const root=resolve(import.meta.dirname,'..'),api='C:/Program Files/Bitwig Studio/resources/doc/control-surface/api/com/bitwig/extension/controller/api',sha=b=>createHash('sha256').update(b).digest('hex');
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const plain=s=>s.replace(/<[^>]*>/g,' ').replace(/&nbsp;/g,' ').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&').replace(/\s+/g,' ').trim();
const files=[],members={};
for(const name of ['Clip','CursorClip','PinnableCursorClip','PinnableCursor','Cursor','NoteStep','ObjectProxy']){
 const path=join(api,name+'.html'),bytes=await readFile(path),html=bytes.toString('utf8');
 const sections=[...html.matchAll(/<section class="detail" id="([^"]+)">([\s\S]*?)<\/section>/g)].map(m=>({signature:m[1],contract:plain(m[2])}));
 const names=new Set([...html.matchAll(/class="member-name-link">([^<]+)<\/a>/g)].map(m=>m[1]));assert.ok(sections.every(s=>names.has(s.signature.split('(')[0])),name+' detail/summary mismatch');
 files.push({path,sha256:sha(bytes),type:name,declaredMethods:sections.length,declaredMethodNames:[...names].sort()});members[name]=sections;
}
const pick=(type,signature)=>{const section=members[type].find(s=>s.signature===signature);assert.ok(section,type+'.'+signature);return section;};
const selected=[['Clip','scrollToStep(int)'],['Clip','setStepSize(double)'],['Clip','canScrollStepsBackwards()'],['Clip','playingStep()'],['Clip','getStep(int,int,int)'],['NoteStep','x()'],['NoteStep','y()'],['NoteStep','duration()']].map(([type,signature])=>({type,...pick(type,signature)}));
assert.ok(pick('Clip','scrollToStep(int)').contract.includes('becomes visible'));assert.ok(pick('NoteStep','x()').contract.includes('position of the step (time)'));
const all=Object.entries(members).flatMap(([type,methods])=>methods.map(m=>({type,signature:m.signature})));const potential=all.filter(m=>/offset|position|scroll|step|start/i.test(m.signature));
const current=await json(join(root,'docs/CURRENT_RELEASE.json')),stage=await json(join(root,'docs/CAPABILITY_MATRIX_STAGED_RELEASE.json'));
const sourceEvidence=[];for(const p of ['extension/src/main/java/de/jextcy/bitwigmcp/NoteGridScopes.java','extension/src/main/java/de/jextcy/bitwigmcp/Notes.java','extension/src/main/java/de/jextcy/bitwigmcp/Graph.java']){const path=join(stage.releaseDirectory,p),b=await readFile(path);sourceEvidence.push({path,sha256:sha(b)});}
const grids=await readFile(sourceEvidence[0].path,'utf8');assert.ok(grids.includes('out.put("absoluteStepOffset",null)'));assert.ok(grids.includes('out.put("absoluteCoordinatesVerified",false)'));assert.ok(grids.includes('out.put("stepBeatsObserved",false)'));
assert.equal(sha(await readFile(current.extensionDestination)),current.archiveSha256);assert.equal(sha(await readFile(stage.archive)),stage.archiveSha256);
const report={timestamp:new Date().toISOString(),status:'NOTE_COORDINATE_PUBLIC_CONTRACT_AUDITED_ABSOLUTE_ORIGIN_UNPROVEN',bitwigInstalledVersion:'6.1.0',documentedApiVersion:25,officialDocumentationFiles:files,selectedContracts:selected,allDeclaredMethods:all,potentialCoordinateMethods:potential,sourceEvidence,currentInstalledBuildId:current.buildId,currentInstalledSha256:current.archiveSha256,candidateBuildId:stage.buildId,candidateArchiveSha256:stage.archiveSha256,findings:{xReturnsTimeCoordinate:true,xDocumentationDefinesGlobalOrigin:false,scrollToStepDocumentsVisibility:true,visibilityIsNotObservedGridOrigin:true,stepSizeSetterHasNoPairedNamedGetter:!members.Clip.some(m=>/^getStepSize\(|^stepSize\(/.test(m.signature)),boundaryBooleanDefinesNumericOrigin:false,playingStepDocumentationDefinesGridOffset:false,absoluteOriginVerified:false,unsupportedEntireNoteTimingClaim:false},dawMutations:0,productionProcessesStopped:0,productionProcessesStarted:0,candidateInstalled:false,nativeAbsoluteCoordinatesVerified:false,fullGoalComplete:false,scope:'Exact installed public Javadoc declarations and eight relevant contracts, compared with candidate metadata. Static contract evidence only; no inference that no other workflow can establish absolute note time.',officialSourcePointer:'https://github.com/bitwig/bitwig-extensions#readme'};
await writeFile(join(root,'docs/NOTE_COORDINATE_CONTRACT_AUDIT.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:report.status,officialDocuments:files.length,declaredMethods:all.length,relevantContracts:selected.length,nativeAbsoluteCoordinatesVerified:false,dawMutations:0}));
