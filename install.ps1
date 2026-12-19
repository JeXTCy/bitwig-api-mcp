[CmdletBinding()]
param([switch]$CheckOnly,[string]$ExtensionDirectory)
$ErrorActionPreference='Stop'
if($PSBoundParameters.ContainsKey('ExtensionDirectory')){
 $selectedManifest=Get-Content -LiteralPath (Join-Path $PSScriptRoot 'docs\CURRENT_RELEASE.json') -Raw|ConvertFrom-Json
 $selectedExpected=[IO.Path]::GetFullPath([IO.Path]::GetDirectoryName($selectedManifest.extensionDestination)).TrimEnd([char[]]'\/')
 if([IO.Path]::GetFullPath($ExtensionDirectory).TrimEnd([char[]]'\/') -ne $selectedExpected){throw 'Root-Installer verwendet ausschließlich den manifestgebundenen Extension-Zielordner; keine Kopie in abweichenden Ordner'}
}
& (Join-Path $PSScriptRoot 'install-current-release.ps1') -CheckOnly:$CheckOnly
if(!$?){throw 'Manifestgebundene Installation nicht bestätigt'}
