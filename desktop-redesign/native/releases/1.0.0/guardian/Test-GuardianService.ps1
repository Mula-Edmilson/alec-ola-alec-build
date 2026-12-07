# Mandatory Windows CI acceptance; uses isolated synthetic history and an
# ephemeral standard account. Never run automatically on a personal computer.
param([string]$InstalledDesktop,[switch]$RotatedMigration)
$ErrorActionPreference='Stop'
if($env:GITHUB_ACTIONS -ne 'true'){throw 'CI-only service acceptance fixture'}
$source=(Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$node=(Get-Command node.exe -ErrorAction Stop).Source
if($InstalledDesktop){
 $InstalledDesktop=(Resolve-Path -LiteralPath $InstalledDesktop).Path
 $installDir=Split-Path -Parent $InstalledDesktop
 $source=Join-Path $installDir 'guardian-runtime'
 $node=Join-Path $installDir 'roamies-node.exe'
}
function Assert-InstalledPolicy([int]$Expected){
 if(!$InstalledDesktop){return}
 $oldConfig=$env:ALEC_GUARDIAN_CONFIG;$oldRequired=$env:ALEC_GUARDIAN_REQUIRED
 try{
  $env:ALEC_GUARDIAN_CONFIG='C:\untrusted\fake-guardian.json'
  $env:ALEC_GUARDIAN_REQUIRED='0'
  $probe=Start-Process -FilePath $InstalledDesktop -ArgumentList '--alec-guardian-policy-check' -Wait -PassThru
  if($probe.ExitCode -ne $Expected){throw ('Installed Desktop policy exit mismatch: '+$probe.ExitCode+' expected '+$Expected)}
 }finally{$env:ALEC_GUARDIAN_CONFIG=$oldConfig;$env:ALEC_GUARDIAN_REQUIRED=$oldRequired}
}
$serviceRoot=Join-Path ([Environment]::GetFolderPath('ProgramFiles')) 'ALEC Guardian'
$policy='HKLM:\SOFTWARE\ALEC\Guardian'
if((Test-Path -LiteralPath $serviceRoot) -or (Test-Path -LiteralPath $policy) -or (Get-Service ALECGuardian -ErrorAction SilentlyContinue)){throw 'Refusing to touch an existing Guardian installation'}
Assert-InstalledPolicy 10
$fixture=Join-Path $env:PUBLIC ('ALEC-Guardian-Service-CI-'+[guid]::NewGuid().ToString('N'))
$name='AlecSvc'+[guid]::NewGuid().ToString('N').Substring(0,8)
$password=ConvertTo-SecureString ([guid]::NewGuid().ToString('N')+'aB!9'+[guid]::NewGuid().ToString('N')) -AsPlainText -Force
$created=$false
$child=$null
function Set-FixtureAcl([string]$Path,[string]$Access){
 & icacls.exe $Path /inheritance:r /grant:r '*S-1-5-18:(OI)(CI)F' '*S-1-5-32-544:(OI)(CI)F' ('*'+$identity.SID.Value+':(OI)(CI)'+$Access) | Out-Null
 if($LASTEXITCODE -ne 0){throw 'Fixture ACL setup failed'}
 & icacls.exe $Path /setowner '*S-1-5-32-544' | Out-Null
 if($LASTEXITCODE -ne 0){throw 'Fixture owner setup failed'}
}
try{
 $identity=New-LocalUser -Name $name -Password $password -Description 'ALEC Guardian service CI agent'
 $created=$true
 $users=Get-LocalGroup -SID 'S-1-5-32-545'
 if(!(Get-LocalGroupMember -Group $users | Where-Object SID -eq $identity.SID)){Add-LocalGroupMember -Group $users -Member $identity}
 $admins=Get-LocalGroup -SID 'S-1-5-32-544'
 if(Get-LocalGroupMember -Group $admins | Where-Object SID -eq $identity.SID){throw 'Acceptance agent must not be administrator'}
 New-Item -ItemType Directory -Path $fixture | Out-Null
 Set-FixtureAcl $fixture 'RX'
 $data=Join-Path $fixture 'data'
 New-Item -ItemType Directory -Path $data | Out-Null
 Set-FixtureAcl $data 'M'
 $journal=Join-Path $data 'journal'
 if($InstalledDesktop){
  $profileDir=Join-Path $data 'Roamies\Data'
  New-Item -ItemType Directory -Force $profileDir | Out-Null
  Set-Content -LiteralPath (Join-Path $profileDir 'settings.json') '{"onboarded":true,"setupVersion":2,"voice":false,"allowActions":true,"alecRemoteEnabled":false,"seenVersion":"0.1.51"}' -Encoding utf8NoBOM
  $journal=Join-Path $profileDir 'alec-security-audit-v1'
 }
 $seedScript=Join-Path $fixture 'seed.mjs'
 [IO.File]::WriteAllText($seedScript,@'
import {pathToFileURL} from 'node:url';
const {createSecurityJournal}=await import(pathToFileURL(process.argv[2]).href);
const journal=createSecurityJournal({root:process.argv[3]});
const receipt=journal.append({action:'activate'});
if(receipt.sequence!==1)throw Error('seed failed');
'@)
 & $node $seedScript (Join-Path $source 'alec-security-journal.mjs') $journal
 if($LASTEXITCODE -ne 0){throw 'Legacy seed failed'}
 $baselineCount=1
 if($RotatedMigration){
  $journal=Join-Path $data 'rotated'
  $seedNode=Join-Path $fixture 'seed-node.exe'
  Copy-Item -LiteralPath $node -Destination $seedNode
  Copy-Item -LiteralPath (Join-Path $source 'alec-security-journal.mjs') -Destination (Join-Path $fixture 'seed-journal.mjs')
  $rotatedScript=Join-Path $fixture 'seed-rotated.mjs'
  [IO.File]::WriteAllText($rotatedScript,@'
import {createHash} from 'node:crypto';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createSecurityJournal} from './seed-journal.mjs';
const root=process.argv[2];mkdirSync(root);
let previous='0'.repeat(64),lines=[];
for(let seq=1;seq<=4096;seq++){
 const body={seq,time:1234,action:'activate',outcome:'recorded',resourceHash:null,correlation:null,before:null,after:null,previous};
 const hash=createHash('sha256').update(JSON.stringify(body)).digest('hex');
 lines.push(JSON.stringify({body,hash})+'\n');previous=hash;
}
const log=lines.join('');
writeFileSync(join(root,'events.jsonl'),log);
writeFileSync(join(root,'checkpoint.json'),JSON.stringify({version:1,count:4096,last:previous,bytes:Buffer.byteLength(log)}));
const j=createSecurityJournal({root,rotation:true});if(j.append({action:'disable'}).sequence!==4097)throw Error('rotation seed failed');
'@)
  $seedInfo=[Diagnostics.ProcessStartInfo]::new()
  $seedInfo.FileName=$seedNode;$seedInfo.ArgumentList.Add($rotatedScript);$seedInfo.ArgumentList.Add($journal)
  $seedInfo.WorkingDirectory=$fixture;$seedInfo.UseShellExecute=$false;$seedInfo.UserName=$name;$seedInfo.Domain=$env:COMPUTERNAME;$seedInfo.Password=$password;$seedInfo.LoadUserProfile=$true
  $seedProcess=[Diagnostics.Process]::Start($seedInfo)
  try{if(!$seedProcess.WaitForExit(120000)){ $seedProcess.Kill();throw 'Rotated seed timed out' };if($seedProcess.ExitCode -ne 0){throw 'Original account rotation seed failed'}}finally{$seedProcess.Dispose()}
  $baselineCount=4097
  $denialScript=Join-Path $fixture 'deny-admin.mjs'
  [IO.File]::WriteAllText($denialScript,@'
import {inspectLegacyJournalForGuardian} from './seed-journal.mjs';
try{inspectLegacyJournalForGuardian({root:process.argv[2]});process.exitCode=2;}
catch(e){if(e.message!=='security_audit_key_unavailable')throw e;console.log('PASS: distinct administrator cannot unwrap original DPAPI key');}
'@)
  & $node $denialScript $journal
  if($LASTEXITCODE -ne 0){throw 'Expected cross-account DPAPI denial was not proven'}
 }
 $initial=Get-Content -LiteralPath (Join-Path $journal 'events.jsonl') -Raw
 $before=@{}
 if($RotatedMigration){
  foreach($file in @((Join-Path $journal 'events.jsonl'),(Join-Path $journal 'checkpoint.json'),(Join-Path $journal 'continuity-id'),($journal+'.continuity.json'),($journal+'.archive-001'),($journal+'.rotation.json'),($journal+'.rotation-key.dpapi'))){
   $before[$file]=(Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash
  }
 }
 $manifest=@{}
 foreach($file in @('alec-guardian-anchor.mjs','alec-guardian-transport.mjs','alec-guardian-server.mjs','alec-security-journal.mjs','guardian/AlecGuardianService.cs','guardian/Initialize-Guardian.mjs','roamies-node.exe')){
  $path=if($file -eq 'roamies-node.exe'){$node}else{Join-Path $source $file}
  $manifest[$file]=(Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash
 }
 $manifestFile=Join-Path $fixture 'manifest.json'
 $manifest | ConvertTo-Json | Set-Content -LiteralPath $manifestFile -Encoding utf8
 # This manifest pins the checked-out engineering fixture; it is not a production signature.
 $provisioner=Join-Path $PSScriptRoot 'Install-AlecGuardian.ps1'
 if($InstalledDesktop){
  $provisioner=Join-Path $source 'guardian\Install-AlecGuardian.ps1'
  $manifestFile=Join-Path $source 'guardian-manifest.json'
 }
 if($RotatedMigration){
  $credential=[pscredential]::new($name,$password)
  & $provisioner -SourceDirectory $source -NodeExecutable $node -ExpectedManifest $manifestFile -AgentSid $identity.SID.Value -JournalRoot $journal -MigrateExisting -MigrationCredential $credential -ConfirmProvision
  foreach($file in $before.Keys){if((Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash -ne $before[$file]){throw 'Rotated migration changed legacy history'}}
  if(Test-Path -LiteralPath (Join-Path $serviceRoot 'private\migration-transfer.pem')){throw 'One-time transfer key retained'}
 }else{
  & $provisioner -SourceDirectory $source -NodeExecutable $node -ExpectedManifest $manifestFile -AgentSid $identity.SID.Value -JournalRoot $journal -MigrateExisting -ConfirmProvision
 }
 Assert-InstalledPolicy 0
 if($InstalledDesktop){
  $machine=[Microsoft.Win32.RegistryKey]::OpenBaseKey('LocalMachine','Registry64')
  $key=$machine.OpenSubKey('SOFTWARE\ALEC\Guardian',$true)
  $saved=$key.GetValue('ClientConfig')
  try{
   $key.SetValue('ClientConfig','relative-invalid-path','String')
   Assert-InstalledPolicy 12
  }finally{$key.SetValue('ClientConfig',$saved,'String');$key.Dispose();$machine.Dispose()}
  Assert-InstalledPolicy 0
  Write-Output 'PASS: installed Desktop ignores spoofed environment and rejects malformed Guardian machine policy'
 }
 $svc=Get-CimInstance Win32_Service -Filter "Name='ALECGuardian'"
 if($svc.StartName -ne 'NT SERVICE\ALECGuardian' -or $svc.State -ne 'Running'){throw 'SCM identity or state mismatch'}
 if((Get-Content -LiteralPath (Join-Path $journal 'events.jsonl') -Raw) -ne $initial){throw 'Migration changed previous journal bytes'}
 $clientConfig=Join-Path $serviceRoot 'client\client.json'
 $agentNode=Join-Path $fixture 'agent.mjs'
 [IO.File]::WriteAllText($agentNode,@'
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
const [root,config,journalRoot,baselineArg,mode]=process.argv.slice(2);
const {readGuardianClient}=await import(pathToFileURL(join(root,'alec-guardian-transport.mjs')).href);
const {createSecurityJournal}=await import(pathToFileURL(join(root,'alec-security-journal.mjs')).href);
const client=readGuardianClient(config);
const baseline=Number(baselineArg),expected=mode==='verify'?baseline+1:baseline;
if(client.state().count!==expected)throw Error('migration baseline mismatch');
const journal=createSecurityJournal({root:journalRoot,guardian:client,rotation:baseline>1});
if(!journal.status().available)throw Error('journal not available');
if(mode==='verify'){
 const local=journal.status(),observed=client.state();
 if(local.count!==baseline+1||observed.head!==local.head)throw Error('restart anchor mismatch');
}else{
 const receipt=journal.append({action:'disable'}),observed=client.state();
 if(receipt.sequence!==baseline+1||observed.count!==baseline+1||observed.head!==receipt.hash)throw Error('guardian commit missing');
}
console.log('PASS: agent journal append anchored by installed service');
'@)
 $probe=Join-Path $fixture 'agent.ps1'
 $body=@'
param([string]$Root,[string]$Fixture,[string]$Journal,[string]$ExpectedSid,[int]$Baseline,[switch]$VerifyOnly)
$ErrorActionPreference="Stop"
if([Security.Principal.WindowsIdentity]::GetCurrent().User.Value -ne $ExpectedSid){throw "Wrong agent SID"}
function Must-Deny([scriptblock]$Operation){
 $denied=$false
 try{& $Operation}catch{
  $e=$_.Exception
  while($e.InnerException){$e=$e.InnerException}
  if($e -is [UnauthorizedAccessException] -or $e -is [Security.SecurityException]){$denied=$true}else{throw}
 }
 if(!$denied){throw "Unexpected permission"}
}
$config=Join-Path $Root "client\client.json"
if(![IO.File]::ReadAllText($config)){throw "Client config unavailable"}
Must-Deny { [IO.File]::ReadAllBytes((Join-Path $Root "private\private.pem")) | Out-Null }
Must-Deny { $f=[IO.File]::Open((Join-Path $Root "client\client.json"),"Open","Write");$f.Dispose() }
$machine=[Microsoft.Win32.RegistryKey]::OpenBaseKey("LocalMachine","Registry64")
try{
 $key=$machine.OpenSubKey("SOFTWARE\ALEC\Guardian")
 if(!$key -or $key.GetValue("ClientConfig") -ne $config){throw "Protected policy missing"}
 $key.Dispose()
 Must-Deny { $key=$machine.OpenSubKey("SOFTWARE\ALEC\Guardian",$true);if($key){$key.Dispose()} }
}finally{$machine.Dispose()}
$mode=if($VerifyOnly){"verify"}else{"append"}
& (Join-Path $Root "roamies-node.exe") (Join-Path $Fixture "agent.mjs") $Root $config $Journal $Baseline $mode
if($LASTEXITCODE -ne 0){throw "Agent journal operation failed"}
[IO.File]::WriteAllText((Join-Path $Fixture "data\receipt.txt"),"PASS: separate service identity, private key and machine policy protected")
'@
 [IO.File]::WriteAllText($probe,$body,[Text.UTF8Encoding]::new($true))
 $info=[Diagnostics.ProcessStartInfo]::new()
 $info.FileName=Join-Path ([Environment]::GetFolderPath('Windows')) 'System32\WindowsPowerShell\v1.0\powershell.exe'
 $info.Arguments='-NoProfile -NonInteractive -ExecutionPolicy Bypass -File "'+$probe+'" -Root "'+$serviceRoot+'" -Fixture "'+$fixture+'" -Journal "'+$journal+'" -ExpectedSid "'+$identity.SID.Value+'" -Baseline '+$baselineCount
 $info.WorkingDirectory=$fixture;$info.UseShellExecute=$false;$info.UserName=$name;$info.Domain=$env:COMPUTERNAME;$info.Password=$password;$info.LoadUserProfile=$true
 $child=[Diagnostics.Process]::Start($info)
 if(!$child.WaitForExit(60000)){throw 'Service agent acceptance timed out'}
 if($child.ExitCode -ne 0){throw ('Service agent acceptance failed: '+$child.ExitCode)}
 $receipt=Get-Content -LiteralPath (Join-Path $data 'receipt.txt') -Raw
 if($receipt -ne 'PASS: separate service identity, private key and machine policy protected'){throw 'Service acceptance receipt missing'}
 Write-Output $receipt
 Restart-Service ALECGuardian
 (Get-Service ALECGuardian).WaitForStatus('Running',[TimeSpan]::FromSeconds(30))
 if($RotatedMigration){
  $child.Dispose();$child=$null
  $info.Arguments+=' -VerifyOnly'
  $child=[Diagnostics.Process]::Start($info)
  if(!$child.WaitForExit(60000)){throw 'Rotated restart verification timed out'}
  if($child.ExitCode -ne 0){throw 'Rotated service restart verification failed'}
  if((Get-FileHash -LiteralPath ($journal+'.archive-001') -Algorithm SHA256).Hash -ne $before[$journal+'.archive-001']){throw 'Archived records changed after restart'}
  Write-Output 'PASS: distinct original Windows account migrated DPAPI history, continued sequence and verified service restart'
 }else{
 $verifyScript=Join-Path $fixture 'verify.mjs'
 [IO.File]::WriteAllText($verifyScript,@'
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
const [root,config,journalRoot]=process.argv.slice(2);
const {readGuardianClient}=await import(pathToFileURL(join(root,'alec-guardian-transport.mjs')).href);
const {inspectLegacyJournalForGuardian}=await import(pathToFileURL(join(root,'alec-security-journal.mjs')).href);
const state=readGuardianClient(config).state(),local=inspectLegacyJournalForGuardian({root:journalRoot});
if(state.count!==2||state.count!==local.count||state.head!==local.head)throw Error('restart anchor mismatch');
console.log('PASS: installed Guardian preserved imported baseline and new anchor across service restart');
'@)
 & $node $verifyScript $serviceRoot $clientConfig $journal
 if($LASTEXITCODE -ne 0){throw 'Service restart acceptance failed'}
 }
 if($InstalledDesktop){
  $sidecar=Join-Path $env:GITHUB_WORKSPACE 'upstream\showcase\tauri\sidecar'
  $runtimeProbe=Join-Path $sidecar 'alec-ci-installed-guardian-runtime.mjs'
  Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'test-installed-guardian-runtime.mjs') -Destination $runtimeProbe
  try{
   & $node $runtimeProbe $InstalledDesktop $data $serviceRoot $clientConfig $journal
   if($LASTEXITCODE -ne 0){throw 'Installed Desktop Guardian runtime acceptance failed'}
  }finally{Remove-Item -LiteralPath $runtimeProbe -Force}
 }
}finally{
 if($child -and !$child.HasExited){$child.Kill();$child.WaitForExit(5000)|Out-Null}
 if($child){$child.Dispose()}
 # Only this dedicated CI runner passed the no-existing-installation guard above.
 $service=Get-Service ALECGuardian -ErrorAction SilentlyContinue
 if($service){
  # On the success path the runtime probe has already stopped the service.
  # On earlier failure handle transitional SCM states without ignoring errors.
  $deadline=[DateTime]::UtcNow.AddSeconds(40)
  while($true){
   $service.Refresh()
   if($service.Status -eq [ServiceProcess.ServiceControllerStatus]::Stopped){break}
   if([DateTime]::UtcNow -ge $deadline){throw 'Guardian cleanup: service did not stop'}
   if($service.Status -in @([ServiceProcess.ServiceControllerStatus]::StartPending,[ServiceProcess.ServiceControllerStatus]::StopPending,[ServiceProcess.ServiceControllerStatus]::ContinuePending,[ServiceProcess.ServiceControllerStatus]::PausePending)){
    Start-Sleep -Milliseconds 250;continue
   }
   Stop-Service -InputObject $service -ErrorAction Stop
   $service.WaitForStatus([ServiceProcess.ServiceControllerStatus]::Stopped,[TimeSpan]::FromSeconds(30))
  }
  $service.Dispose()
  & sc.exe delete ALECGuardian | Out-Null
  if($LASTEXITCODE -ne 0){throw 'CI service cleanup failed'}
  # Confirm SCM removal before deleting any of its protected files.
  $deadline=[DateTime]::UtcNow.AddSeconds(30)
  while($null -ne ($remaining=Get-Service ALECGuardian -ErrorAction SilentlyContinue)){
   $remaining.Dispose()
   if([DateTime]::UtcNow -ge $deadline){throw 'Guardian cleanup: SCM deletion unconfirmed'}
   Start-Sleep -Milliseconds 250
  }
  Write-Output 'PASS: Guardian CI service stopped and SCM removal confirmed'
 }
 if(Test-Path -LiteralPath $policy){Remove-Item -LiteralPath $policy -Recurse -Force}
 if(Test-Path -LiteralPath $serviceRoot){Remove-Item -LiteralPath $serviceRoot -Recurse -Force}
 if($created){Remove-LocalUser -Name $name -ErrorAction Stop}
 if(Test-Path -LiteralPath $fixture){Remove-Item -LiteralPath $fixture -Recurse -Force}
}
