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
function Initialize-NativeMetrics {
  if ('AlecNativeMetrics' -as [type]) { return }
  Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Runtime.InteropServices;
using Microsoft.Win32.SafeHandles;

public static class AlecNativeMetrics {
    public sealed class ProcessLink {
        public int ProcessId { get; set; }
        public int ParentProcessId { get; set; }
    }

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct ProcessEntry {
        public uint Size;
        public uint Usage;
        public uint ProcessId;
        public UIntPtr HeapId;
        public uint ModuleId;
        public uint Threads;
        public uint ParentProcessId;
        public int Priority;
        public uint Flags;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)]
        public string Executable;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct MemoryStatus {
        public uint Size;
        public uint Load;
        public ulong PhysicalTotal;
        public ulong PhysicalAvailable;
        public ulong PageFileTotal;
        public ulong PageFileAvailable;
        public ulong VirtualTotal;
        public ulong VirtualAvailable;
        public ulong ExtendedVirtualAvailable;
    }

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern SafeFileHandle CreateToolhelp32Snapshot(uint flags, uint processId);
    [DllImport("kernel32.dll", EntryPoint = "Process32FirstW", SetLastError = true)]
    private static extern bool Process32First(SafeFileHandle snapshot, ref ProcessEntry entry);
    [DllImport("kernel32.dll", EntryPoint = "Process32NextW", SetLastError = true)]
    private static extern bool Process32Next(SafeFileHandle snapshot, ref ProcessEntry entry);
    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool GlobalMemoryStatusEx(ref MemoryStatus memory);

    public static ProcessLink[] ProcessTree() {
        const uint snapshotProcesses = 0x00000002;
        const int noMoreFiles = 18;
        using (var snapshot = CreateToolhelp32Snapshot(snapshotProcesses, 0)) {
            if (snapshot.IsInvalid) throw new Win32Exception(Marshal.GetLastWin32Error());
            var entry = new ProcessEntry { Size = (uint)Marshal.SizeOf(typeof(ProcessEntry)) };
            var links = new List<ProcessLink>();
            if (!Process32First(snapshot, ref entry)) throw new Win32Exception(Marshal.GetLastWin32Error());
            do {
                links.Add(new ProcessLink { ProcessId = (int)entry.ProcessId, ParentProcessId = (int)entry.ParentProcessId });
            } while (Process32Next(snapshot, ref entry));
            int error = Marshal.GetLastWin32Error();
            if (error != noMoreFiles) throw new Win32Exception(error);
            return links.ToArray();
        }
    }

    public static ulong PhysicalBytes() {
        var memory = new MemoryStatus { Size = (uint)Marshal.SizeOf(typeof(MemoryStatus)) };
        if (!GlobalMemoryStatusEx(ref memory)) throw new Win32Exception(Marshal.GetLastWin32Error());
        return memory.PhysicalTotal;
    }
}
'@
}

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
