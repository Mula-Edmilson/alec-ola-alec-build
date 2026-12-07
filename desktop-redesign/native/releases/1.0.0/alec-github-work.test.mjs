import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,rmSync,readFileSync,unlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {createGitHubWorkBroker,readGitHubWriteProfile} from './alec-github-work.mjs';
import {createSecurityJournal} from './alec-security-journal.mjs';
const repository='approved/example',base='main',baseSha='a'.repeat(40),oldTree='b'.repeat(40),newTree='c'.repeat(40),commit='d'.repeat(40),other='e'.repeat(40);
const path='src/app.mjs',old='export const n=1;\n',content='export const n=2;\n';
const blob=s=>createHash('sha1').update('blob '+Buffer.byteLength(s)+'\0'+s).digest('hex');
const profile={repository,base,files:[path],workflowId:123,private:true};
function setup(t){
  const root=mkdtempSync(join(tmpdir(),'alec-github-write-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
  let allowed=true,head=baseSha,ref=null,pr=null,runState='waiting',loseRef=false,losePR=false,extra=false,wrongRun=false;
  const calls=[],events=[];
  const request=async(url,o)=>{
    const u=new URL(url),s=u.pathname.replace('/repos/'+repository,''),body=o.body?JSON.parse(o.body):null;
    assert.equal(u.origin,'https://api.github.com');assert.equal(o.redirect,'error');assert.equal(o.headers.Authorization,'Bearer test_token_1234567890');
    calls.push({method:o.method,s,body});
    const ok=v=>Response.json(v);
    if(s==='')return ok({full_name:repository,private:true,archived:false});
    if(s==='/git/ref/heads/main')return ok({ref:'refs/heads/main',object:{type:'commit',sha:head}});
    if(s.startsWith('/git/ref/heads/alec/'))return ref?ok({ref:'refs/heads/'+ref,object:{type:'commit',sha:commit}}):Response.json({}, {status:404});
    if(s==='/git/commits/'+baseSha)return ok({sha:baseSha,tree:{sha:oldTree}});
    if(s==='/git/commits/'+commit)return ok({sha:commit,tree:{sha:newTree},parents:[{sha:baseSha}]});
    if(s==='/git/trees/'+oldTree||s==='/git/trees/'+newTree){
      const after=s.endsWith(newTree);return ok({sha:after?newTree:oldTree,truncated:false,tree:[{path,mode:'100644',type:'blob',sha:blob(after?content:old)},{path:'README.md',mode:'100644',type:'blob',sha:after&&extra?'f'.repeat(40):other}]});
    }
    if(s==='/git/blobs/'+blob(old))return ok({sha:blob(old),encoding:'base64',content:Buffer.from(old).toString('base64'),size:Buffer.byteLength(old)});
    if(s==='/git/trees'&&o.method==='POST')return ok({sha:newTree});
    if(s==='/git/commits'&&o.method==='POST')return ok({sha:commit});
    if(s==='/git/refs'&&o.method==='POST'){ref=body.ref.slice(11);if(loseRef)throw Error('response lost');return ok({ref:body.ref,object:{sha:commit}});}
    if(s==='/actions/workflows/123/runs')return ok({workflow_runs:runState==='waiting'?[]:[{id:12,workflow_id:wrongRun?999:123,head_sha:commit,head_branch:ref,repository:{full_name:repository},head_repository:{full_name:repository},event:'push',status:'completed',conclusion:runState}]});
    if(s==='/actions/runs/12/jobs')return ok({total_count:1,jobs:[{id:13,run_id:12,head_sha:commit,name:'Tests',status:'completed',conclusion:runState,steps:[{name:'Run unit tests',conclusion:runState}]}]});
    if(s==='/pulls'){
      if(o.method==='GET')return ok(pr?[pr]:[]);
      pr={number:5,draft:true,head:{sha:commit,ref,repo:{full_name:repository}},base:{ref:base,repo:{full_name:repository}}};
      assert.equal(body.draft,true);if(losePR)throw Error('response lost');return ok(pr);
    }
    throw Error('unexpected endpoint '+s);
  };
  const open=(options={})=>createGitHubWorkBroker({profile,root,getBearer:async()=> 'test_token_1234567890',authorize:()=>allowed,authorizeWrite:()=>allowed,audit:e=>events.push(e),request,...options});
  return {root,open,calls,events,allow:v=>allowed=v,head:v=>head=v,run:v=>runState=v,loseRef:v=>loseRef=v,losePR:v=>losePR=v,extra:v=>extra=v,wrongRun:v=>wrongRun=v};
}
test('pinned scope, exact tree diff, new branch, trusted CI and draft PR; never PATCH or merge',async t=>{
  const f=setup(t),g=f.open(),file=await g.read(path);
  assert.equal(file.content,old);assert.equal(file.externalData,true);assert.equal(file.baseSha,baseSha);
  const r=await g.propose({path,baseSha,content});assert.match(r.branch,/^alec\/[a-f0-9]{32}$/);assert.equal(r.commit,commit);
  await assert.rejects(g.draftPr(r.id),/tests_not_approved/);
  f.run('failure');assert.equal((await g.inspect(r.id)).ci.state,'failed');
  const diagnostic=await g.diagnose(r.id);
  assert.deepEqual(diagnostic.jobs[0].failedSteps,[{name:'Run unit tests',conclusion:'failure'}]);
  assert.equal(diagnostic.externalData,true);
  f.run('success');f.wrongRun(true);await assert.rejects(g.draftPr(r.id),/tests_not_approved/);
  f.wrongRun(false);const result=await f.open().draftPr(r.id);
  assert.equal(result.pr,5);assert.equal(result.stage,'pr_verified');
  await assert.rejects(g.draftPr(r.id),/pr_not_ready/);
  assert.ok(f.calls.every(x=>['GET','POST'].includes(x.method)&&!x.s.includes('/merge')));
  assert.equal(f.calls.filter(x=>x.s==='/git/refs'&&x.method==='POST').length,1);
  assert.equal(f.calls.filter(x=>x.s==='/pulls'&&x.method==='POST').length,1);
  assert.ok(!JSON.stringify(f.events).includes(content));
});
test('rejects own trust kernel repository, protected paths, outside scope, changed base and unexpected tree diff',async t=>{
  assert.throws(()=>readGitHubWriteProfile(JSON.stringify({...profile,repository:'Mula-Edmilson/alec-ola-alec-build'})),/reserved/);
  for(const path of ['.github/workflows/x.yml','src/../secret.js','src/test/app.js','src/app.test.js','src/trust-kernel.js'])assert.throws(()=>readGitHubWriteProfile(JSON.stringify({...profile,files:[path]})),/forbidden/);
  const f=setup(t),g=f.open();await assert.rejects(g.read('src/other.js'),/not_approved/);
  f.allow(false);await assert.rejects(g.read(path),/not_authorized/);assert.equal(f.calls.length,0);
  f.allow(true);f.head('f'.repeat(40));await assert.rejects(g.propose({path,baseSha,content}),/base_changed/);
  f.head(baseSha);f.extra(true);await assert.rejects(g.propose({path,baseSha,content}),/unexpected_tree_change/);
  assert.ok(!f.calls.some(x=>x.s==='/git/refs'||x.s==='/pulls'));
});
test('lost write response is reconciled by reads after restart, never blindly retried',async t=>{
  const f=setup(t),g=f.open();f.loseRef(true);
  await assert.rejects(g.propose({path,baseSha,content}),/transport_unconfirmed/);
  const id=f.events[0].id;
  assert.equal(f.open().list()[0].id,id);
  const duplicate=await f.open().propose({path,baseSha,content});
  assert.equal(duplicate.id,id);assert.equal(duplicate.reused,true);assert.equal(duplicate.stage,'branch_uncertain');
  const r=await f.open().inspect(id);assert.equal(r.stage,'branch_verified');
  f.run('success');f.losePR(true);
  await assert.rejects(g.draftPr(id),/transport_unconfirmed/);
  const reconciled=await f.open().inspect(id);assert.equal(reconciled.pr,5);assert.equal(reconciled.stage,'pr_verified');
  assert.equal(f.calls.filter(x=>x.s==='/git/refs'&&x.method==='POST').length,1);
  assert.equal(f.calls.filter(x=>x.s==='/pulls'&&x.method==='POST').length,1);
});


test('GitHub write scope denies before network or credential lookup, including protected own repository',async t=>{
  const root=mkdtempSync(join(tmpdir(),'alec-github-denied-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
  let reads=0,requests=0;
  const broker=createGitHubWorkBroker({profile,root,authorize:()=>false,getBearer:async()=>{reads++;return 'test_token_1234567890';},request:async()=>{requests++;throw Error('unexpected network');}});
  await assert.rejects(broker.read(path),/not_authorized/);
  await assert.rejects(broker.propose({path,baseSha,content}),/not_authorized/);
  assert.throws(()=>broker.list(),/not_authorized/);
  assert.equal(reads,0);assert.equal(requests,0);
  assert.throws(()=>readGitHubWriteProfile(JSON.stringify({...profile,repository:'MULA-EDMILSON/ALEC-OLA-ALEC-BUILD'})),/reserved/);
});


test('reserved GitHub writes fail before credentials or network without a scoped approval',async t=>{
  const root=mkdtempSync(join(tmpdir(),'alec-github-reserved-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
  let calls=0;
  const g=createGitHubWorkBroker({profile,root,authorize:()=>true,getBearer:async()=>{calls++;return 'test_token_1234567890';},request:async()=>{calls++;throw Error('unexpected');}});
  await assert.rejects(g.propose({path,baseSha,content}),/reserved_not_authorized/);
  assert.equal(calls,0);
});


test('GitHub dispatch requires persistent admission and does not disclose request bodies or credentials',async t=>{
 const f=setup(t),root=join(f.root,'audit'),journal=createSecurityJournal({root});
 const g=f.open({auditInvocation:e=>journal.append(e)});
 await g.read(path);
 const raw=readFileSync(join(root,'events.jsonl'),'utf8'),rows=raw.trimEnd().split('\n').map(JSON.parse);
 assert.equal(rows.length,f.calls.length*2);
 assert.ok(rows.every(x=>x.body.action==='github_rest_dispatch'));
 for(let i=0;i<rows.length;i+=2){
  assert.equal(rows[i].body.outcome,'started');assert.equal(rows[i+1].body.outcome,'recorded');
  assert.equal(rows[i].body.correlation,rows[i+1].body.correlation);
 }
 assert.ok(!raw.includes(old)&&!raw.includes('test_token_1234567890')&&!raw.includes(path));
 const n=f.calls.length;unlinkSync(join(root,'checkpoint.json'));
 await assert.rejects(g.propose({path,baseSha,content}),/blocked/);
 assert.equal(f.calls.length,n);
});
test('lost durable receipt after GitHub ref creation preserves uncertain state and reconciles without repeating write',async t=>{
 const f=setup(t),journal=createSecurityJournal({root:join(f.root,'audit')});
 let breakReceipt=true;
 const auditInvocation=e=>{
  if(breakReceipt&&e.resource.endsWith(':branch')&&e.outcome==='recorded')throw Error('completion unavailable');
  return journal.append(e);
 };
 const g=f.open({auditInvocation});
 await assert.rejects(g.propose({path,baseSha,content}),/completion unavailable/);
 const entry=g.list()[0];
 assert.equal(entry.stage,'branch_uncertain');
 breakReceipt=false;
 assert.equal((await f.open({auditInvocation}).inspect(entry.id)).stage,'branch_verified');
 assert.equal(f.calls.filter(x=>x.method==='POST'&&x.s==='/git/refs').length,1);
});
