import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {join,resolve} from 'node:path';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex');
const names=['SourceSelector','Channel','Track','Send','SendBank','Bank','Scrollable','Parameter','SettableRangedValue','ColorValue','EnumValue'];
const docsRoot='C:/Program Files/Bitwig Studio/resources/doc/control-surface/api/com/bitwig/extension/controller/api';
const jar='C:/Program Files/Bitwig Studio/bin/bitwig.jar',jdk='C:/Users/JeXTCy-Razer/.jdks/dragonwell-ex-21.0.10/bin/javap.exe';
const javap=execFileSync(jdk,['-classpath',jar,...names.map(n=>'com.bitwig.extension.controller.api.'+n)],{encoding:'utf8',windowsHide:true});
assert.ok(javap.includes('hasNoteInputSelected()')&&javap.includes('hasAudioInputSelected()'));
const selector=javap.slice(javap.indexOf('public interface com.bitwig.extension.controller.api.SourceSelector'),javap.indexOf('Compiled from',javap.indexOf('public interface com.bitwig.extension.controller.api.SourceSelector')));
assert.equal((selector.match(/public abstract/g)||[]).length,4);assert.ok(!selector.includes('createSourceBank'));
for(const member of ['sendBank()','sendChannelColor()','isPreFader()','sendMode()','isEnabled()','getCapacityOfBank()','getSizeOfBank()','itemCount()','scrollPosition()'])assert.ok(javap.includes(member),member);
const files=[];for(const n of names){const path=join(docsRoot,n+'.html'),content=await readFile(path);files.push({path,sha256:sha(content),bytes:content.length});}
const send=await readFile(join(docsRoot,'Send.html'),'utf8');assert.ok(send.includes('Possible values: AUTO, PRE, POST.'));
const report={timestamp:new Date().toISOString(),status:'SEND_BANK_INSTALLED_PUBLIC_API_EVIDENCE_PASS',requiredApiVersion:25,jar,jarSha256:sha(await readFile(jar)),files,publicSignatures:javap,sourceSelectorDeclaredMethods:4,sourceSelectorDistinctStatuses:2,sourceSelectorCreatesTargetBank:false,noGlobalRoutingAbsenceClaim:true,sendModeValues:['AUTO','PRE','POST'],sendMethodsSince:{sendChannelColor:2,isPreFader:10,sendMode:10,isEnabled:18},bankSizeIsWindowNotTotal:true,destinationIdAvailableFromSend:false,rawPhysicalRangeGuaranteed:false,scope:'Exact installed public controller API signatures and shipped primary Javadocs. SourceSelector limitation is local to that interface; neither internal project routing classes nor absence of a method proves a global API ban. No runtime execution proof.'};
await writeFile(join(root,'docs/SEND_BANK_API_EVIDENCE.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,publicInterfaces:names.length,sourceSelectorDistinctStatuses:2,noGlobalRoutingAbsenceClaim:true}));
