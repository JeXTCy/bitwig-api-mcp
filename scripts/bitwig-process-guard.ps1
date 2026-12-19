function Get-BitwigProcessPresence {
 [CmdletBinding()]
 param([AllowEmptyCollection()][object[]]$Processes,[string]$BitwigDirectory='C:\Program Files\Bitwig Studio')
 # A failed inventory throws. It never turns into an empty/closed result.
 $guardCallerInventory=$PSBoundParameters.ContainsKey('Processes')
 if(!$guardCallerInventory){
  $Processes=@(Get-CimInstance Win32_Process -ErrorAction Stop)
  if(!@($Processes|Where-Object {$_.ProcessId -eq 4 -and $_.Name -eq 'System'}).Count){throw 'Bitwig-Prozessinventur unvollständig; Windows-Systemprozess fehlt'}
 }
 $guardDirectory=[IO.Path]::GetFullPath($BitwigDirectory).TrimEnd('\','/')+'\'
 $guardMatches=@()
 foreach($guardProcess in $Processes){
  if($null -eq $guardProcess -or [string]::IsNullOrWhiteSpace([string]$guardProcess.Name)){throw 'Bitwig-Prozessinventur enthält unbekannten Eintrag; keine Closed-Freigabe'}
  $guardName=[string]$guardProcess.Name;$guardPath=[string]$guardProcess.ExecutablePath
  $guardNamed=$guardName.StartsWith('Bitwig',[StringComparison]::OrdinalIgnoreCase)
  $guardLocated=$false
  if($guardPath){try{$guardLocated=[IO.Path]::GetFullPath($guardPath).StartsWith($guardDirectory,[StringComparison]::OrdinalIgnoreCase)}catch{throw 'Prozesspfad nicht auflösbar; keine Closed-Freigabe'}}
  if($guardNamed -or $guardLocated){
   $guardMain=$guardName -match '^Bitwig(?:\s*Studio)?(?:App)?\.exe$'
   $guardMatches+=@{pid=$guardProcess.ProcessId;name=$guardName;recognizedMain=$guardMain;locatedInBitwigDirectory=$guardLocated;reason=if($guardMain){'RECOGNIZED_BITWIG_MAIN'}else{'RELATED_OR_UNCLASSIFIED_BITWIG_PROCESS'}}
  }
 }
 return [pscustomobject]@{inventoryComplete=$true;inventorySource=if($guardCallerInventory){'CALLER_PROVIDED_INVENTORY'}else{'WIN32_PROCESS_CIM_WITH_SYSTEM_PROCESS'};closedVerified=$guardMatches.Count -eq 0;recognizedMainProcesses=@($guardMatches|Where-Object recognizedMain).Count;relatedOrUnclassifiedProcesses=@($guardMatches|Where-Object {!$_.recognizedMain}).Count;processes=$guardMatches;processesStopped=0;scope='Main, Wrapper und verwandte/unklare Komponenten blockieren Dateiaustausch; keine CommandLines gespeichert.'}
}
