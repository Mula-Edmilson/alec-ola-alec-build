// Explicit recovery of a missing local mission store. The real installed
// operation registry validates plans/checkpoints; no handler is executed.
// Run only with the host stopped. Never overwrite a live store or enable dispatch.
import {randomUUID} from 'node:crypto';
import {lstatSync,openSync,writeFileSync,readFileSync,fsyncSync,closeSync,linkSync,unlinkSync,mkdirSync,rmdirSync} from 'node:fs';
import {join} from 'node:path';
import {createMissionEngine} from '../../desktop-redesign/native/releases/1.0.0/alec-mission-engine.mjs';
import {createMissionOperations} from '../../desktop-redesign/native/releases/1.0.0/alec-mission-operations.mjs';
import {validateMissionArchive} from './mission-archive.mjs';
const hex=/^[a-f0-9]{64}$/;
function absent(file){try{lstatSync(file);return false;}catch(e){if(e.code==='ENOENT')return true;throw e;}}
function exclusive(file,data){
 let fd;
 try{fd=openSync(file,'wx',0o600);writeFileSync(fd,data,'utf8');fsyncSync(fd);}
 finally{if(fd!==undefined)closeSync(fd);}
}
function disabled(file){
 const s=lstatSync(file);
 if(!s.isFile()||s.nlink!==1||s.size>128)throw Error('mission_restore_dispatch_unverified');
 const v=JSON.parse(readFileSync(file,'utf8'));
 if(v?.version!==1||v.enabled!==false||Object.keys(v).sort().join(',')!=='enabled,version')throw Error('mission_restore_dispatch_not_disabled');
}
export function restoreMissingMissionStore({directory,verified,expectedDigest,expectedRevision,authorize=()=>false}={}){
 if(typeof directory!=='string'||!lstatSync(directory).isDirectory()||typeof expectedDigest!=='string'||!hex.test(expectedDigest)||!Number.isSafeInteger(expectedRevision)||expectedRevision<1)throw Error('mission_restore_contract_invalid');
 const gate=()=>{if(authorize()!==true)throw Error('mission_restore_denied');};
 gate();validateMissionArchive(verified?.payload,null);
 if(verified.revision!==expectedRevision||verified.payload.digest!==expectedDigest)throw Error('mission_restore_review_changed');
 const target=join(directory,'alec-missions-v1.json'),dispatch=target+'.dispatch.json',lock=target+'.recovery-lock';
 if(!absent(target))throw Error('mission_restore_existing_store');
 mkdirSync(lock,{mode:0o700});
 const temp=join(lock,randomUUID()+'.json'),switchTemp=join(lock,randomUUID()+'.dispatch.json');
 try{
  gate();if(!absent(target))throw Error('mission_restore_existing_store');
  // No tools available even if a future registry accidentally attempts execution.
  const operations=createMissionOperations({registry:()=>[],evidence:{},authorize:()=>false});
  const store=structuredClone(verified.payload.store);
  // A ready mission recovered from historical cloud state is paused, not armed.
  for(const m of store.missions)if(m.state==='ready')m.state='paused';
  exclusive(temp,JSON.stringify(store));
  // Existing engine validates actual operations, dependency graph, checkpoint
  // normalizers and converts interrupted effects to verification-only states.
  const engine=createMissionEngine({file:temp,operations,authorize:()=>false});
  if(engine.active!==null||engine.list().length!==store.missions.length)throw Error('mission_restore_engine_unverified');
  gate();
  // Suspend dispatch before publishing the store. Existing enabled policy is
  // not silently overwritten; operator must disable it using local controls.
  if(absent(dispatch)){
   exclusive(switchTemp,JSON.stringify({version:1,enabled:false}));
   try{linkSync(switchTemp,dispatch);}finally{unlinkSync(switchTemp);}
  }
  disabled(dispatch);gate();
  // Atomic create-only publication; target creation by another process fails.
  linkSync(temp,target);unlinkSync(temp);
  disabled(dispatch);
  return {status:'restored_suspended',missions:engine.list().length,revision:verified.revision,dispatchEnabled:false,reviewRequired:true,resumeAuthorized:false};
 }finally{
  for(const f of [temp,switchTemp])try{unlinkSync(f);}catch(e){if(e.code!=='ENOENT')throw e;}
  rmdirSync(lock);
 }
}
