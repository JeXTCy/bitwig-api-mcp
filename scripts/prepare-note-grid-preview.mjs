import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
const sha=b=>createHash('sha256').update(b).digest('hex'),dir='build/note-grid-preview-'+randomUUID();
const originals={};for(const name of ['Extension.java','Graph.java'])originals[name]=await readFile('extension/src/main/java/de/jextcy/bitwigmcp/'+name,'utf8');
const withEvents=process.argv.includes('--with-events');if(process.argv.slice(2).some(a=>a!=='--with-events'))throw Error('Unbekannte Notenpreview-Option.');
let native;if(withEvents){native=JSON.parse((await readFile('docs/NATIVE_EVENT_PREVIEW_JAVA_VERIFICATION.json','utf8')).replace(/^\uFEFF/,''));if(native.status!=='NATIVE_EVENT_PREVIEW_JAVA_PASS')throw Error('Geprüfte Ereignispreview fehlt.');for(const f of native.files)if(sha(await readFile(f.path))!==f.sha256)throw Error('Ereignispreview seit Test verändert.');}
function replaceOnce(text,before,after){if(text.split(before).length!==2)throw Error('Notenraster-Anker fehlt oder ist mehrdeutig.');return text.replace(before,after);}
const gridAlreadyIntegrated=originals['Graph.java'].includes('final NoteGridScopes noteGrids=new NoteGridScopes();')
    && originals['Extension.java'].includes('case "notes" -> readNoteGrid(r);')
    && originals['Extension.java'].includes('void readNoteGrid(JsonObject r)');
let graph,extension;
if(gridAlreadyIntegrated&&!withEvents){
    graph=originals['Graph.java'];extension=originals['Extension.java'];
}else{
graph=withEvents?await readFile(native.directory+'/Graph.java','utf8'):originals['Graph.java'];graph=replaceOnce(graph,'boolean trackNoteBindingInvalidated;','boolean trackNoteBindingInvalidated;\n    final NoteGridScopes noteGrids=new NoteGridScopes();');
graph=replaceOnce(graph,'Object result=m.invoke(receiver(target,m),converted);','if(target instanceof Clip c)noteGrids.beforeInvoke(c,m.getName(),args);\n        Object result=m.invoke(receiver(target,m),converted);\n        if(target instanceof Clip c)noteGrids.completed(c,m.getName());');
graph=replaceOnce(graph,'else if(o instanceof Clip c) {parts.add(List.of(p,c.getTrack().channelId().get()));','else if(o instanceof Clip c) {if(nodes.containsKey("project.getRootTrackGroup.channelId"))parts.add(List.of("projectRoot",NoteGridScopes.root(this),revisions.getOrDefault("project.getRootTrackGroup.channelId",0L)));parts.add(List.of("noteGrid",noteGrids.revision(c)));parts.add(List.of(p,c.getTrack().channelId().get()));');
extension=withEvents?await readFile(native.directory+'/Extension.java','utf8'):originals['Extension.java'];
extension=replaceOnce(extension,'graph.register("clip",clip,3); graph.register("clip.track",clip.getTrack(),2);','graph.register("clip",clip,3); graph.register("clip.track",clip.getTrack(),2);\n        graph.noteGrids.attach(clip,NOTE_WINDOW,128,0.25);');
extension=replaceOnce(extension,'graph.register("launcherSelection",launcherSelection,0);','graph.register("launcherSelection",launcherSelection,0);\n        graph.noteGrids.attach(launcherSelection,NOTE_WINDOW,128,0.25);');
const old=extension.split('\n').find(l=>l.trim().startsWith('case "notes" ->'));if(!old)throw Error('Notenroute fehlt.');extension=replaceOnce(extension,old,'                case "notes" -> readNoteGrid(r);');
extension=replaceOnce(extension,'void writeNotes(JsonObject r){',`void readNoteGrid(JsonObject r){
        NoteCursorScope scope=NoteCursorScope.resolve(graph,r,this.clip,launcherSelection,r.has("navigate"));
        int channel=r.has("channel")?r.get("channel").getAsInt():0;if(channel<0||channel>15)throw new IllegalArgumentException("INVALID_NOTE");
        Map<String,Object> navigation=r.has("navigate")?NoteGridScopes.navigate(graph,scope,r):null;
        if(navigation!=null&&Boolean.TRUE.equals(navigation.get("executionUnknown"))){Map<String,Object> out=new LinkedHashMap<>(navigation);out.put("success",false);out.put("error",Map.of("code","EXECUTION_UNKNOWN","message","Raster-API-Aufruf warf eine Exception; alter Notenkontext wurde vor Eintritt ungültig.","solution","Neuen Kontext unabhängig lesen; Navigation nicht wiederholen."));network.emitResponse(str(r,"id",""),out);return;}
        NoteGridScopes.Readback readback=new NoteGridScopes.Readback(graph,scope,channel,pumpTick,System.nanoTime());
        waitFor(r,()->readback.observe(pumpTick,System.nanoTime()),()->readback.result(navigation));
    }
    void writeNotes(JsonObject r){`);
// Require a coordinate context also for generic NoteStep setters/grid navigation.
const guard='String context=graph.context(path);if(r.has("context")&&!context.equals(r.get("context").getAsString()))throw new IllegalArgumentException("STALE_TARGET");';
extension=replaceOnce(extension,guard,'Object noteTarget=graph.methodTarget(path,m.getName());if((noteTarget instanceof NoteStep||noteTarget instanceof Clip&&NoteGridScopes.METHODS.contains(m.getName()))&&!r.has("context"))throw new IllegalArgumentException("NOTE_CONTEXT_REQUIRED");\n        '+guard);
}
await mkdir(dir,{recursive:true});
if(gridAlreadyIntegrated&&!withEvents)await copyFile('drafts/note-grid/NoteGridScopesTest.java',dir+'/NoteGridScopesTest.java');
else for(const name of ['NoteGridScopes.java','NoteGridScopesTest.java'])await copyFile('drafts/note-grid/'+name,dir+'/'+name);
if(withEvents)for(const name of ['ScopedEvents.java','ScopedEventsTest.java','NativeEvents.java','NativeEventsTest.java'])await copyFile(native.directory+'/'+name,dir+'/'+name);
await writeFile(dir+'/Graph.java',graph);await writeFile(dir+'/Extension.java',extension);
const report={timestamp:new Date().toISOString(),status:'NOTE_GRID_PREVIEW_PREPARED',directory:dir,eventsIncluded:withEvents,integratedProductionSource:gridAlreadyIntegrated,nativeParentDirectory:native?.directory,originalExtensionSha256:sha(originals['Extension.java']),originalGraphSha256:sha(originals['Graph.java']),previewExtensionSha256:sha(extension),previewGraphSha256:sha(graph),productionSourceChanged:false,liveBitwigVerified:false};
await writeFile('docs/NOTE_GRID_PREVIEW_PREPARATION.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
