// Fixed Windows SCM host. No remote command dispatch, no user-supplied
// executable arguments; the entire application directory is admin-owned.
using System;
using System.Diagnostics;
using System.IO;
using System.Security.Principal;
using System.ServiceProcess;
using System.Threading;

internal sealed class AlecGuardianService : ServiceBase {
    private Process child;
    private volatile bool stopping;
    private readonly ManualResetEvent ready = new ManualResetEvent(false);
    public AlecGuardianService() {
        ServiceName = "ALECGuardian";
        CanStop = true;
        CanShutdown = true;
        AutoLog = false;
    }
    protected override void OnStart(string[] args) {
        if (!String.Equals(WindowsIdentity.GetCurrent().Name, @"NT SERVICE\ALECGuardian", StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("Guardian service identity mismatch.");
        string root = AppDomain.CurrentDomain.BaseDirectory;
        string node = Path.Combine(root, "roamies-node.exe");
        string server = Path.Combine(root, "alec-guardian-server.mjs");
        string config = Path.Combine(root, "private", "server.json");
        if (!File.Exists(node) || !File.Exists(server) || !File.Exists(config))
            throw new InvalidOperationException("Guardian resources unavailable.");
        stopping = false;
        ready.Reset();
        child = new Process();
        child.StartInfo = new ProcessStartInfo {
            FileName = node,
            Arguments = "\"" + server + "\" \"" + config + "\"",
            WorkingDirectory = root,
            UseShellExecute = false,
            CreateNoWindow = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true
        };
        child.StartInfo.EnvironmentVariables.Remove("NODE_OPTIONS");
        child.StartInfo.EnvironmentVariables.Remove("NODE_PATH");
        child.StartInfo.EnvironmentVariables.Remove("NODE_EXTRA_CA_CERTS");
        child.OutputDataReceived += delegate(object sender, DataReceivedEventArgs evt) {
            if (evt.Data != null && evt.Data.StartsWith("GUARDIAN_READY ", StringComparison.Ordinal)) ready.Set();
        };
        child.ErrorDataReceived += delegate {};
        child.EnableRaisingEvents = true;
        child.Exited += delegate {
            if (!stopping) {
                ready.Set();
                Environment.Exit(1);
            }
        };
        try {
            if (!child.Start()) throw new InvalidOperationException("Guardian child start failed.");
            child.BeginOutputReadLine();
            child.BeginErrorReadLine();
            if (!ready.WaitOne(15000) || child.HasExited) throw new InvalidOperationException("Guardian readiness unconfirmed.");
        } catch {
            StopChild();
            throw;
        }
    }
    private void StopChild() {
        stopping = true;
        Process p = child;
        child = null;
        if (p == null) return;
        try {
            if (!p.HasExited) {
                p.Kill();
                if (!p.WaitForExit(5000)) throw new InvalidOperationException("Guardian shutdown unconfirmed.");
            }
        } finally { p.Dispose(); }
    }
    protected override void OnStop() { StopChild(); }
    protected override void OnShutdown() { StopChild(); }
    private static void Main() { ServiceBase.Run(new AlecGuardianService()); }
}
