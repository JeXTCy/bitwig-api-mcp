import {readFileSync} from 'node:fs';
import {toolTestMap} from './full192-tool-test-map.mjs';

const evidenceKindByTestMapKind=new Map([
 ['API25','API25_PROXY'],
 ['HANDLER','NODE_HANDLER'],
 ['DISPATCH','MCP_DISPATCH'],
]);
const sourceCache=new Map();
const syntheticOnlyFixture=/\bsyntheticOnly\s*:\s*true\b/;

function references(value){
 return value.split(';').map(reference=>reference.trim()).filter(Boolean).map(reference=>{
  const separator=reference.indexOf(':');
  if(separator<1)throw new Error(`Invalid Full192 test reference: ${reference}`);
  return {kind:reference.slice(0,separator),file:reference.slice(separator+1)};
 });
}

function sourceContainsSyntheticOnlyFixture(file){
 if(!sourceCache.has(file))sourceCache.set(file,readFileSync(new URL('../'+file,import.meta.url),'utf8'));
 return syntheticOnlyFixture.test(sourceCache.get(file));
}

/**
 * Per-tool offline test evidence, not a behavior or Bitwig-success assessment.
 * API25 entries are proxy fixtures; Node and MCP entries describe test layers.
 * Synthetic references identify mapped sources containing the explicit flag;
 * they do not claim every case in a shared source uses that fixture.
 */
export const toolEvidenceMap=new Map([...toolTestMap].map(([name,value])=>{
 const refs=references(value);
 const evidenceKinds=[...new Set(refs.map(({kind})=>{
  const mapped=evidenceKindByTestMapKind.get(kind);
  if(!mapped)throw new Error(`Unknown Full192 test kind ${kind} for ${name}`);
  return mapped;
 }))].sort();
 const syntheticOnlyFixtureReferences=refs
  .filter(({file})=>sourceContainsSyntheticOnlyFixture(file))
  .map(({kind,file})=>`${kind}:${file}`);
 return [name,Object.freeze({
  evidenceKinds:Object.freeze(evidenceKinds),
  syntheticOnlyFixtureReferences:Object.freeze(syntheticOnlyFixtureReferences),
  nativeBitwigVerified:false,
  references:Object.freeze(refs.map(({kind,file})=>`${kind}:${file}`)),
 })];
}));
