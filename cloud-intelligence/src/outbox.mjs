// Durable local ciphertext outbox. Trusted host supplies exact file, gates and client.
// No provider calls, plaintext, secrets or filesystem paths from model input.
import {createHash,randomUUID} from 'node:crypto';
import {lstatSync,openSync,fstatSync,readSync,closeSync,fsyncSync,mkdirSync,rmdirSync,renameSync,rmSync,writeFileSync} from 'node:fs';
import {dirname} from 'node:path';
const kinds=['memory','mission','heal','reflection','suggestion'];
const id=/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,95}$/u;
const envelope=/^v1\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]{23,32740}$/u;
const integer=n=>Number.isSafeInteger(n)&&n>=0;
const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const MAX_ITEMS=32,MAX_BYTES=1200000,MAX_ATTEMPTS=6;
const fail=code=>{throw Error(code);};
function normalize(m){
 if(!m||typeof m!=='object'||Array.isArray(m)||Object.keys(m).some(k=>!['kind','id','baseRevision','ciphertext','deleted','expiresAt'].includes(k))||
   !kinds.includes(m.kind)||typeof m.id!=='string'||!id.test(m.id)||!integer(m.baseRevision)||m.baseRevision>=2147483647||
   typeof m.deleted!=='boolean'||!(m.expiresAt===null||integer(m.expiresAt)&&m.expiresAt>0)||
   (m.deleted?(m.baseRevision===0||m.ciphertext!==null||m.expiresAt!==null):
   (typeof m.ciphertext!=='string'||m.ciphertext.length>32768||!envelope.test(m.ciphertext))))fail('invalid_sealed_mutation');
 return {kind:m.kind,id:m.id,baseRevision:m.baseRevision,ciphertext:m.ciphertext,deleted:m.deleted,expiresAt:m.expiresAt};
}
const key=m=>m.kind+':'+m.id;
function validate(s){
 if(!s||s.version!==1||!Array.isArray(s.items)||s.items.length>MAX_ITEMS)fail('cloud_outbox_invalid');
 if(s.observed!==undefined){
  const v=s.observed;
  if(!v||!kinds.includes(v.kind)||typeof v.id!=='string'||!id.test(v.id)||!Number.isSafeInteger(v.revision)||v.revision<1||v.revision>2147483647)fail('cloud_outbox_invalid_observation');
 }
 const keys=new Set();
 for(const i of s.items){
  const m=normalize(i?.mutation);
  if(i.hash!==digest(m)||keys.has(key(m))||!integer(i.attempts)||i.attempts>MAX_ATTEMPTS||
     !integer(i.nextAt)||!['pending','conflict','review'].includes(i.status))fail('cloud_outbox_invalid');
  keys.add(key(m));
 }
 return s;
}
function readBounded(file){
 const before=lstatSync(file);
 if(!before.isFile()||before.nlink!==1||before.size>MAX_BYTES)fail('cloud_outbox_invalid_file');
 const fd=openSync(file,'r');
 try{
  const info=fstatSync(fd);
  if(!info.isFile()||info.nlink!==1||info.dev!==before.dev||info.ino!==before.ino||info.size!==before.size)fail('cloud_outbox_changed');
  const b=Buffer.alloc(info.size+1);let n=0;
  while(n<b.length){const x=readSync(fd,b,n,b.length-n,null);if(!x)break;n+=x;}
  if(n!==info.size)fail('cloud_outbox_changed');
  const raw=b.subarray(0,n),text=raw.toString('utf8');if(!Buffer.from(text,'utf8').equals(raw))fail('cloud_outbox_encoding');
  const data=JSON.parse(text);
  if(!data||data.checksum!==digest(data.state))fail('cloud_outbox_checksum');
  return validate(data.state);
 }finally{closeSync(fd);}
}
export function createDurableOutbox({file,client,authorize=()=>false,clock=Date.now}={}){
 if(typeof file!=='string'||!file||typeof client?.submit!=='function'||typeof authorize!=='function'||typeof clock!=='function')fail('cloud_outbox_host_required');
 const lock=file+'.writer-lock';
 let busy=false;
 const gate=(action,kind)=>{if(authorize({action,kind})!==true)fail('cloud_outbox_not_authorized');};
 function load(){
  try{return readBounded(file);}
  catch(e){if(e.code==='ENOENT')return {version:1,items:[]};throw e;}
 }
 function locked(fn){
  mkdirSync(dirname(file),{recursive:true,mode:0o700});
  try{mkdirSync(lock,{mode:0o700});}catch(e){if(e.code==='EEXIST')fail('cloud_outbox_writer_busy_or_interrupted');throw e;}
  try{return fn();}finally{rmdirSync(lock);}
 }
 function save(s){
  validate(s);
  const data=JSON.stringify({state:s,checksum:digest(s)});
  if(Buffer.byteLength(data)>MAX_BYTES)fail('cloud_outbox_limit');
  const temp=file+'.'+randomUUID()+'.tmp';let fd;
  try{fd=openSync(temp,'wx',0o600);writeFileSync(fd,data,'utf8');fsyncSync(fd);closeSync(fd);fd=undefined;renameSync(temp,file);}
  finally{if(fd!==undefined)closeSync(fd);rmSync(temp,{force:true});}
 }
 function enqueue(mutation){
  const m=normalize(mutation);gate('queue',m.kind);
  return locked(()=>{
   gate('queue',m.kind);const s=load(),hash=digest(m);
   const existing=s.items.find(i=>key(i.mutation)===key(m));
   if(existing){if(existing.hash===hash)return {queued:true,reused:true};fail('cloud_outbox_record_pending');}
   if(s.items.length>=MAX_ITEMS)fail('cloud_outbox_limit');
   gate('queue',m.kind);
   save({...s,items:[...s.items,{mutation:m,hash,attempts:0,nextAt:0,status:'pending'}]});
   return {queued:true,reused:false};
  });
 }
 async function flushOne(){
  if(busy)return {status:'busy'};
  gate('flush',null);busy=true;
  let item;
  try{
   item=locked(()=>{
    gate('flush',null);const s=load(),now=clock();if(!integer(now))fail('cloud_outbox_clock');
    const i=s.items.find(x=>x.status==='pending'&&x.attempts<MAX_ATTEMPTS&&x.nextAt<=now);
    if(!i)return null;
    const m=i.mutation;gate('flush',m.kind);
    // Persist attempt before dispatch. A crash leaves the same ciphertext for retry.
    // Next attempt is at least 60 seconds later; concurrent hosts cannot double-claim.
    const attempts=i.attempts+1;
    const delay=Math.min(3600000,60000*2**(attempts-1));
    const next={...i,attempts,nextAt:now+delay};
    save({...s,items:s.items.map(x=>x.hash===i.hash?next:x)});
    return next;
   });
   if(!item)return {status:'idle'};
   const m=item.mutation;
   gate('flush',m.kind);
   let result;
   try{result=await client.submit(m);}
   catch(e){
    // Do not expose errors or tokens. A 409 is a conflict requiring reconciliation.
    // Other errors remain uncertain; never create a fresh sealed mutation.
    locked(()=>{
     const s=load(),current=s.items.find(x=>x.hash===item.hash&&x.attempts===item.attempts);
     if(!current)return;
     const status=e?.status===409?'conflict':current.attempts>=MAX_ATTEMPTS?'review':'pending';
     if(status!==current.status)save({...s,items:s.items.map(x=>x.hash===item.hash?{...x,status}:x)});
    });
    return {status:e?.status===409?'conflict':'unverified'};
   }
   gate('flush',m.kind);
   if(!result||result.kind!==m.kind||result.record_id!==m.id||result.revision!==m.baseRevision+1||result.deleted!==Number(m.deleted)||!integer(result.seq)||result.seq<1)fail('cloud_outbox_receipt_unverified');
   return locked(()=>{
    gate('flush',m.kind);
    const s=load(),current=s.items.find(x=>x.hash===item.hash&&x.attempts===item.attempts);
    if(!current)return {status:'reconcile'};
    save({...s,items:s.items.filter(x=>x.hash!==item.hash)});
    return {status:'acknowledged',kind:m.kind,id:m.id,revision:result.revision};
   });
  }finally{busy=false;}
 }
 function status(){
  gate('inspect',null);
  return load().items.filter(i=>authorize({action:'inspect',kind:i.mutation.kind})===true)
   .map(i=>({kind:i.mutation.kind,id:i.mutation.id,baseRevision:i.mutation.baseRevision,
      attempts:i.attempts,nextAt:i.nextAt,status:i.status==='pending'&&i.attempts>=MAX_ATTEMPTS?'review':i.status}));
 }
 // Trusted host only: inspect exact encrypted pending mutation for reconciliation.
 // Never expose this method to a renderer, MCP server or model.
 function pending(kind,id){
  gate('inspect',kind);
  const i=load().items.find(x=>x.mutation.kind===kind&&x.mutation.id===id);
  return i?structuredClone(i):null;
 }
 function discardReconciled(expected){
  if(busy||!expected?.mutation)fail('cloud_outbox_busy_or_invalid');
  const m=normalize(expected.mutation);
  gate('reconcile',m.kind);
  return locked(()=>{
   gate('reconcile',m.kind);
   const s=load(),i=s.items.find(x=>key(x.mutation)===key(m));
   if(!i||JSON.stringify(i)!==JSON.stringify(expected))return false;
   // The caller must first reconcile against a verified remote observation.
   // CAS on the next write handles a delayed earlier request; never claim that
   // discard proves that the remote effect did not occur.
   save({...s,items:s.items.filter(x=>key(x.mutation)!==key(m))});
   return true;
  });
 }
 // Dedicated snapshot lineage; contains no plaintext or key.
 function observedRevision(kind,recordId){
  gate('inspect',kind);const v=load().observed;
  if(!v)return 0;
  if(v.kind!==kind||v.id!==recordId)fail('cloud_outbox_observation_identity');
  return v.revision;
 }
 function recordObserved(kind,recordId,revision){
  if(!kinds.includes(kind)||typeof recordId!=='string'||!id.test(recordId)||!Number.isSafeInteger(revision)||revision<1||revision>2147483647)fail('cloud_outbox_invalid_observation');
  gate('reconcile',kind);
  return locked(()=>{
   gate('reconcile',kind);const s=load(),old=s.observed;
   if(old&&(old.kind!==kind||old.id!==recordId||old.revision>revision))fail('cloud_outbox_observation_regression');
   if(old?.revision!==revision)save({...s,observed:{kind,id:recordId,revision}});
   return revision;
  });
 }
 return Object.freeze({enqueue,flushOne,status,pending,discardReconciled,observedRevision,recordObserved});
}
