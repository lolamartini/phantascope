# The desktop shortcut runs this. If Downloads holds a newer Phantascope than the installed one, that one is put in its place. Then it opens.
# Nothing is fetched from the internet, and nothing in Downloads is changed.
param([string]$Folder = $PSScriptRoot, [string]$Downloads = '', [switch]$Check)
$page = Join-Path $Folder 'Phantascope.html'
# every copy says near its top when it was built; 0 means it is not a complete copy of Phantascope, or is one from before copies said so
function Get-Built($file) {
  $s = $null
  try {
    $s = [IO.File]::Open($file, 'Open', 'Read', 'ReadWrite'); $b = New-Object byte[] 2048
    $n = $s.Read($b, 0, 2048); $top = [Text.Encoding]::UTF8.GetString($b, 0, $n)
    if ($s.Length -lt 100000) { return [long]0 }
    [void]$s.Seek(-64, 'End'); $n = $s.Read($b, 0, 64); $end = [Text.Encoding]::UTF8.GetString($b, 0, $n)
    if ($top -match '<title>Phantascope</title>' -and $top -match '<meta name="phantascope-built" content="(\d{12})">' -and $end.TrimEnd().EndsWith('</html>')) {
      [void]($top -match 'phantascope-built" content="(\d{12})"'); return [long]$Matches[1]
    }
  } catch { } finally { if ($s) { $s.Dispose() } }
  return [long]0
}
try {
  if (-not $Downloads) { $Downloads = (New-Object -ComObject Shell.Application).NameSpace('shell:Downloads').Self.Path }
  $have = Get-Built $page; $best = $null
  # beside the other downloads, or inside an extracted zip
  $found = @(Get-ChildItem -Path $Downloads -Filter 'Phantascope*.html' -File -ErrorAction SilentlyContinue)
  Get-ChildItem -Path $Downloads -Filter 'Phantascope-for-Windows*' -Directory -ErrorAction SilentlyContinue | ForEach-Object { $found += @(Get-ChildItem -Path $_.FullName -Filter 'Phantascope.html' -File -Recurse -Depth 2 -ErrorAction SilentlyContinue) }
  foreach ($f in $found) { $v = Get-Built $f.FullName; if ($v -gt $have) { $have = $v; $best = $f.FullName } }
  if ($best) { $new = Join-Path $Folder 'new.html'; Copy-Item -LiteralPath $best -Destination $new -Force; Move-Item -LiteralPath $new -Destination $page -Force }
} catch { }   # whatever goes wrong with the update, the installed copy still opens
if ($Check) { "$have"; return }
$chrome = @($env:ProgramFiles, ${env:ProgramFiles(x86)}, $env:LOCALAPPDATA) | Where-Object { $_ } | ForEach-Object { Join-Path $_ 'Google\Chrome\Application\chrome.exe' } | Where-Object { Test-Path $_ } | Select-Object -First 1
if ($chrome) { Start-Process $chrome ('--app=' + ([Uri]$page).AbsoluteUri) } else { Start-Process $page }
