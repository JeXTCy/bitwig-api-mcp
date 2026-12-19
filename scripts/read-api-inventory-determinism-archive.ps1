param([Parameter(Mandatory=$true)][string]$Archive,[Parameter(Mandatory=$true)][string]$Output)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$taskZip=[IO.Compression.ZipFile]::OpenRead((Resolve-Path -LiteralPath $Archive).Path)
try {
 $taskResources=[ordered]@{}
 foreach($taskName in @('api-inventory.json','build-info.json','META-INF/services/com.bitwig.extension.ExtensionDefinition')){
  $taskEntry=$taskZip.GetEntry($taskName)
  if($null -eq $taskEntry){throw ('Archiveintrag fehlt: '+$taskName)}
  $taskMemory=[IO.MemoryStream]::new();$taskStream=$taskEntry.Open()
  try {$taskStream.CopyTo($taskMemory);$taskBytes=$taskMemory.ToArray()} finally {$taskStream.Dispose();$taskMemory.Dispose()}
  $taskSha=[Security.Cryptography.SHA256]::Create()
  try {$taskDigest=[BitConverter]::ToString($taskSha.ComputeHash($taskBytes)).Replace('-','').ToLowerInvariant()} finally {$taskSha.Dispose()}
  $taskText=[Text.Encoding]::UTF8.GetString($taskBytes)
  $taskResources[$taskName]=[ordered]@{sha256=$taskDigest;bytes=$taskBytes.Length;content=$taskText}
 }
 $taskBuild=$taskResources['build-info.json'].content | ConvertFrom-Json
 $taskInventory=$taskResources['api-inventory.json'].content | ConvertFrom-Json
 $taskReport=[ordered]@{status='FROZEN_EXTENSION_BUILD_AND_CANONICAL_INVENTORY_RESOURCES_READ_BACK';archive=$Archive;buildId=$taskBuild.buildId;requiredApiVersion=$taskBuild.requiredApiVersion;methodCount=$taskInventory.methodCount;resources=$taskResources;mainClassPresent=$null -ne $taskZip.GetEntry('de/jextcy/bitwigmcp/Extension.class');nativeVerified=$false;installed=$false}
 $taskReport | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $Output -Encoding utf8
 [ordered]@{status=$taskReport.status;buildId=$taskBuild.buildId;methodCount=$taskInventory.methodCount;mainClassPresent=$taskReport.mainClassPresent} | ConvertTo-Json -Compress
} finally {$taskZip.Dispose()}
