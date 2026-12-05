# Renders the Word Up PNG app icons (style A: white "Aa" card on cobalt, yellow dot).
# Usage (PowerShell, from the app folder):  powershell -ExecutionPolicy Bypass -File scripts\make-icons.ps1
Add-Type -AssemblyName System.Drawing
$out = Join-Path $PSScriptRoot "..\icons"
New-Item -ItemType Directory -Force $out | Out-Null

function RoundRect([System.Drawing.Graphics]$g, $brush, [float]$x, [float]$y, [float]$w, [float]$h, [float]$r) {
  $p = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = $r * 2
  $p.AddArc($x, $y, $d, $d, 180, 90); $p.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
  $p.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90); $p.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
  $p.CloseFigure(); $g.FillPath($brush, $p); $p.Dispose()
}

# $scale: size of the card relative to the icon (smaller for maskable so it stays in the safe zone)
function Make-Icon([int]$size, [string]$name, [double]$scale) {
  $bmp = New-Object System.Drawing.Bitmap $size, $size
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'AntiAlias'; $g.TextRenderingHint = 'AntiAliasGridFit'; $g.InterpolationMode = 'HighQualityBicubic'
  $blue = [System.Drawing.ColorTranslator]::FromHtml('#2747d6')
  $g.Clear($blue)
  $cw = $size * 0.625 * $scale; $ch = $size * 0.53 * $scale
  $cx = ($size - $cw) / 2; $cy = ($size - $ch) / 2
  RoundRect $g ([System.Drawing.Brushes]::White) $cx $cy $cw $ch ($cw * 0.2)
  $font = New-Object System.Drawing.Font 'Segoe UI', ([float]($ch * 0.5)), ([System.Drawing.FontStyle]::Bold), ([System.Drawing.GraphicsUnit]::Pixel)
  $fmt = New-Object System.Drawing.StringFormat; $fmt.Alignment = 'Center'; $fmt.LineAlignment = 'Center'
  $tb = New-Object System.Drawing.SolidBrush $blue
  $g.DrawString('Aa', $font, $tb, (New-Object System.Drawing.RectangleF $cx, ($cy + $ch * 0.03), $cw, $ch), $fmt)
  $sun = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml('#ffd23f'))
  $r = $cw * 0.12
  $g.FillEllipse($sun, [float]($cx + $cw - $r * 1.1), [float]($cy - $r * 0.6), [float]($r * 2), [float]($r * 2))
  $bmp.Save((Join-Path $out $name), [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $bmp.Dispose()
  Write-Output "wrote icons\$name"
}

Make-Icon 192 'icon-192.png' 1.0
Make-Icon 512 'icon-512.png' 1.0
Make-Icon 512 'maskable-512.png' 0.78
Make-Icon 180 'apple-touch-icon.png' 1.0
