$ErrorActionPreference='Stop'
$root=$PSScriptRoot
if (-not $env:RUNNER_TEMP) {throw 'Set RUNNER_TEMP to a temporary directory.'}
$stage=Join-Path $env:RUNNER_TEMP ('alec-notifications-'+[guid]::NewGuid().ToString())
New-Item -ItemType Directory -Path $stage | Out-Null
dotnet publish (Join-Path $root 'ALEC.WindowsNotifications.csproj') -c Release -r win-x64 --self-contained true -o $stage
if ($LASTEXITCODE -ne 0) {throw 'dotnet publish failed'}
Copy-Item (Join-Path $root 'AppxManifest.xml') $stage
$assets=Join-Path $stage 'Assets'
New-Item -ItemType Directory -Path $assets | Out-Null
Add-Type -AssemblyName System.Drawing
foreach ($item in @(@('StoreLogo.png',50),@('Logo150.png',150),@('Logo44.png',44))) {
 $size=[int]$item[1]
 $bmp=[System.Drawing.Bitmap]::new($size,$size)
 $graphics=[System.Drawing.Graphics]::FromImage($bmp)
 $graphics.Clear([System.Drawing.Color]::FromArgb(16,36,64))
 $brush=[System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(100,156,255))
 $graphics.FillEllipse($brush,[float]($size*.2),[float]($size*.2),[float]($size*.6),[float]($size*.6))
 $bmp.Save((Join-Path $assets $item[0]),[System.Drawing.Imaging.ImageFormat]::Png)
 $brush.Dispose();$graphics.Dispose();$bmp.Dispose()
}
$kit=Join-Path ([Environment]::GetEnvironmentVariable('ProgramFiles(x86)')) 'Windows Kits\10\bin'
$make=Get-ChildItem $kit -Filter MakeAppx.exe -Recurse | Where-Object {$_.Directory.Name -eq 'x64'} | Sort-Object FullName -Descending | Select-Object -First 1
if (-not $make) {throw 'MakeAppx.exe not found'}
$output=Join-Path $root 'ALEC-Windows-Notifications-0.6.5-unsigned.msix'
& $make.FullName pack /d $stage /p $output /o
if ($LASTEXITCODE -ne 0 -or -not (Test-Path $output)) {throw 'MakeAppx failed'}
Get-FileHash $output -Algorithm SHA256 | Format-List
