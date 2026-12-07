import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,readFileSync,writeFileSync,rmSync,appendFileSync,unlinkSync,mkdirSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createSecurityJournal} from './alec-security-journal.mjs';
import {createScopedApproval,mediateCognitiveTools,mediateInheritedTools,mediatePanelMission,mediatePanelConfiguration,authorizeBridgeControl,runAuditedBridgeStart,authorizeInheritedPanelControl} from './alec-evolution-boundary.mjs';
import {createTrust} from '../../alec-trust.mjs';
function setup(t){
 const folder=mkdtempSync(join(tmpdir(),'alec-security-'));t.after(()=>rmSync(folder,{recursive:true,force:true}));
 const root=join(folder,'audit'),log=join(root,'events.jsonl'),head=join(root,'checkpoint.json');
 const open=()=>createSecurityJournal({root,clock:()=>1234});
 return {root,log,head,open};
}
test('append-only records survive reopening and contain only hashes and fixed metadata',t=>{
 const f=setup(t),j=f.open();
 assert.equal(j.status().count,0);
 const a=j.append({action:'activate',outcome:'started',resource:'private/path/secret',correlation:'synthetic-token',before:'a'.repeat(64)});
 const b=f.open();assert.equal(b.status().head,a.hash);
 const next=b.append({action:'activate',outcome:'completed',resource:'private/path/secret',correlation:'synthetic-token',after:'b'.repeat(64)});
 assert.equal(next.sequence,2);
 const raw=readFileSync(f.log,'utf8'),lines=raw.trimEnd().split('\n').map(JSON.parse);
 assert.equal(lines[1].body.previous,a.hash);assert.equal(lines[1].body.resourceHash,lines[0].body.resourceHash);
 assert.ok(!raw.includes('private/path')&&!raw.includes('synthetic-token'));
 assert.equal(f.open().status().head,next.hash);
});
test('edited record, missing checkpoint and truncated tail are rejected after restart',t=>{
 for(const mode of ['edit','head','tail']){
  const f=setup(t),j=f.open();j.append({action:'activate'});j.append({action:'disable'});
  if(mode==='edit')writeFileSync(f.log,readFileSync(f.log,'utf8').replace('"activate"','"rollback"'));
  if(mode==='head')unlinkSync(f.head);
  if(mode==='tail')writeFileSync(f.log,readFileSync(f.log,'utf8').split('\n')[0]+'\n');
  const b=f.open();assert.equal(b.status().available,false);assert.throws(()=>b.append({action:'activate'}),/blocked/);
 }
});
test('interrupted append leaves evidence intact and blocks without automatic repair',t=>{
 const f=setup(t),j=f.open();j.append({action:'activate'});appendFileSync(f.log,'{"incomplete":');
 const before=readFileSync(f.log,'utf8');
 assert.equal(f.open().status().available,false);
 assert.equal(readFileSync(f.log,'utf8'),before);
 assert.throws(()=>j.append({action:'disable'}),/blocked/);
});
test('stale independent writer fails closed; no replacement or truncation of audit events',t=>{
 const f=setup(t),a=f.open(),b=f.open();a.status();b.status();
 a.append({action:'activate'});
 assert.throws(()=>b.append({action:'disable'}),/blocked/);
 assert.equal(f.open().status().count,1);
});
test('reserved authorization records request, approval, start and completion and fails before dispatch when journal invalid',async t=>{
 const f=setup(t),j=f.open(),trust=createTrust(),origin={kind:'desktop',id:'local',verified:true};
 let calls=0;
 const b=createScopedApproval({trust,origin,allowed:()=>j.status().available,confirm:async()=>{},audit:e=>j.append(e)});
 await b.run('activate','clean','label',{},undefined,async()=>{calls++;assert.ok(b.authorize('activate','clean'));});
 const events=readFileSync(f.log,'utf8').trimEnd().split('\n').map(l=>JSON.parse(l).body.outcome);
 assert.deepEqual(events,['requested','approved','started','completed']);
 assert.equal(trust.list().length,0);unlinkSync(f.head);
 await assert.rejects(b.run('activate','clean','label',{},undefined,()=>calls++),/not_authorized/);
 assert.equal(calls,1);
});
test('audit failure after effect cannot return success or retain grant',async()=>{
 const trust=createTrust(),origin={kind:'desktop',id:'local',verified:true};let calls=0;
 const b=createScopedApproval({trust,origin,allowed:()=>true,confirm:async()=>{},audit:e=>{if(e.outcome==='completed')throw Error('disk unavailable');}});
 await assert.rejects(b.run('activate','clean','label',{},undefined,()=>++calls),/security_audit_outcome_unconfirmed/);
 assert.equal(calls,1);assert.equal(trust.list().length,0);
});

