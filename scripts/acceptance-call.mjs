import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {readFile,writeFile} from 'node:fs/promises';
const client=new Client({name:'bitwig-acceptance',version:'0.1.0'});
try {
 await client.connect(new StreamableHTTPClientTransport(new URL('http://127.0.0.1:8875/mcp')));
 const requests=JSON.parse(await readFile(process.argv[2],'utf8'));
 for(const request of requests){const response=await client.callTool(request);const result=response.structuredContent||JSON.parse(response.content[0].text);console.log(JSON.stringify({tool:request.name,result},null,2));if(request.output)await writeFile(request.output,JSON.stringify(result,null,2)+'\n');}
} finally {await client.close();}
