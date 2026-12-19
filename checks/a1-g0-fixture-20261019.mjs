// SYNTHETIC protocol frames only; the prepared project is never opened here.
import {readFile} from 'node:fs/promises';
import {frames as oldFrames} from './controlled-g0-fixture-20261019.mjs';
import {a1BuildId} from '../scripts/a1-native-readiness-20261019.mjs';
const current=JSON.parse(await readFile(new URL('../docs/A1_NATIVE_G0_G7_PREPARED_PLAN_20261019.json',import.meta.url),'utf8'));
export const deniedPlan=structuredClone(current);Object.assign(deniedPlan,{personalWorkReadyConfirmed:false,nativeActionsAllowed:false,userDecision:'CONDITIONAL_NATIVE_RELEASE_PENDING_READY_CONFIRMATION'});
export function readyPlan(){const p=structuredClone(current);Object.assign(p,{decision:'A1_G0_MARKER_SAVE_REOPEN_EXPLICITLY_AUTHORIZED',executable:true,nativeActionsAllowed:true});Object.assign(p.holdResolution,{authorized:true,completed:true});return p;}
export function frames(){return JSON.parse(JSON.stringify(oldFrames()).replaceAll('MCP TEST SYNTHETIC G0 ONLY',current.target.expectedProjectName).replaceAll('cc53b711f479ddc441e797059aab7adfa6c03869f18a71a1aafa6735be3f5824',a1BuildId));}
