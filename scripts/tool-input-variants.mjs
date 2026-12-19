// The established finite-selector planner, independent of native acceptance.
// Numeric values, strings, arrays and state-dependent effects are not exhausted.
const selectors=new Set(['action','property','kind','cursor','mode','scope','profile','rowFreshness','format','type','method','colorRepresentation','valueFreshness']);
export function argumentFacts(n,path='',out=[]){
 if(!n||typeof n!=='object')return out;
 if(n.enum||Object.hasOwn(n,'const')||['number','integer','boolean'].includes(n.type))out.push({path,enum:n.enum,const:n.const,type:n.type,minimum:n.minimum,maximum:n.maximum,default:n.default});
 for(const[k,v]of Object.entries(n.properties??{}))argumentFacts(v,path?path+'.'+k:k,out);
 for(const key of ['anyOf','oneOf','allOf'])for(const branch of n[key]??[])argumentFacts(branch,path,out);
 if(n.items)argumentFacts(n.items,path+'[]',out);return out;
}
function expand(n,path=''){
 const key=path.split('.').at(-1);
 if(selectors.has(key)||['dryRun','includeItems','relative','resolveNatural','allowOverwrite','allowWhileActive'].includes(key)){
  const values=Object.hasOwn(n,'const')?[n.const]:n.enum??(n.type==='boolean'?[false,true]:null);if(values)return values.map(v=>({[path]:v}));
 }
 let rows=[{}];for(const[k,child]of Object.entries(n.properties??{})){const variants=expand(child,path?path+'.'+k:k);rows=rows.flatMap(a=>variants.map(b=>({...a,...b})));}
 for(const union of ['anyOf','oneOf'])if(n[union]){const options=n[union].flatMap(x=>expand(x,path));rows=rows.flatMap(a=>options.map(b=>({...a,...b})));}
 if(rows.length>=100000)throw Error('Finite selector planner budget exceeded');return rows;
}
export const finiteSelectors=schema=>[{},...expand(schema)].filter((v,i,a)=>a.findIndex(x=>JSON.stringify(x)===JSON.stringify(v))===i);
