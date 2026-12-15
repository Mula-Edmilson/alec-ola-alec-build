// Read-only, process-memory cache. The trusted local memory store remains authoritative.
// No foreground request to Cloudflare and no persistent plaintext cache.
import {readVerifiedSnapshot,rankVerifiedMemory} from './cloud-recovery-review.mjs';
export function createCloudRecallCache({localSnapshot,authorize=()=>false,backgroundAllowed=()=>false,clock=Date.now,maxAgeMs=1200000,...options}={}){
 if(typeof localSnapshot!=='function'||typeof backgroundAllowed!=='function'||!Number.isSafeInteger(maxAgeMs)||maxAgeMs<1000||maxAgeMs>1800000)throw Error('cloud_recall_cache_invalid');
 let remote=null,at=0,revision=0,generation=0,running=false;
 function clear(){remote=null;at=0;generation++;}
 function available(){
  if(authorize()!==true||!remote||clock()<at||clock()-at>=maxAgeMs){if(remote)clear();return false;}
  return true;
 }
 async function refresh(){
  if(authorize()!==true){clear();return {status:'disabled'};}
  if(running||backgroundAllowed()!==true)return {status:'busy'};
  running=true;const epoch=generation;
  try{
   const gate=()=>epoch===generation&&authorize()===true&&backgroundAllowed()===true;
   const next=await readVerifiedSnapshot({...options,kind:'memory',clock,authorize:gate,minRevision:revision});
   if(!gate())throw Error('cloud_recall_cache_revoked');
   remote=next;revision=next.revision;at=clock();
   return {status:'verified',revision};
  }catch{clear();return {status:'unverified'};}
  finally{running=false;}
 }
 async function search({query,embed,allowed=()=>false,limit=3}={}){
  if(!available()||allowed()!==true)return {matches:[]};
  const selected=remote,epoch=generation;
  const gate=()=>epoch===generation&&available()&&allowed()===true&&remote===selected;
  try{
   const result=await rankVerifiedMemory({remote:selected,query,embed,localSnapshot,limit,clock,authorize:gate});
   return gate()?result:{matches:[]};
  }catch{return {matches:[]};}
 }
 return Object.freeze({refresh,search,available,clear});
}
