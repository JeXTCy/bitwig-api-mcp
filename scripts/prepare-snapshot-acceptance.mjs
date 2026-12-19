import {readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const source=new URL('./acceptance-stage-current.mjs',import.meta.url),target=new URL('./acceptance-stage-snapshot.mjs',import.meta.url);
let code=await readFile(source,'utf8');
const replace=(a,b)=>{assert.ok(code.includes(a),a);code=code.replace(a,b);};
replace('acceptance-current-a2d0.json','acceptance-current-4a1265.json');
replace("const mode=process.argv[2];",`const mode=process.argv[2];
 const rootRead=ok(await call('bitwig_api_read',{path:'project.getRootTrackGroup.channelId'}));
 if(release.buildId!=='4a126501d16a8ede88ce47acf97cedc48ebcc9c382f24acfdcf85d8249e57e7a')throw Error('Dieser konkrete Prüflauf gehört ausschließlich zum Snapshot-Build.');`);
replace("transport.data['transport.isArrangerAutomationWriteEnabled'].value)","transport.data['transport.isArrangerAutomationWriteEnabled'].value||ok(await call('bitwig_api_read',{path:'transport.isClipLauncherAutomationWriteEnabled'})).value)");
replace('owned:[],checks:[]','projectRootId:rootRead.value,selection:ok(await call(\'bitwig_get_track_selection\')),owned:[],checks:[]');
replace("if(mode==='probe'){",`if(rootRead.value!==journal.projectRootId)throw Error('Projekt-Root seit Baseline verändert.');
  if(mode==='load-eq'||mode==='load-compressor'){
   const track={id:journal.owned.find(t=>t.name==='Kick').id},wanted=mode==='load-eq'?'EQ+':'Compressor+';
   const chain=ok(await call('bitwig_list_devices',{track}));
   if(chain.devices.some(d=>d.name===wanted))throw Error('Bereits geladenes Device nicht erneut einfügen.');
   if(ok(await call('bitwig_api_read',{path:'popupBrowser.exists'})).value)throw Error('Vorhandenen fremden Browser nicht übernehmen.');
   const opened=await call('bitwig_browser_open',{track});journal.browserOpen={wanted,trackId:track.id,result:opened};await save();ok(opened);journal.browserOwned=true;await save();
   const found=ok(await call('bitwig_browser_search',{query:wanted,limit:1024}));const exact=found.results.filter(e=>e.name===wanted);
   if(exact.length!==1)throw Error('Browser-Ergebnis nicht eindeutig.');
   const loaded=await call('bitwig_browser_load',{index:exact[0].index,resultName:exact[0].name,expectedDeviceName:wanted,confirm:true});
   journal.deviceLoads=[...(journal.deviceLoads||[]),{wanted,found:exact[0],loaded}];journal.browserOwned=ok(await call('bitwig_api_read',{path:'popupBrowser.exists'})).value;await save();ok(loaded);
   const actual=ok(await call('bitwig_list_devices',{track}));if(actual.devices.filter(d=>d.name===wanted).length!==1)throw Error('Device-Name nicht unabhängig bestätigt.');
   console.log(JSON.stringify({device:wanted,success:loaded.success,verified:loaded.verified,independentChainRead:true}));
  } else if(mode==='probe'){`);
const oldProbe=`   for(let step=1;step<=20&&!/low.?cut|high.?pass/i.test(type.display);step++){
    const result=ok(await call('bitwig_set_parameter',{track,device,parameter:{id:'CONTENTS/TYPE1'},value:step/20}));
    type=await read('CONTENTS/TYPE1');probes.push({normalized:type.normalized,display:type.display});
   }`;
replace(oldProbe,`   if(!/low.?cut|high.?pass/i.test(type.display)){
    const set=await call('bitwig_set_parameter',{track,device,parameter:{id:'CONTENTS/TYPE1'},value:1/14});
    type=await read('CONTENTS/TYPE1');probes.push({set,normalized:type.normalized,display:type.display});journal.eqType={before,probes,actual:type};await save();ok(set);
   }
   const enableBefore=await read('CONTENTS/ENABLE1');
   if(!/^on$/i.test(enableBefore.display))ok(await call('bitwig_set_parameter',{track,device,parameter:{id:'CONTENTS/ENABLE1'},value:1}));
   if(!/^on$/i.test((await read('CONTENTS/ENABLE1')).display))throw Error('EQ-Band nicht aktiv bestätigt.');`);
replace("if(browser.value)ok(await call('bitwig_api_invoke',{path:'popupBrowser',method:'cancel',confirm:true,verifyPath:'popupBrowser.exists',expected:false}));",`if(browser.value){if(!journal.browserOwned)throw Error('Fremden Browser nicht schließen.');ok(await call('bitwig_api_invoke',{path:'popupBrowser',method:'cancel',confirm:true,verifyPath:'popupBrowser.exists',expected:false}));journal.browserOwned=false;await save();}`);
replace("   const final=ok(await call('bitwig_list_tracks'));",`   let selected=ok(await call('bitwig_get_track_selection'));
   for(const [mode,key]of[['editor','editorTrackIds'],['mixer','mixerTrackIds']]){
    const expected=journal.selection[key];if(JSON.stringify(selected[key])===JSON.stringify(expected))continue;
    if(expected.length!==1||selected[key].length>1)throw Error('Mehrfachauswahl nicht blind überschreiben.');
    const original=[...journal.baseline.tracks,journal.baseline.master].find(t=>t.id===expected[0]);if(!original)throw Error('Ursprüngliches Auswahlziel unbekannt.');
    journal.selectionRestore=[...(journal.selectionRestore||[]),await call('bitwig_select_track',{track:{id:original.id},expectedName:original.name,mode,confirm:true})];await save();ok(journal.selectionRestore.at(-1));selected=ok(await call('bitwig_get_track_selection'));
   }
   journal.selectionRestored=selected.primaryTrackId===journal.selection.primaryTrackId&&JSON.stringify(selected.editorTrackIds)===JSON.stringify(journal.selection.editorTrackIds)&&JSON.stringify(selected.mixerTrackIds)===JSON.stringify(journal.selection.mixerTrackIds);
   if(!journal.selectionRestored)throw Error('Auswahlbaseline nicht bestätigt.');
   const final=ok(await call('bitwig_list_tracks'));`);
await writeFile(target,code,{flag:'wx'});console.log(JSON.stringify({status:'SNAPSHOT_ACCEPTANCE_DRIVER_PREPARED',journal:'logs/acceptance-current-4a1265.json',oldJournalUntouched:true,mutationsIssued:0}));
