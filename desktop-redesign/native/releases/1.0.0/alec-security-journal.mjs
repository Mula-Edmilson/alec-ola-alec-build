// Host-owned security journal. Append-only API; separate checkpoint detects
// tail loss. A separate continuity record detects journal directory loss or
// coordinated replacement of its log and checkpoint. Not a signature or an
// independent OS security principal. Never silently repair interrupted writes.
import {createHash,createHmac,randomBytes,randomUUID,timingSafeEqual,createPublicKey,createPrivateKey,publicEncrypt,privateDecrypt,constants} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {closeSync,existsSync,fsyncSync,lstatSync,mkdirSync,openSync,readFileSync,renameSync,rmSync,rmdirSync,writeFileSync} from 'node:fs';
import {dirname,isAbsolute,join,win32} from 'node:path';
const ZERO='0'.repeat(64),SHA=/^[a-f0-9]{64}$/u,MAX_BYTES=2*1024*1024,MAX_EVENTS=4096;
const ACTIONS=new Set(['activate','disable','github_propose','github_pr','sandbox_integrity','proof_begin','proof_end','recovery_detected','rollback','model_forge_prepare','model_forge_accepted','model_forge_rejected','github_proposal_prepared','github_branch_verified','github_draft_pr_verified','pending_recovery','maintenance','run','observe','maintain','recipe_activate','recipe_disable','mission_forget','quarantine_discard','native_mcp_invoke','cognitive_dispatch','mission_step','inherited_dispatch','panel_mission','panel_configuration','bridge_control','inherited_panel','bridge_http','mcp_outbound','github_rest_dispatch','administrative_operation']);
const OUTCOMES=new Set(['requested','approved','denied','started','completed','failed_or_uncertain','blocked','recorded']);
const hash=s=>createHash('sha256').update(s).digest('hex');
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const digestOrNull=v=>v===null||typeof v==='string'&&SHA.test(v);
const normalHash=v=>typeof v==='string'&&/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u.test(v)?v:null;
const validVersionHash=v=>v===null||typeof v==='string'&&/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u.test(v);
function regular(file,max){
 const stat=lstatSync(file);if(!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1||stat.size>max)throw Error('security_audit_file_invalid');
 const bytes=readFileSync(file);if(bytes.length!==stat.size||bytes.length>max)throw Error('security_audit_file_changed');
 const text=bytes.toString('utf8');if(!Buffer.from(text,'utf8').equals(bytes))throw Error('security_audit_file_encoding');return text;
}
function syncWrite(file,text,flag){
 let fd;try{fd=openSync(file,flag,0o600);writeFileSync(fd,text,'utf8');fsyncSync(fd);}finally{if(fd!==undefined)closeSync(fd);}
}
function atomic(file,text){
 const temp=file+'.'+randomUUID()+'.tmp';let renamed=false;
 try{syncWrite(temp,text,'wx');renameSync(temp,file);renamed=true;}
 finally{if(!renamed)rmSync(temp,{force:true});}
}
function parseState(log,head,seed={count:0,last:ZERO},validated=null){
 const end=JSON.parse(regular(head,1024));
 if(!exact(end,['version','count','last','bytes'])||end.version!==1||!Number.isSafeInteger(end.count)||end.count<0||end.count<seed.count||end.count-seed.count>MAX_EVENTS||!SHA.test(end.last)||!Number.isSafeInteger(end.bytes)||end.bytes<0)throw Error('security_audit_anchor_invalid');
 const contents=regular(log,MAX_BYTES);
 if(validated){
  // Read and compare the entire content. Skip repeated parsing only when
  // all bytes and the previously verified checkpoint and seed agree.
  if(validated.contents!==null){
   const prior=validated.end;
   if(contents!==validated.contents||end.count!==prior.count||end.last!==prior.last||end.bytes!==prior.bytes||seed.count!==validated.seed.count||seed.last!==validated.seed.last)throw Error('security_audit_external_change');
   return end;
  }
  parseRecords(contents,end,seed);validated.contents=contents;validated.end=end;validated.seed={...seed};return end;
 }
 return parseRecords(contents,end,seed);
}
function parseRecords(text,end,seed){
 if(Buffer.byteLength(text)!==end.bytes||text&& !text.endsWith('\n'))throw Error('security_audit_truncated');
 const lines=text?text.slice(0,-1).split('\n'):[];let prev=seed.last,count=seed.count;
 if(lines.length!==end.count-seed.count)throw Error('security_audit_count_mismatch');
 for(const line of lines){
  const r=JSON.parse(line),b=r?.body;
  if(!exact(r,['body','hash'])||!exact(b,['seq','time','action','outcome','resourceHash','correlation','before','after','previous'])||
    b.seq!==++count||!Number.isSafeInteger(b.time)||b.time<0||!ACTIONS.has(b.action)||!OUTCOMES.has(b.outcome)||
    !digestOrNull(b.resourceHash)||!digestOrNull(b.correlation)||!validVersionHash(b.before)||!validVersionHash(b.after)||
    b.previous!==prev||r.hash!==hash(JSON.stringify(b)))throw Error('security_audit_chain_invalid');
  prev=r.hash;
 }
 if(prev!==end.last)throw Error('security_audit_head_mismatch');
 return end;
}
// Windows CurrentUser DPAPI is a protection-at-rest boundary, not an
// independent principal against other processes running as the same user.
function windowsRotationKey({file,create}){
 if(process.platform!=='win32'||!win32.isAbsolute(process.env.SystemRoot??''))throw Error('security_audit_key_platform');
 const exe=win32.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
 const script=[
  "$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.Security",
  "$v=[Convert]::FromBase64String([Console]::In.ReadToEnd())",
  "$e=[Text.Encoding]::UTF8.GetBytes('ALEC Security Journal Rotation v1')",
  "$s=[Security.Cryptography.DataProtectionScope]::CurrentUser",
  create?"$r=[Security.Cryptography.ProtectedData]::Protect($v,$e,$s)":"$r=[Security.Cryptography.ProtectedData]::Unprotect($v,$e,$s)",
  "try{[Console]::Out.Write([Convert]::ToBase64String($r))}finally{[Array]::Clear($v,0,$v.Length);[Array]::Clear($r,0,$r.Length)}"
 ].join(';');
 const key=create?randomBytes(32):null;
 try{
  const input=create?key.toString('base64'):regular(file,16384);
  if(!/^[A-Za-z0-9+/]+={0,2}$/u.test(input))throw Error('security_audit_key_invalid');
  const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>k.toLowerCase()!=='psmodulepath'));
  env.PSModulePath=win32.join(win32.dirname(exe),'Modules');
  const result=spawnSync(exe,['-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(script,'utf16le').toString('base64')],{
   input,encoding:'utf8',env,windowsHide:true,timeout:30000,maxBuffer:32768,stdio:['pipe','pipe','ignore']});
  const output=result.stdout?.trim();
  if(result.error||result.status!==0||!output||!/^[A-Za-z0-9+/]+={0,2}$/u.test(output))throw Error('security_audit_key_unavailable');
  if(create){
   syncWrite(file,output,'wx');return Buffer.from(key);
  }
  const bytes=Buffer.from(output,'base64');
  if(bytes.length!==32){bytes.fill(0);throw Error('security_audit_key_invalid');}
  return bytes;
 }finally{key?.fill(0);}
}
const MAX_ARCHIVES=16;
export function createSecurityJournal({root,clock=Date.now,rotation=false,loadRotationKey=windowsRotationKey,guardian=null}){
 if(!isAbsolute(root))throw Error('security_audit_root_required');
 if(guardian!==null&&(typeof guardian.state!=='function'||typeof guardian.advance!=='function'))throw Error('security_audit_guardian_invalid');
 const log=join(root,'events.jsonl'),head=join(root,'checkpoint.json');
 const continuity=root+'.continuity.json',marker=join(root,'continuity-id');
 const archiveIndex=root+'.rotation.json',keyFile=root+'.rotation-key.dpapi';
 let archiveState=null,rotationKey=null;
 const seed=()=>archiveState?{count:archiveState.count,last:archiveState.last}:{count:0,last:ZERO};
 let blocked=false,known=null,journalId=null;
 const validated={contents:null,end:null,seed:null};
 // A sibling lock covers bootstrap, validation, append and checkpoint replacement.
 // An interrupted owner leaves the lock intact: never infer ownership from PID or age.
 const lock=root+'.writer-lock';
 function withLock(operation){
  if(blocked)throw Error('security_audit_blocked');
  try{mkdirSync(dirname(root),{recursive:true});mkdirSync(lock,{mode:0o700});}
  catch(error){
   if(error.code==='EEXIST')throw Error('security_audit_writer_busy_or_interrupted');
   blocked=true;throw Error('security_audit_blocked');
  }
  try{return operation();}
  finally{
   try{rmdirSync(lock);}
   catch{blocked=true;throw Error('security_audit_lock_release_unconfirmed');}
  }
 }
 function signed(body){
  return createHmac('sha256',rotationKey).update(JSON.stringify(body)).digest('hex');
 }
 function verifySigned(record){
  if(!exact(record,['body','mac'])||typeof record.mac!=='string'||!SHA.test(record.mac)||
   !timingSafeEqual(Buffer.from(record.mac,'hex'),Buffer.from(signed(record.body),'hex')))throw Error('security_audit_rotation_mac');
  return record.body;
 }
 function readRotation(){
  const hasIndex=existsSync(archiveIndex),hasKey=existsSync(keyFile);
  if(hasIndex!==hasKey||archiveState&&!hasIndex)throw Error('security_audit_rotation_missing');
  if(!hasIndex)return;
  if(!rotation)throw Error('security_audit_rotation_disabled');
  rotationKey??=loadRotationKey({file:keyFile,create:false});
  if(!Buffer.isBuffer(rotationKey)||rotationKey.length!==32)throw Error('security_audit_key_invalid');
  const body=verifySigned(JSON.parse(regular(archiveIndex,32768)));
  if(!exact(body,['version','id','segments','count','last'])||body.version!==1||!Array.isArray(body.segments)||
   body.segments.length<1||body.segments.length>MAX_ARCHIVES||body.id!==regular(marker,64))throw Error('security_audit_rotation_invalid');
  let prior={count:0,last:ZERO};
  for(let i=0;i<body.segments.length;i++){
   const seg=body.segments[i],name=root+'.archive-'+String(i+1).padStart(3,'0');
   if(!exact(seg,['count','last','bytes','digest'])||!Number.isSafeInteger(seg.count)||seg.count<=prior.count||seg.count-prior.count>MAX_EVENTS||
    !SHA.test(seg.last)||!SHA.test(seg.digest)||!Number.isSafeInteger(seg.bytes)||seg.bytes<1||seg.bytes>MAX_BYTES)throw Error('security_audit_segment_invalid');
   const contents=regular(name,MAX_BYTES);
   if(Buffer.byteLength(contents)!==seg.bytes||hash(contents)!==seg.digest)throw Error('security_audit_segment_changed');
   prior={count:seg.count,last:seg.last};
  }
  if(body.count!==prior.count||body.last!==prior.last)throw Error('security_audit_rotation_head');
  if(archiveState&&JSON.stringify(body)!==JSON.stringify(archiveState))throw Error('security_audit_rotation_external_change');
  archiveState=body;
 }
 function rotate(end){
  if(!rotation||end.count===seed().count||(archiveState?.segments.length??0)>=MAX_ARCHIVES)throw Error('security_audit_capacity_exhausted');
  const contents=regular(log,MAX_BYTES),segments=archiveState?.segments??[];
  if(!rotationKey){
   rotationKey=loadRotationKey({file:keyFile,create:true});
   if(!Buffer.isBuffer(rotationKey)||rotationKey.length!==32||!existsSync(keyFile))throw Error('security_audit_key_invalid');
  }
  const name=root+'.archive-'+String(segments.length+1).padStart(3,'0');
  const body={version:1,id:journalId,segments:[...segments,{count:end.count,last:end.last,bytes:end.bytes,digest:hash(contents)}],count:end.count,last:end.last};
  // Archive and authenticate before replacing active files. A crash between
  // durable writes leaves a mismatch and never silently drops evidence.
  syncWrite(name,contents,'wx');
  atomic(archiveIndex,JSON.stringify({body,mac:signed(body)}));
  atomic(log,'');
  const next={version:1,count:end.count,last:end.last,bytes:0};
  atomic(head,JSON.stringify(next));
  archiveState=body;
  atomic(continuity,JSON.stringify(continuityRecord(journalId,next)));
  known=next;validated.contents='';validated.end=next;validated.seed=seed();return next;
 }
 function continuityRecord(id,end){
  const body={version:1,id,count:end.count,last:end.last,bytes:end.bytes};
  return archiveState?{...body,archiveMac:signed(archiveState),mac:signed({...body,archiveMac:signed(archiveState)})}:body;
 }
 function verifyContinuity(end){
  const hasMarker=existsSync(marker),hasAnchor=existsSync(continuity);
  if(hasMarker!==hasAnchor)throw Error('security_audit_continuity_missing');
  if(!hasMarker){
   if(journalId!==null||known!==null)throw Error('security_audit_continuity_missing');
   // One-time upgrade of an intact v1 journal; never modify its history.
   const id=randomUUID();
   syncWrite(marker,id,'wx');
   syncWrite(continuity,JSON.stringify(continuityRecord(id,end)),'wx');
  }
  const id=regular(marker,64),anchor=JSON.parse(regular(continuity,1024));
  if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u.test(id)||
    !exact(anchor,archiveState?['version','id','count','last','bytes','archiveMac','mac']:['version','id','count','last','bytes'])||
    archiveState&&(anchor.archiveMac!==signed(archiveState)||anchor.mac!==continuityRecord(id,end).mac)||
    anchor.version!==1||anchor.id!==id||anchor.count!==end.count||anchor.last!==end.last||anchor.bytes!==end.bytes||
    journalId!==null&&journalId!==id)throw Error('security_audit_continuity_mismatch');
  journalId=id;
 }
 function checked(){
  if(blocked)throw Error('security_audit_blocked');
  try{
   if(!known&&!existsSync(root)){
    if(guardian){const remote=guardian.state();if(remote.count!==0||remote.head!==ZERO)throw Error('security_audit_guardian_history_missing');}
    if(existsSync(continuity)||existsSync(archiveIndex)||existsSync(keyFile))throw Error('security_audit_history_missing');
    mkdirSync(dirname(root),{recursive:true});
    mkdirSync(root); // exclusive bootstrap; partial initialization fails closed
    syncWrite(log,'','wx');syncWrite(head,JSON.stringify({version:1,count:0,last:ZERO,bytes:0}),'wx');
   }
   const stat=lstatSync(root);if(!stat.isDirectory()||stat.isSymbolicLink())throw Error('security_audit_root_invalid');
   readRotation();
   const actual=parseState(log,head,seed(),validated);
   if(known&&(actual.count!==known.count||actual.last!==known.last||actual.bytes!==known.bytes))throw Error('security_audit_external_change');
   verifyContinuity(actual);
   if(guardian){const remote=guardian.state();if(remote.count!==actual.count||remote.head!==actual.last)throw Error('security_audit_guardian_mismatch');}
   known=actual;return actual;
  }catch{blocked=true;throw Error('security_audit_blocked');}
 }
 function append({action,outcome='recorded',resource=null,correlation=null,before=null,after=null}={}){
  if(!ACTIONS.has(action)||!OUTCOMES.has(outcome)||resource!==null&&(typeof resource!=='string'||resource.length>2048)||correlation!==null&&(typeof correlation!=='string'||correlation.length>128))throw Error('security_audit_invalid_event');
  return withLock(()=>{
  let end=checked();const time=clock();
  if(!Number.isSafeInteger(time)||time<0)throw Error('security_audit_invalid_clock');
  const body={seq:end.count+1,time,action,outcome,resourceHash:resource===null?null:hash(resource),correlation:correlation===null?null:hash(correlation),before:normalHash(before),after:normalHash(after),previous:end.last};
  const next=hash(JSON.stringify(body)),line=JSON.stringify({body,hash:next})+'\n';
  try{
   if(end.count-seed().count>=MAX_EVENTS||end.bytes+Buffer.byteLength(line)>MAX_BYTES)end=rotate(end);
   const bytes=end.bytes+Buffer.byteLength(line);
   syncWrite(log,line,'a');
   const updated={version:1,count:body.seq,last:next,bytes};
   atomic(head,JSON.stringify(updated));
   atomic(continuity,JSON.stringify(continuityRecord(journalId,updated)));
   if(guardian){const receipt=guardian.advance({count:body.seq,previous:body.previous,head:next});if(receipt.count!==body.seq||receipt.head!==next)throw Error('security_audit_guardian_receipt');}
   known=updated;validated.contents+=line;validated.end=updated;validated.seed=seed();return Object.freeze({sequence:body.seq,hash:next});
  }catch{blocked=true;throw Error('security_audit_write_unconfirmed');}
  });
 }
 function status(){try{return withLock(()=>{const end=checked();return {available:(end.count-seed().count<MAX_EVENTS&&end.bytes<MAX_BYTES-1024)||(rotation&&(archiveState?.segments.length??0)<MAX_ARCHIVES),count:end.count,capacity:rotation?MAX_EVENTS*(MAX_ARCHIVES+1):MAX_EVENTS,head:end.last};});}catch{return {available:false,count:null,capacity:MAX_EVENTS,head:null};}}
 return Object.freeze({append,status});
}


