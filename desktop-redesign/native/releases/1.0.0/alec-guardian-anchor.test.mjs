import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,randomBytes,randomUUID,createHash} from 'node:crypto';
import {mkdtempSync,mkdirSync,rmSync,readFileSync,writeFileSync,unlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createSecurityJournal,inspectLegacyJournalForGuardian,sealLegacyGuardianMigration,inspectSealedGuardianMigration} from './alec-security-journal.mjs';
import {createLoopbackGuardianTransport,createSubprocessGuardianTransport} from './alec-guardian-transport.mjs';
import {performance} from 'node:perf_hooks';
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
 const legacy=createGuardianClient({...f,transport:createSubprocessGuardianTransport(port)});
 // Measure actual signed attestations over both transports, no mock server.
 client.state();legacy.state();
 const measure=c=>{const samples=[];for(let i=0;i<12;i++){const start=performance.now();assert.equal(c.state().count,0);samples.push(performance.now()-start);}samples.sort((a,b)=>a-b);return {medianMs:samples[6],p95Ms:samples[11]};};
 const previousTransport=measure(legacy),current=measure(client);
 console.log('GUARDIAN_TRANSPORT_BENCHMARK '+JSON.stringify({samples:12,subprocess:previousTransport,worker:current}));
 // The bounded timeout remains enforced by transport; relative performance
 // is reported, not claimed as certification of the personal PC.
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

test('rotated Windows DPAPI history migrates byte-for-byte and Guardian continues global sequence',{skip:process.platform!=='win32'},t=>{
 const f=setup(t),root=join(dirname(f.file),'rotated');mkdirSync(root);
 let previous=zero,lines=[];
 // Construct the same valid full legacy segment as the existing rotation tests.
 for(let seq=1;seq<=4096;seq++){
  const body={seq,time:1234,action:'activate',outcome:'recorded',resourceHash:null,correlation:null,before:null,after:null,previous};
  const hash=createHash('sha256').update(JSON.stringify(body)).digest('hex');
  lines.push(JSON.stringify({body,hash})+'\n');previous=hash;
 }
 const log=lines.join('');
 writeFileSync(join(root,'events.jsonl'),log);
 writeFileSync(join(root,'checkpoint.json'),JSON.stringify({version:1,count:4096,last:previous,bytes:Buffer.byteLength(log)}));
 const local=createSecurityJournal({root,rotation:true});
 const last=local.append({action:'disable'});
 assert.equal(last.sequence,4097);
 const files=[join(root,'events.jsonl'),join(root,'checkpoint.json'),join(root,'continuity-id'),root+'.continuity.json',root+'.archive-001',root+'.rotation.json',root+'.rotation-key.dpapi'];
 const original=files.map(p=>readFileSync(p));
 const baseline=inspectLegacyJournalForGuardian({root});
 assert.deepEqual(baseline,{count:4097,head:last.hash});
 files.forEach((p,i)=>assert.deepEqual(readFileSync(p),original[i]));
 const file=join(dirname(f.file),'rotated-anchor.jsonl');
 initializeGuardian({...f,file,baseline});
 const authority=createGuardianAuthority({...f,file});
 const client=createGuardianClient({...f,transport:m=>guardianDispatch(authority,m)});
 const journal=createSecurityJournal({root,rotation:true,guardian:client});
 const next=journal.append({action:'rollback'});
 assert.equal(next.sequence,4098);assert.deepEqual(client.state(),{count:4098,head:next.hash});
 assert.deepEqual(readFileSync(root+'.archive-001'),original[4]);
 writeFileSync(root+'.archive-001',original[4].toString('utf8').replace('activate','rollback'));
 assert.throws(()=>inspectLegacyJournalForGuardian({root}),/archive_changed/);
});

test('cached signature validation still detects same-length earlier ledger mutation before attestation',t=>{
 const f=setup(t);f.client.advance({count:1,previous:zero,head:one});
 f.client.advance({count:2,previous:one,head:two});
 assert.deepEqual(f.client.state(),{count:2,head:two});
 const raw=readFileSync(f.file,'utf8');
 const lines=raw.trimEnd().split('\n');const first=JSON.parse(lines[0]);
 first.body.nonce=first.body.nonce.replace(/^[0-9a-f]/,x=>x==='a'?'b':'a');
 lines[0]=JSON.stringify(first);
 const changed=lines.join('\n')+'\n';assert.equal(Buffer.byteLength(changed),Buffer.byteLength(raw));
 writeFileSync(f.file,changed);
 assert.throws(()=>f.client.state(),/blocked/);
 assert.throws(()=>f.client.advance({count:3,previous:two,head:one}),/blocked/);
});

test('sealed migration binds real rotated DPAPI history to an administrative challenge',{skip:process.platform!=='win32'},t=>{
 const f=setup(t),root=join(dirname(f.file),'sealed');mkdirSync(root);
 let previous=zero,lines=[];
 for(let seq=1;seq<=4096;seq++){
  const body={seq,time:1234,action:'activate',outcome:'recorded',resourceHash:null,correlation:null,before:null,after:null,previous};
  const hash=createHash('sha256').update(JSON.stringify(body)).digest('hex');
  lines.push(JSON.stringify({body,hash})+'\n');previous=hash;
 }
 const log=lines.join('');writeFileSync(join(root,'events.jsonl'),log);
 writeFileSync(join(root,'checkpoint.json'),JSON.stringify({version:1,count:4096,last:previous,bytes:Buffer.byteLength(log)}));
 const local=createSecurityJournal({root,rotation:true});const last=local.append({action:'disable'});
 const pair=generateKeyPairSync('rsa',{modulusLength:3072});
 const challenge={version:1,nonce:randomBytes(32).toString('hex'),root,publicKey:pair.publicKey.export({type:'spki',format:'pem'})};
 const privateKey=pair.privateKey.export({type:'pkcs8',format:'pem'});
 const receipt=sealLegacyGuardianMigration({root,challenge});
 assert.deepEqual(inspectSealedGuardianMigration({root,challenge,receipt,privateKey}),{count:4097,head:last.hash});
 assert.throws(()=>inspectSealedGuardianMigration({root,challenge,receipt:{...receipt,head:one},privateKey}));
 assert.throws(()=>inspectSealedGuardianMigration({root,challenge:{...challenge,nonce:'a'.repeat(64)},receipt,privateKey}),/receipt/);
 local.append({action:'rollback'});
 assert.throws(()=>inspectSealedGuardianMigration({root,challenge,receipt,privateKey}),/history_changed/);
});
