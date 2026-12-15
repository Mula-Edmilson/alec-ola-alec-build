import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readdirSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createWindowsMcpCredentialStore} from '../../desktop-redesign/native/releases/1.0.0/alec-mcp-credential.mjs';
import {provisionDesktop} from '../src/enrollment.mjs';
import {createMemoryBackup} from '../src/memory-backup.mjs';
import {decryptRecord} from '../src/client.mjs';
const profile={endpoint:'https://alec-cloud-intelligence.example.workers.dev/',deviceId:'12345678-1234-1234-1234-123456789abc'};
test('native DPAPI credentials feed a sealed backup without plaintext disk storage or remote network',{skip:process.platform!=='win32',timeout:180000},async t=>{
 const dir=mkdtempSync(join(tmpdir(),'alec-cloud-dpapi-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const vaultDir=join(dir,'vault'),vault=createWindowsMcpCredentialStore(vaultDir);
 const target=profile.endpoint+':'+profile.deviceId;
 const receipt=await provisionDesktop({...profile,credentialStore:vault,authorize:()=>true});
 const token=await vault.load('cloud-backup-token',target),key=await vault.load('cloud-backup-key',target);
 assert.match(token,/^[a-f0-9]{64}$/);assert.match(key,/^[a-f0-9]{64}$/);
 assert.ok(!JSON.stringify(receipt).includes(token));assert.ok(!JSON.stringify(receipt).includes(key));
 assert.deepEqual(await provisionDesktop({...profile,credentialStore:vault,authorize:()=>true}),receipt);
 assert.equal(await vault.load('cloud-backup-token',target),token);
 assert.equal(await vault.load('cloud-backup-key',target),key);
 assert.equal(await vault.load('cloud-backup-key',target+'-other'),undefined);
 const files=readdirSync(vaultDir);
 assert.equal(files.length,2);
 for(const file of files){
  const raw=readFileSync(join(vaultDir,file),'utf8');
  assert.ok(file.endsWith('.dpapi'));assert.ok(!raw.includes(token));assert.ok(!raw.includes(key));
 }
 const entry={id:'abcdefab-abcd-abcd-abcd-abcdefabcdef',category:'note',status:'approved',text:'Synthetic Windows fixture'};
 const events=[];let calls=0;
 const backup=createMemoryBackup({profile,credentialStore:vault,file:join(dir,'outbox.json'),
   getSnapshot:()=>({retentionDays:0,entries:[entry]}),authorize:()=>true,audit:x=>events.push(x),
   fetcher:async(url,opts)=>{
    calls++;assert.equal(new URL(url).origin,new URL(profile.endpoint).origin);
    assert.equal(opts.headers.Authorization,'Bearer '+token);
    if(opts.method==='GET')return Response.json({error:'not_found'},{status:404});
    const m=JSON.parse(opts.body);
    assert.ok(!opts.body.includes(entry.text));assert.ok(!opts.body.includes(key));
    const payload=await decryptRecord({kind:m.kind,id:m.id,revision:m.baseRevision+1,ciphertext:m.ciphertext,keyBytes:Buffer.from(key,'hex')});
    assert.equal(payload.entries[0].text,entry.text);
    return Response.json({receipt:{kind:m.kind,record_id:m.id,revision:m.baseRevision+1,deleted:0,seq:1}});
   }});
 assert.deepEqual(await backup.run(),{status:'backed_up',revision:1});
 assert.equal(calls,2);assert.deepEqual(events,['started','recorded']);
});