const journalModule=new URL('./alec-security-journal.mjs',import.meta.url).href;
function childJournal(root,source){
 return spawnSync(process.execPath,['--input-type=module','-e',
  'import {createSecurityJournal} from '+JSON.stringify(journalModule)+';const root='+JSON.stringify(root)+';'+source],
  {encoding:'utf8',timeout:10000,windowsHide:true});
}
test('real independent process cannot enter while another writer holds the journal lock',t=>{
 const f=setup(t);
 const j=createSecurityJournal({root:f.root,clock:()=>{
  const child=childJournal(f.root,`const j=createSecurityJournal({root});
   if(j.status().available)process.exit(2);
   try{j.append({action:'disable'});process.exit(3);}catch(e){if(!/writer_busy_or_interrupted/.test(e.message))process.exit(4);}`);
  assert.ifError(child.error);assert.equal(child.status,0,child.stderr);
  return 1234;
 }});
 j.append({action:'activate'});
 const next=f.open();assert.equal(next.status().count,1);
 next.append({action:'disable'});assert.equal(f.open().status().count,2);
});
test('abruptly terminated writer leaves its lock and evidence intact after restart',t=>{
 const f=setup(t);f.open().append({action:'activate'});
 const before=readFileSync(f.log,'utf8'),checkpoint=readFileSync(f.head,'utf8');
 const child=childJournal(f.root,`const j=createSecurityJournal({root,clock:()=>process.exit(71)});j.append({action:'disable'});`);
 assert.ifError(child.error);assert.equal(child.status,71,child.stderr);
 const reopened=f.open();assert.equal(reopened.status().available,false);
 assert.throws(()=>reopened.append({action:'rollback'}),/writer_busy_or_interrupted/);
 assert.equal(readFileSync(f.log,'utf8'),before);assert.equal(readFileSync(f.head,'utf8'),checkpoint);
});

test('declarative activation and deletion grants are distinct, auditable and cannot cross resource scopes',async t=>{
 const f=setup(t),j=f.open(),trust=createTrust(),origin={kind:'desktop',id:'local',verified:true};
 let confirmed=0,effects=0,deny=false;
 const boundary=createScopedApproval({trust,origin,allowed:()=>j.status().available,confirm:async()=>{confirmed++;if(deny)throw Error('denied');},audit:e=>j.append(e)});
 const actions=['recipe_activate','recipe_disable','mission_forget','quarantine_discard'];
 for(const action of actions){
  await boundary.run(action,'fixture','approval',{},undefined,()=>{
   assert.ok(boundary.authorize(action,'fixture'));
   assert.equal(boundary.authorize(action,'different'),false);
   for(const other of actions.filter(a=>a!==action))assert.equal(boundary.authorize(other,'fixture'),false);
   effects++;
  });
  assert.equal(boundary.authorize(action,'fixture'),false);
 }
 deny=true;await assert.rejects(boundary.run('mission_forget','fixture','approval',{},undefined,()=>effects++),/denied/);
 assert.equal(effects,4);assert.equal(confirmed,5);assert.equal(trust.list().length,0);
 const events=readFileSync(f.log,'utf8').trimEnd().split('\n').map(l=>JSON.parse(l).body);
 assert.equal(events.filter(e=>e.outcome==='completed').length,4);
 assert.equal(events.at(-1).outcome,'denied');
});

