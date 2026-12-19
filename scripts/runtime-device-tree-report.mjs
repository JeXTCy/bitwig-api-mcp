import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {readFile,writeFile} from 'node:fs/promises';
const journal=JSON.parse(await readFile(new URL('../logs/device-tree-journal.json',import.meta.url),'utf8'));
const previous=JSON.parse(await readFile(new URL('../docs/RUNTIME_DEVICE_TREE.json',import.meta.url),'utf8').catch(()=>'null'));
const client=new Client({name:'device-tree-final-readback',version:'0.1.0'});
try{
 await client.connect(new StreamableHTTPClientTransport(new URL('http://127.0.0.1:8875/mcp')));
 const response=await client.callTool({name:'bitwig_list_device_tree',arguments:{track:{id:journal.before.tracks[0].id}}});
 const empty=response.structuredContent||JSON.parse(response.content[0].text);
 const health=await fetch('http://127.0.0.1:8875/health').then(r=>r.json());
 // A later empty-track read cannot move historical fixture evidence to a new build.
 if(previous?.status==='LIVE_DEVICE_TREE_PASS'&&previous.testedBuildId!==health.state?.buildId)throw new Error('Historische Fixture-Abnahme behalten; neue Fixtures separat auf aktuellem Build prüfen.');
 const report={timestamp:new Date().toISOString(),testedBuildId:health.state?.buildId,status:'INCOMPLETE',checks:{...journal.verification,emptyTrackAfterCleanup:empty.success&&empty.complete&&empty.visitedDevices===0,ownedTrackRemoved:journal.cleanup?.removed===true,baselineRestored:journal.cleanup?.baseline===true,connectedBuildMatches:health.bitwigConnected&&health.buildMatches},inventory:journal.tree?.tree.map(t=>({name:t.name,depth:t.depth,containers:t.containers.map(c=>({kind:c.kind,name:c.name,deviceCount:c.deviceCount})),children:t.children.map(c=>({name:c.name,depth:c.depth,children:c.children.map(d=>({name:d.name,depth:d.depth,parameterCount:d.parameters?.length}))}))})),note:'Echte native FX-Layer-Verschachtelung, EQ+ in Tiefe 2, Reverb-Slots, gezielte Auswahl und Device-Enable-Readback/Restore. Nur eigene Testinhalte in New 1; keine vollständige Plugin-/Drum-/Performance-Abnahme.'};
 report.drumInventory={padCount:journal.drums?.tree[0].containers.filter(c=>c.kind==='pad').length,complete:journal.drums?.complete,populatedPadChainsVerified:false};
 const {nestedEqParameters,...booleans}=report.checks;report.status=nestedEqParameters===50&&Object.values(booleans).every(v=>v===true)?'LIVE_DEVICE_TREE_PASS':'INCOMPLETE';
 await writeFile(new URL('../docs/RUNTIME_DEVICE_TREE.json',import.meta.url),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));if(report.status!=='LIVE_DEVICE_TREE_PASS')process.exitCode=1;
}finally{await client.close();}
