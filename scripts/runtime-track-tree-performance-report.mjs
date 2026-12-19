import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {readFile,writeFile} from 'node:fs/promises';
import {equivalentContent} from '../src/tracks.mjs';
const root=new URL('../',import.meta.url),j=JSON.parse(await readFile(new URL('logs/track-tree-performance-journal.json',root),'utf8')),client=new Client({name:'track-tree-performance-final-readback',version:'0.1.0'});
const compact=t=>Object.fromEntries(['id','name','type','volume','pan','mute','solo','arm'].map(k=>[k,t[k]]));
try{
 await client.connect(new StreamableHTTPClientTransport(new URL('http://127.0.0.1:8875/mcp')));
 const call=async(name,args={})=>{const r=await client.callTool({name,arguments:args},undefined,{timeout:240000});return r.structuredContent||JSON.parse(r.content[0].text);},read=async path=>{const r=await call('bitwig_api_read',{path});if(!r.success||!r.verified)throw new Error('Finaler Read nicht bestätigt: '+path);return r.value;};
 const actual=await call('bitwig_list_tracks'),health=await fetch('http://127.0.0.1:8875/health').then(r=>r.json()),labels=['roots-41-a','roots-41-b','roots-41-c'],full=j.snapshots[labels[0]],samples=labels.map(label=>({label,durationMs:j.snapshotDurationsMs?.[label],snapshot:j.snapshots[label],buildId:j.snapshotBuilds?.[label]})),limit=j.snapshots['roots-node-limit'],depth=j.snapshots['roots-depth-zero'],expectedIds=[...j.before.tracks,...j.owned].map(t=>t.id).sort();
 const checks={
  allThreeReadsComplete:samples.every(s=>s.snapshot?.success===true&&s.snapshot.verified===true&&s.snapshot.complete===true),
  fortyOneRegularTracks:samples.every(s=>s.snapshot?.visitedTracks===41&&s.snapshot.flatTrackCount===41&&s.snapshot.tree.length===41),
  exactIdCoverage:samples.every(s=>equivalentContent(s.snapshot?.tree?.map(t=>t.id).sort(),expectedIds)),
  observedRootParents:samples.every(s=>s.snapshot?.tree?.every(t=>t.depth===0&&t.parentTrackId===null&&t.observedParentTrackId===j.before.master.id)),
  allObservedValuesConsistent:samples.every(s=>equivalentContent(s.snapshot?.tree?.map(compact),full?.tree?.map(compact))),
  rootPagingOver32:full?.tree?.length>32,
  equalNamesKeepDistinctIds:full?.tree?.filter(t=>t.name==='Bass').length===38&&new Set(full?.tree?.map(t=>t.id)).size===41,
  cursorAndRootViewportRestored:labels.every(label=>j.navigationReadbacks?.[label]?.restored===true),
  explicitNodeLimit:limit?.success===true&&limit.verified===false&&limit.complete===false&&limit.visitedTracks===2&&limit.limits.some(l=>l.reason==='NODE_LIMIT'),
  depthZeroCompleteWithoutChildren:depth?.success===true&&depth.verified===true&&depth.complete===true&&depth.visitedTracks===41,
  actionGuard:j.checks.actionGuard===true,
  actionDryRun:j.checks.groupDry===true,
  ownIdsAbsent:actual.success===true&&actual.verified===true&&!actual.tracks.some(t=>j.owned.some(o=>o.id===t.id)),
  baselineIndependent:actual.success===true&&equivalentContent(actual.tracks.map(compact),j.before.tracks.map(compact))&&equivalentContent(compact(actual.master),compact(j.before.master)),
  finalTree:j.finalTree?.verified===true&&j.finalTree.flatTrackCount===3,
  layoutRestored:await read('application.panelLayout')===j.uiBefore.layout,
  shownRootGroupUnchanged:await read('project.getShownTopLevelTrackGroup.channelId')===j.uiBefore.shownGroupId,
  projectAndStopped:await read('application.projectName')==='New 1'&&await read('transport.isPlaying')===false,
  currentBuild:health.bitwigConnected===true&&health.buildMatches===true&&samples.every(s=>s.buildId===health.state?.buildId),
  allMutationResultsRecorded:j.actions.every(a=>a.result!==undefined),
  bothLateCreateIdsRecovered:j.stages['recover-late-id']?.completed===true&&j.stages['recover-second-late-id']?.completed===true&&j.owned.filter(t=>t.recoveredAfterFailedReadback===true).length===2
 };
 const durations=samples.map(s=>s.durationMs).sort((a,b)=>a-b),report={timestamp:new Date().toISOString(),testedBuildId:health.state?.buildId,status:Object.values(checks).every(v=>v===true)?'LIVE_TRACK_TREE_ROOT_PERFORMANCE_PASS':'INCOMPLETE',checks,expectedChecks:Object.keys(checks),scope:'41 reguläre Root-Tracks in New 1: 38 eigene temporäre Audio-Bass-Tracks sowie ursprüngliche Instrument-/Audio-/Effect-Tracks; drei vollständige native Hierarchie-Reads mit unabhängigen Track-/Parent-Guards, ID-/Name-/Typ-/Mixerinventur, Paging über 32, Cursor-/Root-Viewport-Restore, Knotenlimit und maxDepth=0 ohne Kinder. Nur eigene IDs entfernt; ursprüngliche Mixer-/Arm-/Masterwerte, gestoppter Transport, Panel-Layout ARRANGE und angezeigte Root-Group separat bestätigt.',trackCount:41,rootCount:41,ownTracksRemoved:j.owned.length,fullReadDurationsMs:samples.map(({label,durationMs})=>({label,durationMs})),durationSummaryMs:{minimum:durations[0],median:durations[1],maximum:durations[2]},historicalComparison:{report:'RUNTIME_TRACK_TREE.json',testedBuildId:'0a9641d4c30ef5e8bdcdf4818b66db615c4b04c84d20164869550c26dfb6dded',durationMs:87270,comparable:false,reason:'Frühere 41-Track-Struktur enthält zwei verschachtelte Groups und 19 Kinder. Aktuell nur 41 Roots; kein gleicher Benchmark und keine daraus abgeleitete Beschleunigungsrate.'},failedAttempts:['Create Group Track wurde in ARRANGE, nach TrackHeader-Fokus und in MIX ausgeführt, erzeugte jeweils keine neue Channel-ID. Kein Group-Create-Erfolg behauptet.','Zwei Audio-Create-Aufrufe erzeugten je einen Track, dessen Paging-Readback zunächst fehlschlug. Beide später eindeutigen zusätzlichen Audio-IDs gegen ursprüngliche und bereits journalisierte IDs separat gelesen, vor weiterer Mutation journalisiert, benannt und bei Cleanup entfernt. Kein Create wiederholt.'],limitations:['Aktueller Build an verschachtelten Groups und Child-Paging noch nicht live erneut geprüft; historische Group-Abnahme bleibt datiert.','Drei sequenzielle Messungen einer begrenzten Root-Struktur; kein Audio-/Parallelitäts-/Langzeit-Lasttest und keine garantierte Reaktionszeit.','Panel-Layout und angezeigter Root-Group-Wert native rückgelesen; keine visuelle/akustische, vollständige UI-/Undo-/Arranger-/Routing-/Plugin-State- oder Disk-Abnahme.','Kein atomarer Snapshot; geänderte Guard-Werte verhindern Bestätigung. Der neue Nachlesezweig wurde gezielt im Mock geprüft; der anschließende Live-Lauf erzeugte keinen erneuten Setter-Timeout. Verzögertes Paging bleibt eine offene Langzeit-Stabilitätsfrage.']};
 await writeFile(new URL('docs/RUNTIME_TRACK_TREE_PERFORMANCE.json',root),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));if(report.status!=='LIVE_TRACK_TREE_ROOT_PERFORMANCE_PASS')process.exitCode=1;
}finally{await client.close();}
