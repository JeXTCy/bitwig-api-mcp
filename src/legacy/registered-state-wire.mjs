import {errorResult} from './error-contract-errors.mjs';
// All native receipt fields are exactly reconstructible; duplicate maps indexed.
const format='registered_state_canonical_pages_v1';
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const aliasKeys=new Set(['arranger','transport','arrangerClip','window','master','data','state']);
// The HTTP layer keeps its independent 8 MiB limit. Leave room for its envelope.
export const STATUS_TOOL_WIRE_BUDGET=7*1024*1024-4096;
const legacyToolWireLimit=8*1024*1024-1024;
const bundle=result=>({content:[{type:'text',text:JSON.stringify(result)}],structuredContent:result,isError:result.success===false});
const wireBytes=result=>Buffer.byteLength(JSON.stringify(result));
export function registeredStateToolResult(result){
 const normal=bundle(result);
 if(!result?.sections||!Array.isArray(result.pages)||!result.coverage?.requestedPrefixes||wireBytes(normal)<=legacyToolWireLimit)return normal;
 let compact;
 try{compact=bundle(canonicalRegisteredState(result));}catch{/* Retain explicit failure when lossless reconstruction is unavailable. */}
 if(compact&&wireBytes(compact)<=STATUS_TOOL_WIRE_BUDGET)return compact;
 const preserved={};
 for(const k of ['executed','executionUnknown','executionUncertain','guardExecutionUnknown','getterExecutionUnknown','clipSettingsWritesUncertain','writesUncertainUntilReload','noAutomaticRetry','projectIdentity','extensionScope','coverage','atomic','selectionChanged','bankPagingChanged','navigationScope','auditError'])if(Object.hasOwn(result,k))preserved[k]=result[k];
 for(const k of ['bindingContextReadEvidence','getterReadEvidence'])if(typeof result[k]?.executionUnknown==='boolean')preserved[k]={executionUnknown:result[k].executionUnknown};
 const sourceError=typeof result.error?.code==='string'&&/^[A-Z][A-Z0-9_]{0,95}$/.test(result.error.code)?result.error.code:null;
 const failure=errorResult({...preserved,success:false,verified:false,state:result.success===false&&typeof result.state==='string'?result.state:'REGISTERED_STATE_RESPONSE_LIMIT_EXCEEDED',responseDataComplete:false,responseErrorCode:'REGISTERED_STATE_RESPONSE_LIMIT_EXCEEDED',sourceSnapshotVerified:result.verified===true,sourceErrorCode:sourceError,error:{code:sourceError??'REGISTERED_STATE_RESPONSE_LIMIT_EXCEEDED',message:'Vollständige Statusdaten überschreiten auch nach verlustfreier Darstellung das Antwortbudget; ursprünglicher Fehlercode bleibt erhalten.',solution:'Begrenzte session_snapshot-Fenster anhand der angegebenen Prefixe einzeln lesen, sofern der Scope sicher ist; keine Mutation wiederholen.'}},{requestId:result.requestId});
 return bundle(failure);
}
export function canonicalRegisteredState(result){
 if(!result?.sections||!Array.isArray(result.pages)||!result.coverage?.requestedPrefixes)return result;
 const output={...result},aliases={},sections={};
 for(const [name,section] of Object.entries(result.sections)){
  const {data,entries,pages,...metadata}=section;
  if(!Array.isArray(entries)||!Array.isArray(pages))throw Error('UNSUPPORTED_SECTION');
  const pageIndices=pages.map(page=>{const index=result.pages.findIndex(p=>same(p,page));if(index<0)throw Error('PAGE_REFERENCE_MISSING');return index;});
  const nativeData=Object.assign({},...pages.map(p=>p.result.data));
  const nativeEntries=pages.flatMap(p=>p.result.entries??[]);
  if(!same(data,nativeData)||!same(entries,nativeEntries))throw Error('SECTION_CANNOT_BE_RECONSTRUCTED_LOSSLESSLY');
  sections[name]={...metadata,pageIndices};
  for(const [key,value] of Object.entries(result))if(aliasKeys.has(key)&&value&&typeof value==='object'&&!Array.isArray(value)&&same(value,data)){aliases[key]=name;delete output[key];}
 }
 output.sections=sections;
 output.pages=result.pages.map(page=>{
  const {data,...receipt}=page.result;
  if(data===undefined)return page;
  const reconstructed=Object.fromEntries((receipt.entries??[]).filter(e=>e.verified===true).map(e=>[e.target,e.sample]));
  if(!same(data,reconstructed))throw Error('NATIVE_PAGE_DATA_CANNOT_BE_RECONSTRUCTED');
  return {...page,result:receipt,dataRepresentation:'verified_entry_samples'};
 });
 output.representation={format,sectionDataSource:'reconstructed_pages[index].result.data',sectionEntriesSource:'pages[index].result.entries',aliases,lossless:true,nativeReceiptsUnmodified:false,nativeReceiptsReconstructibleExactly:true};
 return output;
}
export function expandCanonicalRegisteredState(result){
 if(result?.representation?.format!==format)return result;
 if(result.representation.lossless!==true||result.representation.nativeReceiptsReconstructibleExactly!==true||!Array.isArray(result.pages)||result.pages.length>64||!result.sections||Object.keys(result.sections).length>8)throw Error('INVALID_CANONICAL_STATUS');
 const {representation,...output}=result,sections={};
 const restoredPages=result.pages.map(page=>{
  if(page.dataRepresentation!=='verified_entry_samples')return page;
  const {dataRepresentation,...restored}=page;
  restored.result={...page.result,data:Object.fromEntries((page.result.entries??[]).filter(e=>e.verified===true).map(e=>[e.target,e.sample]))};
  return restored;
 });
 output.pages=restoredPages;
 for(const [name,section] of Object.entries(result.sections)){
  const {pageIndices,...metadata}=section;
  if(!Array.isArray(pageIndices)||pageIndices.length>64||new Set(pageIndices).size!==pageIndices.length)throw Error('INVALID_PAGE_REFERENCES');
  const pages=pageIndices.map(i=>{if(!Number.isSafeInteger(i)||i<0||!restoredPages[i])throw Error('INVALID_PAGE_REFERENCE');return restoredPages[i];});
  sections[name]={...metadata,data:Object.assign({},...pages.map(p=>p.result.data)),entries:pages.flatMap(p=>p.result.entries??[]),pages};
 }
 output.sections=sections;
 for(const [alias,name] of Object.entries(representation.aliases)){if(!aliasKeys.has(alias)||!Object.hasOwn(sections,name))throw Error('INVALID_SECTION_ALIAS');output[alias]=sections[name].data;}
 return output;
}
