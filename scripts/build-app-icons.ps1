param([string]$SiteRoot = (Split-Path -Parent $PSScriptRoot))
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$out = Join-Path $SiteRoot 'assets/app-icons'
[IO.Directory]::CreateDirectory($out) | Out-Null
$utf8 = New-Object Text.UTF8Encoding($false)
$recipes = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'app-icons.json') -Raw -Encoding UTF8 | ConvertFrom-Json
function Brush($color) { return New-Object Drawing.SolidBrush([Drawing.ColorTranslator]::FromHtml($color)) }
function Round-Path($x,$y,$w,$h,$r) {
  $p = New-Object Drawing.Drawing2D.GraphicsPath
  $d = [single]($r*2)
  $p.AddArc([single]$x,[single]$y,$d,$d,180,90)
  $p.AddArc([single]($x+$w-$d),[single]$y,$d,$d,270,90)
  $p.AddArc([single]($x+$w-$d),[single]($y+$h-$d),$d,$d,0,90)
  $p.AddArc([single]$x,[single]($y+$h-$d),$d,$d,90,90)
  $p.CloseFigure(); return $p
}
foreach ($recipe in $recipes) {
  if ($recipe.svgSource -and $recipe.icoSource) {
    Copy-Item -LiteralPath (Join-Path $SiteRoot $recipe.svgSource) -Destination (Join-Path $out ($recipe.id+'.svg')) -Force
    Copy-Item -LiteralPath (Join-Path $SiteRoot $recipe.icoSource) -Destination (Join-Path $out ($recipe.id+'.ico')) -Force
    continue
  }
  $shapes = ,@('rect',2,2,60,60,14,$recipe.color) + @($recipe.shapes)
  $svg = [Collections.Generic.List[string]]::new()
  $svg.Add('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">')
  foreach ($s in $shapes) {
    switch ($s[0]) {
      'rect' { $svg.Add("<rect x=`"$($s[1])`" y=`"$($s[2])`" width=`"$($s[3])`" height=`"$($s[4])`" rx=`"$($s[5])`" fill=`"$($s[6])`"/>") }
      'circle' { $svg.Add("<circle cx=`"$($s[1])`" cy=`"$($s[2])`" r=`"$($s[3])`" fill=`"$($s[4])`"/>") }
      'line' { $svg.Add("<path d=`"M$($s[1]) $($s[2])L$($s[3]) $($s[4])`" fill=`"none`" stroke=`"$($s[5])`" stroke-width=`"$($s[6])`" stroke-linecap=`"round`"/>") }
      'polygon' { $svg.Add("<polygon points=`"$($s[1])`" fill=`"$($s[2])`"/>") }
      'pie' {
        $a = $s[4]*[Math]::PI/180; $b = ($s[4]+$s[5])*[Math]::PI/180
        $numbers = @($s[1],$s[2],($s[1]+$s[3]*[Math]::Cos($a)),($s[2]+$s[3]*[Math]::Sin($a)),$s[3],($s[1]+$s[3]*[Math]::Cos($b)),($s[2]+$s[3]*[Math]::Sin($b))) | ForEach-Object { ([double]$_).ToString('0.###',[Globalization.CultureInfo]::InvariantCulture) }
        $svg.Add("<path d=`"M$($numbers[0]) $($numbers[1])L$($numbers[2]) $($numbers[3])A$($numbers[4]) $($numbers[4]) 0 0 1 $($numbers[5]) $($numbers[6])Z`" fill=`"$($s[6])`"/>")
      }
    }
  }
  $svg.Add('</svg>')
  [IO.File]::WriteAllText((Join-Path $out ($recipe.id+'.svg')),($svg -join ''),$utf8)
  $images = @()
  foreach ($size in @(16,24,32,48,64,128,256)) {
    $big = [Drawing.Bitmap]::new([int]($size*4),[int]($size*4))
    $g = [Drawing.Graphics]::FromImage($big)
    $g.SmoothingMode = [Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.ScaleTransform([single]($size/16),[single]($size/16))
    foreach ($s in $shapes) {
      switch ($s[0]) {
        'rect' { $b=Brush $s[6]; $p=Round-Path $s[1] $s[2] $s[3] $s[4] $s[5]; $g.FillPath($b,$p); $b.Dispose(); $p.Dispose() }
        'circle' { $b=Brush $s[4]; $g.FillEllipse($b,[single]($s[1]-$s[3]),[single]($s[2]-$s[3]),[single]($s[3]*2),[single]($s[3]*2)); $b.Dispose() }
        'line' { $p=New-Object Drawing.Pen([Drawing.ColorTranslator]::FromHtml($s[5]),[single]$s[6]); $p.StartCap='Round'; $p.EndCap='Round'; $g.DrawLine($p,[single]$s[1],[single]$s[2],[single]$s[3],[single]$s[4]); $p.Dispose() }
        'polygon' { $b=Brush $s[2]; [Drawing.PointF[]]$points=@($s[1].Split(' ') | ForEach-Object { $xy=$_.Split(','); New-Object Drawing.PointF([single]$xy[0],[single]$xy[1]) }); $g.FillPolygon($b,$points); $b.Dispose() }
        'pie' { $b=Brush $s[6]; $g.FillPie($b,[single]($s[1]-$s[3]),[single]($s[2]-$s[3]),[single]($s[3]*2),[single]($s[3]*2),[single]$s[4],[single]$s[5]); $b.Dispose() }
      }
    }
    $g.Dispose()
    $small = [Drawing.Bitmap]::new([int]$size,[int]$size)
    $g = [Drawing.Graphics]::FromImage($small)
    $g.InterpolationMode = [Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.DrawImage($big,0,0,$size,$size); $g.Dispose(); $big.Dispose()
    $stream = New-Object IO.MemoryStream
    $small.Save($stream,[Drawing.Imaging.ImageFormat]::Png)
    $imageBytes=$stream.ToArray(); $stream.Dispose()
    # Classic DIB frames work with Windows shell and older icon readers;
    # keep the 256px frame PNG-compressed for large-icon views.
    if ($size -lt 256) {
      $dibStream=New-Object IO.MemoryStream; $dib=New-Object IO.BinaryWriter($dibStream)
      $maskStride=[int]([Math]::Ceiling($size/32)*4)
      $dib.Write([uint32]40); $dib.Write([int32]$size); $dib.Write([int32]($size*2))
      $dib.Write([uint16]1); $dib.Write([uint16]32); $dib.Write([uint32]0)
      $dib.Write([uint32]($size*$size*4+$maskStride*$size))
      foreach ($zero in 1..4) { $dib.Write([uint32]0) }
      for($y=$size-1;$y -ge 0;$y--){for($x=0;$x -lt $size;$x++){
        $pixel=$small.GetPixel($x,$y)
        $dib.Write([byte]$pixel.B); $dib.Write([byte]$pixel.G); $dib.Write([byte]$pixel.R); $dib.Write([byte]$pixel.A)
      }}
      for($y=$size-1;$y -ge 0;$y--){
        $mask=New-Object byte[] $maskStride
        for($x=0;$x -lt $size;$x++){if($small.GetPixel($x,$y).A -eq 0){$mask[[int][Math]::Floor($x/8)]=$mask[[int][Math]::Floor($x/8)] -bor (128 -shr ($x%8))}}
        $dib.Write([byte[]]$mask)
      }
      $imageBytes=$dibStream.ToArray(); $dib.Dispose(); $dibStream.Dispose()
    }
    $small.Dispose()
    $images += ,@($size,$imageBytes)
  }
  $stream = New-Object IO.MemoryStream; $writer = New-Object IO.BinaryWriter($stream)
  $writer.Write([uint16]0); $writer.Write([uint16]1); $writer.Write([uint16]$images.Count)
  $offset=6+16*$images.Count
  foreach ($entry in $images) {
    $dimension=if($entry[0] -eq 256){0}else{$entry[0]}
    $writer.Write([byte]$dimension); $writer.Write([byte]$dimension); $writer.Write([uint16]0)
    $writer.Write([uint16]1); $writer.Write([uint16]32); $writer.Write([uint32]$entry[1].Length); $writer.Write([uint32]$offset)
    $offset += $entry[1].Length
  }
  foreach ($entry in $images) { $writer.Write([byte[]]$entry[1]) }
  [IO.File]::WriteAllBytes((Join-Path $out ($recipe.id+'.ico')),$stream.ToArray())
  $writer.Dispose(); $stream.Dispose()
}
Write-Output "Prepared $($recipes.Count) SVG/ICO icons."
