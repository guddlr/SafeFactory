$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$imageRoot = Join-Path $PSScriptRoot '../../output/meshy/current-models'
$data = Get-Content (Join-Path $imageRoot 'manifest.json') -Raw -Encoding utf8 | ConvertFrom-Json
$items = @($data.records | Where-Object { $_.view -eq 'main' })
$font = [System.Drawing.Font]::new('Malgun Gothic', 13)
$small = [System.Drawing.Font]::new('Arial', 10)
$brush = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(29,61,49))
for($sheet=0; $sheet -lt [Math]::Ceiling($items.Count/12); $sheet++) {
  $bitmap = [System.Drawing.Bitmap]::new(1280,1110)
  $g = [System.Drawing.Graphics]::FromImage($bitmap)
  $g.Clear([System.Drawing.Color]::White)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  for($slot=0; $slot -lt 12; $slot++) {
    $idx=$sheet*12+$slot
    if($idx -ge $items.Count){break}
    $item=$items[$idx]; $x=($slot%4)*320; $y=[Math]::Floor($slot/4)*370
    $im=[System.Drawing.Image]::FromFile((Join-Path $imageRoot $item.file))
    $g.DrawImage($im,[int]$x,[int]$y,320,320);$im.Dispose()
    $g.DrawString(('{0:D2}. {1}' -f ($idx+1),$item.label),$font,$brush,[single]($x+12),[single]($y+320))
    $g.DrawString($item.id,$small,$brush,[single]($x+12),[single]($y+347))
  }
  $bitmap.Save((Join-Path $imageRoot ('미리보기-{0:D2}.png' -f ($sheet+1))),[System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose();$bitmap.Dispose()
}
$font.Dispose();$small.Dispose();$brush.Dispose()
Write-Output "Created contact sheets for $($items.Count) assets"
