$ErrorActionPreference='Stop'
$taskRoot=(Get-Location).Path
$taskRuntime=Get-Content -LiteralPath 'release-candidates/note-preflight-evidence-20261010/docs/color-rgb255-runtime.json' -Raw | ConvertFrom-Json
$taskProof=Get-Content -LiteralPath 'docs/G5_SEND_GUARD_FULL_BUILD_READBACK_20261015.json' -Raw | ConvertFrom-Json
$taskCpParts=$taskRuntime.classpath.Split(';')
$taskProductionClasses=$taskCpParts | Where-Object { $_ -match '[\\/]build[\\/]classes-' }
if (@($taskProductionClasses).Count -ne 1) { throw 'Production class directory ambiguous' }
Add-Type -AssemblyName System.IO.Compression.FileSystem
$taskArchivePath=if ([IO.Path]::IsPathRooted($taskProof.archive)) { $taskProof.archive } else { Join-Path $taskRoot $taskProof.archive }
$taskArchive=[System.IO.Compression.ZipFile]::OpenRead($taskArchivePath)
$taskClassProof=@()
try {
 foreach ($taskClassName in @('Extension','Graph','ColorReadbackPolicy','ColorReadbackPolicy$Plan')) {
  $taskEntryName='de/jextcy/bitwigmcp/'+$taskClassName+'.class'
  $taskEntry=$taskArchive.GetEntry($taskEntryName)
  if ($null -eq $taskEntry) { throw 'Archive class absent' }
  $taskEntryStream=$taskEntry.Open()
  try { $taskHasher=[System.Security.Cryptography.SHA256]::Create(); try { $taskArchiveHash=[Convert]::ToHexString($taskHasher.ComputeHash($taskEntryStream)).ToLowerInvariant() } finally { $taskHasher.Dispose() } } finally { $taskEntryStream.Dispose() }
  $taskClassPath=Join-Path $taskProductionClasses $taskEntryName
  $taskClassHash=(Get-FileHash -LiteralPath $taskClassPath -Algorithm SHA256).Hash.ToLowerInvariant()
  if ($taskArchiveHash -ne $taskClassHash) { throw ('Production class differs from verified B89 archive: '+$taskClassName) }
  $taskClassProof += [ordered]@{name=$taskClassName;sha256=$taskClassHash;archiveMatched=$true}
 }
} finally { $taskArchive.Dispose() }
$taskOutput=Join-Path $taskRoot 'checks/b89-observed-color-regression-20261015'
if (Test-Path -LiteralPath $taskOutput) { throw 'Exclusive offline output already exists; do not rerun blindly' }
New-Item -ItemType Directory -Path $taskOutput | Out-Null
$taskJavac=Join-Path (Split-Path -Parent $taskRuntime.java) 'javac.exe'
$taskSource=Join-Path $taskRoot 'drafts/b89-observed-color-regression-20261015/B89ObservedColorMismatchRegression.java'
& $taskJavac -proc:none --release 21 -encoding UTF-8 -classpath $taskRuntime.classpath -d $taskOutput $taskSource
if ($LASTEXITCODE -ne 0) { throw 'Offline one-class compilation failed' }
$taskReport=Join-Path $taskRoot 'docs/B89_OBSERVED_COLOR_OFFLINE_REGRESSION_20261015.json'
& $taskRuntime.java -classpath ($taskOutput+';'+$taskRuntime.classpath) de.jextcy.bitwigmcp.B89ObservedColorMismatchRegression $taskReport
if ($LASTEXITCODE -ne 0) { throw 'Offline color mismatch regression failed' }
$taskReceipt=[ordered]@{timestamp=(Get-Date).ToUniversalTime().ToString('o');status='OFFLINE_OBSERVED_COLOR_REGRESSION_PASSED';productionBuild=$taskProof.buildId;matchedArchiveClasses=$taskClassProof;source=$taskSource;sourceSha256=(Get-FileHash -LiteralPath $taskSource -Algorithm SHA256).Hash.ToLowerInvariant();report=$taskReport;reportSha256=(Get-FileHash -LiteralPath $taskReport -Algorithm SHA256).Hash.ToLowerInvariant();newBitwigCalls=0;productSourcesChanged=$false;fullBuildStarted=$false;nativeScopeResumed=$false}
$taskReceiptPath=Join-Path $taskRoot 'docs/B89_OBSERVED_COLOR_OFFLINE_CLASS_READBACK_20261015.json'
$taskBytes=[Text.Encoding]::UTF8.GetBytes(($taskReceipt | ConvertTo-Json -Depth 8))
$taskReceiptStream=[IO.File]::Open($taskReceiptPath,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write)
try { $taskReceiptStream.Write($taskBytes,0,$taskBytes.Length) } finally { $taskReceiptStream.Dispose() }
$taskReceipt | ConvertTo-Json -Depth 8
