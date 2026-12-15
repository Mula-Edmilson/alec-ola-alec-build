// ALEC Proactive Intelligence: original, offline and read-only diagnostics.
import os from 'node:os';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import {randomUUID} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {setTimeout as delay} from 'node:timers/promises';
const run=promisify(execFile);
// Keep automatic polling bounded; manual diagnostics have a bounded timeout.
// The default diagnostic path no longer compiles C#.
export const diagnosticTimeout=details=>details?25000:10000;
export const diagnosticFailure=e=>e?.killed===true?'timeout':e instanceof SyntaxError?'invalid_json':'provider_error';
export const DEFAULT_SETTINGS=Object.freeze({enabled:false,system:true,foreground:false,clipboard:false,alerts:false,social:false,socialVoice:false,socialHistory:false,systemVoice:false,quiet:false,meetingQuiet:false});
const PRESSURE_DEFAULTS=Object.freeze({cpuThreshold:90,ramThreshold:85,cpuSeconds:20,ramSeconds:30});
const validPressure=(key,v)=>Number.isInteger(v)&&(key.endsWith('Threshold')?v>=1&&v<100:v>=5&&v<=3600);
export function settings(v){
 return {...Object.fromEntries(Object.entries(DEFAULT_SETTINGS).map(([k,d])=>[k,typeof v?.[k]==='boolean'?v[k]:d])),
 ...Object.fromEntries(Object.entries(PRESSURE_DEFAULTS).map(([k,d])=>[k,validPressure(k,v?.[k])?v[k]:d]))};
}
export function pressureSetting(key,value){return Object.hasOwn(PRESSURE_DEFAULTS,key)&&validPressure(key,value);}
function policyFromSettings(s){return {cpu:{threshold:s.cpuThreshold,durationMs:s.cpuSeconds*1000},ram:{threshold:s.ramThreshold,durationMs:s.ramSeconds*1000}};}
const pct=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=100?Math.round(n):null;
const name=v=>typeof v==='string'&&/^[\p{L}\p{N}_. ()-]{1,80}$/u.test(v)?v:null;
const num=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0?n:null;
const cpuTotal=()=>os.cpus().reduce((a,c)=>{a.idle+=c.times.idle;a.total+=Object.values(c.times).reduce((x,y)=>x+y,0);return a;},{idle:0,total:0});
export function cpuPercent(a,b){const t=b.total-a.total,i=b.idle-a.idle;return t>0&&i>=0?pct(100*(1-i/t)):null;}
// Constant PowerShell program: no arbitrary input or clipboard text, no window titles.
const CONTEXT_NATIVE=String.raw`
$ErrorActionPreference='Stop'
$ProgressPreference='SilentlyContinue'
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class AlecLocalVitals {
 [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
 [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint processId);
 [DllImport("user32.dll")] public static extern uint GetClipboardSequenceNumber();
 [DllImport("user32.dll")] public static extern bool IsClipboardFormatAvailable(uint format);
}
'@
`;
const WIN_SCRIPT=String.raw`
$ErrorActionPreference='Stop'
$ProgressPreference='SilentlyContinue'
[Console]::OutputEncoding=[System.Text.UTF8Encoding]::new($false)
__CONTEXT_NATIVE__
$o=[ordered]@{battery=$null;ac=$null;app=$null;clipSeq=$null;clipType=$null;processes=@()}
if (__SYSTEM__) {
 # Framework assembly load only; no dynamic C# compiler, WMI query, or network.
 Add-Type -AssemblyName System.Windows.Forms
 $p=[System.Windows.Forms.SystemInformation]::PowerStatus
 if (([int]$p.BatteryChargeStatus -band 128) -eq 0 -and $p.BatteryLifePercent -ge 0 -and $p.BatteryLifePercent -le 1) {
  $o.battery=[int][math]::Round(100*$p.BatteryLifePercent)
  if ([int]$p.PowerLineStatus -le 1) { $o.ac=([int]$p.PowerLineStatus -eq 1) }
 }
}
if (__FOREGROUND__) {
 try { [uint32]$processId=0; $h=[AlecLocalVitals]::GetForegroundWindow(); if($h -ne [IntPtr]::Zero){ [void][AlecLocalVitals]::GetWindowThreadProcessId($h,[ref]$processId); if($processId){$o.app=(Get-Process -Id $processId -ErrorAction Stop).ProcessName} } } catch {}
}
if (__CLIPBOARD__) {
 $o.clipSeq=[long][AlecLocalVitals]::GetClipboardSequenceNumber()
 if([AlecLocalVitals]::IsClipboardFormatAvailable(15)){$o.clipType='files'}
 elseif([AlecLocalVitals]::IsClipboardFormatAvailable(8) -or [AlecLocalVitals]::IsClipboardFormatAvailable(2)){$o.clipType='image'}
 elseif([AlecLocalVitals]::IsClipboardFormatAvailable(13)){$o.clipType='text'}
 else{$o.clipType='other'}
}
if (__DETAILS__) {
 $o.processes=@(Get-Process | Sort-Object WorkingSet64 -Descending | Select-Object -First 5 | ForEach-Object { @{name=$_.ProcessName;ramMiB=[math]::Round($_.WorkingSet64/1MB)} })
}
$o | ConvertTo-Json -Compress -Depth 4
`;
// Build a read-only script from boolean capabilities, never from user-supplied code.
export function diagnosticScript(options,{details=false}={}){
 const s=settings(options),system=details||s.system;
 return WIN_SCRIPT.replace('__CONTEXT_NATIVE__',s.foreground||s.clipboard?CONTEXT_NATIVE:'')
  .replace('__SYSTEM__',system?'$true':'$false').replace('__FOREGROUND__',s.foreground?'$true':'$false')
  .replace('__CLIPBOARD__',s.clipboard?'$true':'$false').replace('__DETAILS__',details?'$true':'$false');
}
// A single bounded retry only for a killed manual read-only query. Keep errors visible.
export async function queryWindows(script,{details=false,execute=run,exe}={}){
 const executable=exe||path.join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe');
 const args=['-NoLogo','-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(script,'utf16le').toString('base64')];
 const opts={windowsHide:true,timeout:diagnosticTimeout(details),maxBuffer:65536,encoding:'utf8'};
 let result;
 try { result=await execute(executable,args,opts); }
 catch(e){if(!details||diagnosticFailure(e)!=='timeout')throw e;result=await execute(executable,args,opts);}
 const q=JSON.parse(result.stdout.trim().replace(/^\uFEFF/,''));
 if(!q||typeof q!=='object'||Array.isArray(q)||!Array.isArray(q.processes))throw new SyntaxError('Unexpected diagnostic schema');
 return q;
}
export async function sampleSystem(options,{details=false}={}){
 const s=settings(options), system=details||s.system, out={cpu:null,ram:null,totalMiB:null,freeMiB:null,diskFreeGiB:null,battery:null,ac:null,app:null,clipSeq:null,clipType:null,processes:[],partial:false};
 if(system){const a=cpuTotal();await delay(300);out.cpu=cpuPercent(a,cpuTotal());const total=os.totalmem(),free=os.freemem();out.ram=total>0?pct(100*(1-free/total)):null;out.totalMiB=Math.round(total/1048576);out.freeMiB=Math.round(free/1048576);try{const homeDirectory=os.homedir();
  let d;
  try { d=await fs.statfs(homeDirectory); }
  catch(error){
   if(process.platform!=='win32'||!['EPERM','EACCES'].includes(error.code))throw error;
   d=await fs.statfs(path.parse(homeDirectory).root);
  }out.diskFreeGiB=Math.round(d.bavail*d.bsize/1073741824*10)/10;}catch{out.partial=true;out.diskIssue='unavailable';}}
 if(process.platform!=='win32'){out.partial=true;return out;}
 if(!system&&!s.foreground&&!s.clipboard)return out;
 try{
  const q=await queryWindows(diagnosticScript(s,{details}),{details});
  if(system){out.battery=pct(q.battery);out.ac=typeof q.ac==='boolean'?q.ac:null;}
  if(s.foreground)out.app=name(q.app);
  if(s.clipboard){out.clipSeq=Number.isSafeInteger(q.clipSeq)&&q.clipSeq>0?q.clipSeq:null;out.clipType=['files','image','text','other'].includes(q.clipType)?q.clipType:null;}
  if(details)out.processes=(Array.isArray(q.processes)?q.processes:[]).slice(0,5).map(p=>({name:name(p.name),ramMiB:num(p.ramMiB)})).filter(p=>p.name&&p.ramMiB!==null);
 }catch(e){out.partial=true;out.providerIssue=diagnosticFailure(e);}
 return out;
}
// Fast pressure-only polling: no subprocess, filesystem, or model calls.
export async function samplePressure(){
 const a=cpuTotal();await delay(300);const b=cpuTotal(),total=b.total-a.total,idle=b.idle-a.idle;
 const memory=os.totalmem(),free=os.freemem();
 return {cpu:total>0&&idle>=0&&idle<=total?100*(1-idle/total):null,ram:memory>0&&free>=0&&free<=memory?100*(1-free/memory):null};
}
export function createPressureTracker(options={}){
 const policy={cpu:{threshold:90,durationMs:20000},ram:{threshold:85,durationMs:30000}};
 for(const k of ['cpu','ram']){
  const o=options[k];
  if(o&&Number.isFinite(o.threshold)&&o.threshold>=1&&o.threshold<100)policy[k].threshold=o.threshold;
  if(o&&Number.isFinite(o.durationMs)&&o.durationMs>=5000&&o.durationMs<=3600000)policy[k].durationMs=o.durationMs;
 }
 let last=null,started={cpu:null,ram:null};
 function reset(){last=null;started={cpu:null,ram:null};}
 function observe(q,t){
  if(!Number.isFinite(t)){reset();return [];}
  if(last!==null&&(t<last||t-last>7500))reset();
  last=t;
  const candidates=[];
  for(const k of ['cpu','ram']){
   const value=q?.[k],p=policy[k];
   if(!Number.isFinite(value)||value>100||value<=p.threshold){started[k]=null;continue;}
   if(started[k]===null)started[k]=t;
   if(t-started[k]>=p.durationMs)candidates.push({kind:k,text:k.toUpperCase()+' acima de '+p.threshold+'% durante pelo menos '+p.durationMs/1000+' s de amostras consecutivas. Podes consultar o diagnóstico do ALEC.'});
  }
  return candidates;
 }
 return {observe,reset};
}
// Event-triggered, bounded, local process attribution; no titles, paths or command lines.
export const PRESSURE_PROCESS_SCRIPT=String.raw`
$ErrorActionPreference='Stop'
$ProgressPreference='SilentlyContinue'
[Console]::OutputEncoding=[System.Text.UTF8Encoding]::new($false)
function Read-ProcessSample {
 $result=@{}
 foreach($p in (Get-Process)) {
  if($p.Id -eq 0 -or $p.Id -eq $PID){continue}
  try {
   $start=$p.StartTime.ToUniversalTime().Ticks
   $cpu=$p.TotalProcessorTime.TotalSeconds
   $result[[string]$p.Id]=@{name=$p.ProcessName;start=$start;cpu=$cpu;ramMiB=[math]::Round($p.WorkingSet64/1MB)}
  } catch {}
 }
 return $result
}
$clock=[Diagnostics.Stopwatch]::StartNew()
$a=Read-ProcessSample
$t0=$clock.Elapsed.TotalSeconds
Start-Sleep -Milliseconds 500
$b=Read-ProcessSample
$dt=$clock.Elapsed.TotalSeconds-$t0
$cores=[Environment]::ProcessorCount
$rows=@(foreach($id in $b.Keys){
 $p=$b[$id];$prior=$a[$id];$cpu=$null
 if($null -ne $prior -and $prior.start -eq $p.start -and $dt -gt 0 -and $p.cpu -ge $prior.cpu){
  $v=100*($p.cpu-$prior.cpu)/($dt*$cores)
  if($v -ge 0 -and $v -le 100){$cpu=[math]::Round($v,1)}
 }
 @{name=$p.name;ramMiB=$p.ramMiB;cpuPct=$cpu}
})
$ram=@($rows | Sort-Object {$_.ramMiB} -Descending | Select-Object -First 5)
$cpu=@($rows | Where-Object {$null -ne $_.cpuPct -and $_.cpuPct -gt 0} | Sort-Object {$_.cpuPct} -Descending | Select-Object -First 5)
@{processes=@($ram+$cpu)} | ConvertTo-Json -Compress -Depth 4
`;
export function rankPressureProcesses(rows,kind){
 if(!Array.isArray(rows)||!['cpu','ram'].includes(kind))return [];
 const ranked=new Map();
 for(const row of rows.slice(0,10)){
  const n=name(row?.name),value=kind==='cpu'?row?.cpuPct:row?.ramMiB;
  if(!n||!Number.isFinite(value)||value<=0||(kind==='cpu'&&value>100))continue;
  const key=n.toLowerCase(),old=ranked.get(key);
  if(!old||value>old.value)ranked.set(key,{name:n,value});
 }
 return [...ranked.values()].sort((a,b)=>b.value-a.value).slice(0,3);
}
export async function samplePressureProcesses({query=queryWindows,platform=process.platform}={}){
 if(platform!=='win32')return [];
 const q=await query(PRESSURE_PROCESS_SCRIPT,{details:false});
 return q.processes;
}
// An opt-in conservative foreground heuristic, not detection of active microphone use.
const MEETING_APPS=new Set(['teams','ms-teams','msteams','zoom','zoom meetings','webex','webexmta','ciscowebexstart','skype','lync','slack','discord','gotomeeting','g2mcomm','bluejeans']);
export function meetingContext(app){
 if(typeof app!=='string'||!app.trim())return 'unknown';
 return MEETING_APPS.has(app.trim().toLowerCase().replace(/\.exe$/,''))?'possible_meeting':'other';
}
export async function sampleMeetingContext({query=queryWindows,platform=process.platform}={}){
 if(platform!=='win32')return 'unknown';
 try{const q=await query(diagnosticScript({system:false,foreground:true,clipboard:false}),{details:false});return meetingContext(name(q.app));}catch{return 'unknown';}
}
// Existing Live queue entries may be strings (other integrations). Only local monitor
// notices use this typed entry and are subject to the monitor's revocation and expiry.
export function monitorNotice(text,{at=Date.now(),kind=null,voice=false}={}){
 return {type:'monitor',text:String(text).slice(0,300),at,kind:['cpu','ram'].includes(kind)?kind:null,voice:voice===true};
}
export function liveMonitorKind(entry,options,now=Date.now()){
 return resolveLiveNotice(entry,options,now)&&entry?.type==='monitor'&&entry.voice===true&&settings(options).systemVoice&&['cpu','ram'].includes(entry.kind)?entry.kind:null;
}
export function resolveLiveNotice(entry,options,now=Date.now()){
 if(typeof entry==='string')return entry;
 if(!entry||entry.type!=='monitor'||typeof entry.text!=='string'||!Number.isFinite(entry.at)||!Number.isFinite(now)||now<entry.at||now-entry.at>60000)return null;
 const s=settings(options);
 if(!s.enabled||!s.alerts||s.quiet||s.meetingQuiet)return null;
 return entry.text;
}
export function createProactive({sample=sampleSystem,pressureSample=samplePressure,processSample=samplePressureProcesses,meetingProbe=sampleMeetingContext,pressureClock=()=>performance.now(),pressurePolicy,now=Date.now,allowed=()=>true,notify=()=>{},changed=()=>{}}={}){
 let s=settings(), latest=null,alerts=[],running=false,pressureBusy=false,generation=0,seq=null,lastGlobal=-Infinity,lastKind={};
 let pressure=createPressureTracker(pressurePolicy??policyFromSettings(s));
 const snapshot=()=>({settings:{...s},latest:latest?structuredClone(latest):null,alerts:structuredClone(alerts),running});
 function configure(next){const n=settings(next);if(JSON.stringify(n)===JSON.stringify(s))return snapshot();s=n;generation++;latest=null;alerts=[];seq=null;pressure=createPressureTracker(pressurePolicy??policyFromSettings(s));lastGlobal=-Infinity;lastKind={};return snapshot();}
 function eligible(candidates,t){return candidates.find(x=>t-(lastKind[x.kind]??-Infinity)>=15*60000&&t-lastGlobal>=120000);}
 function publishCandidates(candidates,t,suppression=null){
  const a=eligible(candidates,t);
  if(!a)return false;
  lastGlobal=t;lastKind[a.kind]=t;alerts=[{...a,at:t,suppressed:s.quiet?'manual':suppression},...alerts].slice(0,5);
  if(!s.quiet&&!suppression)notify(a.text,{system:true,kind:a.kind,voice:s.systemVoice&&(a.kind==='cpu'||a.kind==='ram'),voiceText:a.voiceText??a.text});
  return true;
 }
 async function tickPressure(){
  if(pressureBusy||running||!s.enabled||!s.system||!s.alerts||!allowed()){pressure.reset();return false;}
  const g=generation;pressureBusy=true;
  try{
   const q=await pressureSample();
   if(g!==generation||!allowed()||!s.enabled||!s.system||!s.alerts){pressure.reset();return false;}
   const candidate=eligible(pressure.observe(q,pressureClock()),now());
   if(!candidate)return true;
   let processes=[];
   try{processes=rankPressureProcesses(await processSample(),candidate.kind);}catch{}
   if(g!==generation||!allowed()||!s.enabled||!s.system||!s.alerts){pressure.reset();return false;}
   const suffix=processes.length?' Maiores consumos observados agora: '+processes.map(p=>p.name+' ('+p.value+(candidate.kind==='cpu'?'% CPU':' MiB')+')').join(', ')+'.':' Não foi possível identificar os processos neste momento.';
   const enriched={...candidate,text:candidate.text+suffix,voiceText:candidate.text,processes};
   let suppression=null;
   if(s.meetingQuiet&&!s.quiet){
    let context='unknown';try{context=await meetingProbe();}catch{}
    if(context!=='other')suppression=context==='possible_meeting'?'possible_meeting':'meeting_context_unknown';
   }
   if(g!==generation||!allowed()||!s.enabled||!s.system||!s.alerts){pressure.reset();return false;}
   if(publishCandidates([enriched],now(),suppression))changed();
   return true;
  }catch{pressure.reset();return false;}finally{pressureBusy=false;}
 }
 async function tick(manual=false){
  if(running||pressureBusy||!allowed()||(!manual&&(!s.enabled||(!s.system&&!s.foreground&&!s.clipboard))))return false;
  const g=generation,opts={...s,foreground:s.enabled&&s.foreground,clipboard:s.enabled&&s.clipboard};running=true;changed();
  try{
   const q=await sample(opts,{details:manual});
   if(g!==generation||!allowed())return false;
   const {clipSeq,...visible}=q;latest={...visible,at:now()};const t=now(),candidates=[];
   if(!manual&&s.enabled){
    if(s.system){
     if(q.ac===false&&q.battery!==null&&q.battery<=15)candidates.push({kind:'battery',text:'Bateria a '+q.battery+'%. Considera ligar o carregador.'});
    }
    if(s.clipboard&&clipSeq!==null){if(seq!==null&&seq!==clipSeq&&['text','image','files'].includes(q.clipType))candidates.push({kind:'clipboard',text:'Novo conteúdo no clipboard ('+({text:'texto',image:'imagem',files:'ficheiros'}[q.clipType])+'). Podes pedir ajuda ao ALEC.'});seq=clipSeq;}
    if(s.alerts)publishCandidates(candidates,t);
   }
   return true;
  }catch{return false;}finally{running=false;changed();}
 }
 return {configure,snapshot,tick,tickPressure,clear(){alerts=[];latest=null;seq=null;pressure.reset();generation++;changed();}};
}


// ALEC Connections: receives ONLY an allowlisted app identifier, event ID and time
// from the separately paired Android Bridge. No notification contents or model calls.
const CONNECTION_APPS=Object.freeze({'com.instagram.android':'Instagram','com.spotify.music':'Spotify','com.whatsapp':'WhatsApp','com.whatsapp.w4b':'WhatsApp Business','com.facebook.katana':'Facebook','com.facebook.orca':'Messenger','org.telegram.messenger':'Telegram','org.thunderdog.challegram':'Telegram X','com.google.android.gm':'Gmail','com.linkedin.android':'LinkedIn','com.google.android.youtube':'YouTube','com.discord':'Discord'});
const EVENT_FILE=/^event-([a-f0-9]{32})\.json$/;
const SEEN_FILE=/^seen-([a-f0-9]{32})\.json$/;
const SOCIAL_TTL=600000;
export function createConnections({dir=path.join(os.homedir(),'ALEC-Bridge','Data','social-v1'),now=Date.now,allowed=()=>true,notify=()=>{},changed=()=>{},receive=()=>{},priority=()=> 'normal',duplicate=()=>false}={}){
 let enabled=false,voice=false,busy=false,revision=0,recent=[],last=0,issue=null,nextDisabledSweep=-Infinity;
 const marker=path.join(dir,'enabled');
 const snapshot=()=>({enabled,voice,recent:structuredClone(recent),last,issue});
 const configure=value=>{const on=value?.social===true,spoken=value?.socialVoice===true;if(on!==enabled){revision++;recent=[];last=0;nextDisabledSweep=-Infinity;}enabled=on;voice=spoken;};
 async function tick(){
  if(busy||(!enabled&&now()<nextDisabledSweep))return false;busy=true;const generation=revision;
  try{
   if(!enabled){
    // Revoke immediately on disable, then do a low-frequency safety sweep.
    // Retain two-second retries if cleanup fails, and never touch a symlinked directory.
    try{
      const st=await fs.lstat(dir);if(!st.isDirectory()||st.isSymbolicLink())return false;
      if(enabled||revision!==generation)return false;
      await fs.unlink(marker).catch(e=>{if(e.code!=='ENOENT')throw e;});
      for(const name of await fs.readdir(dir)){
       if(enabled||revision!==generation)return false;
       if(EVENT_FILE.test(name)||SEEN_FILE.test(name))await fs.unlink(path.join(dir,name)).catch(e=>{if(e.code!=='ENOENT')throw e;});
      }
      if(!enabled&&revision===generation)nextDisabledSweep=now()+60000;
    }catch(e){if(e.code==='ENOENT'&&!enabled&&revision===generation)nextDisabledSweep=now()+60000;}return false;
   }
   await fs.mkdir(dir,{recursive:true,mode:0o700});
   const d=await fs.lstat(dir);if(!d.isDirectory()||d.isSymbolicLink())throw Error('directory');
   if(!enabled||revision!==generation)return false;
   const handle=await fs.open(marker,'wx',0o600).catch(async e=>{if(e.code!=='EEXIST')throw e;const st=await fs.lstat(marker);if(!st.isFile()||st.isSymbolicLink()||st.size!==1)throw Error('marker');return null;});
   if(handle){try{await handle.writeFile('1');}finally{await handle.close();}}
   else {if(await fs.readFile(marker,'utf8')!=='1')throw Error('marker');await fs.utimes(marker,new Date(now()),new Date(now()));}
   if(!enabled||revision!==generation){await fs.unlink(marker).catch(()=>{});return false;}
   const rows=(await fs.readdir(dir)).filter(n=>EVENT_FILE.test(n)||SEEN_FILE.test(n)).slice(0,1200);
   const counts=new Map();let received=0;
   for(const name of rows){
    if(!enabled||revision!==generation)break;
    const file=path.join(dir,name);let st;
    try{st=await fs.lstat(file);}catch{continue;}
    if(st.isSymbolicLink()||!st.isFile())continue;
    if(now()-st.mtimeMs>SOCIAL_TTL){await fs.unlink(file).catch(()=>{});continue;}
    const match=EVENT_FILE.exec(name);
    if(!match||!allowed()||received>=32)continue;
    let value;try{if(st.size>512)throw Error('size');value=JSON.parse(await fs.readFile(file,'utf8'));}catch{await fs.unlink(file).catch(()=>{});continue;}
    if(!value||Object.keys(value).sort().join(',')!=='app,at,id'||value.id!==match[1]||!Object.hasOwn(CONNECTION_APPS,value.app)||typeof value.at!=='number'||!Number.isFinite(value.at)||value.at*1000<now()-SOCIAL_TTL||value.at*1000>now()+60000){await fs.unlink(file).catch(()=>{});continue;}
    if(!enabled||revision!==generation||!allowed())break;
    const seen=path.join(dir,'seen-'+match[1]+'.json');
    try{await fs.lstat(seen);await fs.unlink(file);continue;}catch(e){if(e.code!=='ENOENT')continue;}
    try{await fs.rename(file,seen);await fs.utimes(seen,new Date(now()),new Date(now()));}catch{continue;}
    received++;const app=CONNECTION_APPS[value.app];counts.set(app,(counts.get(app)||0)+1);
   }
   if(received&&enabled&&revision===generation){
    const entries=[...counts].map(([app,count])=>({app,count,at:now()}));
    recent=[...entries,...recent].slice(0,12);last=now();
    // Inbox receives every accepted group, including muted applications.
    receive(entries);
    const audible=entries.filter(e=>priority(e.app)!=='silent'&&!duplicate(e.app,e.count,'android',e.at));
    if(audible.length){
      const list=audible.map(e=>e.count===1?e.app:e.app+' ('+e.count+')').join(', ');
      const total=audible.reduce((n,e)=>n+e.count,0);
      notify((audible.some(e=>priority(e.app)==='high')?'Prioridade: ':'')+(total===1?'Nova notificação: ':'Novas notificações: ')+list+'.',voice);
    }
    changed();
   }
   if(issue){issue=null;changed();}
   return !!received;
  }catch{if(issue!=='queue_unavailable'){issue='queue_unavailable';changed();}return false;}
  finally{busy=false;}
 }
 return {configure,tick,snapshot};
}


// Universal Inbox v1: only local metadata. No model calls or OS notification body.
// Retain at most 200 entries for seven days. Disk persistence is explicitly optional.
const INBOX_APPS=Object.freeze([...new Set([...Object.values(CONNECTION_APPS),'Google Calendar','Outlook','Microsoft Calendar','Microsoft Teams','Microsoft Edge','Chrome','Windows Security','Slack','Signal'])]);
const INBOX_TTL=7*24*60*60*1000;
const INBOX_LIMIT=200;
const allowedPriority=v=>['normal','high','silent'].includes(v);
export function inboxPriorities(v){
 const out={};
 for(const app of INBOX_APPS)if(Object.hasOwn(v??{},app)&&allowedPriority(v[app]))out[app]=v[app];
 return out;
}
export function createInbox({file,now=Date.now}={}){
 let records=[],persist=false,priorities={},issue=null,learn=false,signals={};
 const valid=r=>r&&typeof r==='object'&&Object.keys(r).sort().join(',')==='app,at,count,id,read,source'&&typeof r.id==='string'&&/^[a-f0-9-]{36}$/.test(r.id)&&INBOX_APPS.includes(r.app)&&(r.source==='android'||(r.source==='windows'&&!['Google Calendar','Microsoft Calendar'].includes(r.app))||(r.source==='google'&&['Gmail','Google Calendar'].includes(r.app))||(r.source==='microsoft'&&['Outlook','Microsoft Calendar'].includes(r.app)))&&Number.isSafeInteger(r.count)&&r.count>=1&&r.count<=32&&Number.isFinite(r.at)&&r.at<=now()+60000&&r.at>=now()-INBOX_TTL&&typeof r.read==='boolean';
 function trim(){const seen=new Set();records=records.filter(r=>valid(r)&&!seen.has(r.id)&&seen.add(r.id)).sort((a,b)=>b.at-a.at).slice(0,INBOX_LIMIT);}
 function remove(){
  if(!file)return;
  try{fsSync.unlinkSync(file);issue=null;}catch(e){if(e.code!=='ENOENT')issue='Não foi possível eliminar o histórico local.';else issue=null;}
 }
 function save(){
  if(!persist||!file)return;
  const tmp=file+'.'+randomUUID()+'.tmp';
  try{fsSync.mkdirSync(path.dirname(file),{recursive:true,mode:0o700});fsSync.writeFileSync(tmp,JSON.stringify(records),{mode:0o600,flag:'wx'});fsSync.renameSync(tmp,file);issue=null;}
  catch{issue='Não foi possível guardar o histórico local.';try{fsSync.unlinkSync(tmp);}catch{}}
 }
 function configure({history=false,priority={},learning=false}={}){
  learn=learning===true;if(!learn)signals={};
  priorities=inboxPriorities(priority);
  const next=history===true;
  if(next&&!persist&&file){
   try{const st=fsSync.lstatSync(file);if(!st.isFile()||st.isSymbolicLink()||st.size>131072)throw Error('invalid history');const saved=JSON.parse(fsSync.readFileSync(file,'utf8'));if(!Array.isArray(saved))throw Error('invalid history');records=[...records,...saved.filter(valid)];issue=null;}
   catch(e){if(e.code!=='ENOENT')issue='Histórico local inválido ou indisponível.';}
  }
  const was=persist;persist=next;trim();
  if(!next)remove();else if(!was)save();
 }
 function add(entries){
  if(!Array.isArray(entries))return;
  const added=entries.slice(0,32).map(e=>({id:randomUUID(),app:e.app,at:e.at,count:e.count,read:false,source:['google','microsoft','windows'].includes(e.source)?e.source:'android'})).filter(valid);
  if(!added.length)return;
  records=[...added,...records];trim();save();
 }
 function read(id){const r=records.find(r=>r.id===id);if(!r)return false;if(learn&&!r.read&&now()-r.at>=0&&now()-r.at<=300000)signals[r.app]=Math.min(20,(signals[r.app]||0)+1);r.read=true;save();return true;}
 function readAll(){for(const r of records)r.read=true;save();}
 function clear(){records=[];signals={};if(persist)save();else remove();}
 function prune(){const old=records.length;trim();if(records.length!==old){save();return true;}return false;}
 const priority=app=>Object.hasOwn(priorities,app)?priorities[app]:'normal';
 function snapshot(){prune();return {persist,issue,learning:learn,suggestions:learn?Object.entries(signals).filter(([app,count])=>count>=3&&priority(app)==='normal').map(([app,count])=>({app,count})):[],unread:records.reduce((n,r)=>n+(r.read?0:r.count),0),apps:INBOX_APPS.slice(),priorities:{...priorities},records:records.map(r=>({...r,priority:priority(r.app)}))};}
 const recentOther=(app,count,source,at)=>records.some(r=>r.app===app&&r.count===count&&r.source===(source==='windows'?'android':'windows')&&Math.abs(r.at-at)<=30000);
 return {configure,add,read,readAll,clear,prune,priority,snapshot,recentOther};
}
