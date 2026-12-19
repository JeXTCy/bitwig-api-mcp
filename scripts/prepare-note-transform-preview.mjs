import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import {join} from 'node:path';
const sha=b=>createHash('sha256').update(b).digest('hex'),json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const parent=await json('docs/NOTE_GRID_JAVA_PREVIEW_VERIFICATION.json');if(parent.status!=='NOTE_GRID_PUBLIC_JAVA_PREVIEW_PASS'||!parent.eventsIncluded)throw Error('Gemeinsame Java-Elternkopie fehlt.');
for(const f of parent.files)if(sha(await readFile(f.path))!==f.sha256)throw Error('Elternkopie verändert.');
const dir='build/note-transform-preview-'+randomUUID();await mkdir(dir,{recursive:true});
for(const f of parent.files)await copyFile(f.path,join(dir,f.path.split(/[\\/]/).at(-1)));
for(const name of ['NoteTransforms.java','NoteTransformsTest.java'])await copyFile('drafts/note-grid/'+name,join(dir,name));
let graph=await readFile(join(dir,'Graph.java'),'utf8');const graphAnchor='if(target instanceof Clip c)noteGrids.beforeInvoke(c,m.getName(),args);';if(graph.split(graphAnchor).length!==2)throw Error('Koordinaten-Dispatch-Anker fehlt.');
graph=graph.replace(graphAnchor,graphAnchor+'\n        if(target instanceof Clip c&&NoteTransforms.COORDINATE_METHODS.contains(m.getName()))NoteTransforms.invalidateCoordinates(this,c);');await writeFile(join(dir,'Graph.java'),graph);
let extension=await readFile(join(dir,'Extension.java'),'utf8');const anchor='case "notes" -> readNoteGrid(r);';if(extension.split(anchor).length!==2)throw Error('Eindeutiger Notenroute-Anker fehlt.');
const contextAnchor='noteTarget instanceof Clip&&NoteGridScopes.METHODS.contains(m.getName())';if(extension.split(contextAnchor).length!==2)throw Error('Generischer Notenkontext-Anker fehlt.');extension=extension.replace(contextAnchor,'noteTarget instanceof Clip&&(NoteGridScopes.METHODS.contains(m.getName())||NoteTransforms.CONTEXT_METHODS.contains(m.getName()))');
extension=extension.replace(anchor,anchor+'\n                case "transformNotes" -> transformNotes(r);');
const method=`void transformNotes(JsonObject r){
        NoteCursorScope scope=NoteCursorScope.resolve(graph,r,this.clip,launcherSelection,true);
        NoteTransforms.Operation operation=new NoteTransforms.Operation(graph,scope,r,pumpTick,System.nanoTime());
        if(operation.done){network.emitResponse(str(r,"id",""),operation.result());return;}
        waitFor(r,()->operation.observe(pumpTick,System.nanoTime()),operation::result);
    }
    `;
if(extension.split('void readNoteGrid(JsonObject r){').length!==2)throw Error('Notenraster-Methodenanker fehlt.');extension=extension.replace('void readNoteGrid(JsonObject r){',method+'void readNoteGrid(JsonObject r){');await writeFile(join(dir,'Extension.java'),extension);
const report={timestamp:new Date().toISOString(),status:'NOTE_TRANSFORM_PREVIEW_PREPARED',directory:dir,parentDirectory:parent.directory,originalExtensionSha256:sha(await readFile('extension/src/main/java/de/jextcy/bitwigmcp/Extension.java')),originalGraphSha256:sha(await readFile('extension/src/main/java/de/jextcy/bitwigmcp/Graph.java')),sourceIntegrated:false,liveBitwigVerified:false};
await writeFile('docs/NOTE_TRANSFORM_PREVIEW_PREPARATION.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
