// Decode the outer domain receipt only. Nested successful subreceipts cannot
// turn an outer failure into success. No assistant/reasoning text is inspected.
export function decodeDomainResult(value,depth=0){
 if(depth>8||value==null)return null;
 if(typeof value==='string'){try{return decodeDomainResult(JSON.parse(value),depth+1);}catch{return null;}}
 if(Array.isArray(value)){for(const block of value){const r=decodeDomainResult(block,depth+1);if(r)return r;}return null;}
 if(typeof value!=='object'||value.isError===true)return null;
 if(Object.hasOwn(value,'structuredContent'))return decodeDomainResult(value.structuredContent,depth+1);
 if(typeof value.success==='boolean'&&typeof value.verified==='boolean')return value;
 if(value.type==='text'&&typeof value.text==='string')return decodeDomainResult(value.text,depth+1);
 if(Array.isArray(value.content))return decodeDomainResult(value.content,depth+1);
 return null;
}
export function completedSemanticToolProof(part,tool){
 if(part?.type!=='tool'||part.tool!=='bitwig-mcp_'+tool||part.state?.status!=='completed')return{confirmed:false,result:null};
 const result=decodeDomainResult(part.state.output);
 return{confirmed:result?.success===true&&result?.verified===true&&result.executed!==null&&result.executionUnknown!==true&&result.guardExecutionUnknown!==true,result};
}
