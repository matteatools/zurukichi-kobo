param(
  [string]$SiteRoot = (Split-Path -Parent $PSScriptRoot),
  [string]$TeamSource = ''
)
$ErrorActionPreference = 'Stop'
$SiteRoot = [IO.Path]::GetFullPath($SiteRoot)
if (!$TeamSource) { $TeamSource = Join-Path $SiteRoot 'satto-pair' }
$TeamSource = [IO.Path]::GetFullPath($TeamSource)
$downloadPath = Join-Path $SiteRoot 'downloads'
[IO.Directory]::CreateDirectory($downloadPath) | Out-Null
$utf8 = New-Object Text.UTF8Encoding($false)
Add-Type -AssemblyName System.IO.Compression

function Replace-Required([string]$text, [string]$before, [string]$after) {
  if (!$text.Contains($before)) { throw "Expected source was not found: $before" }
  return $text.Replace($before, $after)
}
function Write-Package([string]$filename, $entries) {
  $target = Join-Path $downloadPath $filename
  $temporary = "$target.$([guid]::NewGuid().ToString('N')).tmp"
  try {
    $stream = [IO.File]::Open($temporary, [IO.FileMode]::CreateNew)
    try {
      $zip = New-Object IO.Compression.ZipArchive($stream, [IO.Compression.ZipArchiveMode]::Create, $true)
      try {
        foreach ($name in $entries.Keys) {
          $entry = $zip.CreateEntry($name, [IO.Compression.CompressionLevel]::Optimal)
          $output = $entry.Open()
          try { $bytes = [byte[]]$entries[$name]; $output.Write($bytes, 0, $bytes.Length) }
          finally { $output.Dispose() }
        }
      } finally { $zip.Dispose() }
    } finally { $stream.Dispose() }
    Move-Item -LiteralPath $temporary -Destination $target -Force
    Write-Output "$filename ($((Get-Item -LiteralPath $target).Length) bytes, $($entries.Count) files)"
  } finally {
    if (Test-Path -LiteralPath $temporary) { Remove-Item -LiteralPath $temporary }
  }
}

# Explicit lists keep drafts, tests, repository metadata, and user data out.
$noteFiles = @('index.html','style.css','app.js','sample.html','sample.css','sample.js','sample-model.js','sample-transfer.js','README.txt','fonts/OFL-Klee-One.txt')
$noteEntries = [ordered]@{}
foreach ($name in $noteFiles) {
  $source = Join-Path (Join-Path $SiteRoot 'satto-note') $name
  $noteEntries["satto-note/$name"] = [IO.File]::ReadAllBytes($source)
}
# A classic script works on file:// without fetching a local font. Use the same
# embedded font for screen/print and PNG export, retaining its OFL license.
$fontBytes = [IO.File]::ReadAllBytes((Join-Path $SiteRoot 'satto-note/fonts/klee-one-regular.woff2'))
$fontUrl = 'data:font/woff2;base64,' + [Convert]::ToBase64String($fontBytes)
$fontScript = @"
window.SattoBundledFont='$fontUrl';
(()=>{const style=document.createElement('style');style.textContent='@font-face{font-family:"Sattoto Klee One";src:url("'+window.SattoBundledFont+'") format("woff2");font-weight:400;font-style:normal;font-display:swap}';document.head.append(style);})();
"@
$noteEntries['satto-note/font-data.js'] = $utf8.GetBytes($fontScript)
$sampleHtml = $utf8.GetString($noteEntries['satto-note/sample.html'])
$sampleHtml = Replace-Required $sampleHtml '<script src="sample-transfer.js?v=1"></script>' '<script src="font-data.js"></script><script src="sample-transfer.js?v=1"></script>'
$noteEntries['satto-note/sample.html'] = $utf8.GetBytes($sampleHtml)
$sampleCss = $utf8.GetString($noteEntries['satto-note/sample.css'])
$sampleCss = Replace-Required $sampleCss '@font-face{font-family:"Sattoto Klee One";src:url("fonts/klee-one-regular.woff2") format("woff2");font-weight:400;font-style:normal;font-display:swap}' ''
$noteEntries['satto-note/sample.css'] = $utf8.GetBytes($sampleCss)

$teamFiles = @('index.html','style.css','board.css','playful.css','logo.svg','solver.js','roster.js','board.js','storage.js','teacher-details.js','app.js','result.html','result.js','README.txt')
$teamEntries = [ordered]@{}
foreach ($name in $teamFiles) {
  $teamEntries["satto-pair/$name"] = [IO.File]::ReadAllBytes((Join-Path $TeamSource $name))
}
Write-Package 'zurukichi-satto-note-offline.zip' $noteEntries
Write-Package 'zurukichi-satto-team-offline.zip' $teamEntries
