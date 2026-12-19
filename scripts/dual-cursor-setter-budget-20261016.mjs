// Offline cost model for the exact frozen 13a dual-cursor plan only.
import assert from 'node:assert/strict';
export const COPY_CURSOR_SETTER_REQUEST_RESERVATION=4;
export function dualCursorBudgetPlan({maximumTotalSetterRequests,currentObservedOwnArm}){
 assert.ok(Number.isSafeInteger(maximumTotalSetterRequests)&&maximumTotalSetterRequests>=0);
 assert.equal(typeof currentObservedOwnArm,'boolean','COST_MODEL_REQUIRES_OBSERVED_BOOLEAN_ARM_BASELINE');
 // Copy has two fixed branches, each sending track.isPinned and bank.scrollPosition.
 // Count these requests even when their native receipt later reports a NOOP.
 const parts={functionalRequests:4,copyCursorSetRequests:COPY_CURSOR_SETTER_REQUEST_RESERVATION,minimumOriginalPinSetters:1,initialDisarm:1,copySelectionDisarmReservation:1};
 const minimumRequired=Object.values(parts).reduce((a,b)=>a+b,0);
 return {policy:'conservative_request_reservation_including_internal_copy_noops',parts,minimumRequired,maximumRequired:minimumRequired+2,cap:maximumTotalSetterRequests,fullGroupFits:minimumRequired<=maximumTotalSetterRequests,scope:'Frozen13a exact four-functional-request dual-cursor fixture; no generic tool cost claim',copySource:'release-candidates/note-preflight-evidence-20261010/src/launcher.mjs',copySourceSha256:'521a818d30342772dfc25d2b7bbb10cf4d1331bb62f65edff7525a0e286ee23a'};
}
export function requireDualCursorBudgetFits(plan){
 const cost=dualCursorBudgetPlan(plan);
 if(!cost.fullGroupFits){const error=Error('FULL_GROUP_NEEDS_AT_LEAST_'+cost.minimumRequired+'_SETTER_REQUESTS_CAP_'+cost.cap);error.code='KNOWN_BUDGET_STOP';error.cost=cost;throw error;}
 return cost;
}
export function reserveSetterCost({charged,cap,reservation,pending}){
 assert.equal(pending,null,'NO_BUDGET_RESERVATION_WHILE_WRITE_PENDING');
 for(const n of [charged,cap,reservation])assert.ok(Number.isSafeInteger(n)&&n>=0);
 assert.ok(charged<=cap,'EXISTING_CHARGE_ALREADY_EXCEEDS_CAP');
 if(charged+reservation>cap){const e=Error('NEXT_REQUEST_RESERVATION_EXCEEDS_SETTER_CAP');e.code='KNOWN_BUDGET_STOP';throw e;}
 return charged+reservation;
}
