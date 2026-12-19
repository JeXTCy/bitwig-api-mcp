import assert from 'node:assert/strict';
import {readFile, writeFile} from 'node:fs/promises';
import {resolve, join, dirname, relative} from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';

const root=resolve(import.meta.dirname,'..'),reference=join(root,'research/beat-twin');
const base=join(root,'builds/beat-twin-playground-validation-20261014'),workspace=join(base,'workspace');
const sha=b=>createHash('sha256').update(b).digest('hex');
const read=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const catalog=await read(join(root,'docs/REFERENCE_DOCUMENTATION_COUNTS_REVIEW_20261014.json'));
assert.equal(catalog.files.length,369);
assert.ok(!catalog.files.some(f=>/(^|\/)\.pnpmfile\.[cm]?js$/.test(f.path)));
for(const f of catalog.files){assert.equal(sha(await readFile(join(reference,f.path))),f.sha256);assert.equal(sha(await readFile(join(workspace,f.path))),f.sha256);}
const guardEvidence=join(root,'docs/REFERENCE_FINAL_INVENTORY_NETWORK_GUARD_FINAL_20261014.jsonl');
await writeFile(guardEvidence,'',{flag:'wx'});
const env=Object.fromEntries(['Path','PATH','SystemRoot','WINDIR','TEMP','TMP','ComSpec','PATHEXT'].filter(k=>process.env[k]).map(k=>[k,process.env[k]]));
Object.assign(env,{NPM_CONFIG_USERCONFIG:join(base,'empty-user.npmrc'),NPM_CONFIG_GLOBALCONFIG:join(base,'empty-global.npmrc'),NPM_CONFIG_IGNORE_SCRIPTS:'true',BT_REFERENCE_NETWORK_EVIDENCE:guardEvidence,NODE_OPTIONS:'--import='+pathToFileURL(join(root,'scripts/reference-playground-network-guard.mjs')).href});
const pnpm=join(base,'tools/node_modules/pnpm/bin/pnpm.cjs');
const args=['--recursive','--include-workspace-root','list','--lockfile-only','--json','--depth','Infinity'];
const result=spawnSync(process.execPath,[pnpm,...args],{cwd:workspace,env,encoding:'utf8',windowsHide:true,timeout:30000,maxBuffer:32*1024*1024});
assert.equal(result.status,0,'PNPM_LOCKFILE_PARSE_FAILED');
const projects=JSON.parse(result.stdout);assert.equal(projects.length,16);
const treePath=join(root,'docs/REFERENCE_FINAL_INVENTORY_LOCK_GRAPH_FINAL_20261014.json');
await writeFile(treePath,result.stdout,{flag:'wx'});
const direct=[],resolvedPeers=[];let manifestEdges=0;const resolved=new Set();
const visit=node=>{if(!node||typeof node!=='object')return;if(node.from&&node.version)resolved.add(node.from+'@'+node.version);for(const [k,v]of Object.entries(node))if(k!=='path'&&v&&typeof v==='object'){if(Array.isArray(v))v.forEach(visit);else{if(v.version)visit(v);else Object.values(v).forEach(visit);}}};
for(const project of projects){
  const importer=relative(workspace,project.path).replaceAll('\\','/')||'.';
  const manifest=await read(join(project.path,'package.json'));
  assert.equal(project.name,manifest.name);
  const dependencies=[];
  for(const group of ['dependencies','devDependencies','optionalDependencies']){
    const declarations=manifest[group]??{},actual=project[group]??{};
    const extras=Object.keys(actual).filter(name=>!Object.hasOwn(declarations,name));for(const name of extras){assert.equal(group,'dependencies');assert.ok(Object.hasOwn(manifest.peerDependencies??{},name));resolvedPeers.push({importer,name,specifier:manifest.peerDependencies[name],resolvedVersion:actual[name].version,optional:manifest.peerDependenciesMeta?.[name]?.optional===true});}assert.deepEqual(Object.keys(actual).filter(name=>!extras.includes(name)).sort(),Object.keys(declarations).sort(),importer+':'+group);
    for(const [name,specifier]of Object.entries(declarations)){
      const entry=actual[name];assert.equal(entry.from,name);assert.ok(typeof entry.version==='string'&&entry.version.length>0);
      dependencies.push({group,name,specifier,resolvedVersion:entry.version});manifestEdges++;
    }
    Object.values(actual).forEach(visit);
  }
  direct.push({importer,name:project.name,manifestSha256:sha(await readFile(join(project.path,'package.json'))),dependencies});
}
const lockText=await readFile(join(reference,'pnpm-lock.yaml'),'utf8');
const sections={};let current=null;
for(const line of lockText.split(/\r?\n/)){const top=/^([a-zA-Z][\w-]*):/.exec(line);if(top){current=top[1];sections[current]=[];}else if(current&&/^  \S/.test(line))sections[current].push(line.trim());}
assert.equal(sections.importers.length,16);assert.ok(sections.packages.length>200);assert.ok(sections.snapshots.length>=sections.packages.length);
const integrityRows=[...lockText.matchAll(/resolution: \{integrity: (sha(?:256|384|512)-[A-Za-z0-9+/=]+)\}/g)];
assert.equal(integrityRows.length,sections.packages.length);
const req=createRequire(join(workspace,'node_modules/.pnpm/postcss@8.5.16/node_modules/postcss/package.json'));
const postcss=req('./lib/postcss.js');
const css=[];
for(const path of ['apps/playground/src/styles.css','apps/playground/src/instrument.css']){
  const bytes=await readFile(join(reference,path)),ast=postcss.parse(bytes.toString(),{from:path});
  let rules=0,declarations=0;const atRules=[],networkReferences=[];
  ast.walkRules(()=>rules++);ast.walkDecls(d=>{declarations++;if(/url\s*\(/i.test(d.value))networkReferences.push({line:d.source.start.line,property:d.prop});});
  ast.walkAtRules(a=>{atRules.push({name:a.name,params:a.params,line:a.source.start.line});if(a.name==='import')networkReferences.push({line:a.source.start.line,property:'@import'});});
  assert.deepEqual(networkReferences,[]);assert.ok(rules>10&&declarations>50);
  css.push({path,sha256:sha(bytes),rules,declarations,atRules,networkReferences,allNodesParsed:true,browserRendered:false,accessibilityVerified:false});
}
const logo=await readFile(join(reference,'Beat-Twin_logo.png'));
assert.equal(logo.subarray(0,8).toString('hex'),'89504e470d0a1a0a');assert.equal(logo.toString('ascii',12,16),'IHDR');
const events=(await readFile(guardEvidence,'utf8')).trim().split('\n').map(x=>JSON.parse(x));
assert.ok(events.length>0&&events.every(e=>e.kind==='network-guard-loaded'));
for(const f of catalog.files){assert.equal(sha(await readFile(join(reference,f.path))),f.sha256);assert.equal(sha(await readFile(join(workspace,f.path))),f.sha256);}
const report={status:'REFERENCE_FINAL_INVENTORY_LOCK_CSS_IMAGE_SOURCE_READBACK_PASS',timestamp:new Date().toISOString(),script:import.meta.filename,scriptSha256:sha(await readFile(import.meta.filename)),catalog:'docs/REFERENCE_DOCUMENTATION_COUNTS_REVIEW_20261014.json',catalogSha256:sha(await readFile(join(root,'docs/REFERENCE_DOCUMENTATION_COUNTS_REVIEW_20261014.json'))),sourceFilesUnchanged:369,copiedSourceFilesUnchanged:369,packageManager:{path:pnpm,sha256:sha(await readFile(pnpm)),version:'11.10.0',arguments:args,exitCode:result.status,lockfileOnly:true},lockfile:{path:'pnpm-lock.yaml',sha256:sha(Buffer.from(lockText)),lockfileVersion:'9.0',analysisScope:'Entire YAML parsed by original pnpm --lockfile-only; all 16 importer manifests and direct dependency keys checked, all package integrity entries inventoried. Remaining opaque resolution/snapshot data inspected structurally, not claimed as a human line-by-line read or vulnerability audit.',topLevelKeys:Object.keys(sections),importers:direct,manifestDependencyEdges:manifestEdges,resolvedPeers,packages:sections.packages.length,snapshots:sections.snapshots.length,integrityEntries:integrityRows.length,reachableResolvedNodes:resolved.size,graph:treePath,graphSha256:sha(await readFile(treePath))},css,logo:{path:'Beat-Twin_logo.png',sha256:sha(logo),width:logo.readUInt32BE(16),height:logo.readUInt32BE(20),visuallyInspectedThisTurn:true,usedAsRuntimeProof:false},guardEvidence,guardEvidenceSha256:sha(await readFile(guardEvidence)),guardEvents:events.length,networkAttempts:0,listenerAttempts:0,newOriginalTestExecutions:0,environmentSecretsInherited:false,lifecycleScriptsExecuted:false,packagesInstalled:false,referenceCheckoutModified:false,productChanged:false,nativeVerified:false};
await writeFile(join(root,'docs/REFERENCE_FINAL_INVENTORY_DIAGNOSIS_20261014.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:report.status,importers:direct.length,manifestDependencyEdges:manifestEdges,packages:report.lockfile.packages,snapshots:report.lockfile.snapshots,reachableResolvedNodes:resolved.size,css:css.map(v=>({path:v.path,rules:v.rules,declarations:v.declarations})),networkAttempts:0,nativeVerified:false}));
