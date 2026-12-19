import {readFile,writeFile} from 'node:fs/promises';
let text=await readFile(new URL('document-later-readback-candidate.mjs',import.meta.url),'utf8');
const end=text.indexOf('const runtime=');if(end<0)throw Error('Dokumentationspräfix fehlt.');text=text.slice(0,end);
text=text.replaceAll('LATER_READBACK_CANDIDATE','SCENE_NAME_CANDIDATE').replaceAll('build.nodeTests!==227','build.nodeTests!==230').replaceAll('length!==13','length!==14').replaceAll('build.laterReadbackJavaChecks!==27','build.sceneNameJavaChecks!==39').replaceAll('build.sourceFilesPlusLock!==89','build.sourceFilesPlusLock!==91').replaceAll('LaterReadback.java','SceneNameScope.java').replaceAll('LaterReadbackTest.java','SceneNameScopeTest.java').replaceAll('drafts/later-readback','drafts/scene-name');
const anchor="['SceneNameScopeTest.java','extension/src/test/java/de/jextcy/bitwigmcp/SceneNameScopeTest.java']";
if(text.split(anchor).length!==2)throw Error('Draft-Paritätsanker fehlt.');text=text.replace(anchor,anchor+",['scene-name-http.test.mjs','test/scene-name-http.test.mjs']");
await writeFile(new URL('document-scene-name-candidate.mjs',import.meta.url),text+await readFile(new URL('../drafts/scene-name/document-body.mjs',import.meta.url),'utf8'));console.log('Scene-Dokumentation aus geprüftem Basispräfix und eigenem Inhalt vorbereitet.');
