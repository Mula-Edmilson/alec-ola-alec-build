import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync,unlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {randomUUID,randomBytes,generateKeyPairSync} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {performance} from 'node:perf_hooks';
import {initializeGuardian,createGuardianClient} from './alec-guardian-anchor.mjs';
import {createLoopbackGuardianTransport} from './alec-guardian-transport.mjs';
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

test('measure real Python HTTP baseline versus Guardian-backed durable audit',async t=>{
 const root=mkdtempSync(join(tmpdir(),'alec-http-bench-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const id=randomUUID(),requestKey=randomBytes(32),pair=generateKeyPairSync('ed25519');
 const privateKey=pair.privateKey.export({type:'pkcs8',format:'pem'}),publicKey=pair.publicKey.export({type:'spki',format:'pem'});
 const file=join(root,'anchor.jsonl'),config=join(root,'guardian.json'),privateKeyFile=join(root,'private.pem'),requestKeyFile=join(root,'request.key');
 writeFileSync(privateKeyFile,privateKey);writeFileSync(requestKeyFile,requestKey);
 initializeGuardian({file,id,privateKey});
 writeFileSync(config,JSON.stringify({version:1,id,file,port:0,privateKeyFile,requestKeyFile}));
 async function start(command,args,env,pattern){
  const child=spawn(command,args,{env,stdio:['ignore','pipe','ignore'],windowsHide:true});
  t.after(async()=>{if(child.exitCode===null&&child.signalCode===null){child.kill();await new Promise(resolve=>child.once('exit',resolve));}});
  return await new Promise((resolve,reject)=>{
   let text='';const timer=setTimeout(()=>reject(Error('benchmark_ready_timeout')),10000);
   child.once('error',e=>{clearTimeout(timer);reject(e);});child.once('exit',()=>{clearTimeout(timer);reject(Error('benchmark_child_exited'));});
   child.stdout.on('data',b=>{text+=b;const match=pattern.exec(text);if(match){clearTimeout(timer);resolve(match.slice(1).map(Number));}});
  });
 }
 const [port]=await start(process.execPath,[fileURLToPath(new URL('./alec-guardian-server.mjs',import.meta.url)),config],process.env,/^GUARDIAN_READY (\d+)\r?$/m);
 const guardian=createGuardianClient({id,publicKey,requestKey,transport:createLoopbackGuardianTransport(port)});
 // Profile actual synchronous work without changing the journal or authority.
 // The local residual includes full validation, file IO, crypto and locking;
 // advance includes the Guardian's durable append, not just transport.
 const eventTimings=[];let activeTiming=null;
 const measuredGuardian={
  state(){const at=performance.now();try{return guardian.state();}finally{if(activeTiming)activeTiming.attestMs+=performance.now()-at;}},
  advance(input){const at=performance.now();try{return guardian.advance(input);}finally{if(activeTiming)activeTiming.advanceMs+=performance.now()-at;}}
 };
 const journal=createSecurityJournal({root:join(root,'audit'),guardian:measuredGuardian});let completed=0;
 const broker=createBridgeHttpAudit({audit:e=>{
  const timing={outcome:e.outcome,attestMs:0,advanceMs:0},at=performance.now();activeTiming=timing;
  try{journal.append(e);timing.totalMs=performance.now()-at;timing.localMs=Math.max(0,timing.totalMs-timing.attestMs-timing.advanceMs);eventTimings.push(timing);if(e.outcome==='recorded')completed++;}
  finally{activeTiming=null;}
 }});t.after(()=>broker.dispose());
 await broker.prepare();const env=broker.begin();
 const code='import os,json,threading\nfrom http.server import ThreadingHTTPServer,BaseHTTPRequestHandler\n'+HTTP_AUDIT_PY+'\nclass Handler(BaseHTTPRequestHandler):\n    def do_GET(self):\n        self.send_response(200);self.send_header("Content-Length","0");self.end_headers()\na=ThreadingHTTPServer(("127.0.0.1",0),Handler)\nb=ThreadingHTTPServer(("127.0.0.1",0),alec_audited_handler(Handler))\nthreading.Thread(target=a.serve_forever,daemon=True).start()\nprint(str(a.server_address[1])+" "+str(b.server_address[1]),flush=True)\nb.serve_forever()\n';
 const [baselinePort,auditedPort]=await start(process.env.ALEC_TEST_PYTHON||'python',['-I','-u','-c',code],{...process.env,...env},/^(\d+) (\d+)\r?$/m);
 const baseline=[],visible=[],durable=[];
 for(let i=0;i<13;i++){
  let at=performance.now();const plain=await fetch('http://127.0.0.1:'+baselinePort+'/fixture');assert.equal(plain.status,200);await plain.arrayBuffer();const base=performance.now()-at;
  const expected=completed+1;
  at=performance.now();const audited=await fetch('http://127.0.0.1:'+auditedPort+'/fixture');assert.equal(audited.status,200);await audited.arrayBuffer();const response=performance.now()-at;
  for(let n=0;n<500&&completed<expected;n++)await new Promise(r=>setTimeout(r,2));
  assert.equal(completed,expected);
  if(i){baseline.push(base);visible.push(response);durable.push(performance.now()-at);}
 }
 const stats=samples=>{samples.sort((a,b)=>a-b);return {medianMs:(samples[5]+samples[6])/2,p95Ms:samples[11]};};
 const report={samples:12,baseline:stats(baseline),auditedResponse:stats(visible),auditedDurable:stats(durable)};
 report.relativeMedianOverhead=(report.auditedResponse.medianMs/report.baseline.medianMs-1)*100;
 console.log('REMOTE_HTTP_BENCHMARK '+JSON.stringify(report));
 assert.equal(eventTimings.length,26);
 const phases={};
 for(const outcome of ['started','recorded']){
  const events=eventTimings.filter(x=>x.outcome===outcome).slice(1);
  assert.equal(events.length,12);
  phases[outcome]=Object.fromEntries(['totalMs','localMs','attestMs','advanceMs'].map(key=>[key,stats(events.map(x=>x[key]))]));
 }
 console.log('REMOTE_HTTP_AUDIT_BREAKDOWN '+JSON.stringify({samplesPerPhase:12,phases}));
 assert.equal(guardian.state().count,26);
 assert.equal(journal.status().count,26);
});