// Offline, read-only migration inspection. The caller must stop all writers.
// The lock is exclusive with cooperating legacy writers; no repair/bootstrap.
// Historical records predate independent protection and cannot be retroactively
// certified against an attacker who could rewrite the entire old local store.
export function inspectLegacyJournalForGuardian({root,loadRotationKey=windowsRotationKey}){
 if(!isAbsolute(root))throw Error('guardian_migration_path');
 const lock=root+'.writer-lock';
 mkdirSync(lock,{mode:0o700});
 let key;
 try{
  const stat=lstatSync(root);
  if(!stat.isDirectory()||stat.isSymbolicLink())throw Error('guardian_migration_root');
  const id=regular(join(root,'continuity-id'),64);
  if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u.test(id))throw Error('guardian_migration_identity');
  const index=root+'.rotation.json',keyFile=root+'.rotation-key.dpapi';
  if(existsSync(index)!==existsSync(keyFile))throw Error('guardian_migration_rotation_missing');
  let seed={count:0,last:ZERO},archive=null;
  const signed=body=>createHmac('sha256',key).update(JSON.stringify(body)).digest('hex');
  if(existsSync(index)){
   key=loadRotationKey({file:keyFile,create:false});
   if(!Buffer.isBuffer(key)||key.length!==32)throw Error('guardian_migration_key');
   const record=JSON.parse(regular(index,32768));
   if(!exact(record,['body','mac'])||record.mac!==signed(record.body))throw Error('guardian_migration_mac');
   archive=record.body;
   if(!exact(archive,['version','id','segments','count','last'])||archive.version!==1||archive.id!==id||
      !Array.isArray(archive.segments)||archive.segments.length<1||archive.segments.length>MAX_ARCHIVES)throw Error('guardian_migration_index');
   for(let i=0;i<archive.segments.length;i++){
    const seg=archive.segments[i];
    if(!exact(seg,['count','last','bytes','digest'])||!Number.isSafeInteger(seg.count)||seg.count<=seed.count||seg.count-seed.count>MAX_EVENTS||
       !SHA.test(seg.last)||!SHA.test(seg.digest)||!Number.isSafeInteger(seg.bytes)||seg.bytes<1||seg.bytes>MAX_BYTES)throw Error('guardian_migration_segment');
    const text=regular(root+'.archive-'+String(i+1).padStart(3,'0'),MAX_BYTES);
    if(hash(text)!==seg.digest)throw Error('guardian_migration_archive_changed');
    parseRecords(text,{count:seg.count,last:seg.last,bytes:seg.bytes},seed);
    seed={count:seg.count,last:seg.last};
   }
   if(archive.count!==seed.count||archive.last!==seed.last)throw Error('guardian_migration_archive_head');
  }
  const end=parseState(join(root,'events.jsonl'),join(root,'checkpoint.json'),seed);
  const expected={version:1,id,count:end.count,last:end.last,bytes:end.bytes};
  if(archive){expected.archiveMac=signed(archive);expected.mac=signed(expected);}
  const actual=JSON.parse(regular(root+'.continuity.json',1024));
  if(!exact(actual,Object.keys(expected))||Object.keys(expected).some(k=>actual[k]!==expected[k]))throw Error('guardian_migration_continuity');
  return Object.freeze({count:end.count,head:end.last});
 }finally{key?.fill(0);rmdirSync(lock);}
}


