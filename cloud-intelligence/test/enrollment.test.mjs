import test from 'node:test';
import assert from 'node:assert/strict';
import {provisionDesktop,enrollmentStatements} from '../src/enrollment.mjs';
const deviceId='12345678-1234-1234-1234-123456789abc',endpoint='https://alec-cloud-intelligence.example.workers.dev/';
test('desktop enrollment returns digest only and does not rotate an existing vault',async()=>{
 const map=new Map(),credentialStore={load:async(k,target)=>{assert.equal(target,endpoint+':'+deviceId);return map.get(k)},save:async(k,target,v)=>{assert.equal(target,endpoint+':'+deviceId);map.set(k,v)}};
 const opts={endpoint,deviceId,credentialStore,authorize:()=>true};
 const a=await provisionDesktop(opts);
 assert.equal(map.size,2);
 for(const value of map.values())assert.ok(!JSON.stringify(a).includes(value));
 assert.deepEqual(await provisionDesktop(opts),a);
 assert.equal(enrollmentStatements(a,1000).length,1);
 map.delete('cloud-backup-key');
 await assert.rejects(provisionDesktop(opts),/partial_vault/);
 await assert.rejects(provisionDesktop({...opts,authorize:()=>false}),/not_authorized/);
});
test('Android enrollment requires current pairing, exact owner and read-only scope',()=>{
 const e={deviceId:'abcdefab-abcd-abcd-abcd-abcdefabcdef',tokenDigest:'a'.repeat(64),deviceType:'android',scopes:['memory:read'],ownerId:deviceId,recordId:'desktop-'+deviceId,expiresAt:1100};
 assert.equal(enrollmentStatements(e,1000).length,2);
 assert.throws(()=>enrollmentStatements(e,1100),/invalid/);
 assert.throws(()=>enrollmentStatements({...e,scopes:['memory:write']},1000),/invalid/);
});

test('checkpoint enrollment requires explicit scope choice and does not rotate the vault',async()=>{
 const map=new Map(),credentialStore={load:async k=>map.get(k),save:async(k,target,v)=>map.set(k,v)};
 const opt={endpoint,deviceId,credentialStore,authorize:()=>true};
 const a=await provisionDesktop(opt),b=await provisionDesktop({...opt,checkpoints:true});
 assert.equal(a.tokenDigest,b.tokenDigest);assert.deepEqual(a.scopes,['memory:read','memory:write']);
 assert.deepEqual(b.scopes,['memory:read','memory:write','mission:read','mission:write','heal:read','heal:write']);
 assert.deepEqual(JSON.parse(enrollmentStatements(b,1000)[0].params[3]),b.scopes);
 assert.throws(()=>enrollmentStatements({...b,scopes:[...b.scopes,'reflection:write']},1000),/scope_invalid/);
});
