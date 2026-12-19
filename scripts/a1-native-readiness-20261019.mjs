// Pure admission policy. It never upgrades a pending plan/checkpoint itself.
export const a1BuildId='a1dedf67e25dda245f9953dea6df1848253621a43fc5a3639d20b44d6a61366c';
export const a1ArchiveSha256='3011c587b54c4333b891e76f94a0926447e22931eac38a521cb3597c06ed21a0';
export function assertA1NativeReady(plan,checkpoint){
 const need=(v,c)=>{if(!v)throw Error(c);};
 need(plan?.decision==='A1_G0_MARKER_SAVE_REOPEN_EXPLICITLY_AUTHORIZED'&&plan.executable===true&&plan.nativeActionsAllowed===true,'A1_EXPLICIT_NATIVE_DECISION_MISSING');
 need(plan.personalWorkReadyConfirmed===true&&plan.userDecision==='CONDITIONAL_NATIVE_RELEASE_READY_CONFIRMED','A1_PERSONAL_READY_CONFIRMATION_REQUIRED');
 need(checkpoint?.currentScopeHeld===false&&checkpoint.nativeActionsAllowed===true&&plan.holdResolution?.authorized===true&&plan.holdResolution.completed===true&&plan.holdResolution.historicalUnknownPreserved===true,'A1_HELD_SCOPE_NOT_RESOLVED');
 need(plan.candidateBuildId===a1BuildId&&plan.candidateArchiveSha256===a1ArchiveSha256,'A1_CANDIDATE_MISMATCH');
 need(plan.protectedProjects?.includes('New 1')&&plan.protectedProjects.includes('all personal projects')&&plan.personalProjectActionsAllowed===false,'A1_PERSONAL_PROTECTION_REQUIRED');
 need(/^MCP TEST Save Acceptance a1dedf 20261019$/.test(plan.target?.expectedProjectName??'')&&typeof plan.target.file==='string'&&plan.target.sha256==='b4c4d1e09aced0b8b6afd47ecb542394a1ce89e1f10d1a2d7bdf88abc72170c9','A1_UNTAINTED_OWN_TARGET_REQUIRED');
 need(plan.bounds?.markerCreate===1&&plan.bounds.markerRename===1&&plan.bounds.saveAction===1&&plan.bounds.playback===0&&plan.bounds.recording===0&&plan.bounds.globalSettings===0,'A1_TEST_BOUNDS_MISMATCH');
 return plan.target;
}
