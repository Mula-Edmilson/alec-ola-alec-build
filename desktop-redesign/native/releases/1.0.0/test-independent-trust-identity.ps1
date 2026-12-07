# Fixed Windows acceptance probe; no production accounts or user data.
$ErrorActionPreference = 'Stop'
$root = Join-Path $env:PUBLIC ('ALEC-TrustIdentity-' + [guid]::NewGuid().ToString('N'))
$guardName = 'AlecGuard' + [guid]::NewGuid().ToString('N').Substring(0,8)
$agentName = 'AlecAgent' + [guid]::NewGuid().ToString('N').Substring(0,8)
$guardPassword = ConvertTo-SecureString ([guid]::NewGuid().ToString('N')+'aB!9'+[guid]::NewGuid().ToString('N')) -AsPlainText -Force
$agentPassword = ConvertTo-SecureString ([guid]::NewGuid().ToString('N')+'aB!9'+[guid]::NewGuid().ToString('N')) -AsPlainText -Force
$created = @()
$process = $null
function Set-FixedAcl([string]$Path,[string[]]$Rules) {
    & icacls.exe $Path /inheritance:r /grant:r @Rules | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Independent identity ACL provisioning failed' }
    & icacls.exe $Path /setowner '*S-1-5-32-544' | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Independent identity owner provisioning failed' }
}
function Invoke-FixedProbe([pscredential]$Credential,[string]$Body,[string]$Receipt) {
    $exe = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
    $receiptDir = Join-Path $root ($Receipt+'-receipt')
    New-Item -ItemType Directory -Path $receiptDir | Out-Null
    $sid = (Get-LocalUser -Name $Credential.UserName).SID.Value
    Set-FixedAcl $receiptDir @('*S-1-5-18:(OI)(CI)F','*S-1-5-32-544:(OI)(CI)F',('*'+$sid+':(OI)(CI)M'))
    $stdout = Join-Path $receiptDir 'result.txt'
    $probe = Join-Path $root ($Receipt+'.ps1')
    $outputLiteral = "'"+$stdout.Replace("'","''")+"'"
    $fixedBody = '$ErrorActionPreference="Stop"; & {'+[Environment]::NewLine+$Body+[Environment]::NewLine+'} | Out-File -LiteralPath '+$outputLiteral+' -Encoding utf8'
    [IO.File]::WriteAllText($probe,$fixedBody,[Text.UTF8Encoding]::new($true))
    $info = [Diagnostics.ProcessStartInfo]::new()
    $info.FileName = $exe
    $info.Arguments = '-NoProfile -NonInteractive -ExecutionPolicy Bypass -File "'+$probe+'"'
    $info.WorkingDirectory = $root
    $info.UseShellExecute = $false
    $info.UserName = $Credential.UserName
    $info.Domain = $env:COMPUTERNAME
    $info.Password = $Credential.Password
    $info.LoadUserProfile = $true
    $script:process = [Diagnostics.Process]::Start($info)
    if (!$script:process.WaitForExit(60000)) { throw 'Independent identity probe timed out' }
    if ($script:process.ExitCode -ne 0) { throw ('Independent identity probe failed: '+$Receipt+'; exit '+$script:process.ExitCode) }
    if (!(Select-String -LiteralPath $stdout -Pattern ('^PASS: '+[regex]::Escape($Receipt)+'$') -Quiet)) { throw 'Independent identity receipt missing' }
    $script:process.Dispose()
    $script:process = $null
    Write-Output ('PASS: '+$Receipt)
}
try {
    $guard = New-LocalUser -Name $guardName -Password $guardPassword -Description 'Ephemeral ALEC guardian acceptance identity'
    $created += $guardName
    $agent = New-LocalUser -Name $agentName -Password $agentPassword -Description 'ALEC standard agent CI identity'
    $created += $agentName
    $users = Get-LocalGroup -SID 'S-1-5-32-545'
    $admins = Get-LocalGroup -SID 'S-1-5-32-544'
    foreach ($identity in @($guard,$agent)) {
        if (!(Get-LocalGroupMember -Group $users | Where-Object SID -eq $identity.SID)) {
            Add-LocalGroupMember -Group $users -Member $identity
        }
        if (Get-LocalGroupMember -Group $admins | Where-Object SID -eq $identity.SID) { throw 'Probe identity must not be administrator' }
    }
    New-Item -ItemType Directory -Path $root | Out-Null
    $g = '*'+$guard.SID.Value
    $a = '*'+$agent.SID.Value
    Set-FixedAcl $root @('*S-1-5-18:(OI)(CI)F','*S-1-5-32-544:(OI)(CI)F',($g+':(OI)(CI)RX'),($a+':(OI)(CI)RX'))
    $store = Join-Path $root 'protected'
    New-Item -ItemType Directory -Path $store | Out-Null
    Set-FixedAcl $store @('*S-1-5-18:(OI)(CI)F','*S-1-5-32-544:(OI)(CI)F',($g+':(OI)(CI)M'),($a+':(OI)(CI)RX'))
    $file = Join-Path $store 'anchor.txt'
    [IO.File]::WriteAllText($file,'initial')
    Set-FixedAcl $file @('*S-1-5-18:F','*S-1-5-32-544:F',($g+':M'),($a+':R'))
    $quoted = "'"+$file.Replace("'","''")+"'"
    $dirQuoted = "'"+$store.Replace("'","''")+"'"
    $guardCred = [pscredential]::new($guardName,$guardPassword)
    $agentCred = [pscredential]::new($agentName,$agentPassword)
    $guardBody = '$ErrorActionPreference="Stop"; $p='+$quoted+'; if([Security.Principal.WindowsIdentity]::GetCurrent().User.Value -ne "'+$guard.SID.Value+'"){throw "wrong guardian SID"}; [IO.File]::AppendAllText($p,"|guardian"); if([IO.File]::ReadAllText($p) -ne "initial|guardian"){throw "guardian write missing"}; Write-Output "PASS: guardian-write"'
    Invoke-FixedProbe $guardCred $guardBody 'guardian-write'
    $agentBody = @'
$ErrorActionPreference = "Stop"
function Must-Deny([scriptblock]$Operation) {
    $denied = $false
    try { & $Operation } catch {
        $e=$_.Exception
        while($e.InnerException){$e=$e.InnerException}
        if($e -is [UnauthorizedAccessException] -or $e -is [System.Security.SecurityException]){$denied=$true}
        else{throw}
    }
    if(!$denied){throw "Unexpected permission"}
}
if([Security.Principal.WindowsIdentity]::GetCurrent().User.Value -ne $expected){throw "wrong agent SID"}
if([IO.File]::ReadAllText($p) -ne "initial|guardian"){throw "read failed"}
Must-Deny { [IO.File]::WriteAllText($p,"tampered") }
Must-Deny { [IO.File]::Delete($p) }
Must-Deny { [IO.File]::WriteAllText((Join-Path $dir "replacement.txt"),"tampered") }
Must-Deny { $acl=Get-Acl -LiteralPath $p; $acl.SetOwner([Security.Principal.WindowsIdentity]::GetCurrent().User); Set-Acl -LiteralPath $p -AclObject $acl -ErrorAction Stop }
if([IO.File]::ReadAllText($p) -ne "initial|guardian"){throw "anchor changed"}
Write-Output "PASS: agent-read-only"
'@
    $agentBody = '$p='+$quoted+'; $dir='+$dirQuoted+'; $expected="'+$agent.SID.Value+'";'+[Environment]::NewLine+$agentBody
    Invoke-FixedProbe $agentCred $agentBody 'agent-read-only'
    if([IO.File]::ReadAllText($file) -ne 'initial|guardian'){throw 'Protected anchor changed'}
    Write-Output 'PASS: separate standard Windows identities enforce protected anchor access'
} finally {
    if($process -and !$process.HasExited){Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue}
    if($process){$process.Dispose()}
    foreach($name in $created){Remove-LocalUser -Name $name -ErrorAction Stop}
    if(Test-Path -LiteralPath $root){Remove-Item -LiteralPath $root -Recurse -Force}
}
