import {readFile,writeFile} from 'node:fs/promises';import {resolve,join} from 'node:path';
const root=resolve(import.meta.dirname,'..');
for(const name of ['capture-launcher-inventory-api.mjs','verify-launcher-inventory-development.mjs','verify-launcher-inventory-progress-documents.mjs']){
 let source=await readFile(join(root,'scripts',name),'utf8');
 source=source.replaceAll('LAUNCHER_INVENTORY','SCENE_CONSUMERS').replaceAll('launcher-inventory','scene-consumers').replaceAll('1240','1256').replaceAll('286','288');
 if(name!=='capture-launcher-inventory-api.mjs'){
  source=source.replaceAll('javaTestClasses:96','javaTestClasses:97').replaceAll('s.javaTestClasses,96','s.javaTestClasses,97').replaceAll('names.length,96','names.length,97');
  source="import {verifySceneConsumerReceipts} from './verify-scene-consumer-receipts.mjs';\n"+source;
  const anchor='const vault=await readFile(';source=source.replace(anchor,'const sceneConsumerReceipts=await verifySceneConsumerReceipts(dev);\n'+anchor);
  source=source.replace('fullPagingIntegrationComplete:false','sceneConsumerReceipts,sceneConsumerDynamicSize:true,sceneConsumerSdkHttpModes:14,fullPagingIntegrationComplete:false');
 }
 if(name==='verify-launcher-inventory-development.mjs'){
  source=source.replace("baseline=await local('docs/TRACK_BANK_GUARDS_DEVELOPMENT_SNAPSHOT_20261012.json')","baseline=await local('docs/LAUNCHER_INVENTORY_DEVELOPMENT_SNAPSHOT_20261012.json')");
  source=source.replace('"LauncherInventoryPagingTest"','"SceneConsumerPagingTest"').replace('newNodeTests:8','newNodeTests:16');
  source=source.replaceAll('docs/scene-consumers-paging-http-','docs/launcher-inventory-paging-http-');
 }
 if(name==='verify-launcher-inventory-progress-documents.mjs'){
  source=source.replace("'79b49cc837992d2219450ba15aa81636c4668bddc5cb0e38419676e47a2eabd4'","'de0ba207e596d1a904830c57185e33de900c36eb24e8a2fd2ffb990294b16135'");
  source=source.replace('docs/scene-consumers-paging-runtime.json','docs/scene-consumer-paging-runtime.json').replace('de/jextcy/bitwigmcp/LauncherInventoryPagingTest.class','de/jextcy/bitwigmcp/SceneConsumerPagingTest.class');
  source=source.replace("'track-bank-generic-guards-runtime.json'","'track-bank-generic-guards-runtime.json','launcher-inventory-paging-runtime.json'");
  source=source.replace("'TrackBankGenericGuardsTest']","'TrackBankGenericGuardsTest','LauncherInventoryPagingTest']");
  source=source.replace('api.methods.length,3','api.methods.length,10').replace('api.methods.map(m=>m.since)','api.methods.slice(0,3).map(m=>m.since)');
  // Keep all original launcher regression receipts and historical failed logs.
  source=source.replaceAll('docs/scene-consumers-paging-http-','docs/launcher-inventory-paging-http-');
  source=source.replaceAll('scene-consumers-sdk-targeted-','launcher-inventory-sdk-targeted-').replaceAll('scene-consumers-build-legacy-mocks-failed-','launcher-inventory-build-legacy-mocks-failed-').replaceAll('scene-consumers-legacy-targeted-','launcher-inventory-legacy-targeted-');
 }
 if(name==='capture-launcher-inventory-api.mjs')source=source.replace("[['Bank',['getSizeOfBank()','getCapacityOfBank()','getItemAt(int)']]]","[['Bank',['getSizeOfBank()','getCapacityOfBank()','getItemAt(int)']],['Scene',['name()','addIsSelectedInEditorObserver(com.bitwig.extension.callback.BooleanValueChangedCallback)','selectInEditor()']],['Project',['createScene()']],['DeleteableObject',['deleteObject()']],['SettableStringValue',['set(java.lang.String)']],['SettableColorValue',['set(com.bitwig.extension.api.Color)']]]");
 await writeFile(join(root,'scripts',name.replace('launcher-inventory','scene-consumers')),source);
}
