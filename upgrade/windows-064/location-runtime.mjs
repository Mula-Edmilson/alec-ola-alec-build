// Windows location observation; no IP lookup, polling in background or stored coordinates.
import {execFile} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import path from 'node:path';
export const WINDOWS_LOCATION_SCRIPT=String.raw`
$ErrorActionPreference = 'Stop'
$watch = $null
try {
 Add-Type -AssemblyName System.Device
 $watch = New-Object System.Device.Location.GeoCoordinateWatcher ([System.Device.Location.GeoPositionAccuracy]::High)
 $started = $watch.TryStart($true, [TimeSpan]::FromSeconds(5))
 $until = [DateTime]::UtcNow.AddSeconds(7)
 do {
   if ($watch.Permission -eq [System.Device.Location.GeoPositionPermission]::Denied) { @{reason='windows_location_denied'} | ConvertTo-Json -Compress; return }
   if ($watch.Status -eq [System.Device.Location.GeoPositionStatus]::Disabled) { @{reason='windows_location_disabled'} | ConvertTo-Json -Compress; return }
   $position = $watch.Position
   if ($null -ne $position -and -not $position.Location.IsUnknown) {
     $p = $position.Location
     @{latitude=$p.Latitude;longitude=$p.Longitude;accuracyMeters=$p.HorizontalAccuracy;timestamp=$position.Timestamp.ToUnixTimeMilliseconds()} | ConvertTo-Json -Compress
     return
   }
   Start-Sleep -Milliseconds 250
 } while ([DateTime]::UtcNow -lt $until)
 @{reason='windows_location_no_fix'} | ConvertTo-Json -Compress
} catch {
 @{reason='windows_location_unavailable'} | ConvertTo-Json -Compress
} finally {
 if ($null -ne $watch) { $watch.Stop(); $watch.Dispose() }
}
`;
const reasons=new Set(['windows_location_denied','windows_location_disabled','windows_location_no_fix','windows_location_unavailable','location_timeout','location_revoked','location_not_enabled','location_local_only','location_busy','location_stale','location_invalid','location_audit_unavailable']);
export const LOCATION_GUIDANCE='Para perguntas sobre localização actual ou pedidos dependentes do local (tempo, proximidade, serviços), usa alec_current_location se pertinente. Não suponhas que o utilizador está em Maputo, não uses IP, conversas anteriores nem localização inventada. Se o serviço devolver coordenadas, distingue a precisão reportada pelo Windows de uma morada comprovada. Para disabled/denied, indica Definições do Windows > Privacidade e segurança > Localização; para location_not_enabled, indica Definições do ALEC > Geral > Localização. Não peças permissões genéricas de ficheiros para obter localização. A localização é consultada apenas para o pedido actual; nunca usar em fundo, missão autónoma, envio externo adicional ou para memorizar a morada.';
export function validatePosition(v,now=Date.now()){
 if(!v||typeof v!=='object')return {reason:'location_invalid'};
 if(reasons.has(v.reason))return {reason:v.reason};
 const {latitude,longitude,accuracyMeters,timestamp}=v;
 if(!Number.isFinite(latitude)||Math.abs(latitude)>90||!Number.isFinite(longitude)||Math.abs(longitude)>180||!Number.isFinite(accuracyMeters)||accuracyMeters<=0||!Number.isFinite(timestamp))return {reason:'location_invalid'};
 if(timestamp>now+10000||now-timestamp>120000)return {reason:'location_stale'};
 return {latitude,longitude,accuracyMeters:Math.ceil(accuracyMeters),timestamp};
}
export function readWindowsPosition(signal,{platform=process.platform,execute=execFile,systemRoot=process.env.SystemRoot||'C:\\Windows'}={}){
 if(platform!=='win32')return Promise.resolve({reason:'windows_location_unavailable'});
 if(signal?.aborted)return Promise.resolve({reason:'location_revoked'});
 const exe=path.win32.join(systemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
 return new Promise(resolve=>{
  let finished=false;const done=v=>{if(!finished){finished=true;resolve(v);}};
  try{execute(exe,['-NoLogo','-NoProfile','-NonInteractive','-Command',WINDOWS_LOCATION_SCRIPT],{windowsHide:true,timeout:16000,maxBuffer:8192,encoding:'utf8',signal},(error,stdout)=>{
   if(signal?.aborted)return done({reason:'location_revoked'});
   if(error)return done({reason:error.killed?'location_timeout':'windows_location_unavailable'});
   try{done(JSON.parse(stdout.trim()));}catch{done({reason:'location_invalid'});}
  });}catch{done({reason:'windows_location_unavailable'});}
 });
}
export const locationMessages=Object.freeze({
 location_not_enabled:'Activa Localização em Definições do ALEC > Geral. A autorização é independente de ficheiros e comandos.',
 location_local_only:'Localização disponível apenas na sessão local do ALEC.',
 location_revoked:'Consulta cancelada ou autorização revogada.',
 location_busy:'Já existe uma consulta de localização em curso.',
 location_stale:'O Windows devolveu uma posição antiga; não posso apresentá-la como actual.',
 location_invalid:'O Windows não devolveu coordenadas e precisão válidas.',
 location_timeout:'O serviço não respondeu dentro do tempo limite.',
 location_audit_unavailable:'O registo de segurança não está disponível; nenhuma nova localização será divulgada.',
 windows_location_disabled:'Activa Serviços de localização nas Definições do Windows > Privacidade e segurança > Localização.',
 windows_location_denied:'O Windows não autorizou acesso à localização. Verifica a permissão de aplicações de ambiente de trabalho.',
 windows_location_no_fix:'O Windows não conseguiu determinar uma posição actual. Verifica Wi-Fi, serviços de localização ou disponibilidade de sinal.',
 windows_location_unavailable:'O serviço de localização do Windows não está disponível neste dispositivo.'
});
const unavailable=reason=>({available:false,status:'observed',reason,note:locationMessages[reason]||locationMessages.windows_location_unavailable});
export function createLocationService({enabled,local,audit,provider=readWindowsPosition,clock=Date.now}){
 let active=null,lastReason=null,lastCheck=null;
 const snapshot=()=>({enabled:enabled()===true,checking:!!active,lastReason,lastCheck,lastMessage:lastReason==='available'?'Posição obtida.':locationMessages[lastReason]||null});
 function revoke(){active?.abort('location_revoked');lastReason=null;lastCheck=null;}
 async function read(signal){
  if(!local())return unavailable('location_local_only');
  if(!enabled())return unavailable('location_not_enabled');
  if(signal?.aborted)return unavailable('location_revoked');
  if(active)return unavailable('location_busy');
  const id=randomUUID(),ac=new AbortController();active=ac;
  const auth=()=>local()&&enabled()&&!ac.signal.aborted&&!signal?.aborted;
  const abort=signal?AbortSignal.any([signal,ac.signal]):ac.signal;
  const record=outcome=>audit({action:'run',resource:'windows-location-read',correlation:id,outcome});
  try{
   try{record('started');}catch{return unavailable('location_audit_unavailable');}
   if(!auth())return unavailable('location_revoked');
   let raw;try{raw=await provider(abort);}catch{raw={reason:'windows_location_unavailable'};}
   if(!auth()){try{record('blocked');}catch{}return unavailable('location_revoked');}
   const value=validatePosition(raw,clock());lastCheck=clock();lastReason=value.reason||'available';
   try{record(value.reason?'failed_or_uncertain':'recorded');}catch{lastReason='location_audit_unavailable';return unavailable(lastReason);}
   if(!auth())return unavailable('location_revoked');
   if(value.reason)return unavailable(value.reason);
   return {available:true,status:'observed',source:'Windows Location Services',...value,note:'Posição do dispositivo reportada pelo Windows, não uma morada verificada. Precisão horizontal em metros; utiliza apenas para o pedido actual.'};
  }finally{if(active===ac)active=null;}
 }
 return Object.freeze({read,revoke,snapshot});
}
export function locationRequest(text){
 if(typeof text!=='string'||text.length>8000)return false;
 const s=text.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
 return /\b(?:localizacao|localidade|coordenadas|onde estou|onde estamos|onde me encontro|perto de mim|perto daqui|proximo de mim|nas proximidades|aqui|nesta zona|na minha zona|na minha cidade|weather|near me|my location|where am i|meteorologia|previsao do tempo|clima)\b/u.test(s);
}
export function standaloneLocationRequest(text){
 if(typeof text!=='string')return false;
 const s=text.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim().replace(/^(?:ola[, ]+)?alec[, ]+/,'').replace(/[?!.,]+$/,'').trim();
 return /^(?:onde (?:estou|estamos|me encontro)(?: agora| actualmente| neste momento)?|(?:qual e|mostra(?:-me)?|diz(?:-me)?|da(?:-me)?) (?:a )?(?:minha|nossa) localizacao(?: actual| agora)?|where am i(?: now)?|what is my current location)$/.test(s);
}
export function locationReply(v){
 if(!v?.available)return v?.note||locationMessages.windows_location_unavailable;
 return 'O Windows indica a posição '+v.latitude.toFixed(5)+', '+v.longitude.toFixed(5)+', com precisão horizontal de aproximadamente '+v.accuracyMeters+' metros. São coordenadas do dispositivo, não uma morada confirmada.';
}
