param(
  [Parameter(Mandatory)][int]$AppProcessId,
  [Parameter(Mandatory)][string]$OutputPath,
  [Parameter(Mandatory)][int]$ExpectedWidth,
  [Parameter(Mandatory)][int]$ExpectedHeight
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;

public static class AlecWindowCapture {
    public delegate bool Visitor(IntPtr window, IntPtr unused);
    [StructLayout(LayoutKind.Sequential)]
    public struct Rect { public int Left, Top, Right, Bottom; }

    [DllImport("user32.dll")]
    static extern bool EnumWindows(Visitor visitor, IntPtr unused);
    [DllImport("user32.dll")]
    static extern uint GetWindowThreadProcessId(IntPtr window, out uint process);
    [DllImport("user32.dll")]
    static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")]
    public static extern bool GetClientRect(IntPtr window, out Rect rect);
    [DllImport("user32.dll")]
    public static extern bool PrintWindow(IntPtr window, IntPtr dc, uint flags);

    public static IntPtr[] Find(uint process) {
        var matches = new List<IntPtr>();
        EnumWindows((window, unused) => {
            uint owner;
            GetWindowThreadProcessId(window, out owner);
            if (owner == process && IsWindowVisible(window)) matches.Add(window);
            return true;
        }, IntPtr.Zero);
        return matches.ToArray();
    }
}
'@

for ($attempt = 0; $attempt -lt 10; $attempt++) {
  foreach ($window in [AlecWindowCapture]::Find($AppProcessId)) {
    $rect = [AlecWindowCapture+Rect]::new()
    if (-not [AlecWindowCapture]::GetClientRect($window, [ref]$rect)) { continue }
    $width = $rect.Right - $rect.Left
    $height = $rect.Bottom - $rect.Top
    if ($width -lt 120 -or $height -lt 160 -or $width -gt 900 -or $height -gt 1000) { continue }
    if ([Math]::Abs($width / $ExpectedWidth - $height / $ExpectedHeight) -gt 0.12) { continue }
    $bitmap = [System.Drawing.Bitmap]::new($width, $height)
    try {
      $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
      try {
        $dc = $graphics.GetHdc()
        try { $printed = [AlecWindowCapture]::PrintWindow($window, $dc, 3) }
        finally { $graphics.ReleaseHdc($dc) }
      } finally { $graphics.Dispose() }
      if (-not $printed) { continue }
      $blue = 0
      $bright = 0
      $colors = [System.Collections.Generic.HashSet[int]]::new()
      for ($y = 0; $y -lt $height; $y += 3) {
        for ($x = 0; $x -lt $width; $x += 3) {
          $pixel = $bitmap.GetPixel($x, $y)
          [void]$colors.Add($pixel.ToArgb())
          if ($pixel.B -gt 55 -and ($pixel.B - $pixel.R) -gt 15) { $blue++ }
          if ($pixel.R -gt 150 -and $pixel.G -gt 150 -and $pixel.B -gt 150) { $bright++ }
        }
      }
      if ($blue -lt 40 -or $bright -lt 20 -or $colors.Count -lt 80) { continue }
      $bitmap.Save($OutputPath, [System.Drawing.Imaging.ImageFormat]::Png)
      @{ method = 'PrintWindow'; process = $AppProcessId; width = $width; height = $height;
         sampledBlue = $blue; sampledBright = $bright; sampledColors = $colors.Count } |
        ConvertTo-Json | Set-Content (Join-Path (Split-Path $OutputPath) 'ALEC-native-capture.json') -Encoding utf8NoBOM
      Write-Output 'Captured the installed ALEC window using Win32 PrintWindow.'
      exit 0
    } finally { $bitmap.Dispose() }
  }
  Start-Sleep -Seconds 1
}
throw 'The installed ALEC window failed Win32 visual capture assertions.'
