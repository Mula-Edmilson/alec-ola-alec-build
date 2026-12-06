param(
  [Parameter(Mandatory)][string]$Hands,
  [Parameter(Mandatory)][string]$Destination,
  [string]$FocusProbe
)
$ErrorActionPreference = 'Stop'
$fixtureProcesses = @()
function Invoke-Hands {
  param([string[]]$Arguments)
  $response = & $Hands @Arguments
  if ($LASTEXITCODE) { throw "Native helper failed for $($Arguments[0]) with exit code $LASTEXITCODE." }
  return ($response | ConvertFrom-Json)
}
function Open-Fixture {
  param([string]$Title)
  $content = @'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$form = [Windows.Forms.Form]::new()
$form.Text = '@TITLE@'
$form.Width = 420
$form.Height = 260
$form.StartPosition = 'CenterScreen'
$form.Add_Shown({ $form.Activate() })
[Windows.Forms.Application]::Run($form)
'@
  $encoded = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($content.Replace('@TITLE@', $Title)))
  $powershell = Join-Path $env:SystemRoot 'System32/WindowsPowerShell/v1.0/powershell.exe'
  return Start-Process -FilePath $powershell -ArgumentList @('-WindowStyle','Hidden','-STA','-NoProfile','-NonInteractive','-EncodedCommand',$encoded) -PassThru
}
function Find-Fixture {
  param([string]$Title)
  for ($i = 0; $i -lt 30; $i++) {
    $windows = (Invoke-Hands -Arguments @('windows')).windows
    $matches = @($windows | Where-Object title -eq $Title)
    if ($matches.Count -eq 1 -and $matches[0].id) { return $matches[0] }
    Start-Sleep -Milliseconds 300
  }
  throw 'The test window was unavailable in the interactive Windows session.'
}
function Observe-Window {
  param([long]$Handle, [string]$Action = 'status')
  return (Invoke-Hands -Arguments @('window-state', [string]$Handle, $Action)).state
}

$prefix = 'ALEC-QA-' + [Guid]::NewGuid().ToString('N')
try {
  $fixtureProcesses += Open-Fixture -Title "$prefix-A"
  $first = Find-Fixture -Title "$prefix-A"
  $fixtureProcesses += Open-Fixture -Title "$prefix-B"
  $second = Find-Fixture -Title "$prefix-B"
  $null = Observe-Window -Handle $second.id -Action 'focus'
  $before = Observe-Window -Handle $first.id
  $other = Observe-Window -Handle $second.id
  if ($before.id -ne $first.id -or -not $before.visible -or $before.foreground -or $before.maximized -or -not $other.foreground) {
    throw 'Could not establish a visible, non-maximized first window behind the second window.'
  }
  $null = Observe-Window -Handle $first.id -Action 'focus'
  $focused = Observe-Window -Handle $first.id
  if ($focused.id -ne $first.id -or -not $focused.foreground -or (Observe-Window -Handle $second.id).foreground) {
    throw 'A fresh native observation did not verify exact foreground focus.'
  }
  $null = Observe-Window -Handle $first.id -Action 'maximize'
  $maximized = Observe-Window -Handle $first.id
  if ($maximized.id -ne $first.id -or -not $maximized.visible -or -not $maximized.maximized -or (Observe-Window -Handle $second.id).maximized) {
    throw 'A fresh native observation did not verify exact maximization.'
  }
  @{
    state='verified'; scenario='Two actual WinForms Windows fixtures'; focused=$focused.foreground;
    maximized=$maximized.maximized; targetHwnd=$first.id; distinctHwnd=$second.id;
    initiallyForeground=$before.foreground; initiallyMaximized=$before.maximized
  } | ConvertTo-Json | Set-Content -LiteralPath $Destination -Encoding utf8NoBOM
  Write-Output 'Windows native fixture verified exact HWND foreground and maximization.'
  if ($FocusProbe) {
    $ready = Join-Path (Split-Path $Destination) 'uia-probe-ready.tmp'
    $capture = Join-Path (Split-Path $Destination) 'ALEC-native-uia-focus.json'
    $observer = $null
    try {
      $node = (Get-Command node -ErrorAction Stop).Source
      $observer = Start-Process -FilePath $node -ArgumentList @('"' + $FocusProbe + '"','"' + $ready + '"','"' + $capture + '"') -WindowStyle Hidden -PassThru
      for ($i=0; $i -lt 24 -and -not (Test-Path $ready) -and -not $observer.HasExited; $i++) {
        Start-Sleep -Milliseconds 250
      }
      if (-not (Test-Path $ready)) { throw 'UI Automation event handler did not register.' }
      $null = Observe-Window -Handle $second.id -Action 'focus'
      $null = Observe-Window -Handle $first.id -Action 'focus'
      for ($i=0; $i -lt 16 -and -not (Test-Path $capture) -and -not $observer.HasExited; $i++) {
        Start-Sleep -Milliseconds 250
      }
      if (-not (Test-Path $capture)) { throw 'UI Automation did not report the fixture foreground transition.' }
      Write-Output 'UI Automation observed a real window focus event.'
    } catch {
      @{ state='not_verified'; reason=$_.Exception.Message } | ConvertTo-Json |
        Set-Content -LiteralPath $capture -Encoding utf8NoBOM
    } finally {
      if ($observer -and -not $observer.HasExited) { Stop-Process -Id $observer.Id -ErrorAction SilentlyContinue }
      Remove-Item -LiteralPath $ready -ErrorAction SilentlyContinue
    }
  }
} finally {
  foreach ($process in $fixtureProcesses) {
    if (-not $process.HasExited) { Stop-Process -Id $process.Id -ErrorAction SilentlyContinue }
  }
}
