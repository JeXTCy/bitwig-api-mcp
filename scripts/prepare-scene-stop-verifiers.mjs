import {readFile,writeFile} from 'node:fs/promises';import {resolve,join} from 'node:path';const root=resolve(import.meta.dirname,'..');
for(const name of ['capture-scene-consumers-api.mjs','verify-scene-consumers-development.mjs','verify-scene-consumers-progress-documents.mjs']){
 let source=await readFile(join(root,'scripts',name),'utf8');source=source.replaceAll('SCENE_CONSUMERS','SCENE_STOP').replaceAll('scene-consumers','scene-stop').replaceAll('1256','1269').replaceAll('288','289').replaceAll('javaTestClasses:97','javaTestClasses:98').replaceAll('s.javaTestClasses,97','s.javaTestClasses,98').replaceAll('names.length,97','names.length,98');
 if(name!=='capture-scene-consumers-api.mjs'){
  source="import {verifySceneStopReceipts} from './verify-scene-stop-receipts.mjs';\n"+source;
  source=source.replace('const vault=await readFile(','const sceneStopReceipts=await verifySceneStopReceipts(dev);\nconst vault=await readFile(').replace('fullPagingIntegrationComplete:false','sceneStopReceipts,sceneStopDynamicSize:true,sceneStopSdkHttpModes:12,fullPagingIntegrationComplete:false');
  source=source.replaceAll("['api-inventory.json','build-info.json']","['api-inventory.json','build-info.json','de/jextcy/bitwigmcp/CommandEvidence.class','de/jextcy/bitwigmcp/SceneStopScopes.class']");
  source=source.replace('identicalArchiveEntries,408','identicalArchiveEntries,406');
 }
 if(name==='verify-scene-consumers-development.mjs'){
  source=source.replace("baseline=await local('docs/LAUNCHER_INVENTORY_DEVELOPMENT_SNAPSHOT_20261012.json')","baseline=await local('docs/SCENE_CONSUMERS_DEVELOPMENT_SNAPSHOT_20261012.json')");
  source=source.replace('"SceneConsumerPagingTest"','"SceneStopPagingTest"').replace('newNodeTests:16','newNodeTests:13');
 }
 if(name==='verify-scene-consumers-progress-documents.mjs'){
  source=source.replace("'de0ba207e596d1a904830c57185e33de900c36eb24e8a2fd2ffb990294b16135'","'153ba1856c44518f8f73b1d6c060f44e1ad113b14f1a4a28dd7a6aa0009f029c'");
  source=source.replace('docs/scene-consumer-paging-runtime.json','docs/scene-stop-paging-runtime.json').replace('de/jextcy/bitwigmcp/SceneConsumerPagingTest.class','de/jextcy/bitwigmcp/SceneStopPagingTest.class');
  source=source.replace("'launcher-inventory-paging-runtime.json'","'launcher-inventory-paging-runtime.json','scene-consumer-paging-runtime.json'").replace("'LauncherInventoryPagingTest']","'LauncherInventoryPagingTest','SceneConsumerPagingTest']");
  source=source.replace('api.methods.length,10','api.methods.length,11');
  source=source.replace('const evidence=[];',"const failedStop=await readFile(join(dev,'logs/scene-stop-sdk-first-20261012.log'),'utf8');assert.ok(failedStop.includes('ℹ fail 12'));const secondStop=await readFile(join(dev,'logs/scene-stop-sdk-second-failed-20261012.log'),'utf8');assert.ok(secondStop.includes('ℹ pass 10'));assert.ok(secondStop.includes('ℹ fail 2'));const failedBuild=await readFile(join(dev,'logs/scene-stop-build-first-20261012.log'),'utf8');assert.ok(failedBuild.includes('SceneStopScopesTest$Fixture'));assert.ok(failedBuild.includes('NullPointerException'));const targetedStop=await readFile(join(dev,'logs/scene-stop-guards-targeted-final-20261012.log'),'utf8');assert.ok(targetedStop.includes('ℹ pass 21'));assert.ok(targetedStop.includes('ℹ fail 0'));assert.ok(log.includes('SceneStopPagingTest PASS slots=2 scenes=3'));assert.deepEqual(sceneStopReceipts,s.sceneStopReceipts);\nconst evidence=[];");
  source=source.replace("'scripts/verify-scene-stop-progress-documents.mjs']","'scripts/verify-scene-stop-progress-documents.mjs','scripts/verify-scene-stop-receipts.mjs','scripts/verify-scene-consumer-receipts.mjs']");
 }
 if(name==='capture-scene-consumers-api.mjs')source=source.replace("['SettableColorValue',['set(com.bitwig.extension.api.Color)']]","['SettableColorValue',['set(com.bitwig.extension.api.Color)']],['Track',['stop()']]");
 await writeFile(join(root,'scripts',name.replace('scene-consumers','scene-stop')),source);
}
