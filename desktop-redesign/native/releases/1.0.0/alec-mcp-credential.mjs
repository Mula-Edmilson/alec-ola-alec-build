import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join, win32 } from 'node:path';

const AUTH_TOKEN = /^[A-Za-z0-9._~+/=-]{16,4096}$/u;
const MAX_BLOB = 16_384;
const SCRIPT = [
  '$ErrorActionPreference="Stop"',
  'Add-Type -AssemblyName System.Security',
  '$inputText=[Console]::In.ReadToEnd()',
  '$index=$inputText.IndexOf([char]10)',
  'if ($index -lt 0) { exit 2 }',
  '$entropy=[Convert]::FromBase64String($inputText.Substring(0,$index))',
  '$data=$inputText.Substring($index+1)',
  '$scope=[Security.Cryptography.DataProtectionScope]::CurrentUser',
  'if ($env:ALEC_MCP_DPAPI_MODE -eq "protect") {',
  '  $inputBytes=[Text.Encoding]::UTF8.GetBytes($data)',
  '  try { $result=[Security.Cryptography.ProtectedData]::Protect($inputBytes,$entropy,$scope) }',
  '  finally { [Array]::Clear($inputBytes,0,$inputBytes.Length) }',
  '  [Console]::Out.Write([Convert]::ToBase64String($result))',
  '} else {',
  '  $result=[Security.Cryptography.ProtectedData]::Unprotect([Convert]::FromBase64String($data),$entropy,$scope)',
  '  try { [Console]::Out.Write([Text.Encoding]::UTF8.GetString($result)) }',
  '  finally { [Array]::Clear($result,0,$result.Length) }',
  '}',
].join('\n');

function runDpapi(mode, entropy, data, signal) {
  signal?.throwIfAborted();
  const systemRoot = process.env.SystemRoot;
  if (process.platform !== 'win32' || !systemRoot || !win32.isAbsolute(systemRoot)) {
    throw Error('mcp_credential_platform_unavailable');
  }
  const executable = win32.join(systemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const encoded = Buffer.from(SCRIPT, 'utf16le').toString('base64');
  return new Promise((resolve, reject) => {
    const child = spawn(executable, ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], {
      env: { ...process.env, ALEC_MCP_DPAPI_MODE: mode },
      windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'],
    });
    let output = '';
    let settled = false;
    const finish = (error, result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
      if (error) {
        child.kill();
        reject(error);
      } else resolve(result);
    };
    const abort = () => finish(signal.reason);
    const timer = setTimeout(() => finish(Error('mcp_credentials_unavailable')), 3500);
    signal?.addEventListener('abort', abort, { once: true });
    child.on('error', () => finish(Error('mcp_credentials_unavailable')));
    child.stdin.on('error', () => finish(Error('mcp_credentials_unavailable')));
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', chunk => {
      output += chunk;
      if (output.length > MAX_BLOB) finish(Error('mcp_credentials_unavailable'));
    });
    child.once('close', code => finish(code === 0 ? null : Error('mcp_credentials_unavailable'), output));
    child.stdin.end(entropy + '\n' + data);
  });
}

export function createWindowsMcpCredentialStore(directory) {
  function record(id, endpoint) {
    if (typeof id !== 'string' || !/^[A-Za-z0-9_.:-]{1,96}$/u.test(id) || typeof endpoint !== 'string') {
      throw Error('invalid_mcp_credential_target');
    }
    const digest = createHash('sha256').update('ALEC MCP credential v1\0' + id + '\0' + endpoint).digest();
    return { file: join(directory, digest.toString('hex') + '.dpapi'), entropy: digest.toString('base64') };
  }

  return Object.freeze({
    async save(id, endpoint, token) {
      if (typeof token !== 'string' || !AUTH_TOKEN.test(token)) throw Error('invalid_mcp_credential');
      const { file, entropy } = record(id, endpoint);
      const encrypted = await runDpapi('protect', entropy, token);
      if (!encrypted || !/^[A-Za-z0-9+/]+={0,2}$/u.test(encrypted)) throw Error('mcp_credentials_unavailable');
      const tmp = file + '.' + randomUUID() + '.tmp';
      await mkdir(directory, { recursive: true });
      try {
        await writeFile(tmp, encrypted, { flag: 'wx', mode: 0o600 });
        await rename(tmp, file);
      } finally {
        await rm(tmp, { force: true });
      }
    },
    async load(id, endpoint, signal) {
      const { file, entropy } = record(id, endpoint);
      let blob;
      try {
        blob = await readFile(file, { encoding: 'utf8', signal });
      } catch (error) {
        if (error.code === 'ENOENT') return undefined;
        throw error;
      }
      if (blob.length > MAX_BLOB || !/^[A-Za-z0-9+/]+={0,2}$/u.test(blob)) throw Error('mcp_credentials_unavailable');
      const token = await runDpapi('unprotect', entropy, blob, signal);
      if (!AUTH_TOKEN.test(token)) throw Error('mcp_credentials_unavailable');
      return token;
    },
  });
}
