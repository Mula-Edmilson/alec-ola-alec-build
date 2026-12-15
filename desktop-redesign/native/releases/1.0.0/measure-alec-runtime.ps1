param(
  [Parameter(Mandatory)][int]$ProcessId,
  [Parameter(Mandatory)][string]$Destination,
  [Parameter(Mandatory)][ValidateSet('baseline-0.8.5','integration')][string]$Variant,
  [ValidateRange(4,3600)][int]$Samples = 10,
  [ValidateRange(250,5000)][int]$IntervalMilliseconds = 1000,
  [ValidateSet('Idle','Live','Vision','Mission','Concurrent','Remote','Soak')][string]$Workload = 'Idle'
)
$ErrorActionPreference = 'Stop'
$cores = [Environment]::ProcessorCount
. (Join-Path $PSScriptRoot 'alec-native-process-metrics.ps1')

$useCim = $true
try {
  $hostInfo = Get-CimInstance Win32_ComputerSystem -ErrorAction Stop
} catch {
  $useCim = $false
  Initialize-NativeMetrics
  $hostInfo = [pscustomobject]@{
    Model = Get-ItemPropertyValue -LiteralPath 'HKLM:\HARDWARE\DESCRIPTION\System\BIOS' -Name SystemProductName -ErrorAction SilentlyContinue
    TotalPhysicalMemory = [AlecNativeMetrics]::PhysicalBytes()
  }
}

$rootStarted = (Get-Process -Id $ProcessId).StartTime.ToUniversalTime().Ticks
$stopwatch = [Diagnostics.Stopwatch]::StartNew()
$previous = @{}
$previousTime = 0.0
$readings = [Collections.Generic.List[object]]::new()
for ($index = 0; $index -lt $Samples; $index++) {
  if ($useCim) {
    try {
      $tree = Get-CimInstance Win32_Process -Property ProcessId, ParentProcessId -ErrorAction Stop
    } catch {
      $useCim = $false
      Initialize-NativeMetrics
    }
  }
  if (-not $useCim) { $tree = [AlecNativeMetrics]::ProcessTree() }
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
  $roles = @{}
  foreach ($entry in $processes) {
    try {
      $started = $entry.StartTime.ToUniversalTime().Ticks
      if ($entry.Id -eq $ProcessId -and $started -ne $rootStarted) { throw 'The measured process ID was reused.' }
      if ($started -lt $rootStarted) { continue }
      $identity = "$($entry.Id):$started"
      $counter = $entry.TotalProcessorTime.TotalSeconds
      $current[$identity] = $counter
      $delta = if ($previous.ContainsKey($identity)) { [Math]::Max(0, $counter - $previous[$identity]) } else { 0.0 }
      $role = if ($entry.Id -eq $ProcessId) { 'desktop' } else {
        switch -Regex ($entry.ProcessName) {
          '^roamies-node$' { 'sidecar'; break }
          '^roamies-voice$' { 'voice'; break }
          '^roamies-hands$' { 'native-tools'; break }
          '^(msedgewebview2|chrome|msedge)$' { 'webview-or-browser'; break }
          default { 'other' }
        }
      }
      if (-not $roles.ContainsKey($role)) { $roles[$role] = @{ processCount=0; cpuSeconds=0.0; privateBytes=0L; workingBytes=0L } }
      $bucket = $roles[$role]
      $bucket.processCount++
      $bucket.cpuSeconds += $delta
      $bucket.privateBytes += $entry.PrivateMemorySize64
      $bucket.workingBytes += $entry.WorkingSet64
      $cpuDelta += $delta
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
  $perRole = @{}
  foreach ($key in $roles.Keys) {
    $bucket = $roles[$key]
    $roleCpu = if ($index -gt 0 -and $time -gt $previousTime) {
      [Math]::Round(100 * $bucket.cpuSeconds / ($cores * ($time - $previousTime)), 2)
    } else { $null }
    $perRole[$key] = @{ processes=$bucket.processCount; cpuPercentMachine=$roleCpu;
      privateMiB=[Math]::Round($bucket.privateBytes / 1MB,2); summedWorkingSetMiB=[Math]::Round($bucket.workingBytes / 1MB,2) }
  }
  $readings.Add([pscustomobject]@{
    seconds = [Math]::Round($time, 2)
    processes = $current.Count
    cpuPercentMachine = $cpu
    privateMiB = [Math]::Round($private / 1MB, 2)
    summedWorkingSetMiB = [Math]::Round($work / 1MB, 2)
    roles = $perRole
  })
  $previous = $current
  $previousTime = $time
  if ($index -lt ($Samples - 1)) { Start-Sleep -Milliseconds $IntervalMilliseconds }
}
@{
  state = 'measured'
  variant = $Variant
  processTreeSource = if ($useCim) { 'cim' } else { 'win32' }
  workload = if ($Workload -eq 'Idle') {'Idle dashboard, voice and Remote disabled'} else {$Workload}
  intervalMilliseconds = $IntervalMilliseconds
  host = @{ model = $hostInfo.Model; logicalProcessors = $cores; physicalGiB = [Math]::Round($hostInfo.TotalPhysicalMemory / 1GB, 2) }
  sampleCount = $Samples
  cpuMeanPercentMachine = [Math]::Round(($readings | Where-Object { $null -ne $_.cpuPercentMachine } | Measure-Object -Property cpuPercentMachine -Average).Average, 2)
  privateMeanMiB = [Math]::Round(($readings | Measure-Object -Property privateMiB -Average).Average, 2)
  workingSetMeanMiB = [Math]::Round(($readings | Measure-Object -Property summedWorkingSetMiB -Average).Average, 2)
  privatePeakMiB = ($readings | Measure-Object -Property privateMiB -Maximum).Maximum
  privateGrowthMiB = [Math]::Round($readings[-1].privateMiB - $readings[0].privateMiB, 2)
  readings = @($readings.ToArray())
} | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $Destination -Encoding utf8NoBOM
