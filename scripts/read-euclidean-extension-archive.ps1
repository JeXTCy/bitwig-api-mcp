param([Parameter(Mandatory=$true)][string]$Archive)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip=[IO.Compression.ZipFile]::OpenRead((Resolve-Path -LiteralPath $Archive).Path)
try {
    $entry=$zip.GetEntry('build-info.json')
    if($null -eq $entry){throw 'build-info.json fehlt im Archiv'}
    $reader=[IO.StreamReader]::new($entry.Open())
    try {$build=$reader.ReadToEnd() | ConvertFrom-Json} finally {$reader.Dispose()}
    [ordered]@{
        buildId=$build.buildId
        requiredApiVersion=$build.requiredApiVersion
        classes=@('de/jextcy/bitwigmcp/Extension.class','de/jextcy/bitwigmcp/NoteGenerationGuards.class','de/jextcy/bitwigmcp/CommandEvidence.class') | ForEach-Object {[ordered]@{name=$_;exists=$null -ne $zip.GetEntry($_)}}
        serviceDefinitionPresent=$null -ne $zip.GetEntry('META-INF/services/com.bitwig.extension.ExtensionDefinition')
    } | ConvertTo-Json -Depth 5 -Compress
} finally {$zip.Dispose()}