test('separate continuity record prevents silent bootstrap after the journal directory is removed',t=>{
 const f=setup(t);f.open().append({action:'activate'});
 const anchor=f.root+'.continuity.json',before=readFileSync(anchor,'utf8');
 rmSync(f.root,{recursive:true});
 const j=f.open();assert.equal(j.status().available,false);
 assert.throws(()=>j.append({action:'rollback'}),/blocked/);
 assert.equal(existsSync(f.root),false);
 assert.equal(readFileSync(anchor,'utf8'),before);
});
test('rolling back both journal files to an earlier valid state cannot roll back the separate continuity record',t=>{
 const f=setup(t),j=f.open();j.append({action:'activate'});
 const log=readFileSync(f.log,'utf8'),head=readFileSync(f.head,'utf8');
 j.append({action:'disable'});
 writeFileSync(f.log,log);writeFileSync(f.head,head);
 const reopened=f.open();assert.equal(reopened.status().available,false);
 assert.throws(()=>reopened.append({action:'rollback'}),/blocked/);
 assert.equal(readFileSync(f.log,'utf8'),log);assert.equal(readFileSync(f.head,'utf8'),head);
});
test('legacy v1 continuity upgrade preserves existing bytes and rejects a missing half after restart',t=>{
 const f=setup(t);mkdirSync(f.root);
 // A previously valid empty v1 journal predates the separate anchor.
 const head=JSON.stringify({version:1,count:0,last:'0'.repeat(64),bytes:0});
 writeFileSync(f.log,'');writeFileSync(f.head,head);
 const j=f.open();assert.equal(j.status().available,true);
 assert.equal(readFileSync(f.head,'utf8'),head);assert.equal(readFileSync(f.log,'utf8'),'');
 j.append({action:'activate'});
 unlinkSync(f.root+'.continuity.json');
 assert.equal(f.open().status().available,false);
 assert.equal(existsSync(f.root+'.continuity.json'),false);
});
test('removing the internal continuity marker or restoring an older continuity record blocks the journal',t=>{
 for(const mode of ['marker','anchor']){
  const f=setup(t),j=f.open();j.append({action:'activate'});
  const file=f.root+'.continuity.json',old=readFileSync(file,'utf8');
  j.append({action:'disable'});
  if(mode==='marker')unlinkSync(join(f.root,'continuity-id'));else writeFileSync(file,old);
  const fresh=f.open();assert.equal(fresh.status().available,false);
  assert.throws(()=>fresh.append({action:'rollback'}),/blocked/);
 }
});


function fullLegacy(f){
 mkdirSync(f.root);let previous='0'.repeat(64),lines=[];
 for(let seq=1;seq<=4096;seq++){
  const body={seq,time:1234,action:'activate',outcome:'recorded',resourceHash:null,correlation:null,before:null,after:null,previous};
  const hash=createHash('sha256').update(JSON.stringify(body)).digest('hex');
  lines.push(JSON.stringify({body,hash})+'\n');previous=hash;
 }
 const log=lines.join('');writeFileSync(f.log,log);
 writeFileSync(f.head,JSON.stringify({version:1,count:4096,last:previous,bytes:Buffer.byteLength(log)}));
 return {log,previous};
}
test('authenticated rotation preserves the entire previous segment and continuous sequence across restart',t=>{
 const f=setup(t),old=fullLegacy(f);
 const key=Buffer.alloc(32,19),loadRotationKey=({file,create})=>{if(create)writeFileSync(file,'controlled fixture',{flag:'wx'});return Buffer.from(key);};
 const open=()=>createSecurityJournal({root:f.root,rotation:true,loadRotationKey});
 const j=open();assert.equal(j.status().available,true);
 const receipt=j.append({action:'disable'});
 assert.equal(receipt.sequence,4097);
 assert.equal(readFileSync(f.root+'.archive-001','utf8'),old.log);
 const active=JSON.parse(readFileSync(f.log,'utf8').trim());
 assert.equal(active.body.previous,old.previous);
 assert.equal(open().status().head,receipt.hash);
 assert.equal(open().append({action:'rollback'}).sequence,4098);
});
test('authenticated rotation rejects archive or index tampering without deleting evidence',t=>{
 for(const mode of ['archive','index','key']){
  const f=setup(t);fullLegacy(f);
  const loadRotationKey=({file,create})=>{if(create)writeFileSync(file,'fixture',{flag:'wx'});return Buffer.alloc(32,23);};
  const open=()=>createSecurityJournal({root:f.root,rotation:true,loadRotationKey});
  open().append({action:'disable'});
  const target=f.root+({'archive':'.archive-001','index':'.rotation.json','key':'.rotation-key.dpapi'}[mode]);
  if(mode==='key')unlinkSync(target);else appendFileSync(target,' ');
  // Whitespace in a JSON index alone is not a change in its authenticated body.
  if(mode==='index'){const index=JSON.parse(readFileSync(target,'utf8'));index.body.last='a'.repeat(64);writeFileSync(target,JSON.stringify(index));}
  assert.equal(open().status().available,false);
  assert.throws(()=>open().append({action:'rollback'}),/blocked/);
  assert.ok(existsSync(f.root+'.archive-001'));
 }
});
test('Windows rotation key is protected by actual CurrentUser DPAPI and usable after reopening',{skip:process.platform!=='win32'},t=>{
 const f=setup(t);fullLegacy(f);
 const open=()=>createSecurityJournal({root:f.root,rotation:true});
 const receipt=open().append({action:'disable'});
 assert.equal(receipt.sequence,4097);
 assert.ok(readFileSync(f.root+'.rotation-key.dpapi','utf8').length>64);
 assert.equal(open().status().head,receipt.hash);
});

