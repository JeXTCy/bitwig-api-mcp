import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex');
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const release=await json(join(root,'docs/CURRENT_RELEASE.json')),docProof=await json(join(root,'docs/CURRENT_RELEASE_REQUIRED_DOCUMENTATION_VERIFICATION.json'));
const p=join(release.releaseDirectory,'scripts/docs.mjs'),before=await readFile(p,'utf8');
const wrong='Streamable HTTP (stateless, JSON response mode)',right='Streamable HTTP mit MCP-Sitzungen (Produktion); stateless nur für separate Test-Fixtures';
assert.equal(before.split(wrong).length,2);const after=before.replace(wrong,right);
const backup=join(docProof.backupDirectory,'scripts/docs.mjs');await mkdir(resolve(backup,'..'),{recursive:true});await writeFile(backup,before,{flag:'wx'});assert.equal(sha(await readFile(backup)),sha(before));
const check=join(root,'checks/required-doc-generator-'+randomUUID());
async function fixture(label,source){
 const dir=join(check,label);await mkdir(join(dir,'src'),{recursive:true});await mkdir(join(dir,'scripts'));
 for(const n of ['send-bank-schema.mjs','parameter-reset-schema.mjs','cue-marker-schema.mjs','device-preset-schema.mjs','browser-control-schema.mjs'])await writeFile(join(dir,'src',n),`export * from ${JSON.stringify(pathToFileURL(join(release.releaseDirectory,'src',n)).href)};\n`);
 await writeFile(join(dir,'src/server.mjs'),`export {definitions} from ${JSON.stringify(pathToFileURL(release.serverEntrypoint).href)};\nexport const ROOT=${JSON.stringify(dir)};\n`);
 const zod=pathToFileURL(join(release.releaseDirectory,'node_modules/zod/index.js')).href;
 await writeFile(join(dir,'scripts/docs.mjs'),source.replace("from 'zod'",`from ${JSON.stringify(zod)}`));
 execFileSync(process.execPath,[join(dir,'scripts/docs.mjs')],{cwd:dir,stdio:'pipe'});
 return {tools:await readFile(join(dir,'docs/MCP_TOOLS.md'),'utf8'),examples:await readFile(join(dir,'docs/EXAMPLES.md'),'utf8')};
}
const negative=await fixture('before',before),positive=await fixture('after',after);
assert.ok(negative.tools.includes(wrong));assert.ok(positive.tools.includes(right));assert.ok(!positive.tools.includes(wrong));
const body=s=>s.slice(s.indexOf('## bitwig_'));assert.equal(body(negative.tools),body(positive.tools));assert.equal(negative.examples,positive.examples);
assert.equal([...positive.tools.matchAll(/^## bitwig_/gm)].length,release.tools);
const {definitions}=await import(pathToFileURL(release.serverEntrypoint));const {z}=await import(pathToFileURL(join(release.releaseDirectory,'node_modules/zod/index.js')));
const examples=[...positive.examples.matchAll(/```json\n([\s\S]*?)\n```/g)].map(m=>JSON.parse(m[1]));assert.equal(examples.length,release.examples);
for(const e of examples){const d=definitions.find(d=>d.name===e.params.name);assert.ok(d);assert.equal(z.object(d.schema).safeParse(e.params.arguments).success,true);}
assert.equal(sha(await readFile(p)),sha(before));await writeFile(p,after);
execFileSync(process.execPath,['--check',p],{stdio:'pipe'});execFileSync(process.execPath,[join(root,'scripts/check-current-release.mjs')],{stdio:'pipe'});
const report={timestamp:new Date().toISOString(),status:'CURRENT_RELEASE_DOC_GENERATOR_TRANSPORT_FIX_VERIFIED',buildId:release.buildId,path:p,beforeSha256:sha(before),afterSha256:sha(after),backup,fixtureDirectory:check,oldStatelessProductionClaimReproduced:true,newSessionDescriptionVerified:true,toolDescriptionAndSchemaBodiesUnchanged:true,tools:release.tools,exampleBodiesUnchanged:true,schemaValidatedExamples:examples.length,sourceBuildUnchanged:true,installedArchiveUnchanged:sha(await readFile(release.extensionDestination))===release.archiveSha256,existingServerRestarted:false,nativeBitwigWrites:0,scope:'One documentation template correction, actual before/after generator execution in isolated directories using actual selected tool definitions and schema validation. No production runtime source or Java/archive change.'};
await writeFile(join(root,'docs/CURRENT_RELEASE_DOC_GENERATOR_VERIFICATION.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify({status:report.status,tools:report.tools,examples:report.schemaValidatedExamples,sourceBuildUnchanged:true}));
