import test from 'node:test';
import assert from 'node:assert/strict';
import { allowReopenReadCommand } from '../scripts/cc53b7-reopen-readonly-policy-20261019.mjs';
for(const c of [{op:'read',path:'application.projectName'},{op:'trackBankWindow',action:'state'},{op:'cueMarkers',action:'window'},{op:'notes',cursor:'selection',channel:0},{op:'launcherWindow',kind:'clips'},{op:'launcherItems',kind:'clips',offset:0}])test('allow bounded existing reader '+JSON.stringify(c),()=>assert.doesNotThrow(()=>allowReopenReadCommand(c)));
for(const c of [{op:'set'},{op:'invoke'},{op:'writeNotes'},{op:'editNotes'},{op:'bindNoteCursor'},{op:'cueStructure',action:'create'},{op:'cueMarkers',action:'rename'},{op:'notes',cursor:'selection',navigate:{method:'scrollToStep',args:[0]}},{op:'trackBankWindow',action:'scroll'},{op:'targetTrack'},{op:'transportNavigation',action:'nudge'}])test('deny native mutation '+JSON.stringify(c),()=>assert.throws(()=>allowReopenReadCommand(c)));
