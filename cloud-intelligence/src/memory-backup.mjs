// Owner-scoped memory backup and explicit read-only recovery. No automatic restore,
// no model context, conversation history or device enrolment here.
import {createCloudClient,decryptRecord} from './client.mjs';
import {createDurableOutbox} from './outbox.mjs';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u;
const hex=/^[a-f0-9]{64}$/u;
const categories=['preference','project','identity','note'];
const sources=['panel','typed_request','voice_request','conversation_typed','conversation_voice'];
const secret=/(?:password|palavra.passe|senha|api.?key|chave.?api|access.?token|private.?key|segredo|cart[aã]o banc[aá]rio|sk-[a-z0-9_-]{10,}|Bearer\s+\S+|-----BEGIN |[a-z0-9_-]{40,})/i;
const integer=n=>Number.isSafeInteger(n)&&n>=0;
export function parseBackupProfile(raw){
 if(raw===undefined||raw===null||raw==='')return null;
 if(typeof raw!=='string'||raw.length>512)throw Error('cloud_profile_invalid');
 const p=JSON.parse(raw);
 if(!p||Array.isArray(p)||Object.keys(p).sort().join(',')!=='deviceId,endpoint'||typeof p.deviceId!=='string'||!uuid.test(p.deviceId)||typeof p.endpoint!=='string')throw Error('cloud_profile_invalid');
 // Fixed service name on workers.dev; no user input, arbitrary hosts, URL
 // credentials, redirects, query strings, localhost or IP literals.
 const u=new URL(p.endpoint);
 if(!/^https:\/\/alec-cloud-intelligence\.[a-z0-9][a-z0-9-]{0,62}\.workers\.dev\/$/u.test(u.href)||p.endpoint!==u.href)throw Error('cloud_profile_invalid');
 return Object.freeze({endpoint:u.href,deviceId:p.deviceId,recordId:'desktop-'+p.deviceId});
}
export function selectBackupSnapshot(snapshot,now=Date.now()){
 if(!snapshot||snapshot.problem||!Array.isArray(snapshot.entries)||snapshot.entries.length>100||![0,30,90,365].includes(snapshot.retentionDays)||!integer(now))throw Error('cloud_memory_unavailable');
 if(snapshot.conflictIds!==undefined&&!Array.isArray(snapshot.conflictIds))throw Error('cloud_memory_unavailable');
 const conflicts=new Set(snapshot.conflictIds??[]),seen=new Set(),entries=[];
 for(const e of snapshot.entries){
  if(!e||typeof e.id!=='string'||!uuid.test(e.id)||seen.has(e.id)||!['approved','pending','disabled'].includes(e.status))throw Error('cloud_memory_invalid');
  seen.add(e.id);
  if(e.status!=='approved'||conflicts.has(e.id))continue;
  if(!categories.includes(e.category)||typeof e.text!=='string'||!e.text.trim()||e.text.length>240||secret.test(e.text)||/[\u0000-\u001f\u007f]/u.test(e.text))throw Error('cloud_memory_invalid');
  let expiresAt=null;
  if(snapshot.retentionDays){
   if(!integer(e.expiresAt))throw Error('cloud_memory_invalid');
   expiresAt=Math.floor(e.expiresAt/1000);
   if(expiresAt<=Math.floor(now/1000))continue;
  }
  let provenance=null;
  if(e.provenance!==undefined){
   const p=e.provenance;
   if(!p||!sources.includes(p.source)||!integer(p.createdAt)||(p.reviewedAt!==undefined&&(!integer(p.reviewedAt)||p.reviewedAt<p.createdAt)))throw Error('cloud_memory_invalid');
   provenance={source:p.source,createdAt:p.createdAt,reviewedAt:p.reviewedAt??null};
  }
  entries.push({id:e.id,category:e.category,text:e.text,provenance,expiresAt});
 }
 entries.sort((a,b)=>a.id.localeCompare(b.id));
 const payload={version:1,entries};
 if(Buffer.byteLength(JSON.stringify(payload),'utf8')>24000)throw Error('cloud_memory_snapshot_too_large');
 // Expire the entire encrypted snapshot at its earliest record expiry. A
 // later authorised sync refreshes the remaining entries at the same ID.
 const expiries=entries.flatMap(x=>x.expiresAt===null?[]:[x.expiresAt]);
 return {payload,expiresAt:expiries.length?Math.min(...expiries):null};
}
const equivalent=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
// Validate full authenticated payload, including provenance and expiry.
export function validateRecoverySnapshot(payload,expiresAt,now=Date.now()){
 if(!payload||payload.version!==1||!Array.isArray(payload.entries)||payload.entries.length>100||!integer(now)||Object.keys(payload).sort().join(',')!=='entries,version')throw Error('cloud_recovery_invalid');
 const finite=payload.entries.some(e=>e?.expiresAt!==null);
 const entries=payload.entries.map(e=>{
  if(!e||Object.keys(e).sort().join(',')!=='category,expiresAt,id,provenance,text'||(finite?(!integer(e.expiresAt)||e.expiresAt<=Math.floor(now/1000)):e.expiresAt!==null))throw Error('cloud_recovery_invalid');
  if(e.provenance!==null&&(!e.provenance||Object.keys(e.provenance).sort().join(',')!=='createdAt,reviewedAt,source'))throw Error('cloud_recovery_invalid');
  return {id:e.id,category:e.category,text:e.text,status:'approved',...(finite?{expiresAt:e.expiresAt*1000}:{}),
    ...(e.provenance===null?{}:{provenance:{source:e.provenance.source,createdAt:e.provenance.createdAt,...(e.provenance.reviewedAt===null?{}:{reviewedAt:e.provenance.reviewedAt})}})};
 });
 const retentionDays=finite?30:0;
 if(!equivalent(selectBackupSnapshot({retentionDays,entries},now),{payload,expiresAt:expiresAt??null}))throw Error('cloud_recovery_invalid');
 return {retentionDays,entries};
}
export async function readCloudMemoryRecovery({profile,credentialStore,authorize=()=>false,audit,fetcher,clock=Date.now}={}){
 const p=parseBackupProfile(JSON.stringify({endpoint:profile?.endpoint,deviceId:profile?.deviceId}));
 if(typeof credentialStore?.load!=='function'||typeof audit!=='function')throw Error('cloud_recovery_host_required');
 const allowed=()=>authorize()===true;
 const gate=()=>{if(!allowed())throw Error('cloud_recovery_not_authorized');};
 let token,key,started=false;
 try{
  gate();audit('started');started=true;
  token=await credentialStore.load('cloud-backup-token',p.endpoint+':'+p.deviceId);gate();
  const raw=await credentialStore.load('cloud-backup-key',p.endpoint+':'+p.deviceId);gate();
  if(!hex.test(token??'')||!hex.test(raw??''))throw Error('cloud_recovery_credential_unavailable');
  key=Buffer.from(raw,'hex');
  const client=createCloudClient({endpoint:p.endpoint,enabled:allowed,authorize:({action,kind})=>allowed()&&action==='read'&&kind==='memory',getToken:()=>token,getKey:()=>key,...(fetcher?{fetcher}:{})});
  const remote=await client.read('memory',p.recordId);gate();
  if(remote.deleted||remote.expired)throw Error('cloud_recovery_unavailable');
  const snapshot=validateRecoverySnapshot(remote.payload,remote.expiresAt,clock());gate();
  audit('recorded');started=false;return {revision:remote.revision,...snapshot};
 }finally{key?.fill(0);token=undefined;if(started){try{audit('failed_or_uncertain');}catch{}}}
}
export function createSnapshotBackup({profile,credentialStore,file,getSnapshot,authorize=()=>false,audit,fetcher,clock=Date.now,kind,select,validate,isEmpty,archive=false}={}){
 const p=parseBackupProfile(JSON.stringify({endpoint:profile?.endpoint,deviceId:profile?.deviceId}));
 if(typeof credentialStore?.load!=='function'||typeof getSnapshot!=='function'||typeof audit!=='function')throw Error('cloud_backup_host_required');
 if(!['memory','mission','heal'].includes(kind)||typeof select!=='function'||typeof validate!=='function'||typeof isEmpty!=='function')throw Error('cloud_snapshot_contract_required');
 if(typeof archive!=='boolean'||archive&&kind!=='mission')throw Error('cloud_archive_contract_invalid');
 const recordId=p.recordId+(archive?'-recovery':'');
 let active=null,busy=false,token,keyBytes;
 const permitted=()=>authorize()===true;
 const desired=()=>select(getSnapshot(),clock());
 const gate=()=>{if(!permitted())throw Error('cloud_backup_not_authorized');};
 async function credential(name){
  gate();
  const value=await credentialStore.load(name,p.endpoint+':'+p.deviceId);
  gate();
  if(typeof value!=='string'||!hex.test(value))throw Error('cloud_backup_credential_unavailable');
  return value;
 }
 const sameSource=()=>active!==null&&equivalent(active,desired());
 const client=createCloudClient({endpoint:p.endpoint,enabled:permitted,
  authorize:({action,kind:requested})=>permitted()&&requested===kind&&(action==='read'||(action==='write'&&sameSource())),
  getToken:()=>token,getKey:()=>keyBytes,...(fetcher?{fetcher}:{})});
 const queue=createDurableOutbox({file,clock,
  authorize:({action,kind:requested})=>permitted()&&(requested===null||requested===kind)&&(action!=='queue'||sameSource()),
  client:{submit:async mutation=>{
   gate();
   if(mutation.deleted||mutation.kind!==kind||mutation.id!==recordId)throw Error('cloud_backup_mutation_invalid');
   const payload=await decryptRecord({kind,id:recordId,revision:mutation.baseRevision+1,ciphertext:mutation.ciphertext,keyBytes});
   if(!sameSource()||!equivalent({payload,expiresAt:mutation.expiresAt},active))throw Error('cloud_backup_source_changed');
   return client.submit(mutation);
  }}});
 async function run(){
  if(busy)return {status:'busy'};
  if(!permitted())return {status:'disabled'};
  busy=true;let auditStarted=false;
  try{
   active=desired();gate();
   // No plaintext, IDs, tokens or errors go to the audit callback.
   audit('started');auditStarted=true;
   token=await credential('cloud-backup-token');
   keyBytes=Buffer.from(await credential(archive?'cloud-mission-recovery-key':'cloud-backup-key'),'hex');
   gate();
   let remote;
   try{remote=await client.read(kind,recordId);}
   catch(e){if(e?.status!==404)throw e;remote=null;}
   if(!sameSource())return {status:'source_changed'};
   if(remote?.deleted)return {status:'review_required'};
   if(remote&&!remote.expired){
    try{validate(remote.payload,remote.expiresAt,clock());}catch{return {status:'review_required'};}
   }
   const baseRevision=remote?.revision??0;
   const knownRevision=queue.observedRevision(kind,recordId);
   if(baseRevision<knownRevision)return {status:'review_required'};
   let pending=queue.pending(kind,recordId);
   const remoteMatches=!!remote&&!remote.expired&&equivalent({payload:remote.payload,expiresAt:remote.expiresAt??null},active);
   let acknowledgedPending=false;
   if(pending&&remote&&!remote.expired&&pending.mutation.baseRevision+1===baseRevision){
    const pm=pending.mutation;
    if(pm.deleted||pm.kind!==kind||pm.id!==recordId)return {status:'review_required'};
    const prior=await decryptRecord({kind,id:recordId,revision:baseRevision,ciphertext:pm.ciphertext,keyBytes});
    acknowledgedPending=equivalent({payload:prior,expiresAt:pm.expiresAt},{payload:remote.payload,expiresAt:remote.expiresAt??null});
   }
   if(!sameSource())return {status:'source_changed'};
   // Fresh/lost local profile must not overwrite an unknown cloud revision.
   if(baseRevision>knownRevision&&!remoteMatches&&!acknowledgedPending)return {status:'review_required'};
   if(baseRevision>knownRevision)queue.recordObserved(kind,recordId,baseRevision);
   if(pending){
    const m=pending.mutation;
    if(m.deleted||m.kind!==kind||m.id!==recordId)return {status:'review_required'};
    const payload=await decryptRecord({kind,id:recordId,revision:m.baseRevision+1,ciphertext:m.ciphertext,keyBytes});
    if(!sameSource())return {status:'source_changed'};
    const pendingMatches=equivalent({payload,expiresAt:m.expiresAt},active);
    // A verified read precedes discard. The record is reserved to one desktop;
    // if an earlier request arrives late, revision CAS fences the new write.
    if(!pendingMatches||m.baseRevision!==baseRevision||pending.status==='conflict'){
     if(!queue.discardReconciled(pending))return {status:'review_required'};
     pending=null;
    }else if(pending.status==='review'||pending.attempts>=6)return {status:'review_required'};
   }
   if(remote&&!remote.expired&&equivalent({payload:remote.payload,expiresAt:remote.expiresAt??null},active)){
    if(pending&&!queue.discardReconciled(pending))return {status:'review_required'};
    audit('recorded');auditStarted=false;return {status:'current',revision:baseRevision};
   }
   if(!remote&&!pending&&isEmpty(active.payload)){audit('recorded');auditStarted=false;return {status:'empty'};}
   if(!pending){
    const sealed=await client.seal({kind,id:recordId,baseRevision,payload:active.payload,expiresAt:active.expiresAt});
    if(!sameSource())return {status:'source_changed'};
    queue.enqueue(sealed);
   }
   const result=await queue.flushOne();
   gate();
   if(result.status==='acknowledged'){queue.recordObserved(kind,recordId,result.revision);audit('recorded');auditStarted=false;return {status:'backed_up',revision:result.revision};}
   return {status:result.status};
  }catch{return {status:'unverified'};}
  finally{
   if(auditStarted){try{audit('failed_or_uncertain');}catch{}}
   keyBytes?.fill(0);keyBytes=undefined;token=undefined;active=null;busy=false;
  }
 }
 return Object.freeze({run});
}

export function createMemoryBackup(options={}){
 return createSnapshotBackup({...options,kind:'memory',select:selectBackupSnapshot,validate:validateRecoverySnapshot,isEmpty:p=>p.entries.length===0});
}
