# Explicit administrator-only, first-install engineering candidate.
# Packaged in the installer; never executed automatically by runtime or updater.
[CmdletBinding(DefaultParameterSetName='Legacy')]
param(
 [Parameter(Mandatory)][string]$SourceDirectory,
 [Parameter(Mandatory)][string]$NodeExecutable,
 [Parameter(Mandatory)][string]$ExpectedManifest,
 [Parameter(Mandatory)][string]$AgentSid,
 [Parameter(Mandatory)][string]$JournalRoot,
 [Parameter(Mandatory,ParameterSetName='Legacy')][switch]$MigrateExisting,
 [Parameter(ParameterSetName='Legacy')][pscredential]$MigrationCredential,
 [Parameter(Mandatory,ParameterSetName='New')][switch]$NewInstallation,
 [Parameter(Mandatory)][switch]$ConfirmProvision
)
$ErrorActionPreference='Stop'
if(!$ConfirmProvision){throw 'Explicit administrator approval required'}
$principal=[Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent())
if(!$principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)){throw 'Elevated administrator required'}
$agent=[Security.Principal.SecurityIdentifier]::new($AgentSid)
if(!$agent.IsAccountSid()){throw 'Specific account SID required'}
if($agent.Value -eq 'S-1-5-18' -or $agent.Value -eq 'S-1-5-19' -or $agent.Value -eq 'S-1-5-20'){throw 'System identity cannot be the agent'}
$agentAccount=Get-LocalUser -SID $agent -ErrorAction Stop
if($MigrationCredential -and $MigrationCredential.UserName -notin @($agentAccount.Name,('.\'+$agentAccount.Name),($env:COMPUTERNAME+'\'+$agentAccount.Name))){throw 'Migration credential must belong to the original standard agent account'}
$admins=Get-LocalGroup -SID 'S-1-5-32-544'
if(Get-LocalGroupMember -Group $admins | Where-Object SID -eq $agent){throw 'Guardian isolation requires a standard agent account'}
if(![IO.Path]::IsPathFullyQualified($JournalRoot)){throw 'Absolute journal path required'}
$root=Join-Path ([Environment]::GetFolderPath('ProgramFiles')) 'ALEC Guardian'
$policy='HKLM:\SOFTWARE\ALEC\Guardian'
if(Test-Path -LiteralPath $root){throw 'Existing Guardian directory: manual review required, never replace'}
if(Test-Path -LiteralPath $policy){throw 'Existing Guardian policy: manual review required'}
if(Get-Service -Name ALECGuardian -ErrorAction SilentlyContinue){throw 'Existing service: manual review required'}
$manifest=Get-Content -LiteralPath $ExpectedManifest -Raw | ConvertFrom-Json -AsHashtable
$files=@('alec-guardian-anchor.mjs','alec-guardian-transport.mjs','alec-guardian-server.mjs','alec-security-journal.mjs','guardian/AlecGuardianService.cs','guardian/Initialize-Guardian.mjs','roamies-node.exe')
$packageFiles=$files+@('guardian/Install-AlecGuardian.ps1','guardian/README.md')
if($manifest.Count -ne $files.Count -and $manifest.Count -ne $packageFiles.Count){throw 'Exact engineering hash manifest required'}
if($manifest.Count -eq $packageFiles.Count){
 foreach($name in @('guardian/Install-AlecGuardian.ps1','guardian/README.md')){
  if($manifest[$name] -notmatch '^[a-fA-F0-9]{64}$' -or (Get-FileHash -LiteralPath (Join-Path $SourceDirectory $name) -Algorithm SHA256).Hash -ne $manifest[$name]){throw 'Packaged provisioner hash mismatch'}
 }
}
$system= [Security.Principal.SecurityIdentifier]::new('S-1-5-18')
$admin= [Security.Principal.SecurityIdentifier]::new('S-1-5-32-544')
function Set-ProtectedDirectory([string]$Path,[object[]]$Entries){
 $acl=[Security.AccessControl.DirectorySecurity]::new()
 $acl.SetOwner($admin)
 $acl.SetAccessRuleProtection($true,$false)
 foreach($entry in $Entries){
  $rule=[Security.AccessControl.FileSystemAccessRule]::new($entry.Sid,$entry.Rights,'ContainerInherit,ObjectInherit','None','Allow')
  $acl.AddAccessRule($rule)
 }
 Set-Acl -LiteralPath $Path -AclObject $acl
}
function Invoke-Sc([string[]]$Arguments){
 & (Join-Path ([Environment]::SystemDirectory) 'sc.exe') @Arguments | Out-Null
 if($LASTEXITCODE -ne 0){throw 'Guardian SCM operation failed'}
}
function Copy-Verified([string]$Name,[string]$Destination){
 $source=if($Name -eq 'roamies-node.exe'){$NodeExecutable}else{Join-Path $SourceDirectory $Name}
 $item=Get-Item -LiteralPath $source -Force
 if($item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)){throw 'Invalid engineering file'}
 $expected=$manifest[$Name]
 if($expected -notmatch '^[a-fA-F0-9]{64}$' -or (Get-FileHash -LiteralPath $source -Algorithm SHA256).Hash -ne $expected){throw ('Engineering digest mismatch: '+$Name)}
 Copy-Item -LiteralPath $source -Destination $Destination
 if((Get-FileHash -LiteralPath $Destination -Algorithm SHA256).Hash -ne $expected){throw ('Copied digest mismatch: '+$Name)}
}
$ownerRules=@(@{Sid=$system;Rights='FullControl'},@{Sid=$admin;Rights='FullControl'})
$created=$false
try{
 New-Item -ItemType Directory -Path $root | Out-Null
 Set-ProtectedDirectory $root $ownerRules
 foreach($name in $files){Copy-Verified $name (Join-Path $root ([IO.Path]::GetFileName($name)))}
 $csc=Join-Path ([Environment]::GetFolderPath('Windows')) 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
 $exe=Join-Path $root 'AlecGuardianService.exe'
 & $csc /nologo /target:exe /platform:x64 /r:System.ServiceProcess.dll ("/out:"+$exe) (Join-Path $root 'AlecGuardianService.cs')
 if($LASTEXITCODE -ne 0 -or !(Test-Path -LiteralPath $exe)){throw 'Guardian service compile failed'}
 Invoke-Sc @('create','ALECGuardian','binPath=',('"'+$exe+'"'),'start=','demand','obj=','NT SERVICE\ALECGuardian')
 $created=$true
 Invoke-Sc @('sidtype','ALECGuardian','unrestricted')
 $guardian=([Security.Principal.NTAccount]::new('NT SERVICE','ALECGuardian')).Translate([Security.Principal.SecurityIdentifier])
 $rootRules=$ownerRules+@(@{Sid=$guardian;Rights='ReadAndExecute'},@{Sid=$agent;Rights='ReadAndExecute'})
 Set-ProtectedDirectory $root $rootRules
 $private=Join-Path $root 'private';$client=Join-Path $root 'client';$ledger=Join-Path $private 'ledger'
 New-Item -ItemType Directory -Path $private,$client | Out-Null
 Set-ProtectedDirectory $private ($ownerRules+@(@{Sid=$guardian;Rights='ReadAndExecute'}))
 Set-ProtectedDirectory $client $rootRules
 New-Item -ItemType Directory -Path $ledger | Out-Null
 Set-ProtectedDirectory $ledger ($ownerRules+@(@{Sid=$guardian;Rights='Modify'}))
 $node=Join-Path $root 'roamies-node.exe'
 $init=Join-Path $root 'Initialize-Guardian.mjs'
 $mode=if($MigrateExisting){'--legacy'}else{'--new'}
 # Rotated DPAPI history requires the original account. A separate admin
 # may explicitly supply that account's credential for a one-time seal.
 $env:NODE_OPTIONS=$null;$env:NODE_PATH=$null
 if($MigrationCredential){
  $receiptDir=Join-Path $root 'migration-receipt'
  New-Item -ItemType Directory -Path $receiptDir | Out-Null
  Set-ProtectedDirectory $receiptDir ($ownerRules+@(@{Sid=$agent;Rights='Modify'}))
  & $node $init --migration-challenge $JournalRoot
  if($LASTEXITCODE -ne 0){throw 'Guardian migration challenge failed'}
  $info=[Diagnostics.ProcessStartInfo]::new()
  $info.FileName=$node
  $info.ArgumentList.Add($init);$info.ArgumentList.Add('--migration-seal');$info.ArgumentList.Add($JournalRoot)
  $info.WorkingDirectory=$root
  $info.UseShellExecute=$false;$info.UserName=$agentAccount.Name;$info.Domain=$env:COMPUTERNAME
  $info.Password=$MigrationCredential.Password;$info.LoadUserProfile=$true
  $probe=[Diagnostics.Process]::Start($info)
  try{
   if(!$probe.WaitForExit(120000)){ $probe.Kill();throw 'Guardian source migration timed out' }
   if($probe.ExitCode -ne 0){throw 'Original identity could not validate and seal history'}
  }finally{$probe.Dispose()}
  $mode='--legacy-sealed'
 }
 & $node $init $mode $JournalRoot
 if($LASTEXITCODE -ne 0){throw 'Guardian baseline provisioning failed'}
 Start-Service -Name ALECGuardian
 (Get-Service -Name ALECGuardian).WaitForStatus('Running',[TimeSpan]::FromSeconds(30))
 & $node $init --verify
 if($LASTEXITCODE -ne 0){throw 'Guardian attestation failed'}
 # Create the protected policy only after successful baseline attestation.
 # Registry64 view is explicit. Existing policy is never overwritten.
 $machine=[Microsoft.Win32.RegistryKey]::OpenBaseKey('LocalMachine','Registry64')
 try{
  if($machine.OpenSubKey('SOFTWARE\ALEC\Guardian')){throw 'Guardian policy already exists'}
  $key=$machine.CreateSubKey('SOFTWARE\ALEC\Guardian')
  try{$key.SetValue('ClientConfig',(Join-Path $client 'client.json'),'String')}finally{$key.Dispose()}
 }finally{$machine.Dispose()}
 Invoke-Sc @('config','ALECGuardian','start=','auto')
 Write-Output 'PASS: Guardian provisioned; protected machine policy active'
}catch{
 if($created){Stop-Service -Name ALECGuardian -ErrorAction SilentlyContinue}
 # Remove a one-time decryption key even if the source process failed.
 # This path is protected by the provisioning ACL, never source-writable.
 $temporary=Join-Path $root 'private\migration-transfer.pem'
 if(Test-Path -LiteralPath $temporary){Remove-Item -LiteralPath $temporary -Force}
 # Preserve partial state and any policy for authorised incident review.
 # Never delete, reset or overwrite the anchor automatically.
 throw
}
