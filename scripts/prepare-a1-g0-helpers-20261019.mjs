// Rebind proven helpers to a new candidate without altering historical files.
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const root=resolve(import.meta.dirname,'..');
const map={
 'controlled-g0-assessment-20261019.mjs':'a1-g0-assessment-20261019.mjs',
 'controlled-g0-collector-20261019.mjs':'a1-g0-collector-20261019.mjs',
 'controlled-g0-attempt-journal-20261019.mjs':'a1-g0-attempt-journal-20261019.mjs',
 'controlled-g0-journal-readback-20261019.mjs':'a1-g0-journal-readback-20261019.mjs',
 'controlled-g0-session-runner-20261019.mjs':'a1-g0-session-runner-20261019.mjs',
 'controlled-g0-mcp-adapter-20261019.mjs':'a1-g0-mcp-adapter-20261019.mjs',
 'controlled-host-scope-20261019.mjs':'a1-native-scope-20261019.mjs',
 'check-controlled-g0-mcp-sources-20261019.mjs':'check-a1-g0-sources-20261019.mjs'};
for(const [from,to]of Object.entries(map).slice(0,6)){
 let text=await readFile(resolve(root,'scripts',from),'utf8');for(const [a,b]of Object.entries(map))text=text.replaceAll('./'+a,'./'+b);
 if(to==='a1-g0-mcp-adapter-20261019.mjs')text=text.replace('catalog.tools.length !== 191','catalog.tools.length !== 192');
 await writeFile(resolve(root,'scripts',to),text,{flag:'wx'});
}
console.log('Six A1 G0 helpers rebound; historical source bytes preserved, no native action.');
