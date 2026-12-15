// Explicit owner-only mission recovery. No automatic upload or execution.
// An archive may contain personal paths and mission arguments: only a deliberate
// local operation can create it. Never use the Android-shared memory key.
import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {lstatSync,openSync,fstatSync,readSync,closeSync,writeFileSync,fsyncSync,linkSync,unlinkSync} from 'node:fs';
import {createSnapshotBackup,parseBackupProfile} from './memory-backup.mjs';
import {createCloudClient} from './client.mjs';
const hex=/^[a-f0-9]{64}$/u,uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const id=/^[a-z][a-z0-9_-]{0,63}$/i;
const states=['ready','running','paused','failed','completed','cancelled'];
const steps=['pending','running','verified','failed','uncertain'];
const secret=/(?:password|palavra.passe|senha|api.?key|chave.?api|access.?token|private.?key|credencial|segredo|sk-[a-z0-9_-]{10,}|Bearer\s+\S+|-----BEGIN )/i;
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const exact=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(x=>k.includes(x));
const fail=()=>{throw Error('mission_archive_invalid');};
function bounded(value,depth=0){
 if(depth>8)fail();
 if(value===null||typeof value==='boolean')return;
 if(typeof value==='number'){if(!Number.isFinite(value))fail();return;}
 if(typeof value==='string'){if(value.length>4096||secret.test(value)||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(value))fail();return;}
 if(Array.isArray(value)){if(value.length>128)fail();for(const v of value)bounded(v,depth+1);return;}
 if(!value||typeof value!=='object'||Object.keys(value).length>64)fail();
 for(const [k,v] of Object.entries(value)){if(!/^[A-Za-z0-9_-]{1,80}$/.test(k)||['__proto__','constructor','prototype'].includes(k)||secret.test(k))fail();bounded(v,depth+1);}
}
export function selectMissionArchive(store){
 if(!exact(store,['version','missions'])||store.version!==1||!Array.isArray(store.missions)||store.missions.length>12)fail();
 const seen=new Set();
 for(const m of store.missions){
  if(!exact(m,['id','goal','revision','updated','state','steps','cancellationRequested'])||typeof m.id!=='string'||!uuid.test(m.id)||seen.has(m.id.toLowerCase())||typeof m.goal!=='string'||!m.goal.trim()||m.goal.length>240||!Number.isSafeInteger(m.revision)||m.revision<1||!Number.isSafeInteger(m.updated)||m.updated<0||!states.includes(m.state)||!Array.isArray(m.steps)||!m.steps.length||m.steps.length>16||(m.cancellationRequested!==undefined&&(m.cancellationRequested!==true||m.state!=='running')))fail();
  seen.add(m.id.toLowerCase());
  const previous=new Map();
  for(const s of m.steps){
   if(!exact(s,['id','operation','args','dependsOn','state','checkpoint'])||typeof s.id!=='string'||!id.test(s.id)||previous.has(s.id)||typeof s.operation!=='string'||!id.test(s.operation)||!steps.includes(s.state)||!Object.hasOwn(s,'args')||!Array.isArray(s.dependsOn)||new Set(s.dependsOn).size!==s.dependsOn.length||s.dependsOn.some(x=>!previous.has(x))||(s.state!=='pending'&&s.dependsOn.some(x=>previous.get(x)!=='verified'))||(s.checkpoint!==undefined&&s.state!=='verified'))fail();
   previous.set(s.id,s.state);
  }
 }
 bounded(store);
 const payload={version:1,kind:'mission_archive',digest:hash(store),store:structuredClone(store)};
 if(Buffer.byteLength(JSON.stringify(payload),'utf8')>24000)throw Error('mission_archive_size_limit');
 return {payload,expiresAt:null};
}
export function validateMissionArchive(p,expiresAt){
 if(expiresAt!==null||!exact(p,['version','kind','digest','store'])||Object.keys(p).length!==4||p.version!==1||p.kind!=='mission_archive'||!hex.test(p.digest??''))fail();
 if(JSON.stringify(selectMissionArchive(p.store).payload)!==JSON.stringify(p))fail();
 return true;
}
export function readMissionStore(file){
 const before=lstatSync(file);if(!before.isFile()||before.nlink!==1||before.size>24000||before.size===0)fail();
 const fd=openSync(file,'r');
 try{
  const s=fstatSync(fd);if(!s.isFile()||s.nlink!==1||s.dev!==before.dev||s.ino!==before.ino||s.size!==before.size)fail();
  const b=Buffer.alloc(s.size+1);let n=0;
  while(n<b.length){const count=readSync(fd,b,n,b.length-n,null);if(!count)break;n+=count;}
  if(n!==s.size)fail();
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b.subarray(0,n)));
 }finally{closeSync(fd);}
}
export async function provisionMissionRecoveryKey({profile,credentialStore,authorize=()=>false}={}){
 const p=parseBackupProfile(JSON.stringify({endpoint:profile?.endpoint,deviceId:profile?.deviceId})),target=p.endpoint+':'+p.deviceId;
 const gate=()=>{if(authorize()!==true)throw Error('mission_archive_denied');};
 gate();const token=await credentialStore.load('cloud-backup-token',target);gate();
 const memory=await credentialStore.load('cloud-backup-key',target);gate();
 if(!hex.test(token??'')||!hex.test(memory??''))throw Error('mission_archive_vault_unavailable');
 const old=await credentialStore.load('cloud-mission-recovery-key',target);gate();
 if(old!==undefined){if(!hex.test(old)||old===memory)throw Error('mission_archive_key_invalid');return {status:'existing'};}
 const key=randomBytes(32).toString('hex');
 await credentialStore.save('cloud-mission-recovery-key',target,key);gate();
 if(await credentialStore.load('cloud-mission-recovery-key',target)!==key)throw Error('mission_archive_key_unverified');gate();
 return {status:'provisioned'};
}
export function createMissionArchiveBackup(options={}){
 return createSnapshotBackup({...options,kind:'mission',archive:true,select:selectMissionArchive,validate:validateMissionArchive,isEmpty:p=>p.store.missions.length===0});
}
export async function readMissionArchive({profile,credentialStore,authorize=()=>false,audit,fetcher,minRevision=0}={}){
 const p=parseBackupProfile(JSON.stringify({endpoint:profile?.endpoint,deviceId:profile?.deviceId}));
 if(typeof audit!=='function'||!Number.isSafeInteger(minRevision)||minRevision<0)fail();
 const gate=()=>{if(authorize()!==true)throw Error('mission_archive_denied');};
 let key,token,started=false;
 try{
  gate();audit('started');started=true;
  const target=p.endpoint+':'+p.deviceId;
  token=await credentialStore.load('cloud-backup-token',target);gate();
  const raw=await credentialStore.load('cloud-mission-recovery-key',target);gate();
  if(!hex.test(raw??'')||!hex.test(token??''))throw Error('mission_archive_vault_unavailable');
  key=Buffer.from(raw,'hex');
  const client=createCloudClient({endpoint:p.endpoint,enabled:()=>authorize()===true,authorize:({action,kind})=>authorize()===true&&action==='read'&&kind==='mission',getToken:()=>token,getKey:()=>key,...(fetcher?{fetcher}:{})});
  const remote=await client.read('mission',p.recordId+'-recovery');gate();
  if(remote.deleted||remote.expired||remote.revision<minRevision)throw Error('mission_archive_revision_unavailable');
  validateMissionArchive(remote.payload,remote.expiresAt);gate();
  audit('recorded');started=false;
  return {revision:remote.revision,payload:remote.payload};
 }finally{key?.fill(0);token=undefined;if(started){try{audit('failed_or_uncertain');}catch{}}}
}
// Stage only a non-live review artifact. Preserve original state and digest,
// never create a dispatch-enabled mission store or execute a handler.
export function stageMissionArchive({target,verified,authorize=()=>false}={}){
 if(typeof target!=='string'||!target.endsWith('.mission-recovery-review.json')||!Number.isSafeInteger(verified?.revision)||verified.revision<1)fail();
 validateMissionArchive(verified.payload,null);
 if(authorize()!==true)throw Error('mission_archive_denied');
 const data=JSON.stringify({version:1,kind:'mission_recovery_review',resumeAuthorized:false,revision:verified.revision,digest:verified.payload.digest,store:verified.payload.store});
 const temp=target+'.'+randomUUID()+'.tmp';let fd;
 try{
  fd=openSync(temp,'wx',0o600);writeFileSync(fd,data,'utf8');fsyncSync(fd);closeSync(fd);fd=undefined;
  if(authorize()!==true)throw Error('mission_archive_denied');
  linkSync(temp,target);
 }finally{if(fd!==undefined)closeSync(fd);try{unlinkSync(temp);}catch{}}
 return {status:'staged_for_review',revision:verified.revision,missions:verified.payload.store.missions.length,resumeAuthorized:false};
}
