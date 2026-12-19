// Redundant JSON Schema information for model backends that otherwise treat
// an untyped union as a string. Original oneOf/anyOf branches stay authoritative.
export function explicitObjectUnion(schema){
 const variants=schema?.oneOf??schema?.anyOf;
 if(schema?.type!==undefined||!Array.isArray(variants)||variants.length<2||!variants.every(v=>v?.type==='object'))return structuredClone(schema);
 const props={};
 for(const v of variants)for(const[k,p]of Object.entries(v.properties??{})){
  const list=props[k]??=[];if(!list.some(x=>JSON.stringify(x)===JSON.stringify(p)))list.push(structuredClone(p));
 }
 const properties=Object.fromEntries(Object.entries(props).map(([k,list])=>[k,list.length===1?list[0]:
  list.every(v=>v.type==='string'&&typeof v.const==='string')?{type:'string',enum:list.map(v=>v.const)}:{anyOf:list}]));
 const required=(variants[0].required??[]).filter(k=>variants.every(v=>v.required?.includes(k)));
 return{...structuredClone(schema),type:'object',properties,...(required.length?{required}:{}),description:'JSON object, never a JSON-encoded string. '+(schema.description??'')};
}
