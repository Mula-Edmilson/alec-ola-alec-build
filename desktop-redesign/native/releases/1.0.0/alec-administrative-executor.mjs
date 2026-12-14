// Native Windows administration. A closed, host-owned catalogue, not an
// elevated shell, arbitrary command service, or model-controlled executable.
import {execFile} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {win32} from 'node:path';
const commands=Object.freeze({
 flush_dns_cache:Object.freeze({exe:'ipconfig.exe',arg:'/flushdns',label:'Limpar a cache DNS do Windows'}),
 resync_system_clock:Object.freeze({exe:'w32tm.exe',arg:'/resync',label:'Sincronizar o relógio do Windows'}),
});
export const administrativeActions=Object.freeze(['status',...Object.keys(commands)]);
const TOKEN=String.raw`$ErrorActionPreference='Stop'
$identity=[Security.Principal.WindowsIdentity]::GetCurrent()
$principal=[Security.Principal.WindowsPrincipal]::new($identity)
if($principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)){[Console]::WriteLine('ALEC_ADMIN_TOKEN:1')}else{[Console]::WriteLine('ALEC_ADMIN_TOKEN:0')}
`;
function program(action){
 const command=commands[action];if(!command||!Object.hasOwn(commands,action))throw Error('admin_action_unavailable');
 return TOKEN+String.raw`
$program=[IO.Path]::Combine([Environment]::SystemDirectory,'${command.exe}')
try {
 if($principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)){
   & $program '${command.arg}'
   $code=$LASTEXITCODE
 }else{
   $p=Start-Process -FilePath $program -ArgumentList '${command.arg}' -Verb RunAs -Wait -PassThru -ErrorAction Stop
   $code=$p.ExitCode
 }
 [Console]::WriteLine('ALEC_ADMIN_EXIT:'+[string]$code)
 exit 0
}catch{
 $e=$_.Exception
 while($null -ne $e){
   if(($e -is [ComponentModel.Win32Exception] -and $e.NativeErrorCode -eq 1223) -or (($e.HResult -band 65535) -eq 1223)){
     [Console]::WriteLine('ALEC_ADMIN_DENIED');exit 0
   }
   $e=$e.InnerException
 }
 exit 1
}
`;
}
function runWindows(script,signal,timeout){
 const root=process.env.SystemRoot;
 if(process.platform!=='win32'||typeof root!=='string'||!/^[A-Za-z]:\\[A-Za-z0-9 _.-]+$/u.test(root))return Promise.reject(Error('admin_windows_unavailable'));
 const exe=win32.join(root,'System32','WindowsPowerShell','v1.0','powershell.exe');
 return new Promise((resolve,reject)=>{
  execFile(exe,['-NoLogo','-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(script,'utf16le').toString('base64')],
   {shell:false,windowsHide:true,timeout,signal,maxBuffer:32768},(error,stdout)=>error?reject(error):resolve(String(stdout)));
 });
}
export function createAdministrativeExecutor({platform=process.platform,run=runWindows,allowed,confirm,audit}={}){
 if(typeof allowed!=='function'||typeof confirm!=='function'||typeof audit!=='function')throw Error('admin_configuration_invalid');
 let running=false,uncertain=false;
 const available=()=>platform==='win32'&&allowed()===true;
 async function status(signal){
  if(!available()||signal?.aborted)throw Error('admin_not_authorized');
  const reply=await run(TOKEN,signal,15000);
  const tokens=String(reply).split(/\r?\n/u).filter(x=>/^ALEC_ADMIN_TOKEN:[01]$/u.test(x));
  if(tokens.length!==1||!available()||signal?.aborted)throw Error('admin_status_unverified');
  return {status:'observed',effectiveToken:tokens[0].endsWith(':1')?'administrator':'standard',elevation:'windows_uac',operations:administrativeActions.slice(1),running,previousEffectUncertain:uncertain};
 }
 async function execute(action,signal){
  if(action==='status')return status(signal);
  if(!Object.hasOwn(commands,action))throw Error('admin_action_unavailable');
  if(!available()||signal?.aborted)throw Error('admin_not_authorized');
  if(running||uncertain)throw Error('admin_busy_or_effect_uncertain');
  const correlation=randomUUID(),record=outcome=>audit({action:'administrative_operation',resource:action,correlation,outcome});
  running=true;
  try{
   record('requested');
   try{if(await confirm(commands[action].label,signal)!==true||!available()||signal?.aborted)throw Error('admin_not_approved');}
   catch{record('denied');throw Error('admin_not_approved');}
   record('approved');
   if(!available()||signal?.aborted)throw Error('admin_not_authorized');
   record('started');
   let reply;
   try{reply=String(await run(program(action),signal,120000));}
   catch{uncertain=true;record('failed_or_uncertain');return {status:'effect_unknown',action,reason:'process_or_elevation_unconfirmed',retry:false};}
   const lines=reply.split(/\r?\n/u);
   const codes=lines.filter(x=>/^ALEC_ADMIN_EXIT:-?\d+$/u.test(x));
   if(!available()||signal?.aborted){uncertain=true;record('failed_or_uncertain');return {status:'effect_unknown',action,retry:false};}
   if(lines.includes('ALEC_ADMIN_DENIED')&&codes.length===0){record('denied');return {status:'denied',action,reason:'windows_uac_declined'};}
   if(codes.length!==1||lines.includes('ALEC_ADMIN_DENIED')){uncertain=true;record('failed_or_uncertain');return {status:'effect_unknown',action,retry:false};}
   const exitCode=Number(codes[0].slice('ALEC_ADMIN_EXIT:'.length));
   try{record(exitCode===0?'completed':'failed_or_uncertain');}catch{uncertain=true;throw Error('admin_audit_outcome_unconfirmed');}
   if(!available()||signal?.aborted){uncertain=true;return {status:'effect_unknown',action,retry:false};}
   return {status:exitCode===0?'command_completed':'command_failed',action,exitCode,note:'Windows process exit code only; not independent proof of every external effect.'};
  }finally{running=false;}
 }
 return Object.freeze({status,execute});
}
