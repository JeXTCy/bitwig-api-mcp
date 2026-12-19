import assert from'node:assert/strict';import{readFile,writeFile,mkdir}from'node:fs/promises';import{resolve}from'node:path';import{pathToFileURL}from'node:url';import{createHash}from'node:crypto';
const out=resolve('drafts/opencode-gap-dispatch-20261020'),original=await readFile('scripts/staged-cc53b7-focus-safe-server.mjs','utf8');let next=original;
const old='...(publishStrictInput ? { publishedInputSchema: z.object(schema).strict() } : {})';assert.equal(next.split(old).length,2);
next=next.replace(old,"...(name==='bitwig_insert_device'?{publishedInputSchema:z.object(publishObjectUnionFields(schema,['source']))}:publishStrictInput ? { publishedInputSchema: z.object(schema).strict() } : {})");
const rootLine=/export const ROOT = [^;]+;/;assert.ok(rootLine.test(next));next=next.replace(rootLine,'export const ROOT = '+JSON.stringify(resolve(out,'runtime'))+';');
next='// Candidate Node endpoint: own build metadata, focus fix and explicit object source.\nimport {publishObjectUnionFields} from '+JSON.stringify(pathToFileURL(resolve('src/model-object-schema.mjs')).href)+';\n'+next;
await writeFile(resolve(out,'server.mjs'),next,{flag:'wx'});await mkdir(resolve(out,'runtime'));
await writeFile(resolve(out,'NODE_MANIFEST.json'),JSON.stringify({timestamp:new Date().toISOString(),parent:'scripts/staged-cc53b7-focus-safe-server.mjs',parentSha256:createHash('sha256').update(original).digest('hex'),serverSha256:createHash('sha256').update(next).digest('hex'),helpers:['src/track-focus.mjs','src/model-object-schema.mjs','src/explicit-object-union.mjs'],nativeCalls:0,installed:false},null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:'ACTUAL_SDK_SCHEMA_ADAPTER_IN_CANDIDATE_NODE_ENDPOINT_STAGED',installed:false}));
