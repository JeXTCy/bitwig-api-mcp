import {Client} from '@modelcontextprotocol/sdk/client/index.js';import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';import {readFile,writeFile} from 'node:fs/promises';
const file=new URL('../logs/track-copy-journal.json',import.meta.url),journal=JSON.parse(await readFile(file,'utf8')),client=new Client({name:'owned-browser-diagnostic',version:'0.1.0'});
const call=async(name,args={})=>{const r=await client.callTool({name,arguments:args},undefined,{timeout:180000});return r.structuredContent;};
async function record(name,args){const a={name,args,submittedAt:new Date().toISOString(),result:null};journal.actions.push(a);await writeFile(file,JSON.stringify(journal,null,2)+'\n');a.result=await call(name,args);await writeFile(file,JSON.stringify(journal,null,2)+'\n');return a.result;}
try{await client.connect(new StreamableHTTPClientTransport(new URL('http://127.0.0.1:8875/mcp')));
 if((await call('bitwig_api_read',{path:'application.projectName'})).value!=='New 1'||(await call('bitwig_api_read',{path:'cursorTrack.channelId'})).value!==journal.types.instrument.sourceId||(await call('bitwig_api_read',{path:'popupBrowser.exists'})).value!==true)throw new Error('Eigene Browser-Sitzung nicht bestätigt.');
 if(process.argv[2]==='category-page'){console.log(JSON.stringify(await record('bitwig_api_set_value',{path:'browserFilters.category.scrollPosition',value:16,expectedCurrent:0})));}
 if(process.argv[2]==='category-eq'){
  if((await call('bitwig_api_read',{path:'browserFilters.category.scrollPosition'})).value!==16||(await call('bitwig_api_read',{path:'browserFilters.category.4.name'})).value!=='EQ')throw new Error('EQ-Filter nicht bestätigt.');
  console.log(JSON.stringify(await record('bitwig_api_set_value',{path:'browserFilters.category.4.isSelected',value:true,expectedCurrent:false})));
  console.log(JSON.stringify(await call('bitwig_browser_search',{query:'EQ+',limit:128})));
 }
 if(process.argv[2]==='location-devices'){
  if((await call('bitwig_api_read',{path:'browserFilters.location.6.name'})).value!=='Devices'||(await call('bitwig_api_read',{path:'browserFilters.location.scrollPosition'})).value!==0)throw new Error('Devices-Ort nicht bestätigt.');
  console.log(JSON.stringify(await record('bitwig_api_set_value',{path:'browserFilters.location.6.isSelected',value:true,expectedCurrent:false})));
  console.log(JSON.stringify(await call('bitwig_browser_search',{query:'EQ+',limit:128})));
 }
 if(process.argv[2]==='clear-category'){
  if((await call('bitwig_api_read',{path:'browserFilters.category.0.name'})).value!=='Alle Kategorien')throw new Error('Wildcard-Kategorie nicht bestätigt.');
  console.log(JSON.stringify(await record('bitwig_api_set_value',{path:'browserFilters.category.0.isSelected',value:true,expectedCurrent:false})));
  console.log(JSON.stringify(await call('bitwig_browser_search',{query:'',limit:128})));
 }
 if(process.argv[2]==='audio-effects'){
  if((await call('bitwig_api_read',{path:'browserFilters.deviceType.1.name'})).value!=='Audioeffekt')throw new Error('Audioeffekt nicht bestätigt.');
  console.log(JSON.stringify(await record('bitwig_api_set_value',{path:'browserFilters.deviceType.1.isSelected',value:true,expectedCurrent:false})));
  console.log(JSON.stringify(await call('bitwig_browser_search',{query:'EQ+',limit:128})));
 }
 const result=await call('bitwig_get_session_snapshot',{prefix:'browserFilters.category.'});console.log(JSON.stringify(Object.fromEntries(Object.entries(result.data).filter(([key])=>/\.name$|\.itemCount$|\.scrollPosition$/.test(key)).map(([key,data])=>[key,data.value])),null,2));
 if(process.argv[2]==='locations'){const names=[];for(let i=0;i<16;i++)names.push({index:i,value:(await call('bitwig_api_read',{path:`browserFilters.location.${i}.name`})).value});console.log(JSON.stringify(names));}
 if(process.argv[2]==='filters'){const names=[];for(const bank of ['deviceType','tag','fileType','creator']){const count=(await call('bitwig_api_read',{path:`browserFilters.${bank}.itemCount`})).value;for(let i=0;i<Math.min(16,count);i++)names.push({bank,index:i,name:(await call('bitwig_api_read',{path:`browserFilters.${bank}.${i}.name`})).value,selected:(await call('bitwig_api_read',{path:`browserFilters.${bank}.${i}.isSelected`})).value});}console.log(JSON.stringify(names));}
}finally{await client.close();}
