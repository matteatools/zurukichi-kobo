# Loaded by build-downloads.ps1 after offline HTML has been assembled.
$appCatalog = Get-Content -LiteralPath (Join-Path $SiteRoot 'offline/apps.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$compilerRoot = Join-Path ([Environment]::GetFolderPath('Windows')) 'Microsoft.NET/Framework64/v4.0.30319'
if (!(Test-Path -LiteralPath (Join-Path $compilerRoot 'csc.exe'))) {
  $compilerRoot = Join-Path ([Environment]::GetFolderPath('Windows')) 'Microsoft.NET/Framework/v4.0.30319'
}
$compiler = Join-Path $compilerRoot 'csc.exe'
if (!(Test-Path -LiteralPath $compiler)) { throw 'Windows C# compiler not found.' }
$buildRoot = Join-Path $SiteRoot '.local/windows-build'
[IO.Directory]::CreateDirectory($buildRoot) | Out-Null
function Embed-AppIcon($entries, [string]$folder, [string]$icon) {
  $svg = [IO.File]::ReadAllBytes((Join-Path $SiteRoot "assets/app-icons/$icon.svg"))
  $uri = 'data:image/svg+xml;base64,'+[Convert]::ToBase64String($svg)
  foreach ($key in @($entries.Keys)) {
    if ($key -like "$folder/*.html") {
      $html = $utf8.GetString($entries[$key]).Replace("../assets/app-icons/$icon.svg",$uri)
      $entries[$key] = $utf8.GetBytes($html)
    }
  }
}
function Write-AppPayload($entries, [string]$folder, [string]$destination) {
  $stream = [IO.File]::Open($destination,[IO.FileMode]::Create)
  try {
    $zip = New-Object IO.Compression.ZipArchive($stream,[IO.Compression.ZipArchiveMode]::Create,$true)
    try {
      foreach ($key in $entries.Keys) {
        if (!$key.StartsWith($folder+'/')) { throw "Unexpected app file: $key" }
        $entry = $zip.CreateEntry($key.Substring($folder.Length+1),[IO.Compression.CompressionLevel]::Optimal)
        $entry.LastWriteTime = [DateTimeOffset]::Parse('2000-01-01T00:00:00Z')
        $output = $entry.Open()
        try { $bytes=[byte[]]$entries[$key]; $output.Write($bytes,0,$bytes.Length) }
        finally { $output.Dispose() }
      }
    } finally { $zip.Dispose() }
  } finally { $stream.Dispose() }
}
function CSharp-String([string]$value) { return '"'+$value.Replace('\','\\').Replace('"','\"')+'"' }
$timerEntries=[ordered]@{'timer/index.html'=[IO.File]::ReadAllBytes((Join-Path $downloadPath 'timer-offline.html'))}
$allEntries=@{
  'timer'=$timerEntries; 'pittari-print'=$printEntries; 'satto-note'=$noteEntries
  'satto-pair'=$teamEntries; 'satto-roulette'=$rouletteEntries; 'oto-deck'=$audioEntries
}
$suiteEntries=[ordered]@{}
foreach ($app in $appCatalog) {
  $entries=$allEntries[$app.Folder]
  if (!$entries) { throw "Missing offline files: $($app.Folder)" }
  Embed-AppIcon $entries $app.Folder $app.Icon
  $payload = Join-Path $buildRoot ($app.Id+'.zip')
  Write-AppPayload $entries $app.Folder $payload
  $config = 'using System.Reflection;'+[Environment]::NewLine+
    '[assembly: AssemblyTitle('+(CSharp-String $app.Name)+')]'+[Environment]::NewLine+
    '[assembly: AssemblyProduct('+(CSharp-String $app.Name)+')]'+[Environment]::NewLine+
    '[assembly: AssemblyDescription("Offline classroom app")]'+[Environment]::NewLine+
    '[assembly: AssemblyVersion("1.0.0.0")]'+[Environment]::NewLine+
    '[assembly: AssemblyFileVersion("2026.12.9.0")]'+[Environment]::NewLine+
    'internal static class AppInfo { internal const string Id='+(CSharp-String $app.Id)+'; internal const string Name='+(CSharp-String $app.Name)+'; }'
  $configFile = Join-Path $buildRoot ($app.Id+'.cs')
  [IO.File]::WriteAllText($configFile,$config,$utf8)
  $binary = Join-Path $buildRoot $app.Download
  $compilerArguments = @('/nologo','/target:winexe','/platform:anycpu','/optimize+','/debug-','/codepage:65001',
    ('/out:'+$binary), ('/win32icon:'+(Join-Path $SiteRoot "assets/app-icons/$($app.Icon).ico")),
    ('/win32manifest:'+(Join-Path $SiteRoot 'offline/windows.manifest')),
    ('/resource:'+$payload+',AppPayload.zip'),
    ('/reference:'+(Join-Path $compilerRoot 'System.IO.Compression.dll')),
    '/reference:System.Windows.Forms.dll','/reference:System.Drawing.dll',
    (Join-Path $SiteRoot 'offline/WindowsApp.cs'),$configFile)
  & $compiler $compilerArguments
  if ($LASTEXITCODE -ne 0) { throw "Windows app build failed: $($app.Name)" }
  $bytes=[IO.File]::ReadAllBytes($binary)
  [IO.File]::WriteAllBytes((Join-Path $downloadPath $app.Download),$bytes)
  $suiteEntries["ズル吉工房/$($app.Name).exe"]=$bytes
  Write-Output "$($app.Download) ($($bytes.Length) bytes)"
}
$help=@"
ズル吉工房｜Windows用アプリ

1. ZIPを右クリックして「すべて展開」します。
2. 「ズル吉工房」フォルダーの、使いたいアプリのアイコンをダブルクリックします。

アイコンはアプリに組み込み済みです。準備操作やインストーラーはありません。
個別にダウンロードしたEXEも、保存したらそのまま開けます。
$($appCatalog.Count)つのEXEはそれぞれ単独で動き、好きなフォルダーに置いて使えます。
起動すると同梱データを自動準備し、EdgeまたはChromeでアプリを開きます。
必要なデータは同梱しているため、使用中のネット接続は不要です。
おとデッキの「歌声を分ける」はWeb版限定です。Windows版・HTML版では
曲を切る・つなぐ・繰り返す編集と、WAV・MP3の保存を使えます。

このWindows版には配布元の電子署名がありません。Windowsや学校のパソコンの
設定により、ダウンロード・起動時に警告が表示されたり実行できなかったりする場合があります。
実行できない環境では、サイトの「ブラウザーで使う」またはHTML版をご利用ください。

更新するときは最新版のEXEを保存し直してください。
Web版・以前のHTML版の設定は自動移行しません。
Windows版の内部データは %LOCALAPPDATA%\ZurukichiKobo\Apps に保存します。
アプリの保存場所を移動しても、内部データの場所は変わりません。
"@
$suiteEntries['ズル吉工房/はじめに.txt']=$utf8.GetBytes($help)
Write-Package 'timer-offline.zip' $timerEntries
Write-Package 'zurukichi-kobo-offline.zip' $suiteEntries
