// Windows launches visit the Start menu catalog only after the direct launch fails.
// Cold PowerShell application discovery can exceed eight seconds on loaded hosts.
// Keep one bounded attempt: a timeout must never trigger another launch.
const DIRECT_TIMEOUT = 20_000;
const CATALOG_TIMEOUT = 15_000;
const CATALOG_REQUIRED = 5;

const DIRECT = String.raw`
if ($env:ROAMIES_OPEN_KIND -eq 'app') {
  $requested = $env:ROAMIES_OPEN
  $processName = [IO.Path]::GetFileNameWithoutExtension($requested)
  $running = if ([IO.Path]::IsPathRooted($requested)) {
    Get-Process -Name $processName -ErrorAction SilentlyContinue |
      Where-Object { $_.Path -eq $requested }
  } else {
    $resolved = Get-Command -Name $requested -CommandType Application -ErrorAction SilentlyContinue |
      Select-Object -First 1
    if ($resolved) {
      Get-Process -Name ([IO.Path]::GetFileNameWithoutExtension($resolved.Source)) -ErrorAction SilentlyContinue |
        Where-Object { !$_.Path -or $_.Path -eq $resolved.Source }
    } else {
      Get-Process | Where-Object {
        $_.ProcessName -eq $processName -or $_.Description -eq $requested
      }
    }
  }
  if ($running) {
    [Console]::Error.WriteLine('The application is already running, but its window was not confirmed. No new instance was started.')
    exit 3
  }
}
try {
  if ($env:ROAMIES_OPEN_APP) {
    Start-Process -FilePath $env:ROAMIES_OPEN_APP -ArgumentList ('"' + $env:ROAMIES_OPEN + '"') -ErrorAction Stop
  } else {
    Start-Process -FilePath $env:ROAMIES_OPEN -ErrorAction Stop
  }
} catch {
  if ($env:ROAMIES_OPEN_KIND -eq 'app' -and $env:ROAMIES_OPEN -notmatch '[\\/:]') { exit 5 }
  $message = if ($env:ROAMIES_OPEN_KIND -eq 'app' -or $env:ROAMIES_OPEN_APP) { 'Unable to find application: ' } else { 'Unable to open target: ' }
  [Console]::Error.WriteLine($message + $_.Exception.Message)
  exit 1
}
`;

const CATALOG = String.raw`
$requested = $env:ROAMIES_OPEN
try {
  $matches = @(Get-StartApps -ErrorAction Stop | Where-Object {
    $_.Name -eq $requested -or $_.AppID -eq $requested
  })
} catch {
  [Console]::Error.WriteLine('Windows Start menu catalog is unavailable.')
  exit 1
}
if ($matches.Count -eq 0) {
  [Console]::Error.WriteLine('Unable to find application: ' + $requested)
  exit 1
}
if ($matches.Count -gt 1) {
  [Console]::Error.WriteLine('Several installed applications match this name. Specify the executable or the exact application ID.')
  exit 4
}
try {
  Start-Process -FilePath ('shell:AppsFolder\' + $matches[0].AppID) -ErrorAction Stop
} catch {
  [Console]::Error.WriteLine('Windows could not start the selected application: ' + $_.Exception.Message)
  exit 1
}
`;

export function createWindowsLauncher(run) {
  let appQueue = Promise.resolve();
  return function winOpen(target, app = '', signal, kind = 'target') {
    const env = { ...process.env, ROAMIES_OPEN: target, ROAMIES_OPEN_APP: app, ROAMIES_OPEN_KIND: kind };
    const invoke = async (script, timeout, timeoutMessage) => {
      signal?.throwIfAborted();
      const result = await run('powershell', ['-NoProfile', '-NonInteractive', '-Command', script], {
        timeout, cancelSignal: signal, env,
      });
      signal?.throwIfAborted();
      if (result.err?.killed && !result.stderr.trim()) return { ...result, stderr: timeoutMessage };
      return result;
    };
    const start = async () => {
      const direct = await invoke(DIRECT, DIRECT_TIMEOUT, 'Windows did not confirm the launch before the deadline.');
      if (direct.err?.killed || direct.err?.code !== CATALOG_REQUIRED || kind !== 'app') return direct;
      return invoke(CATALOG, CATALOG_TIMEOUT, 'Windows Start menu lookup or launch did not finish before the deadline.');
    };
    if (kind !== 'app') return start();
    const pending = appQueue.then(start);
    appQueue = pending.catch(() => {});
    return pending;
  };
}
