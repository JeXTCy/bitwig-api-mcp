// Source-only overlay; does not change, build, install or start the product.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
const root=new URL('../',import.meta.url);
let source=await readFile(new URL('release-candidates/note-preflight-evidence-20261010/extension/src/main/java/de/jextcy/bitwigmcp/Extension.java',root),'utf8');
function replace(oldText,newText){assert.equal(source.split(oldText).length,2,'Overlay anchor must occur once: '+oldText);source=source.replace(oldText,newText);}
replace('    void respond(String id,Object result) {','    ProjectSaveDispatcher projectSaveDispatcher;\n    java.util.function.LongSupplier projectSaveClock=System::nanoTime;\n    void respond(String id,Object result) {');
replace('if(pending!=null&&(network.client==null||pending.connection!=network.client))pending=null;',
 'if(pending!=null&&(network.client==null||pending.connection!=network.client)){if(projectSaveDispatcher!=null&&projectSaveDispatcher.active!=null&&!projectSaveDispatcher.active.done){projectSaveDispatcher.connectionLost();pending=null;controllerHost.scheduleTask(this::pump,50);return;}pending=null;}');
replace('&&!op.equals("transportNavigation")','&&!op.equals("transportNavigation")&&!op.equals("projectSaveObservation")');
replace('                case "transportNavigation" -> {',`                case "projectSaveObservation" -> {
                    if(projectSaveDispatcher==null)projectSaveDispatcher=new ProjectSaveDispatcher(graph,application,buildId,extensionInstanceId,projectSaveClock);
                    Object result=projectSaveDispatcher.dispatch(this,r);if(result!=null)respond(id,result);
                }
                case "transportNavigation" -> {`);
replace('} catch(Exception e) {if(pending!=null){respond(pending.id,CommandEvidence.failedRead(pending.evidence,e),pending.evidence);pending=null;}}',
 '} catch(Exception e) {if(pending!=null){if(projectSaveDispatcher!=null&&projectSaveDispatcher.active!=null&&pending.evidence==projectSaveDispatcher.active.mutation){projectSaveDispatcher.handlerFailed();respond(pending.id,projectSaveDispatcher.finish(),pending.evidence);}else respond(pending.id,CommandEvidence.failedRead(pending.evidence,e),pending.evidence);pending=null;}}');
await mkdir(new URL('drafts/project-save-integration-20261019/overlay/',root),{recursive:true});
await writeFile(new URL('drafts/project-save-integration-20261019/overlay/Extension.java',root),source);
console.log('Save dispatcher overlay prepared; 5 exact source substitutions; no product mutation.');
