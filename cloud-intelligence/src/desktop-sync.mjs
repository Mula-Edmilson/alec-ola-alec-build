// Host-only bounded coordinator. Nothing is enabled by construction.
import {lstatSync} from 'node:fs';
import {createMemoryBackup} from './memory-backup.mjs';
import {createCheckpointBackup} from './checkpoint-backup.mjs';
const kinds=['memory','mission','heal'];
const statuses=new Set(['disabled','not_started','busy','current','backed_up','empty','unverified','review_required','source_changed','idle','conflict','reconcile','acknowledged']);
export function requireSnapshotSource(file){
 const info=lstatSync(file);
 if(!info.isFile()||info.isSymbolicLink()||info.nlink!==1)throw Error('cloud_local_source_unavailable');
}
export function createDesktopCloudSync({profile,credentialStore,files,getSnapshots,enabled=()=>false,authorize=()=>false,idle=()=>false,audit,fetcher,clock=Date.now}={}){
 if(!files||!getSnapshots||typeof audit!=='function'||typeof enabled!=='function'||typeof authorize!=='function'||typeof idle!=='function')throw Error('cloud_sync_host_required');
 const permitted=kind=>enabled(kind)===true&&authorize(kind)===true&&idle()===true;
 const stores=new Map(),last=Object.fromEntries(kinds.map(k=>[k,'not_started']));
 let active=null,index=0;
 function store(kind){
  if(stores.has(kind))return stores.get(kind);
  const options={profile,credentialStore,file:files[kind],getSnapshot:getSnapshots[kind],authorize:()=>permitted(kind),audit:outcome=>audit(kind,outcome),fetcher,clock};
  const value=kind==='memory'?createMemoryBackup(options):createCheckpointBackup({...options,kind});
  stores.set(kind,value);return value;
 }
 function status(){
  return Object.fromEntries(kinds.map(k=>[k,enabled(k)!==true||authorize(k)!==true?'disabled':active===k?'running':last[k]]));
 }
 async function tick(){
  if(active)return {status:'busy'};
  let kind=null;
  for(let n=0;n<kinds.length;n++){
   const i=(index+n)%kinds.length;
   if(permitted(kinds[i])){kind=kinds[i];index=(i+1)%kinds.length;break;}
  }
  if(!kind)return {status:'disabled'};
  active=kind;
  try{
   const result=await store(kind).run();
   if(enabled(kind)!==true||authorize(kind)!==true)return {kind,status:'disabled'};
   last[kind]=statuses.has(result?.status)?result.status:'unverified';
   return {kind,status:last[kind]};
  }catch{
   last[kind]='unverified';return {kind,status:'unverified'};
  }finally{active=null;}
 }
 return Object.freeze({tick,status});
}