// Offline migration primitive. Source validates the history under its DPAPI
// identity. Only an encrypted rotation key crosses the account boundary.
function migrationLabel({nonce,root,count,head}){
 return createHash('sha256').update(JSON.stringify({version:1,nonce,root,count,head})).digest();
}
function migrationChallenge(challenge,root){
 if(!exact(challenge,['version','nonce','root','publicKey'])||challenge.version!==1||
 !/^[a-f0-9]{64}$/u.test(challenge.nonce)||challenge.root!==root||typeof challenge.publicKey!=='string'||challenge.publicKey.length>8192)throw Error('guardian_migration_challenge');
 const key=createPublicKey(challenge.publicKey);
 if(key.asymmetricKeyType!=='rsa'||(key.asymmetricKeyDetails?.modulusLength??0)<3072)throw Error('guardian_migration_public_key');
 return key;
}
export function sealLegacyGuardianMigration({root,challenge,loadRotationKey=windowsRotationKey}){
 const publicKey=migrationChallenge(challenge,root);let key;
 try{
  const baseline=inspectLegacyJournalForGuardian({root,loadRotationKey:args=>{
   const bytes=loadRotationKey(args);
   if(!Buffer.isBuffer(bytes)||bytes.length!==32)throw Error('guardian_migration_key');
   key=Buffer.from(bytes);return bytes;
  }});
  const body={version:1,nonce:challenge.nonce,root,count:baseline.count,head:baseline.head};
  const encrypted=publicEncrypt({key:publicKey,padding:constants.RSA_PKCS1_OAEP_PADDING,oaepHash:'sha256',oaepLabel:migrationLabel(body)},key??Buffer.alloc(0));
  return {...body,ciphertext:encrypted.toString('base64')};
 }finally{key?.fill(0);}
}
export function inspectSealedGuardianMigration({root,challenge,receipt,privateKey}){
 migrationChallenge(challenge,root);
 if(!exact(receipt,['version','nonce','root','count','head','ciphertext'])||receipt.version!==1||receipt.nonce!==challenge.nonce||receipt.root!==root||
 !Number.isSafeInteger(receipt.count)||receipt.count<0||!SHA.test(receipt.head)||typeof receipt.ciphertext!=='string'||receipt.ciphertext.length>2048||
 !/^[A-Za-z0-9+/]+={0,2}$/u.test(receipt.ciphertext))throw Error('guardian_migration_receipt');
 const key=createPrivateKey(privateKey);
 let bytes;
 try{
  bytes=privateDecrypt({key,padding:constants.RSA_PKCS1_OAEP_PADDING,oaepHash:'sha256',oaepLabel:migrationLabel(receipt)},Buffer.from(receipt.ciphertext,'base64'));
  if(bytes.length!==0&&bytes.length!==32)throw Error('guardian_migration_key');
  const hasRotation=existsSync(root+'.rotation.json');
  if(hasRotation!==(bytes.length===32))throw Error('guardian_migration_rotation_mismatch');
  const observed=inspectLegacyJournalForGuardian({root,loadRotationKey:()=>{
   if(bytes.length!==32)throw Error('guardian_migration_key');return Buffer.from(bytes);
  }});
  if(observed.count!==receipt.count||observed.head!==receipt.head)throw Error('guardian_migration_history_changed');
  return observed;
 }finally{bytes?.fill(0);}
}
