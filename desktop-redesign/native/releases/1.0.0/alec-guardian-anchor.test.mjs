import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,randomBytes,randomUUID} from 'node:crypto';
import {mkdtempSync,rmSync,readFileSync,writeFileSync,unlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createSecurityJournal,inspectLegacyJournalForGuardian} from './alec-security-journal.mjs';
import {createLoopbackGuardianTransport} from './alec-guardian-transport.mjs';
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

test('real separate Guardian process authenticates journal checkpoints and detects coordinated local history rollback',async t=>{
 const f=setup(t),root=dirname(f.file),config=join(root,'guardian.json');
 const privateKeyFile=join(root,'private.pem'),requestKeyFile=join(root,'request.key');
 writeFileSync(privateKeyFile,f.privateKey);writeFileSync(requestKeyFile,f.requestKey);
 writeFileSync(config,JSON.stringify({version:1,id:f.id,file:f.file,port:0,privateKeyFile,requestKeyFile}));
 const child=spawn(process.execPath,[fileURLToPath(new URL('./alec-guardian-server.mjs',import.meta.url)),config],{stdio:['ignore','pipe','pipe'],windowsHide:true});
 t.after(async()=>{if(child.exitCode===null&&child.signalCode===null){child.kill();await new Promise(resolve=>child.once('exit',resolve));}});
 const port=await new Promise((resolve,reject)=>{
  let text='';const timer=setTimeout(()=>reject(Error('guardian_ready_timeout')),10000);
  child.once('error',e=>{clearTimeout(timer);reject(e);});
  child.once('exit',()=>{clearTimeout(timer);reject(Error('guardian_exited'));});
  child.stdout.on('data',b=>{text+=b;const match=/^GUARDIAN_READY (\d+)\r?$/m.exec(text);if(match){clearTimeout(timer);resolve(Number(match[1]));}});
 });
 const client=createGuardianClient({...f,transport:createLoopbackGuardianTransport(port)});
 const journalRoot=join(root,'journal'),open=()=>createSecurityJournal({root:journalRoot,guardian:client});
 const journal=open();journal.append({action:'activate'});
 const log=join(journalRoot,'events.jsonl'),head=join(journalRoot,'checkpoint.json'),continuity=journalRoot+'.continuity.json';
 const old=[log,head,continuity].map(p=>readFileSync(p));
 const last=journal.append({action:'disable'});
 assert.deepEqual(client.state(),{count:2,head:last.hash});
 [log,head,continuity].forEach((p,i)=>writeFileSync(p,old[i]));
 assert.equal(open().status().available,false);
 assert.throws(()=>open().append({action:'rollback'}),/blocked/);
 assert.deepEqual(client.state(),{count:2,head:last.hash});
});

test('offline migration signs an existing verified head without rewriting prior local history',t=>{
 const f=setup(t),root=dirname(f.file),journalRoot=join(root,'legacy');
 const local=createSecurityJournal({root:journalRoot});local.append({action:'activate'});const second=local.append({action:'disable'});
 const files=[join(journalRoot,'events.jsonl'),join(journalRoot,'checkpoint.json'),journalRoot+'.continuity.json',join(journalRoot,'continuity-id')];
 const before=files.map(p=>readFileSync(p));
 const baseline=inspectLegacyJournalForGuardian({root:journalRoot});
 assert.deepEqual(baseline,{count:2,head:second.hash});
 const file=join(root,'imported.jsonl');
 initializeGuardian({...f,file,baseline});
 const authority=createGuardianAuthority({...f,file});
 const client=createGuardianClient({...f,transport:m=>guardianDispatch(authority,m)});
 assert.deepEqual(client.state(),baseline);
 files.forEach((p,i)=>assert.deepEqual(readFileSync(p),before[i]));
 const imported=createSecurityJournal({root:journalRoot,guardian:client});
 assert.equal(imported.status().available,true);
 const receipt=imported.append({action:'rollback'});
 assert.equal(receipt.sequence,3);assert.deepEqual(client.state(),{count:3,head:receipt.hash});
});
test('migration refuses altered legacy history without producing a baseline',t=>{
 const f=setup(t),root=join(dirname(f.file),'legacy');
 createSecurityJournal({root}).append({action:'activate'});
 const file=join(root,'events.jsonl');writeFileSync(file,readFileSync(file,'utf8').replace('activate','rollback'));
 assert.throws(()=>inspectLegacyJournalForGuardian({root}),/chain_invalid/);
});
