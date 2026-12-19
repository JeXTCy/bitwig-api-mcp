import {z} from 'zod';
export const toolSearchSchema={query:z.string().max(200).default(''),readOnly:z.boolean().optional(),offset:z.number().int().min(0).max(10000).default(0),limit:z.number().int().min(1).max(32).default(8)};
export function searchTools(definitions,input){
 const a=z.object(toolSearchSchema).strict().parse(input),terms=a.query.normalize('NFKC').toLocaleLowerCase('en-US').split(/\s+/).filter(Boolean);
 const matches=definitions.filter(d=>(a.readOnly===undefined||d.readOnly===a.readOnly)&&terms.every(term=>(d.name+' '+d.description).normalize('NFKC').toLocaleLowerCase('en-US').includes(term)));
 const tools=matches.slice(a.offset,a.offset+a.limit).map(d=>({name:d.name,description:d.description,annotations:{readOnlyHint:d.readOnly,destructiveHint:d.destructive,openWorldHint:false},inputSchema:z.toJSONSchema(d.publishedInputSchema??z.object(d.schema),{target:'draft-7',io:'input'})}));
 return {success:true,verified:true,executed:false,state:'REGISTRY_PAGE_VERIFIED',verificationScope:'local_registered_tool_metadata_only',total:matches.length,offset:a.offset,returned:tools.length,nextOffset:a.offset+tools.length<matches.length?a.offset+tools.length:null,tools,dawConnectionVerified:false,toolRuntimeBehaviorVerified:false};
}
