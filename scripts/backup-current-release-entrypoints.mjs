import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import {resolve,join} from 'node:path';
const root=resolve(import.meta.dirname,'..'),directory=join(root,'docs/current-release-entrypoint-backups',randomUUID());await mkdir(directory,{recursive:true});
const entries=[];
for(const path of ['README.md','package.json','build.ps1','install.ps1','start-test.ps1','test-bitwig-mcp.ps1']){const data=await readFile(join(root,path));await writeFile(join(directory,path),data);entries.push({path,sha256:createHash('sha256').update(data).digest('hex')});}
await writeFile(join(root,'docs/CURRENT_RELEASE_ENTRYPOINT_BACKUP.json'),JSON.stringify({timestamp:new Date().toISOString(),directory,entries},null,2)+'\n');console.log('ROOT_ENTRYPOINTS_BACKED_UP');
