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
