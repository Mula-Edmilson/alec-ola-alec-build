import test from 'node:test';
import assert from 'node:assert/strict';
import {createPairRequest} from '../src/pairing.mjs';
import {approveAndroidFromVault} from '../src/pairing-host.mjs';
const ownerProfile={deviceId:'12345678-1234-1234-1234-123456789abc',endpoint:'https://alec-cloud-intelligence.example.workers.dev/'},key='a'.repeat(64),token='b'.repeat(64);
test('trusted vault approval returns encrypted response and exact read-only grant without disclosing secrets',async()=>{
 let allowed=true,loads=0;const clock=()=>1000,pair=createPairRequest({clock});
 const options={ownerProfile,request:pair.request,confirmedFingerprint:pair.fingerprint,clock,authorize:()=>allowed,credentialStore:{load:async(name,target)=>{loads++;assert.equal(target,ownerProfile.endpoint+':'+ownerProfile.deviceId);return name==='cloud-backup-token'?token:key;}}};
 allowed=false;await assert.rejects(approveAndroidFromVault(options),/not_authorized/);assert.equal(loads,0);
 allowed=true;await assert.rejects(approveAndroidFromVault({...options,confirmedFingerprint:'0'.repeat(64)}),/fingerprint/);
 const result=await approveAndroidFromVault(options);
 assert.equal(result.statements.length,2);assert.deepEqual(result.enrollment.scopes,['memory:read']);
 assert.ok(!JSON.stringify(result).includes(key));assert.ok(!JSON.stringify(result).includes(token));
 const accepted=pair.accept(result.response,result.fingerprint);assert.equal(accepted.memoryKey,key);assert.equal(accepted.ownerId,ownerProfile.deviceId);
});
test('revocation during vault access and incomplete vault fail closed',async()=>{
 let allowed=true;const clock=()=>1000,pair=createPairRequest({clock});
 const options={ownerProfile,request:pair.request,confirmedFingerprint:pair.fingerprint,clock,authorize:()=>allowed,credentialStore:{load:async()=>{allowed=false;return token;}}};
 await assert.rejects(approveAndroidFromVault(options),/not_authorized/);
 allowed=true;await assert.rejects(approveAndroidFromVault({...options,credentialStore:{load:async()=>undefined}}),/vault_unavailable/);
});
