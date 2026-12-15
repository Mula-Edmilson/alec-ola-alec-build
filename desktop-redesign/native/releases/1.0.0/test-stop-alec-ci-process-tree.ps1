# Real Windows process-tree acceptance: a persistent parent and child, a
# concurrently exiting child, and an unrelated process that must survive.
$ErrorActionPreference = 'Stop'
$cleanup = Join-Path $PSScriptRoot 'stop-alec-ci-process-tree.ps1'
$dir = Join-Path ([IO.Path]::GetTempPath()) ('alec-cleanup-test-' + [guid]::NewGuid())
New-Item -ItemType Directory -Path $dir | Out-Null
$pwsh = (Get-Process -Id $PID).Path
$parent = $null
$unrelated = $null
$child = $null
$short = $null
function Start-TestProcess([string]$Script) {
  $encoded = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($Script))
  Start-Process -FilePath $pwsh -ArgumentList @('-NoProfile','-NonInteractive','-EncodedCommand',$encoded) -WindowStyle Hidden -PassThru
}
try {
  $unrelated = Start-TestProcess 'Start-Sleep -Seconds 60'
  $receipt = Join-Path $dir 'children.json'
  $escaped = $receipt.Replace("'","''")
  $exe = $pwsh.Replace("'","''")
  $parentScript = @"
`$ErrorActionPreference = 'Stop'
`$a = Start-Process -FilePath '$exe' -ArgumentList @('-NoProfile','-NonInteractive','-Command','Start-Sleep -Seconds 60') -WindowStyle Hidden -PassThru
`$b = Start-Process -FilePath '$exe' -ArgumentList @('-NoProfile','-NonInteractive','-Command','Start-Sleep -Milliseconds 1500') -WindowStyle Hidden -PassThru
@{ persistent=`$a.Id; transient=`$b.Id } | ConvertTo-Json -Compress | Set-Content -LiteralPath '$escaped'
Start-Sleep -Seconds 60
"@
  $parent = Start-TestProcess $parentScript
  for ($i=0; $i -lt 100 -and -not (Test-Path -LiteralPath $receipt); $i++) {
    if ($parent.HasExited) { throw 'Fixture parent exited before creating children' }
    Start-Sleep -Milliseconds 100
  }
  if (-not (Test-Path -LiteralPath $receipt)) { throw 'Fixture did not create child receipt' }
  $ids = Get-Content -LiteralPath $receipt -Raw | ConvertFrom-Json
  $child = Get-Process -Id $ids.persistent -ErrorAction Stop
  [void]$child.Handle
  $short = Get-Process -Id $ids.transient -ErrorAction SilentlyContinue
  if ($short) { [void]$short.Handle }
  & $cleanup -RootProcess $parent
  if (-not $parent.HasExited -or -not $child.HasExited -or ($short -and -not $short.HasExited)) { throw 'Observed process tree survived cleanup' }
  if ($unrelated.HasExited) { throw 'Cleanup terminated an unrelated process' }
  # A second cleanup is safe after the original root already exited.
  & $cleanup -RootProcess $parent
  if ($unrelated.HasExited) { throw 'Repeated cleanup terminated unrelated process' }
  Write-Host 'PASS: process-tree cleanup verified parent/children, repeated exit and unrelated process isolation.'
} finally {
  foreach ($process in @($parent,$child,$short,$unrelated)) {
    if ($process) {
      try { if (-not $process.HasExited) { $process.Kill($true); [void]$process.WaitForExit(5000) } } catch { Write-Warning 'Fixture process cleanup required runner teardown.' }
      $process.Dispose()
    }
  }
  Remove-Item -LiteralPath $dir -Recurse -Force -ErrorAction SilentlyContinue
}
