param(
  [Parameter(Mandatory)][int]$ProcessId,
  [Parameter(Mandatory)][string]$Destination,
  [Parameter(Mandatory)][ValidateSet('baseline-0.8.5','integration')][string]$Variant,
  [ValidateRange(4,30)][int]$Samples = 10
)
$ErrorActionPreference = 'Stop'
$cores = [Environment]::ProcessorCount
$hostInfo = Get-CimInstance Win32_ComputerSystem
$stopwatch = [Diagnostics.Stopwatch]::StartNew()
$previous = @{}
$previousTime = 0.0
$readings = @()
for ($index = 0; $index -lt $Samples; $index++) {
  $tree = Get-CimInstance Win32_Process -Property ProcessId, ParentProcessId
  $members = [Collections.Generic.HashSet[int]]::new()
  [void]$members.Add($ProcessId)
  do {
    $oldCount = $members.Count
    foreach ($entry in $tree) {
      if ($members.Contains([int]$entry.ParentProcessId)) { [void]$members.Add([int]$entry.ProcessId) }
    }
  } while ($oldCount -ne $members.Count)
  $processes = @(Get-Process -Id @($members) -ErrorAction SilentlyContinue)
  if (-not ($processes | Where-Object Id -eq $ProcessId)) { throw 'The measured ALEC process exited.' }
  $current = @{}
  $work = 0L
  $private = 0L
  $cpuDelta = 0.0
  foreach ($entry in $processes) {
    try {
      $identity = "$($entry.Id):$($entry.StartTime.ToUniversalTime().Ticks)"
      $counter = $entry.TotalProcessorTime.TotalSeconds
      $current[$identity] = $counter
      if ($previous.ContainsKey($identity)) { $cpuDelta += [Math]::Max(0, $counter - $previous[$identity]) }
      $work += $entry.WorkingSet64
      $private += $entry.PrivateMemorySize64
    } catch {
      if ($entry.Id -eq $ProcessId) { throw }
    }
  }
  $time = $stopwatch.Elapsed.TotalSeconds
  $cpu = if ($index -gt 0 -and $time -gt $previousTime) {
    [Math]::Round(100 * $cpuDelta / ($cores * ($time - $previousTime)), 2)
  } else { $null }
  $readings += [pscustomobject]@{
    seconds = [Math]::Round($time, 2)
    processes = $current.Count
    cpuPercentMachine = $cpu
    privateMiB = [Math]::Round($private / 1MB, 2)
    summedWorkingSetMiB = [Math]::Round($work / 1MB, 2)
  }
  $previous = $current
  $previousTime = $time
  if ($index -lt ($Samples - 1)) { Start-Sleep -Milliseconds 1000 }
}
@{
  state = 'measured'
  variant = $Variant
  workload = 'Idle dashboard, voice and Remote disabled'
  host = @{ model = $hostInfo.Model; logicalProcessors = $cores; physicalGiB = [Math]::Round($hostInfo.TotalPhysicalMemory / 1GB, 2) }
  sampleCount = $Samples
  cpuMeanPercentMachine = [Math]::Round(($readings | Where-Object { $null -ne $_.cpuPercentMachine } | Measure-Object -Property cpuPercentMachine -Average).Average, 2)
  privateMeanMiB = [Math]::Round(($readings | Measure-Object -Property privateMiB -Average).Average, 2)
  workingSetMeanMiB = [Math]::Round(($readings | Measure-Object -Property summedWorkingSetMiB -Average).Average, 2)
  readings = $readings
} | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $Destination -Encoding utf8NoBOM
