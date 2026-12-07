import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync,unlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {createSecurityJournal} from './alec-security-journal.mjs';
import {createBridgeHttpAudit,HTTP_AUDIT_PY,buildAuditedBridgeRunner,RUNNER} from '../../alec-bridge-supervisor.mjs';
import {buildPairRunner} from '../../alec-qr-runtime.mjs';
test('both audited managed runner variants insert the admission boundary',()=>{
 for(const runner of [RUNNER,buildPairRunner(RUNNER)]){
  const patched=buildAuditedBridgeRunner(runner);
  assert.ok(patched.includes('def alec_audited_handler(base):'));
  assert.ok(patched.includes('server.PORT),alec_audited_handler('));
 }
});
test('real loopback admission rejects unknown session and records bounded request lifecycle',async t=>{
 const root=mkdtempSync(join(tmpdir(),'alec-http-audit-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const journal=createSecurityJournal({root:join(root,'audit')});
 const broker=createBridgeHttpAudit({audit:e=>journal.append(e)});t.after(()=>broker.dispose());
 await broker.prepare();const env=broker.begin();
 const url='http://127.0.0.1:'+env.ALEC_HTTP_AUDIT_PORT+'/v1/bridge-audit';
 const send=(body,token=env.ALEC_HTTP_AUDIT_TOKEN)=>fetch(url,{method:'POST',headers:{Authorization:token,'Content-Type':'application/json'},body:JSON.stringify(body)});
 const id=randomUUID();
 assert.equal((await send({phase:'start',id,method:'POST'},'x'.repeat(64))).status,403);
 assert.equal((await send({phase:'start',id,method:'POST'},'é'.repeat(64))).status,403);
 assert.equal((await send({phase:'start',id,method:'POST',path:'private-canary'})).status,400);
 assert.equal((await send({phase:'start',id,method:'POST'})).status,200);
 assert.equal((await send({phase:'start',id,method:'POST'})).status,429);
 assert.equal((await send({phase:'finish',id,method:'POST',status:200})).status,200);
 const raw=readFileSync(join(root,'audit','events.jsonl'),'utf8');
 assert.ok(!raw.includes('private-canary')&&!raw.includes(env.ALEC_HTTP_AUDIT_TOKEN));
 assert.deepEqual(raw.trim().split('\n').map(x=>JSON.parse(x).body.outcome),['started','recorded']);
 unlinkSync(join(root,'audit','checkpoint.json'));
 assert.equal((await send({phase:'start',id:randomUUID(),method:'GET'})).status,503);
});
test('real Python HTTP handler cannot execute an effect after journal corruption',async t=>{
 const root=mkdtempSync(join(tmpdir(),'alec-python-http-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const journal=createSecurityJournal({root:join(root,'audit')});
 const broker=createBridgeHttpAudit({audit:e=>journal.append(e)});t.after(()=>broker.dispose());
 await broker.prepare();const env=broker.begin();
 const code='import os,json,threading\nfrom http.server import ThreadingHTTPServer,BaseHTTPRequestHandler\n'+HTTP_AUDIT_PY+'\nclass Handler(BaseHTTPRequestHandler):\n    def do_POST(self):\n        with open(os.environ["FIXTURE_EFFECT"],"a",encoding="utf8",newline="\\n") as f:f.write("effect\\n")\n        self.send_response(200);self.end_headers()\nwith ThreadingHTTPServer(("127.0.0.1",0),alec_audited_handler(Handler)) as s:\n    print(s.server_address[1],flush=True)\n    s.serve_forever()\n';
 const child=spawn(process.env.ALEC_TEST_PYTHON||'python',['-I','-u','-c',code],{env:{...process.env,...env,FIXTURE_EFFECT:join(root,'effect.txt')},stdio:['ignore','pipe','ignore'],windowsHide:true});
 t.after(async()=>{if(child.exitCode===null&&child.signalCode===null){child.kill();await new Promise(resolve=>child.once('exit',resolve));}});
 const port=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('python_ready_timeout')),10000);child.once('error',e=>{clearTimeout(timer);reject(e);});child.once('exit',()=>{clearTimeout(timer);reject(Error('python_exited'));});child.stdout.once('data',b=>{clearTimeout(timer);resolve(Number(String(b).trim()));});});
 const url='http://127.0.0.1:'+port+'/fixture';
 assert.equal((await fetch(url,{method:'POST'})).status,200);
 // Response can precede completion receipt; wait for the actual durable record.
 for(let i=0;i<100&&journal.status().count!==2;i++)await new Promise(r=>setTimeout(r,20));
 assert.equal(journal.status().count,2);
 unlinkSync(join(root,'audit','checkpoint.json'));
 assert.equal((await fetch(url,{method:'POST'})).status,503);
 assert.equal(readFileSync(join(root,'effect.txt'),'utf8'),'effect\n');
});
