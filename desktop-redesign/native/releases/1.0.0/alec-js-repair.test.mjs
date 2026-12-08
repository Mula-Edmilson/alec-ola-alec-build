import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,rmSync,writeFileSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {Script} from 'node:vm';
import {createJavaScriptRepair} from './alec-js-repair.mjs';
const ex=(input,expected)=>({input:JSON.stringify(input),expected:JSON.stringify(expected)});
const spec={id:'threshold',source:'n => n > 10',training:[ex(10,true),ex(9,false)],gate:[ex(8,false),ex(11,true)],trial:[ex(-1,false),ex(12,true)],allowModelRepair:true};
// Test double only. Real OS proof is in alec-transform-sandbox-acceptance.
const receipt=(source,inputs)=>({digest:createHash('sha256').update(source).digest('hex'),outputs:inputs.map(input=>{
 try{return {ok:true,value:new Script('JSON.stringify(('+source+')(JSON.parse('+JSON.stringify(input)+')))').runInNewContext(Object.create(null),{timeout:100,contextCodeGeneration:{strings:false,wasm:false}})};}
 catch{return {ok:false,reason:'execution_failed'};}
})});
function fixture(t,contract=spec){
 const root=mkdtempSync(join(tmpdir(),'alec-js-repair-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 let allowed=true,behavior=async(s,i)=>receipt(s,i);const calls=[],events=[];
 const config={root,getContracts:()=>[contract],authorize:()=>allowed,audit:e=>events.push(e),sandbox:{verifyCode:async(s,i)=>{calls.push({source:s,inputs:i});return behavior(s,i);}}};
 return {root,open:()=>createJavaScriptRepair(config),calls,events,allow:v=>allowed=v,behavior:v=>behavior=v};
}
test('local correction reproduces a JavaScript logic defect, proves replacement and persists verified source',async t=>{
 // The failure must be independently reproducible, not just a training mismatch.
 const c={...spec,training:[ex(9,false),ex(11,true)],gate:[ex(10,true),ex(8,false)],trial:[ex(-1,false),ex(12,true)]};
 // Training additionally distinguishes the replacement in this boundary case.
 // A different input representation has the same numeric threshold behavior.
 c.training=[ex("10",true),ex(9,false)];
 const f=fixture(t,c),store=f.open();
 const before=await store.diagnose('threshold');assert.equal(before.state,'fault_reproduced');assert.equal(before.reason,'output_mismatch');
 const fixed=await store.maintain('threshold');assert.equal(fixed.status,'restored');assert.equal(fixed.generated,true);
 assert.notEqual(fixed.digest,createHash('sha256').update(c.source).digest('hex'));
 assert.equal((await f.open().run('threshold','10')).output,'true');
 assert.equal((await f.open().maintain('threshold')).status,'healthy');
 assert.equal(f.open().inspect('threshold').active,fixed.digest);
 const staged=readFileSync(join(f.root,'threshold',fixed.digest+'.js-source'),'utf8');assert.equal(staged,'n => n >= 10');
});
test('model patch ticket is single-use, private gate withheld and wrong patch cannot activate',async t=>{
 const c={...spec,source:'n => false',training:[ex(10,true),ex(9,false)],gate:[ex(8,false),ex(11,true)],trial:[ex(-1,false),ex(12,true)]};
 const f=fixture(t,c),store=f.open(),ticket=await store.prepare('threshold');
 assert.ok(ticket.ticket);assert.equal(ticket.source,c.source);assert.equal(Object.hasOwn(ticket,'gate'),false);
 await assert.rejects(store.submit('threshold',ticket.ticket,'n => true'),/patch_rejected/);
 await assert.rejects(store.submit('threshold',ticket.ticket,'n => n >= 10'),/ticket_invalid/);
 assert.equal(store.inspect('threshold').active,null);
});
test('model correction can activate only after private independent tests and persists revocation',async t=>{
 const f=fixture(t,{...spec,source:'n => false'}),store=f.open(),ticket=await store.prepare('threshold');
 const fixed=await store.submit('threshold',ticket.ticket,'n => n >= 10');
 assert.equal(fixed.generated,true);assert.equal((await f.open().run('threshold','12')).output,'true');
 store.disable('threshold');assert.equal((await f.open().maintain('threshold')).status,'inactive');
 await assert.rejects(f.open().run('threshold','12'),/not_active/);
});
test('unavailable sandbox, stale authority and modified persisted state never certify a repair',async t=>{
 const c={...spec,source:'n => false'};
 const f=fixture(t,c),store=f.open();
 f.behavior(async()=>{throw Error('sandbox offline');});await assert.rejects(store.maintain('threshold'),/sandbox offline/);
 assert.equal(store.inspect('threshold').active,null);
 f.behavior(async(s,i)=>{f.allow(false);return receipt(s,i);});await assert.rejects(store.diagnose('threshold'),/not_authorized/);
 f.allow(true);assert.equal(store.inspect('threshold').active,null);
 f.behavior(async(s,i)=>receipt(s,i));const ticket=await store.prepare('threshold');await store.submit('threshold',ticket.ticket,'n => n >= 10');
 const state=join(f.root,'threshold','state.json');writeFileSync(state,'corrupt');
 await assert.rejects(store.maintain('threshold'));assert.equal(readFileSync(state,'utf8'),'corrupt');
});
test('independent held-out case rejects training-only correction',async t=>{
 const c={...spec,training:[ex("10",true),ex(9,false)],gate:[ex(10,true),ex(8,false)],trial:[ex(-1,false),ex(12,false)]};
 const f=fixture(t,c);await assert.rejects(f.open().maintain('threshold'),/no_verified_patch/);
 assert.equal(f.open().inspect('threshold').active,null);
});

test('approved update preserves verified previous version and rolls back after real file damage',async t=>{
 const c={...spec,source:'n => n >= 10'},f=fixture(t,c),store=f.open();
 const initial=await store.maintain('threshold');
 const update=await store.replace('threshold','n => Number(n) >= 10');
 assert.equal(store.inspect('threshold').previous,initial.digest);
 const file=join(f.root,'threshold',update.digest+'.js-source');
 writeFileSync(file,'damaged updated source');
 const result=await f.open().maintain('threshold');
 assert.equal(result.rolledBack,true);assert.equal(result.digest,initial.digest);
 assert.equal(readFileSync(file,'utf8'),'damaged updated source');
 assert.equal((await f.open().run('threshold','12')).output,'true');
});
test('exact recovery verifies backup and preserves damaged first-version evidence',async t=>{
 const c={...spec,source:'n => n >= 10'},f=fixture(t,c),store=f.open();
 const first=await store.maintain('threshold'),file=join(f.root,'threshold',first.digest+'.js-source');
 writeFileSync(file,'damaged first source');
 const result=await f.open().maintain('threshold');
 assert.equal(result.status,'restored');assert.equal(result.digest,first.digest);
 assert.equal(readFileSync(file,'utf8'),c.source);
 assert.equal(readFileSync(file+'.damaged','utf8'),'damaged first source');
});
