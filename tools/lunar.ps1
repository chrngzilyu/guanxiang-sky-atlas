# Convert the unmodified NASA scientific TIFFs to web texture formats on Windows.
Add-Type -AssemblyName PresentationCore
function Export-LunarTexture($source, $target, $encoder) {
  $uri = [Uri](Resolve-Path -LiteralPath $source).Path
  $decoder = [Windows.Media.Imaging.BitmapDecoder]::Create($uri, [Windows.Media.Imaging.BitmapCreateOptions]::PreservePixelFormat, [Windows.Media.Imaging.BitmapCacheOption]::OnLoad)
  $encoder.Frames.Add($decoder.Frames[0])
  $stream = [IO.File]::Create([IO.Path]::GetFullPath($target))
  try { $encoder.Save($stream) } finally { $stream.Dispose() }
}
Set-Location -LiteralPath (Split-Path $PSScriptRoot)
[Environment]::CurrentDirectory = $PWD.Path
$jpg = New-Object Windows.Media.Imaging.JpegBitmapEncoder
$jpg.QualityLevel = 95
Export-LunarTexture 'local-data/lroc_color_poles_8k.tif' 'public/media/moon.jpg' $jpg
Export-LunarTexture 'local-data/ldem_16_uint.tif' 'public/media/relief.png' (New-Object Windows.Media.Imaging.PngBitmapEncoder)
