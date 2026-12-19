# Pure candidate/readiness policy. No filesystem, process or native operations.
function Assert-ControlledNativeInstallReady {
 [CmdletBinding()]
 param([Parameter(Mandatory)]$Plan)
 if($Plan.personalWorkReadyConfirmed -isnot [bool] -or !$Plan.personalWorkReadyConfirmed -or
    $Plan.nativeActionsAllowed -isnot [bool] -or !$Plan.nativeActionsAllowed -or
    $Plan.userDecision -cne 'CONDITIONAL_NATIVE_RELEASE_READY_CONFIRMED') {
  throw 'NATIVE_TEST_READY_CONFIRMATION_MISSING: Ausdrueckliche persoenliche TEST-Bereitschaft fehlt; keine Prozess-/Port-/Zielpruefung oder Installation.'
 }
 if($Plan.candidateBuildId -cne 'cc53b711f479ddc441e797059aab7adfa6c03869f18a71a1aafa6735be3f5824' -or
    $Plan.candidateArchiveSha256 -cne '2c075c66dc0b3d75942371c7a2aaf93a8a080426c2b99de397dc78cfa8ba896b') {
  throw 'CONTROLLED_INSTALL_CANDIDATE_MISMATCH: Plan bindet einen anderen Kandidaten.'
 }
 if($Plan.protectedProjects -notcontains 'New 1' -or $Plan.protectedProjects -notcontains 'all personal projects') {
  throw 'CONTROLLED_INSTALL_PROJECT_PROTECTION_MISSING: Persoenliche Projekte bleiben geschuetzt.'
 }
}

function Assert-ControlledNativeInstallCandidate {
 [CmdletBinding()]
 param([Parameter(Mandatory)]$Candidate)
 if($Candidate.status -cne 'EXACT_CONTROLLED_TEST_CANDIDATE_FILES_VERIFIED_NO_NATIVE_ACTIONS' -or
    $Candidate.buildId -cne 'cc53b711f479ddc441e797059aab7adfa6c03869f18a71a1aafa6735be3f5824' -or
    $Candidate.archiveSha256 -cne '2c075c66dc0b3d75942371c7a2aaf93a8a080426c2b99de397dc78cfa8ba896b' -or
    $Candidate.fallbackSha256 -cne 'f4263adfe10ca03fe97d7a202b2cf1c4bd26b7e30309f1fec0efd1d4ddadc9d2' -or
    $Candidate.archiveBytes -ne 1378308 -or $Candidate.frozenManifestFilesVerified -ne 793 -or
    $Candidate.currentProductFilesVerified -ne 409 -or
    $Candidate.nativeCalls -ne 0 -or $Candidate.filesWritten -ne 0) {
  throw 'CONTROLLED_INSTALL_FILE_PROOF_MISMATCH: Kandidatenpruefung fehlt oder weicht ab.'
 }
}
