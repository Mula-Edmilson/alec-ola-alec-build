# CI-only cleanup of an explicitly started Desktop process and its observed
# descendants. Never kill by executable name or a recycled numeric PID.
param(
  [Parameter(Mandatory)][System.Diagnostics.Process]$RootProcess,
  [ValidateRange(1000,60000)][int]$TimeoutMilliseconds = 15000
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'alec-native-process-metrics.ps1')
if ($RootProcess.HasExited) {
  Write-Host 'ALEC cleanup: original root already exited.'
  return
}
Initialize-NativeMetrics
$tracked = [Collections.Generic.Dictionary[int,System.Diagnostics.Process]]::new()
$started = [Collections.Generic.Dictionary[int,long]]::new()
$rootId = $RootProcess.Id
# Open/pin handles before any termination. A handle continues to refer to the
# original process even when the operating system recycles its numeric PID.
[void]$RootProcess.Handle
$rootStarted = $RootProcess.StartTime.ToUniversalTime().Ticks
$tracked.Add($rootId,$RootProcess)
$started.Add($rootId,$rootStarted)
$timer = [Diagnostics.Stopwatch]::StartNew()
try {
  $links = @([AlecNativeMetrics]::ProcessTree())
  # Build only the tree below this exact root. Reject older children (stale
  # parent IDs) and never walk into unrelated process trees.
  do {
    $count = $tracked.Count
    foreach ($link in $links) {
      $id = [int]$link.ProcessId
      $parentId = [int]$link.ParentProcessId
      if ($id -le 0 -or $tracked.ContainsKey($id) -or -not $tracked.ContainsKey($parentId)) { continue }
      $child = Get-Process -Id $id -ErrorAction SilentlyContinue
      if (-not $child) {
        if (@([AlecNativeMetrics]::ProcessTree() | Where-Object ProcessId -eq $id).Count) { throw "Unable to inspect observed descendant PID $id" }
        continue
      }
      $keep = $false
      try {
        if ($child.HasExited) { continue }
        [void]$child.Handle
        $ticks = $child.StartTime.ToUniversalTime().Ticks
        if ($ticks -lt $started[$parentId]) { continue }
        $tracked.Add($id,$child)
        $started.Add($id,$ticks)
        $keep = $true
      } catch {
        if (-not $child.HasExited) { throw }
      } finally {
        if (-not $keep) { $child.Dispose() }
      }
    }
  } while ($tracked.Count -ne $count)
  # .NET can report a partial tree-kill error if a child exits concurrently.
  # This is not a passing cleanup by itself: individually verify every
  # captured process and fall back to terminating live original handles.
  try {
    if (-not $RootProcess.HasExited) { $RootProcess.Kill($true) }
  } catch {
    Write-Warning 'ALEC cleanup: tree termination returned an error; checking original process handles.'
  }
  $order = @($RootProcess) + @($tracked.Values | Where-Object Id -ne $rootId)
  foreach ($process in $order) {
    if ($process.HasExited) { continue }
    try { $process.Kill() } catch {
      if (-not $process.HasExited) { Write-Warning "ALEC cleanup: individual termination returned an error for PID $($process.Id); verifying exit." }
    }
  }
  foreach ($process in $order) {
    if ($process.HasExited) { continue }
    $remaining = [Math]::Max(0,$TimeoutMilliseconds - [int]$timer.ElapsedMilliseconds)
    if (-not $process.WaitForExit($remaining)) { throw "ALEC cleanup failed: observed process PID $($process.Id) is still running" }
  }
  if (@($order | Where-Object { -not $_.HasExited }).Count) { throw 'ALEC cleanup could not verify all observed process exits' }
  Write-Host "ALEC cleanup: verified exit of $($tracked.Count) observed process(es)."
} finally {
  foreach ($process in $tracked.Values) {
    if ($process.Id -ne $rootId) { $process.Dispose() }
  }
}
