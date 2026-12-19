import {z} from 'zod';
import {explicitObjectUnion} from './explicit-object-union.mjs';

// Zod validation remains identical. Supply redundant JSON Schema hints only
// for named object-union fields in the SDK's real published input schema.
export function publishObjectUnionFields(shape,names){
 const out={...shape};
 for(const name of names){
  if(!shape[name])continue;
  const before=z.toJSONSchema(shape[name],{unrepresentable:'throw'});
  const after=explicitObjectUnion(before);
  if(after.type==='object'&&before.type===undefined){
   const {type,properties,required,description}=after;
   out[name]=shape[name].meta({type,properties,...(required?{required}:{}),description});
  }
 }
 return out;
}
