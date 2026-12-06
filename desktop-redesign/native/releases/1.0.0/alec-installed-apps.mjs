import { execFile } from 'node:child_process';
import { realpath, stat } from 'node:fs/promises';
import { win32 as path } from 'node:path';
import { promisify } from 'node:util';
import { applicationRequest } from './alec-local-intent.mjs';

const run = promisify(execFile);
const ROOTS = [
  String.raw`HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths`,
  String.raw`HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\App Paths`,
  String.raw`HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths`,
];
const TTL = 5 * 60_000;
const MAX_PER_ROOT = 128;
const MAX_ROWS = ROOTS.length * MAX_PER_ROOT;
const WINDOWS_EXE = /^[a-z]:\\[^\\/]+(?:\\[^\\/]+)*\.exe$/i;
const labelKey = value => value.trim().normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();

async function readRegistry(signal) {
  const root = process.env.SystemRoot;
  if (process.platform !== 'win32' || !root || !/^[a-z]:\\[^\\]/i.test(root)) return [];
  const ps = path.join(root, 'System32\\WindowsPowerShell\\v1.0\\powershell.exe');
  const command = [
    "$ErrorActionPreference='Stop'; $ProgressPreference='SilentlyContinue'; [Console]::OutputEncoding=[Text.Encoding]::UTF8;",
    '$r=@(foreach($root in @(' + ROOTS.map(root => "'" + root + "'").join(',') + ')){',
    `if(Test-Path -LiteralPath $root){foreach($item in (Get-ChildItem -LiteralPath $root | Select-Object -First ${MAX_PER_ROOT})){`,
    "$value=$item.GetValue(''); if($value -is [string]){[pscustomobject]@{name=$item.PSChildName;path=$value}}",
    '}}}); ConvertTo-Json -InputObject $r -Compress;',
  ].join(' ');
  const encoded = Buffer.from(command, 'utf16le').toString('base64');
  const { stdout } = await run(ps, ['-NoProfile','-NonInteractive','-EncodedCommand',encoded],
    { signal, timeout: 4000, windowsHide: true, maxBuffer: 512 * 1024, encoding: 'utf8' });
  return JSON.parse(stdout.replace(/^\uFEFF/, ''));
}

export function createApplicationCatalog({ inventory = readRegistry, canonical = realpath, inspect = stat, clock = Date.now } = {}) {
  let expires = 0;
  let entries = new Map();
  let pending;
  async function refresh() {
    const signal = AbortSignal.timeout(5000);
    const records = await inventory(signal);
    if (!Array.isArray(records)) throw Error('invalid_application_inventory');
    const next = new Map();
    function index(key, record) {
      if (!key) return;
      const previous = next.get(key);
      if (previous === undefined) next.set(key, record);
      else if (previous && previous.target.toLowerCase() !== record.target.toLowerCase()) next.set(key, null);
    }
    for (const item of records.slice(0, MAX_ROWS)) {
      if (signal.aborted) throw Error('application_inventory_timeout');
      if (typeof item?.name !== 'string' || !/^[\p{L}\p{N} _.-]{1,90}\.exe$/iu.test(item.name) ||
          typeof item.path !== 'string' || item.path.length > 1024) continue;
      const source = item.path.trim().replace(/^"([^"]+)"$/, '$1');
      if (!WINDOWS_EXE.test(source) || /["<>:*?|\p{C}]/u.test(source.slice(2)) ||
          path.normalize(source) !== source) continue;
      try {
        const target = await canonical(source);
        if (!WINDOWS_EXE.test(target) || !(await inspect(target)).isFile()) continue;
        const label = item.name.slice(0,-4);
        const record = { target, label };
        const executable = path.basename(target);
        for (const name of [label, item.name, executable, executable.slice(0, -4)]) index(labelKey(name), record);
      } catch {}
    }
    entries = next;
    expires = clock() + TTL;
  }
  function lookup(text) {
    if (clock() >= expires) return null;
    const requested = applicationRequest(text);
    const result = requested && entries.get(labelKey(requested));
    return result ? { tool: 'open', label: result.label, args: { target: result.target } } : null;
  }
  async function resolve(text, signal) {
    if (!applicationRequest(text) || signal?.aborted) return null;
    if (clock() >= expires) {
      pending ??= refresh().catch(() => { entries = new Map(); expires = clock() + 15_000; }).finally(() => { pending = null; });
      let abort;
      try {
        if (signal) await Promise.race([pending, new Promise(resolve => {
          abort = resolve;
          signal.addEventListener('abort', abort, { once: true });
          if (signal.aborted) resolve();
        })]);
        else await pending;
      } finally { if (abort) signal.removeEventListener('abort', abort); }
    }
    if (signal?.aborted) return null;
    return lookup(text);
  }
  return Object.freeze({ lookup, resolve });
}
