// Host-owned security journal. Append-only API; separate checkpoint detects
// tail loss. A separate continuity record detects journal directory loss or
// coordinated replacement of its log and checkpoint. Not a signature or an
// independent OS security principal. Never silently repair interrupted writes.
import {createHash,randomUUID} from 'node:crypto';
import {closeSync,existsSync,fsyncSync,lstatSync,mkdirSync,openSync,readFileSync,renameSync,rmSync,rmdirSync,writeFileSync} from 'node:fs';
import {dirname,isAbsolute,join} from 'node:path';
const ZERO='0'.repeat(64),SHA=/^[a-f0-9]{64}$/u,MAX_BYTES=2*1024*1024,MAX_EVENTS=4096;
const ACTIONS=new Set(['activate','disable','github_propose','github_pr','sandbox_integrity','proof_begin','proof_end','recovery_detected','rollback','model_forge_prepare','model_forge_accepted','model_forge_rejected','github_proposal_prepared','github_branch_verified','github_draft_pr_verified','pending_recovery','maintenance','run','observe','maintain','recipe_activate','recipe_disable','mission_forget','quarantine_discard','native_mcp_invoke']);
const OUTCOMES=new Set(['requested','approved','denied','started','completed','failed_or_uncertain','blocked','recorded']);
const hash=s=>createHash('sha256').update(s).digest('hex');
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const digestOrNull=v=>v===null||typeof v==='string'&&SHA.test(v);
const normalHash=v=>typeof v==='string'&&/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u.test(v)?v:null;
const validVersionHash=v=>v===null||typeof v==='string'&&/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u.test(v);
function regular(file,max){
 const stat=lstatSync(file);if(!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1||stat.size>max)throw Error('security_audit_file_invalid');
 const bytes=readFileSync(file);if(bytes.length!==stat.size||bytes.length>max)throw Error('security_audit_file_changed');return bytes.toString('utf8');
}
function syncWrite(file,text,flag){
 let fd;try{fd=openSync(file,flag,0o600);writeFileSync(fd,text,'utf8');fsyncSync(fd);}finally{if(fd!==undefined)closeSync(fd);}
}
function atomic(file,text){
 const temp=file+'.'+randomUUID()+'.tmp';try{syncWrite(temp,text,'wx');renameSync(temp,file);}finally{rmSync(temp,{force:true});}
}
function parseState(log,head){
 const end=JSON.parse(regular(head,1024));
 if(!exact(end,['version','count','last','bytes'])||end.version!==1||!Number.isSafeInteger(end.count)||end.count<0||end.count>MAX_EVENTS||!SHA.test(end.last)||!Number.isSafeInteger(end.bytes)||end.bytes<0)throw Error('security_audit_anchor_invalid');
 const text=regular(log,MAX_BYTES);
 if(Buffer.byteLength(text)!==end.bytes||text&& !text.endsWith('\n'))throw Error('security_audit_truncated');
 const lines=text?text.slice(0,-1).split('\n'):[];let prev=ZERO,count=0;
 if(lines.length!==end.count)throw Error('security_audit_count_mismatch');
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
export function createSecurityJournal({root,clock=Date.now}){
 if(!isAbsolute(root))throw Error('security_audit_root_required');
 const log=join(root,'events.jsonl'),head=join(root,'checkpoint.json');
 const continuity=root+'.continuity.json',marker=join(root,'continuity-id');
 let blocked=false,known=null,journalId=null;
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
 function continuityRecord(id,end){
  return {version:1,id,count:end.count,last:end.last,bytes:end.bytes};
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
    !exact(anchor,['version','id','count','last','bytes'])||
    anchor.version!==1||anchor.id!==id||anchor.count!==end.count||anchor.last!==end.last||anchor.bytes!==end.bytes||
    journalId!==null&&journalId!==id)throw Error('security_audit_continuity_mismatch');
  journalId=id;
 }
 function checked(){
  if(blocked)throw Error('security_audit_blocked');
  try{
   if(!known&&!existsSync(root)){
    if(existsSync(continuity))throw Error('security_audit_history_missing');
    mkdirSync(dirname(root),{recursive:true});
    mkdirSync(root); // exclusive bootstrap; partial initialization fails closed
    syncWrite(log,'','wx');syncWrite(head,JSON.stringify({version:1,count:0,last:ZERO,bytes:0}),'wx');
   }
   const stat=lstatSync(root);if(!stat.isDirectory()||stat.isSymbolicLink())throw Error('security_audit_root_invalid');
   const actual=parseState(log,head);
   if(known&&(actual.count!==known.count||actual.last!==known.last||actual.bytes!==known.bytes))throw Error('security_audit_external_change');
   verifyContinuity(actual);
   known=actual;return actual;
  }catch{blocked=true;throw Error('security_audit_blocked');}
 }
 function append({action,outcome='recorded',resource=null,correlation=null,before=null,after=null}={}){
  if(!ACTIONS.has(action)||!OUTCOMES.has(outcome)||resource!==null&&(typeof resource!=='string'||resource.length>2048)||correlation!==null&&(typeof correlation!=='string'||correlation.length>128))throw Error('security_audit_invalid_event');
  return withLock(()=>{
  const end=checked(),time=clock();
  if(!Number.isSafeInteger(time)||time<0)throw Error('security_audit_invalid_clock');
  const body={seq:end.count+1,time,action,outcome,resourceHash:resource===null?null:hash(resource),correlation:correlation===null?null:hash(correlation),before:normalHash(before),after:normalHash(after),previous:end.last};
  const next=hash(JSON.stringify(body)),line=JSON.stringify({body,hash:next})+'\n',bytes=end.bytes+Buffer.byteLength(line);
  if(end.count>=MAX_EVENTS||bytes>MAX_BYTES){blocked=true;throw Error('security_audit_capacity_exhausted');}
  try{
   syncWrite(log,line,'a');
   const updated={version:1,count:body.seq,last:next,bytes};
   atomic(head,JSON.stringify(updated));
   atomic(continuity,JSON.stringify(continuityRecord(journalId,updated)));
   known=updated;return Object.freeze({sequence:body.seq,hash:next});
  }catch{blocked=true;throw Error('security_audit_write_unconfirmed');}
  });
 }
 function status(){try{return withLock(()=>{const end=checked();return {available:end.count<MAX_EVENTS&&end.bytes<MAX_BYTES-1024,count:end.count,capacity:MAX_EVENTS,head:end.last};});}catch{return {available:false,count:null,capacity:MAX_EVENTS,head:null};}}
 return Object.freeze({append,status});
}