test('shared cognitive dispatch refuses unknown operations, revoked policy and invalid journal without effects',async t=>{
 const f=setup(t),j=f.open();let allowed=true,dispatch=true,calls=0;
 const make=tools=>mediateCognitiveTools({tools,authorized:()=>allowed,dispatchEnabled:()=>dispatch,audit:e=>j.append(e)});
 assert.throws(()=>make([{name:'unclassified',execute:()=>{}}]),/unclassified_tool/);
 const [tool]=make([{name:'alec_mission_skill',execute:async()=>{calls++;return {status:'observed'};}}]);
 await assert.rejects(tool.execute({action:'invent'},{}),/unclassified_action/);
 allowed=false;await assert.rejects(tool.execute({action:'learn'},{}),/dispatch_denied/);
 allowed=true;dispatch=false;await assert.rejects(tool.execute({action:'learn'},{}),/dispatch_denied/);
 dispatch=true;assert.equal((await tool.execute({action:'learn',name:'private synthetic text'},{})).status,'observed');
 assert.equal(calls,1);assert.ok(!readFileSync(f.log,'utf8').includes('private synthetic text'));
 unlinkSync(f.head);await assert.rejects(tool.execute({action:'learn'},{}),/blocked/);assert.equal(calls,1);
});
test('cognitive gate withholds result after revocation and preserves status and stop with failed audit',async t=>{
 const f=setup(t),j=f.open();let allowed=true,dispatch=true,calls=[];
 const [tool]=mediateCognitiveTools({tools:[{name:'alec_mission',execute:async({action})=>{
  calls.push(action);if(action==='start')allowed=false;return {status:'observed'};
 }}],authorized:()=>allowed,dispatchEnabled:()=>dispatch,audit:e=>j.append(e)});
 await assert.rejects(tool.execute({action:'start'},{}),/outcome_unconfirmed/);
 assert.ok(readFileSync(f.log,'utf8').includes('failed_or_uncertain'));
 unlinkSync(f.head);dispatch=false;
 assert.equal((await tool.execute({action:'status'},{})).status,'observed');
 assert.equal((await tool.execute({action:'pause'},{})).status,'observed');
 assert.equal((await tool.execute({action:'cancel'},{})).status,'observed');
 await assert.rejects(tool.execute({action:'create'},{}),/dispatch_denied/);
 assert.deepEqual(calls,['start','status','pause','cancel']);
});

