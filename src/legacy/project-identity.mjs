import {DomainError} from './core.mjs';
export async function projectIdentity(s){
 const r=await s.call({op:'projectIdentity'}),p=r?.data;
 if(!r?.success||typeof p?.project!=='string'||!p.project.trim()||typeof p.projectRootId!=='string'||!p.projectRootId.trim())throw new DomainError(r?.error?.code||'PROJECT_NOT_READY','Öffentliche Projektidentität nicht vollständig beobachtet.');
 return {project:p.project,projectRootId:p.projectRootId};
}
export async function checkProject(s,expected){
 const actual=await projectIdentity(s);
 if(actual.project!==expected.project||actual.projectRootId!==expected.projectRootId)throw new DomainError('STALE_TARGET','Projektname oder öffentliche Projektwurzel-ID geändert; keine weitere Mutation.');
 return actual;
}
