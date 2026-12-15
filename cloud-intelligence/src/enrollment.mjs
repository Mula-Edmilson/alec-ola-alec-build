// Host-only helpers for manual, authenticated administrator enrollment.
// No Cloudflare management token, database credentials or network calls here.
import {randomBytes,randomUUID,createHash} from 'node:crypto';
import {parseBackupProfile} from './memory-backup.mjs';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u,hex=/^[a-f0-9]{64}$/u;
const sha=v=>createHash('sha256').update(v).digest('hex');
const desktopScopes=checkpoints=>['memory:read','memory:write',...(checkpoints?['mission:read','mission:write','heal:read','heal:write']:[])];
export async function provisionDesktop({endpoint,deviceId=randomUUID(),credentialStore,authorize=()=>false,checkpoints=false}={}){
 if(typeof checkpoints!=='boolean')throw Error('enrollment_scope_invalid');
 const profile=parseBackupProfile(JSON.stringify({endpoint,deviceId}));
 if(authorize()!==true||typeof credentialStore?.load!=='function'||typeof credentialStore?.save!=='function')throw Error('enrollment_not_authorized');
 const target=profile.endpoint+':'+deviceId;
 const oldToken=await credentialStore.load('cloud-backup-token',target);
 const oldKey=await credentialStore.load('cloud-backup-key',target);
 if(authorize()!==true)throw Error('enrollment_not_authorized');
 if(oldToken!==undefined||oldKey!==undefined){
  if(!hex.test(oldToken??'')||!hex.test(oldKey??''))throw Error('enrollment_partial_vault_review_required');
  return {profile:{endpoint,deviceId},deviceId,tokenDigest:sha(oldToken),deviceType:'desktop',scopes:desktopScopes(checkpoints)};
 }
 const token=randomBytes(32).toString('hex'),key=randomBytes(32).toString('hex');
 await credentialStore.save('cloud-backup-token',target,token);
 if(authorize()!==true)throw Error('enrollment_not_authorized');
 await credentialStore.save('cloud-backup-key',target,key);
 if(authorize()!==true||await credentialStore.load('cloud-backup-token',target)!==token||await credentialStore.load('cloud-backup-key',target)!==key||authorize()!==true)throw Error('enrollment_vault_unverified');
 return {profile:{endpoint,deviceId},deviceId,tokenDigest:sha(token),deviceType:'desktop',scopes:desktopScopes(checkpoints)};
}
export function enrollmentStatements(enrollment,now=Math.floor(Date.now()/1000)){
 const e=enrollment;
 if(!e||!uuid.test(e.deviceId??'')||!hex.test(e.tokenDigest??'')||!Number.isSafeInteger(now)||now<0)throw Error('enrollment_invalid');
 if(e.deviceType==='desktop'){
  if(![false,true].some(v=>JSON.stringify(e.scopes)===JSON.stringify(desktopScopes(v))))throw Error('enrollment_scope_invalid');
  return [{sql:"INSERT INTO cloud_devices(device_id,token_digest,device_type,scopes,created_at) VALUES(?,?,?,?,?)",params:[e.deviceId,e.tokenDigest,'desktop',JSON.stringify(e.scopes),now]}];
 }
 if(e.deviceType!=='android'||JSON.stringify(e.scopes)!=='["memory:read"]'||!uuid.test(e.ownerId??'')||e.ownerId===e.deviceId||e.recordId!=='desktop-'+e.ownerId||!Number.isSafeInteger(e.expiresAt)||e.expiresAt<=now||e.expiresAt>now+600)throw Error('enrollment_invalid');
 // Apply both statements atomically through an authenticated management API.
 return [{sql:"INSERT INTO cloud_devices(device_id,token_digest,device_type,scopes,created_at) VALUES(?,?,?,?,?)",params:[e.deviceId,e.tokenDigest,'android','["memory:read"]',now]},
 {sql:"INSERT INTO cloud_pair_grants(reader_id,owner_id,record_id,created_at) VALUES(?,?,?,?)",params:[e.deviceId,e.ownerId,e.recordId,now]}];
}