test('inherited registry audits real writes and denies revoked or corrupt dispatch without creating files',async t=>{
 const f=setup(t),j=f.open(),target=join(f.root,'effect.txt');let enabled=false,calls=0;
 const [tool]=mediateInheritedTools({tools:[{name:'write_file',execute:async args=>{calls++;writeFileSync(target,args.content);return {status:'effect_unknown'};}}],available:()=>true,actionsAllowed:()=>enabled,audit:e=>j.append(e)});
 await assert.rejects(tool.execute({content:'private canary'},{}),/permission_revoked/);
 assert.equal(existsSync(target),false);
 enabled=true;assert.equal((await tool.execute({content:'private canary'},{})).status,'effect_unknown');
 assert.equal(readFileSync(target,'utf8'),'private canary');
 const raw=readFileSync(f.log,'utf8');assert.ok(!raw.includes('private canary'));
 assert.ok(raw.includes('failed_or_uncertain'));
 unlinkSync(f.head);await assert.rejects(tool.execute({content:'never written'},{}),/blocked/);
 assert.equal(calls,1);assert.equal(readFileSync(target,'utf8'),'private canary');
});
test('panel mission activation requires local origin and healthy audit while stop survives failure',t=>{
 const f=setup(t),j=f.open();let enabled=true,calls=[];
 const run=(type,local=true,extra={})=>mediatePanelMission({message:{type,...extra},local,authorized:()=>enabled,audit:e=>j.append(e),operation:()=>{calls.push(type);return type;}});
 assert.throws(()=>run('alec_mission_start',false),/not_authorized/);
 assert.throws(()=>run('unknown'),/not_authorized/);
 assert.equal(run('alec_mission_start'),'alec_mission_start');
 enabled=false;assert.throws(()=>run('alec_mission_resume'),/not_authorized/);
 unlinkSync(f.head);enabled=true;
 assert.throws(()=>run('alec_mission_dispatch',true,{enabled:true}),/blocked/);
 assert.equal(run('alec_mission_dispatch',true,{enabled:false}),'alec_mission_dispatch');
 assert.equal(run('alec_mission_cancel'),'alec_mission_cancel');
 assert.deepEqual(calls,['alec_mission_start','alec_mission_dispatch','alec_mission_cancel']);
});

test('configuration IPC rejects nonlocal origin, requires audit and never persists credential fields',async t=>{
 const f=setup(t),j=f.open(),target=join(f.root,'fixture.txt');let calls=0;
 const run=(message,local=true,authorized=true)=>mediatePanelConfiguration({message,local,authorized:()=>authorized,audit:e=>j.append(e),operation:async()=>{calls++;writeFileSync(target,'fixture');return true;}});
 const message={type:'alec_mcp_credential',credential:'synthetic-private-credential',id:'private-identifier'};
 assert.throws(()=>run(message,false),/not_authorized/);
 assert.throws(()=>run(message,true,false),/not_authorized/);
 assert.equal(await run(message),true);
 const raw=readFileSync(f.log,'utf8');
 assert.ok(!raw.includes(message.credential)&&!raw.includes(message.id));
 unlinkSync(f.head);assert.throws(()=>run(message),/blocked/);
 assert.equal(calls,1);
});
test('configuration revocation remains usable during audit failure but enabling cannot bypass',t=>{
 const f=setup(t),j=f.open();j.status();unlinkSync(f.head);const calls=[];
 const run=message=>mediatePanelConfiguration({message,local:true,authorized:()=>true,audit:e=>j.append(e),operation:()=>calls.push(message.type)});
 assert.throws(()=>run({type:'alec_mcp_enable',enabled:true}),/blocked/);
 assert.throws(()=>run({type:'alec_cognitive_policy',learn:true,share:false}),/blocked/);
 run({type:'alec_mcp_enable',enabled:false});run({type:'alec_cognitive_policy',learn:false,share:false});run({type:'alec_demo_cancel'});
 assert.deepEqual(calls,['alec_mcp_enable','alec_cognitive_policy','alec_demo_cancel']);
});
test('configuration async effect with revoked policy does not report success',async t=>{
 const f=setup(t),j=f.open();let allowed=true;
 await assert.rejects(mediatePanelConfiguration({message:{type:'alec_mcp_diagnose'},local:true,authorized:()=>allowed,audit:e=>j.append(e),operation:async()=>{allowed=false;return true;}}),/outcome_unconfirmed/);
 assert.ok(readFileSync(f.log,'utf8').includes('failed_or_uncertain'));
});

