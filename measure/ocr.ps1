# Reads text in images with the reader built into Windows. Input: a text file, one "path|language" per line.
# Output: a JSON list of {file, text}, in UTF-8.
param([string]$List, [string]$Out)
Add-Type -AssemblyName System.Runtime.WindowsRuntime
[Windows.Media.Ocr.OcrEngine,Windows.Foundation,ContentType=WindowsRuntime] | Out-Null
[Windows.Graphics.Imaging.BitmapDecoder,Windows.Foundation,ContentType=WindowsRuntime] | Out-Null
[Windows.Storage.StorageFile,Windows.Foundation,ContentType=WindowsRuntime] | Out-Null
$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
function Wait-For($op, $type) {
  $t = $asTask.MakeGenericMethod($type).Invoke($null, @($op)); $t.Wait(-1) | Out-Null; $t.Result
}
$engines = @{}
$res = foreach ($line in [IO.File]::ReadAllLines($List)) {
  if (-not $line) { continue }
  $path, $lang = $line.Split('|')
  if (-not $engines[$lang]) { $engines[$lang] = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage([Windows.Globalization.Language,Windows.Foundation,ContentType=WindowsRuntime]::new($lang)) }
  $f = Wait-For ([Windows.Storage.StorageFile]::GetFileFromPathAsync($path)) ([Windows.Storage.StorageFile])
  $s = Wait-For ($f.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
  $d = Wait-For ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($s)) ([Windows.Graphics.Imaging.BitmapDecoder])
  $b = Wait-For ($d.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
  $r = Wait-For ($engines[$lang].RecognizeAsync($b)) ([Windows.Media.Ocr.OcrResult])
  $s.Dispose()
  [pscustomobject]@{ file = $path; text = $r.Text }
}
[IO.File]::WriteAllText($Out, (ConvertTo-Json @($res) -Depth 3), [Text.UTF8Encoding]::new($false))
