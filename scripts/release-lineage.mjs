import assert from 'node:assert/strict';
// Traverse hash-pinned promotion metadata instead of assuming a fixed number
// of releases between the active build and a historical native proof.
export async function sendGetterLineage(release,readPrevious,{maxDepth=128}={}){
 const chain=[],seen=new Set();let current=release;
 const add=value=>{assert.match(value.buildId,/^[a-f0-9]{64}$/);assert.ok(!seen.has(value.buildId),'Zyklische Release-Abstammung');seen.add(value.buildId);chain.push(value);};
 const previous=async value=>{assert.ok(value.promotionBackup,'Promotion-Sicherung fehlt');assert.match(value.previousBuildId,/^[a-f0-9]{64}$/);const p=await readPrevious(value);assert.equal(p.buildId,value.previousBuildId,'Gesicherter Vorrelease gehört nicht zum Übergang');return p;};
 while(true){assert.ok(chain.length<maxDepth,'Release-Abstammung überschreitet Prüflimit');add(current);if(current.localBuildEvidence==='docs/SEND_GETTER_CANDIDATE_VERIFICATION.json')break;current=await previous(current);}
 const sendGetterRelease=current,priorRelease=await previous(current);add(priorRelease);
 return {chain,sendGetterRelease,priorRelease};
}
