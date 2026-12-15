// ALEC cloud adapter for the trusted Node host, never the model or renderer.
// Host must supply a secure vault, exact endpoint, and Trust Kernel authorization.
// No default activation, automatic upload, filesystem access or token persistence.
import {webcrypto} from 'node:crypto';
const crypto=webcrypto;
const kinds=['memory','mission','heal','reflection','suggestion'];
const idPattern=/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,95}$/u;
const tokenPattern=/^[a-f0-9]{64}$/u;
const encoder=new TextEncoder();
const decoder=new TextDecoder('utf-8',{fatal:true});
const MAX_PLAINTEXT=24000;
function identity(kind,id,revision){
 if(!kinds.includes(kind)||typeof id!=='string'||!idPattern.test(id)||
 !Number.isSafeInteger(revision)||revision<1||revision>2147483647)throw Error('invalid_record_identity');
 return encoder.encode(JSON.stringify(['ALEC-cloud-v1',kind,id,revision]));
}
async function keyFor(raw,usage){
 if(!(raw instanceof Uint8Array)||raw.byteLength!==32)throw Error('cloud_key_unavailable');
 return crypto.subtle.importKey('raw',raw,'AES-GCM',false,[usage]);
}
export async function encryptRecord({kind,id,revision,payload,keyBytes}){
 const additionalData=identity(kind,id,revision);
 const data=encoder.encode(JSON.stringify(payload));
 if(data.length>MAX_PLAINTEXT||data.length===0)throw Error('cloud_payload_too_large');
 const key=await keyFor(keyBytes,'encrypt');
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const result=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData,tagLength:128},key,data);
 return 'v1.'+Buffer.from(iv).toString('base64url')+'.'+Buffer.from(result).toString('base64url');
}
export async function decryptRecord({kind,id,revision,ciphertext,keyBytes}){
 const additionalData=identity(kind,id,revision);
 if(typeof ciphertext!=='string'||ciphertext.length>32768||
 !/^v1\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]{23,32740}$/u.test(ciphertext))throw Error('invalid_envelope');
 const [,iv,data]=ciphertext.split('.');
 const key=await keyFor(keyBytes,'decrypt');
 const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:Buffer.from(iv,'base64url'),additionalData,tagLength:128},key,Buffer.from(data,'base64url'));
 if(plain.byteLength>MAX_PLAINTEXT)throw Error('cloud_payload_too_large');
 return JSON.parse(decoder.decode(plain));
}
export function createCloudClient({endpoint,enabled=()=>false,authorize=()=>false,getToken,getKey,fetcher=globalThis.fetch}={}){
 const url=new URL(endpoint);
 if(url.protocol!=='https:'||url.username||url.password||url.pathname!=='/'||url.search||url.hash)
  throw Error('invalid_cloud_endpoint');
 if(typeof getToken!=='function'||typeof getKey!=='function'||typeof fetcher!=='function')
  throw Error('cloud_dependencies_missing');
 const origin=url.origin;
 async function gate(action,kind){
  if(await enabled()!==true||await authorize({action,kind,origin})!==true)throw Error('cloud_not_authorized');
 }
 function verifyIdentity(kind,id,baseRevision){
  if(!Number.isSafeInteger(baseRevision)||baseRevision<0)throw Error('invalid_revision');
  identity(kind,id,baseRevision+1);
 }
 async function invoke(action,kind,path,method='GET',body){
  await gate(action,kind);
  const token=await getToken();
  if(typeof token!=='string'||!tokenPattern.test(token))throw Error('cloud_token_unavailable');
  await gate(action,kind);
  const response=await fetcher(origin+path,{
   method,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000),
   headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},
   ...(body?{body:JSON.stringify(body)}:{})
  });
  await gate(action,kind);
  if(!response.ok){
   const err=Error(response.status===409?'cloud_revision_conflict':'cloud_operation_unverified');
   err.status=response.status;throw err;
  }
  // Bounded response body; reject unknown protocols/redirects and excessive data.
  const reader=response.body?.getReader();
  if(!reader)throw Error('cloud_response_missing');
  let count=0,parts=[];
  try{
   while(true){const {value,done}=await reader.read();if(done)break;
    count+=value.byteLength;if(count>100000){await reader.cancel();throw Error('cloud_response_too_large');}
    parts.push(Buffer.from(value));
   }
  }finally{reader.releaseLock();}
  const result=JSON.parse(decoder.decode(Buffer.concat(parts)));
  await gate(action,kind);
  return result;
 }
 return Object.freeze({
  // Persist this exact sealed mutation in the existing protected local outbox before
  // invoking submit; retries must reuse it rather than encrypting again.
  async seal({kind,id,baseRevision,payload,expiresAt=null}){
   verifyIdentity(kind,id,baseRevision);
   if(expiresAt!==null&&(!Number.isSafeInteger(expiresAt)||expiresAt<=Math.floor(Date.now()/1000)))throw Error('invalid_expiry');
   await gate('write',kind);
   const keyBytes=await getKey();
   const ciphertext=await encryptRecord({kind,id,revision:baseRevision+1,payload,keyBytes});
   await gate('write',kind);
   return Object.freeze({kind,id,baseRevision,ciphertext,deleted:false,expiresAt});
  },
  async submit(mutation){
   if(!mutation||typeof mutation!=='object')throw Error('invalid_mutation');
   const {kind,id,baseRevision,ciphertext,deleted,expiresAt}=mutation;
   verifyIdentity(kind,id,baseRevision);
   if(typeof deleted!=='boolean'||(deleted?(baseRevision===0||ciphertext!==null||expiresAt!==null):
    (typeof ciphertext!=='string'||ciphertext.length>32768||!/^v1\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]{23,32740}$/u.test(ciphertext))))
    throw Error('invalid_mutation');
   const result=await invoke('write',kind,'/v1/records','POST',{kind,id,baseRevision,ciphertext,deleted,expiresAt:expiresAt??null});
   const r=result?.receipt;
   if(!r||r.kind!==kind||r.record_id!==id||r.revision!==baseRevision+1||r.deleted!==Number(deleted)||
      !Number.isSafeInteger(r.seq)||r.seq<1)throw Error('cloud_receipt_unverified');
   return Object.freeze({...r});
  },
  async read(kind,id){
   identity(kind,id,1);
   const {record}=await invoke('read',kind,'/v1/records/'+kind+'/'+id);
   if(!record||record.kind!==kind||record.record_id!==id||![0,1].includes(record.deleted))throw Error('cloud_record_unverified');
   identity(kind,id,record.revision);
   if(record.deleted===1)return {kind,id,revision:record.revision,deleted:true};
   if(record.expired===1){
    if(record.ciphertext!==null||!Number.isSafeInteger(record.expires_at)||record.expires_at<=0)throw Error('cloud_record_unverified');
    return {kind,id,revision:record.revision,deleted:false,expired:true,expiresAt:record.expires_at};
   }
   if(record.expired!==undefined&&record.expired!==0)throw Error('cloud_record_unverified');
   await gate('read',kind);
   const payload=await decryptRecord({kind,id,revision:record.revision,ciphertext:record.ciphertext,keyBytes:await getKey()});
   await gate('read',kind);
   return {kind,id,revision:record.revision,deleted:false,payload,expiresAt:record.expires_at};
  },
  async changes(cursor=0){
   if(!Number.isSafeInteger(cursor)||cursor<0||cursor>999999999999999)throw Error('invalid_cursor');
   const page=await invoke('sync',null,'/v1/changes?cursor='+cursor);
   if(!Array.isArray(page?.changes)||page.changes.length>100||!Number.isSafeInteger(page.nextCursor)||typeof page.hasMore!=='boolean')throw Error('cloud_page_unverified');
   let last=cursor;
   for(const item of page.changes){
    identity(item.kind,item.record_id,item.revision);
    if(!Number.isSafeInteger(item.seq)||item.seq<=last||![0,1].includes(item.deleted))throw Error('cloud_page_unverified');
    await gate('read',item.kind);
    last=item.seq;
   }
   if(page.nextCursor!==last)throw Error('cloud_cursor_unverified');
   return page;
  }
 });
}
// Rank a bounded set of local, same-model embeddings. No external service calls.
// Embedding generation/model selection and encrypted index persistence are host responsibilities.
export function rankSemantic(query,entries,limit=8){
 const valid=v=>Array.isArray(v)&&v.length>0&&v.length<=2048&&v.every(Number.isFinite);
 if(!valid(query)||!Array.isArray(entries)||entries.length>2000||!Number.isSafeInteger(limit)||limit<1||limit>20)throw Error('invalid_semantic_input');
 const qnorm=Math.hypot(...query);
 if(!Number.isFinite(qnorm)||qnorm===0)return [];
 const results=[];
 for(const entry of entries){
  if(!entry||typeof entry.id!=='string'||!idPattern.test(entry.id)||!valid(entry.vector)||entry.vector.length!==query.length)continue;
  const norm=Math.hypot(...entry.vector);
  if(!Number.isFinite(norm)||norm===0)continue;
  const score=query.reduce((sum,v,i)=>sum+(v/qnorm)*(entry.vector[i]/norm),0);
  if(Number.isFinite(score))results.push({id:entry.id,score:Math.max(-1,Math.min(1,score))});
 }
 return results.sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id)).slice(0,limit);
}
