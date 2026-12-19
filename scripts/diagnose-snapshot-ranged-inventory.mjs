import {readFile,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..'),load=async p=>JSON.parse(await readFile(join(root,p),'utf8'));
const before=await load('release-candidates/send-value-20261010/docs/api-inventory.json'),after=await load('release-candidates/snapshot-ranged-20261010/docs/api-inventory.json'),baseline=await load('release-candidates/snapshot-ranged-20261010/docs/debug-state-base-contract.json');
const oldNormalize=v=>{const{generatedAt,...rest}=v;return{...rest,methods:rest.methods.map(m=>({...m,...(Array.isArray(m.reflectedMethods)?{reflectedMethods:[...m.reflectedMethods].sort((a,b)=>a.signature.localeCompare(b.signature))}:{})}))};};
const sha=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const diffs=[];function diff(a,b,p=''){if(JSON.stringify(a)===JSON.stringify(b))return;if(!a||!b||typeof a!=='object'||typeof b!=='object'){diffs.push({path:p,before:a,after:b});return;}for(const k of new Set([...Object.keys(a),...Object.keys(b)]))diff(a[k],b[k],p+'.'+k);}
diff(oldNormalize(before),oldNormalize(after));
const report={timestamp:new Date().toISOString(),baseline:baseline.inventoryContractSha256,beforeSha:sha(oldNormalize(before)),afterSha:sha(oldNormalize(after)),differences:diffs};
await writeFile(join(root,'docs/SNAPSHOT_RANGED_INVENTORY_DIAGNOSIS.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({...report,differences:diffs.slice(0,20),differenceCount:diffs.length},null,2));
