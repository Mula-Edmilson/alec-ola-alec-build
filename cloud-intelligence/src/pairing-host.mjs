// Trusted desktop-only approval of the native Android pairing request.
// Never exposes plaintext memory keys or bearer tokens.
import {parseBackupProfile} from './memory-backup.mjs';
import {approvePairRequest} from './pairing.mjs';
import {enrollmentStatements} from './enrollment.mjs';
const hex=/^[a-f0-9]{64}$/;
export async function approveAndroidFromVault({ownerProfile,request,confirmedFingerprint,credentialStore,authorize=()=>false,clock=()=>Math.floor(Date.now()/1000)}={}){
 const p=parseBackupProfile(JSON.stringify({endpoint:ownerProfile?.endpoint,deviceId:ownerProfile?.deviceId}));
 const gate=()=>{if(authorize()!==true)throw Error('pair_not_authorized');};
 gate();
 if(typeof credentialStore?.load!=='function'||typeof confirmedFingerprint!=='string'||!hex.test(confirmedFingerprint))throw Error('pair_host_invalid');
 const target=p.endpoint+':'+p.deviceId;
 const token=await credentialStore.load('cloud-backup-token',target);gate();
 const memoryKey=await credentialStore.load('cloud-backup-key',target);gate();
 if(typeof token!=='string'||!hex.test(token)||typeof memoryKey!=='string'||!hex.test(memoryKey))throw Error('pair_vault_unavailable');
 const result=approvePairRequest({request,confirmedFingerprint,ownerProfile:p,memoryKey,authorize,clock});
 gate();
 const statements=enrollmentStatements(result.enrollment,clock());gate();
 return {response:result.response,fingerprint:result.fingerprint,enrollment:result.enrollment,statements};
}
