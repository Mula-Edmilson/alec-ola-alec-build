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

// DPAPI itself has no persistent write effect; retry only after confirmed
// process closure following a timeout. Do not retry rejection or cancellation.
async function runDpapi(mode, entropy, data, signal) {
  signal?.throwIfAborted();
  const systemRoot=process.env.SystemRoot;
  if(process.platform!=='win32'||!systemRoot||!win32.isAbsolute(systemRoot))throw Error('mcp_credential_platform_unavailable');
  const home=win32.join(systemRoot,'System32','WindowsPowerShell','v1.0');
  const executable=win32.join(home,'powershell.exe');
  const encoded=Buffer.from(SCRIPT,'utf16le').toString('base64');
  const env=Object.fromEntries(Object.entries(process.env).filter(([key])=>!['psmodulepath','alec_mcp_dpapi_mode'].includes(key.toLowerCase())));
  env.PSModulePath=win32.join(home,'Modules');env.ALEC_MCP_DPAPI_MODE=mode;
  const attempt=()=>new Promise((resolve,reject)=>{
    signal?.throwIfAborted();
    const child=spawn(executable,['-NoProfile','-NonInteractive','-EncodedCommand',encoded],{env,windowsHide:true,stdio:['pipe','pipe','ignore'],shell:false});
    let output='',settled=false,stopping=null,timer,cleanup;
    const finish=(error,result)=>{
      if(settled)return;settled=true;clearTimeout(timer);clearTimeout(cleanup);
      signal?.removeEventListener('abort',abort);
      error?reject(error):resolve(result);
    };
    const stop=(reason)=>{
      if(settled||stopping)return;stopping=reason;clearTimeout(timer);
      cleanup=setTimeout(()=>finish(Error('mcp_credentials_shutdown_unconfirmed')),2000);
      try{child.kill();}catch{finish(Error('mcp_credentials_shutdown_unconfirmed'));}
    };
    const abort=()=>stop('abort');
    timer=setTimeout(()=>stop('timeout'),30000);
    signal?.addEventListener('abort',abort,{once:true});
    child.on('error',()=>{if(!stopping)finish(Error('mcp_credentials_unavailable'));});
    child.stdin.on('error',()=>stop('io'));
    child.stdout.on('error',()=>stop('io'));
    child.stdout.setEncoding('utf8');
    child.stdout.on('data',chunk=>{
      if(stopping||settled)return;
      output+=chunk;if(output.length>MAX_BLOB)stop('invalid');
    });
    child.once('close',code=>{
      if(stopping==='timeout'){const error=Error('mcp_credentials_unavailable');error.code='MCP_DPAPI_TIMEOUT_CLOSED';return finish(error);}
      if(stopping==='abort')return finish(signal?.reason??Error('mcp_credentials_cancelled'));
      if(stopping||code!==0||!output)return finish(Error('mcp_credentials_unavailable'));
      finish(null,output);
    });
    if(signal?.aborted){abort();return;}
    child.stdin.end(entropy+'\n'+data);
  });
  try{return await attempt();}
  catch(error){if(error.code!=='MCP_DPAPI_TIMEOUT_CLOSED')throw error;signal?.throwIfAborted();return attempt();}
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