test('bridge administrative IPC requires trusted local origin and durable admission except revocation',t=>{
 const f=setup(t),j=f.open();
 const call=(message,local=true,authorized=true)=>authorizeBridgeControl({message,local,authorized:()=>authorized,audit:e=>j.append(e)});
 assert.equal(call({type:'alec_bridge_start',alecLocalPanel:true},false),false);
 assert.equal(call({type:'alec_bridge_qr_renew'},true,false),false);
 assert.equal(call({type:'alec_bridge_save',settings:{credential:'private-pairing-canary'}}),true);
 assert.ok(!readFileSync(f.log,'utf8').includes('private-pairing-canary'));
 unlinkSync(f.head);
 assert.equal(call({type:'alec_bridge_tailnet_start'}),false);
 assert.equal(call({type:'alec_remote_access',enabled:true}),false);
 assert.equal(call({type:'alec_remote_access',enabled:false}),true);
 assert.equal(call({type:'alec_bridge_revoke_devices'}),true);
 assert.equal(call({type:'alec_bridge_stop'}),true);
 assert.equal(call({type:'alec_bridge_stop'},false),false);
});
test('actual bridge start gate rechecks policy and rejects corrupt journal before effect',t=>{
 const f=setup(t),j=f.open(),target=join(f.root,'start-effect.txt');let allowed=true,calls=0;
 const start=()=>runAuditedBridgeStart({authorized:()=>allowed,audit:e=>j.append(e),operation:()=>{calls++;writeFileSync(target,'started');return true;}});
 allowed=false;assert.throws(start,/denied/);assert.equal(existsSync(target),false);
 allowed=true;assert.equal(start(),true);assert.equal(calls,1);
 unlinkSync(f.head);assert.throws(start,/blocked/);assert.equal(calls,1);
});
test('inherited remote dispatch revalidates disabled access after an in-flight call',async t=>{
 const f=setup(t),j=f.open();let remoteAllowed=true;
 const [tool]=mediateInheritedTools({tools:[{name:'read_file',execute:async()=>{remoteAllowed=false;return 'private remote canary';}}],available:()=>remoteAllowed,actionsAllowed:()=>true,audit:e=>j.append(e)});
 await assert.rejects(tool.execute({},{}),/outcome_unconfirmed/);
 assert.ok(!readFileSync(f.log,'utf8').includes('private remote canary'));
});

test('inherited IPC admission is fixed, local, confidential and preserves restrictive operations',t=>{
 const f=setup(t),j=f.open();
 const check=(message,local=true,authorized=true)=>authorizeInheritedPanelControl({message,local,authorized:()=>authorized,audit:e=>j.append(e)});
 assert.equal(check({type:'alec_folder_grant',alecLocalPanel:true},false),false);
 assert.equal(check({type:'alec_folder_future_unreviewed'}),false);
 assert.equal(check({type:'alec_proactive_google_connect',credentials:'synthetic-private-token'}),true);
 assert.equal(check({type:'alec_agents_confirm'},true,false),false);
 assert.ok(!readFileSync(f.log,'utf8').includes('synthetic-private-token'));
 unlinkSync(f.head);
 assert.equal(check({type:'alec_skill_approve'}),false);
 assert.equal(check({type:'alec_folder_revoke'}),true);
 assert.equal(check({type:'alec_adaptive_cloud',enabled:false}),true);
 assert.equal(check({type:'alec_adaptive_cloud',enabled:true}),false);
 assert.equal(check({type:'alec_agents_cancel'}),true);
 assert.equal(check({type:'alec_proactive_google_disconnect'},false),false);
 assert.equal(check({type:'menu'}),true);
});

test('validated local chain cache detects same-size earlier record mutation without accepting cached head',t=>{
 const f=setup(t),j=f.open();j.append({action:'activate'});j.append({action:'disable'});
 assert.equal(j.status().count,2);
 const original=readFileSync(f.log,'utf8'),modified=original.replace('"activate"','"rollback"');
 assert.notEqual(modified,original);assert.equal(Buffer.byteLength(modified),Buffer.byteLength(original));
 writeFileSync(f.log,modified);
 assert.equal(j.status().available,false);
 assert.throws(()=>j.append({action:'disable'}),/blocked/);
 assert.equal(readFileSync(f.log,'utf8'),modified);
 assert.equal(f.open().status().available,false);
});
