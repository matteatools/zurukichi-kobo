param([string]$SiteRoot = (Split-Path -Parent $PSScriptRoot))
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
Add-Type -AssemblyName System.Drawing
$SiteRoot=[IO.Path]::GetFullPath($SiteRoot)
$testRoot = Join-Path $SiteRoot ('.local/package-check-'+[guid]::NewGuid().ToString('N'))
[IO.Directory]::CreateDirectory($testRoot) | Out-Null
$apps = Get-Content -LiteralPath (Join-Path $SiteRoot 'offline/apps.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$hashes = @{}
function Assert([bool]$condition,[string]$message) { if (!$condition) { throw $message } }
function Hash([byte[]]$bytes) {
  $sha=[Security.Cryptography.SHA256]::Create()
  try { return [Convert]::ToBase64String($sha.ComputeHash($bytes)) } finally { $sha.Dispose() }
}
function Entry-Bytes($entry) {
  $inputStream=$entry.Open(); $buffer=New-Object IO.MemoryStream
  try { $inputStream.CopyTo($buffer); return ,$buffer.ToArray() } finally { $inputStream.Dispose(); $buffer.Dispose() }
}
try {
  foreach ($app in $apps) {
    $exe=Join-Path $SiteRoot ('downloads/'+$app.Download)
    $bytes=[IO.File]::ReadAllBytes($exe)
    Assert ($bytes[0] -eq 0x4D -and $bytes[1] -eq 0x5A) ('Invalid EXE: '+$app.Name)
    $icon=[Drawing.Icon]::ExtractAssociatedIcon($exe)
    Assert ($null -ne $icon) ('Missing EXE icon: '+$app.Name)
    $bitmap=$icon.ToBitmap(); $icon.Dispose()
    try {
      $opaque=0
      for($y=0;$y -lt $bitmap.Height;$y++){for($x=0;$x -lt $bitmap.Width;$x++){if($bitmap.GetPixel($x,$y).A -gt 128){$opaque++}}}
      Assert ($opaque -ge $bitmap.Width*$bitmap.Height*.65) ('Icon background missing: '+$app.Name)
      $output=New-Object IO.MemoryStream
      try { $bitmap.Save($output,[Drawing.Imaging.ImageFormat]::Png); $key=Hash $output.ToArray() } finally { $output.Dispose() }
      Assert (!$hashes.ContainsKey($key)) ('Duplicate app icon: '+$app.Name)
      $hashes[$key]=$true
      $bitmap.Save((Join-Path $SiteRoot ('.local/'+$app.Id+'-exe-icon.png')),[Drawing.Imaging.ImageFormat]::Png)
    } finally { $bitmap.Dispose() }
    $assembly=[Reflection.Assembly]::LoadFile($exe)
    $type=$assembly.GetType('WindowsApp',$true)
    Assert ($type.GetProperty('AppId').GetValue($null,$null) -eq $app.Id) 'App ID mismatch'
    Assert ($type.GetProperty('AppName').GetValue($null,$null) -eq $app.Name) 'App name mismatch'
    $cache=Join-Path $testRoot ('日本語 & space/'+$app.Id)
    $entryPoint=$type.GetMethod('PrepareFiles').Invoke($null,@([string]$cache))
    Assert ($entryPoint -eq (Join-Path $cache 'index.html')) 'Unexpected entry point'
    $payload=$assembly.GetManifestResourceStream('AppPayload.zip')
    $zip=[IO.Compression.ZipArchive]::new($payload,[IO.Compression.ZipArchiveMode]::Read)
    $fallback=if($app.Id -eq 'timer') {'timer-offline.zip'} else {$app.Download.Replace('-windows.exe','-offline.zip')}
    $htmlZip=[IO.Compression.ZipFile]::OpenRead((Join-Path $SiteRoot ('downloads/'+$fallback)))
    try {
      Assert ($zip.Entries.Count -eq $htmlZip.Entries.Count) 'EXE and HTML package file counts differ'
      foreach ($entry in $zip.Entries) {
        Assert ($entry.FullName -notmatch '(^|/)(_launcher|tests)(/|$)|\.(cmd|ps1|lnk)$') ('Unexpected file in app payload: '+$entry.FullName)
        $expected=Entry-Bytes $entry
        $actual=[IO.File]::ReadAllBytes((Join-Path $cache $entry.FullName))
        Assert ((Hash $expected) -eq (Hash $actual)) ('Extraction differs: '+$entry.FullName)
        $fallbackEntry=$htmlZip.GetEntry($app.Folder+'/'+$entry.FullName)
        Assert ($null -ne $fallbackEntry) ('HTML fallback missing file: '+$entry.FullName)
        Assert ((Hash $expected) -eq (Hash (Entry-Bytes $fallbackEntry))) ('EXE differs from HTML fallback: '+$entry.FullName)
      }
    } finally { $zip.Dispose(); $payload.Dispose(); $htmlZip.Dispose() }
    $html=[IO.File]::ReadAllText($entryPoint)
    Assert ($html -match '<link rel="icon" href="data:image/svg\+xml;base64,') 'Offline favicon missing'
    $originalHash=Hash ([IO.File]::ReadAllBytes($entryPoint))
    $fixedTime=[DateTime]::Parse('2001-01-01T00:00:00Z').ToUniversalTime()
    [IO.File]::SetLastWriteTimeUtc($entryPoint,$fixedTime)
    [void]$type.GetMethod('PrepareFiles').Invoke($null,@([string]$cache))
    Assert ([IO.File]::GetLastWriteTimeUtc($entryPoint) -eq $fixedTime) 'Unchanged file unnecessarily replaced'
    $sentinel=Join-Path $cache 'user-file.txt'
    [IO.File]::WriteAllText($sentinel,'keep this')
    [IO.File]::WriteAllText($entryPoint,'old version')
    [void]$type.GetMethod('PrepareFiles').Invoke($null,@([string]$cache))
    Assert ((Hash ([IO.File]::ReadAllBytes($entryPoint))) -eq $originalHash) 'Outdated file was not refreshed'
    Assert ([IO.File]::ReadAllText($sentinel) -eq 'keep this') 'Unrelated file changed'
    Assert (@(Get-ChildItem -LiteralPath $cache -Recurse -Filter *.tmp).Count -eq 0) 'Temporary files left behind'
    foreach ($bad in @('../escape.html','/absolute.html','C:\escape.html','nested/../../escape.html','index.html:extra','')) {
      $rejected=$false
      try { [void]$type.GetMethod('ResolveEntry').Invoke($null,@([string]$cache,[string]$bad)) } catch { $rejected=$true }
      Assert $rejected ('Unsafe payload path accepted: '+$bad)
    }
    $start=$type.GetMethod('CreateBrowserStartInfo').Invoke($null,@([string]$entryPoint))
    if ($start.UseShellExecute) { Assert ($start.FileName -eq $entryPoint) 'Wrong fallback entry point' }
    else {
      Assert ((Split-Path -Leaf $start.FileName) -in @('msedge.exe','chrome.exe')) 'Unexpected browser executable'
      Assert ($start.Arguments -eq ('"'+([Uri]$entryPoint).AbsoluteUri+'"')) 'Browser URL mismatch'
    }
    $sig=Get-AuthenticodeSignature -LiteralPath $exe
    Assert ($sig.Status -eq 'NotSigned') 'Signing status changed: update download information'
    Write-Output ('Verified EXE icon, payload, extraction, update and browser target: '+$app.Name)
  }
  $bundle=[IO.Compression.ZipFile]::OpenRead((Join-Path $SiteRoot 'downloads/zurukichi-kobo-offline.zip'))
  try {
    Assert ($bundle.Entries.Count -eq $apps.Count+1) 'Bundle must contain only the catalog EXEs and the readme'
    foreach ($app in $apps) {
      $entry=$bundle.GetEntry('ズル吉工房/'+$app.Name+'.exe')
      Assert ($null -ne $entry) ('Bundle missing app: '+$app.Name)
      Assert ((Hash (Entry-Bytes $entry)) -eq (Hash ([IO.File]::ReadAllBytes((Join-Path $SiteRoot ('downloads/'+$app.Download)))))) 'Bundle EXE differs from individual download'
    }
    Assert ($null -ne $bundle.GetEntry('ズル吉工房/はじめに.txt')) 'Bundle readme missing'
  } finally { $bundle.Dispose() }
  foreach ($page in @('index.html','timer-intro/index.html','pittari-print-intro/index.html','oto-deck-intro/index.html','oto-deck/index.html')) {
    $html=[IO.File]::ReadAllText((Join-Path $SiteRoot $page))
    Assert ($html -notmatch 'アイコンを作る|アプリ一覧\.html') ('Obsolete setup instructions: '+$page)
    foreach ($link in [regex]::Matches($html,'href="([^"#]*downloads/[^"#]+)"')) {
      $target=Join-Path (Split-Path -Parent (Join-Path $SiteRoot $page)) $link.Groups[1].Value
      Assert (Test-Path -LiteralPath $target) ('Broken download: '+$target)
    }
  }
  Write-Output 'Verified bundle contents, download links and removal of setup steps.'
} finally {
  $allowed=[IO.Path]::GetFullPath((Join-Path $SiteRoot '.local'))+[IO.Path]::DirectorySeparatorChar
  $resolved=[IO.Path]::GetFullPath($testRoot)
  if (!$resolved.StartsWith($allowed,[StringComparison]::OrdinalIgnoreCase)) { throw 'Test cleanup path outside workspace' }
  Remove-Item -LiteralPath $resolved -Recurse -Force
}
