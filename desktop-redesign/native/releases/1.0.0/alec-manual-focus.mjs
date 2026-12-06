import { spawn } from 'node:child_process';
import { win32 as path } from 'node:path';
import { createInterface } from 'node:readline';

const SOURCE = String.raw`
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;
using System.Windows.Automation;

public static class AlecManualFocus {
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out uint process);
    static readonly object Gate = new object();
    static IntPtr last;

    static void Changed(object sender, AutomationFocusChangedEventArgs args) {
        try {
            lock (Gate) {
                var window = GetForegroundWindow();
                if (window == IntPtr.Zero || window == last) return;
                uint owner;
                GetWindowThreadProcessId(window, out owner);
                var element = sender as AutomationElement;
                if (element == null || owner == 0 || element.Current.ProcessId != (int)owner) return;
                using (var process = Process.GetProcessById((int)owner)) {
                    var name = process.ProcessName;
                    if (!Regex.IsMatch(name, @"^[a-zA-Z0-9_-]{1,64}$")) return;
                    last = window;
                    Console.WriteLine("focus:" + name.ToLowerInvariant() + ".exe");
                }
            }
        } catch {}
    }

    public static void Run() {
        AutomationFocusChangedEventHandler handler = Changed;
        Automation.AddAutomationFocusChangedEventHandler(handler);
        try {
            Console.WriteLine("ready");
            Console.In.ReadLineAsync().Wait(120000);
        } finally {
            Automation.RemoveAutomationFocusChangedEventHandler(handler);
        }
    }
}
`;

export function observeManualFocus({ signal, onFocus, onReady = () => {}, onStop = () => {} }) {
  const root = process.env.SystemRoot;
  if (process.platform !== 'win32' || !root || !/^[a-z]:\\[^\\]/i.test(root)) throw Error('uia_unavailable');
  signal.throwIfAborted();
  const command = [
    "$ErrorActionPreference='Stop'; $ProgressPreference='SilentlyContinue'; [Console]::OutputEncoding=[Text.Encoding]::UTF8;",
    "Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes,WindowsBase;",
    "$refs=@([Windows.Automation.Automation].Assembly.Location,[Windows.Automation.AutomationElementIdentifiers].Assembly.Location,[Windows.Rect].Assembly.Location);",
    "$code=@'\n" + SOURCE + "\n'@",
    'Add-Type -TypeDefinition $code -ReferencedAssemblies $refs;',
    '[AlecManualFocus]::Run();',
  ].join('\n');
  const app = path.join(root, 'System32\\WindowsPowerShell\\v1.0\\powershell.exe');
  const child = spawn(app, ['-NoProfile','-NonInteractive','-MTA','-EncodedCommand',Buffer.from(command,'utf16le').toString('base64')],
    { windowsHide: true, stdio: ['pipe','pipe','ignore'] });
  const lines = createInterface({ input: child.stdout, crlfDelay: Infinity });
  let ready = false;
  let done = false;
  const stop = () => { if (!done) child.kill(); };
  const timer = setTimeout(stop, 125_000);
  timer.unref?.();
  signal.addEventListener('abort', stop, { once: true });
  child.stdin.on('error', () => {});
  lines.on('line', line => {
    if (signal.aborted || done) return;
    if (line.replace(/^\uFEFF/, '') === 'ready') { ready = true; onReady(); return; }
    const event = /^focus:([a-z0-9_-]{1,64}\.exe)$/.exec(line);
    if (event && ready) onFocus(event[1]);
  });
  const finish = () => {
    if (done) return;
    done = true;
    clearTimeout(timer);
    signal.removeEventListener('abort', stop);
    lines.close();
    onStop(ready);
  };
  child.once('error', finish);
  child.once('close', finish);
  if (signal.aborted) stop();
  return stop;
}
