import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,randomBytes,randomUUID} from 'node:crypto';
import {mkdtempSync,rmSync,readFileSync,writeFileSync,unlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {initializeGuardian,createGuardianAuthority,createGuardianClient,guardianDispatch} from './alec-guardian-anchor.mjs';
const zero='0'.repeat(64),one='1'.repeat(64),two='2'.repeat(64);
function setup(t){
 const root=mkdtempSync(join(tmpdir(),'alec-guardian-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const file=join(root,'anchor.jsonl'),id=randomUUID(),requestKey=randomBytes(32);
 const pair=generateKeyPairSync('ed25519');
 const privateKey=pair.privateKey.export({type:'pkcs8',format:'pem'}),publicKey=pair.publicKey.export({type:'spki',format:'pem'});
 const config={file,id,requestKey,privateKey};
 initializeGuardian(config);
 const open=()=>createGuardianAuthority(config);
 let authority=open();
 const client=createGuardianClient({id,publicKey,requestKey,transport:m=>guardianDispatch(authority,m)});
 return {file,id,requestKey,publicKey,privateKey,client,open,restart:()=>{authority=open();},authority:()=>authority};
}
test('signed durable monotonic anchor survives authority restart; refuses replay, rollback and reset',t=>{
 const f=setup(t),c=f.client;
 assert.deepEqual(c.state(),{count:0,head:zero});
 c.advance({count:1,previous:zero,head:one});f.restart();
 assert.deepEqual(c.state(),{count:1,head:one});
 assert.throws(()=>c.advance({count:1,previous:zero,head:one}),/nonmonotonic/);
 assert.throws(()=>c.advance({count:2,previous:zero,head:two}),/nonmonotonic/);
 c.advance({count:2,previous:one,head:two});
 assert.throws(()=>initializeGuardian(f),/EEXIST/);
 assert.deepEqual(c.state(),{count:2,head:two});
});
test('wrong request key, forged receipt and stale attestation cannot be accepted',t=>{
 const f=setup(t);
 const bad=createGuardianClient({...f,requestKey:randomBytes(32),transport:m=>guardianDispatch(f.authority(),m)});
 assert.throws(()=>bad.advance({count:1,previous:zero,head:one}),/unauthorized/);
 let stale;
 const c=createGuardianClient({...f,transport:m=>{stale??=guardianDispatch(f.authority(),m);return stale;}});
 c.state();assert.throws(()=>c.state(),/attestation_mismatch/);
 const forged=createGuardianClient({...f,transport:m=>{const r=guardianDispatch(f.authority(),m);r.body.head=two;return r;}});
 assert.throws(()=>forged.state(),/signature_invalid/);
 assert.deepEqual(f.client.state(),{count:0,head:zero});
});
test('missing or adulterated protected ledger fails closed without bootstrap',t=>{
 const f=setup(t);f.client.advance({count:1,previous:zero,head:one});
 const raw=readFileSync(f.file,'utf8');writeFileSync(f.file,raw.replace(one,two));
 f.restart();assert.throws(()=>f.client.state(),/blocked/);
 unlinkSync(f.file);f.restart();assert.throws(()=>f.client.state(),/blocked/);
});
