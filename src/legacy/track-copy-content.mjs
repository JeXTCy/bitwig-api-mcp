import {DomainError} from './core.mjs';
import {listTrackTree} from './track-tree.mjs';
export async function captureTrackCopyContent(s,target,capture,readTree=listTrackTree){
 const root=await capture(s,target);
 if(root.properties.isGroup!==true)return root;
 const inventory=await readTree(s,{maxDepth:32,maxNodes:4096});
 if(inventory.complete!==true||inventory.verified!==true)throw new DomainError('SOURCE_CONTENT_INCOMPLETE','Vollständige Group-Hierarchie für Kopie nicht bestätigt.',{result:inventory});
 const find=nodes=>{for(const node of nodes){if(node.id===target.id)return node;const child=find(node.children);if(child)return child;}return null;};
 const node=find(inventory.tree);
 if(!node||!node.isGroup)throw new DomainError('STALE_TARGET','Group-Quelle fehlt in unabhängiger Hierarchie.');
 const children=async parent=>{
  const out=[];
  for(const child of parent.children){
   const content=await capture(s,{id:child.id});
   if(content.properties.isGroup!==child.isGroup)throw new DomainError('STALE_TARGET','Group-Kindtyp während Inhaltsinventur geändert.');
   if(child.isGroup)content.children=await children(child);
   out.push({id:child.id,name:child.name,type:child.type,content});
  }
  return out;
 };
 root.children=await children(node);
 if((await s.read('application.projectName')).value!==inventory.project)throw new DomainError('STALE_TARGET','Projekt während Group-Inhaltsinventur gewechselt.');
 return root;
}
