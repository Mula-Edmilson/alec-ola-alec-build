// Disposable hosted Windows runner only. Uses the installed Node runtime and
// the exact mission engine source used for the same build. No product test hook.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {homedir} from 'node:os';
import {dirname,join,resolve} from 'node:path';
const [action,rootArg,receiptArg]=process.argv.slice(2);
assert.equal(process.platform,'win32');
assert.equal(process.env.GITHUB_ACTIONS,'true');
assert.equal(process.env.RUNNER_ENVIRONMENT,'github-hosted');
assert.equal(resolve(rootArg).toLowerCase(),resolve(homedir()).toLowerCase());
assert.equal(resolve(dirname(receiptArg)).toLowerCase(),resolve(process.env.RUNNER_TEMP).toLowerCase());
const state=join(rootArg,'Roamies','Data','alec-missions-v1.json');
const fixture=join(dirname(receiptArg),'ALEC-interrupted-read.txt');
const receipt=resolve(receiptArg);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const saved=()=>JSON.parse(readFileSync(state,'utf8'));
if(action==='seed'){
  for(const path of [state,fixture,receipt])assert.ok(!existsSync(path),'Refusing existing data');
  const content='ALEC disposable read checkpoint';writeFileSync(fixture,content,{flag:'wx'});
  const moduleURL=new URL('./alec-mission-engine.mjs',import.meta.url).href;
  const code=[
    'import {createMissionEngine} from '+JSON.stringify(moduleURL)+';',
    'import {createHash} from "node:crypto";import {readFileSync} from "node:fs";',
    'const [file,path,hash]=process.argv.slice(1);',
    'const engine=createMissionEngine({file,authorize:()=>true,operations:{verify_text_file:{effect:false,normalize:a=>({path:a.path,sha256:a.sha256}),verify:async a=>{if(createHash("sha256").update(readFileSync(a.path)).digest("hex")!==a.sha256)throw Error("fixture mismatch");process.stdout.write("READ_IN_FLIGHT\\n");await new Promise(()=>{});}}}});',
    'const m=engine.create("QA interrupted local read",[{id:"verify",operation:"verify_text_file",args:{path,sha256:hash},dependsOn:[]}]);engine.start(m.id);setInterval(()=>{},1000);'
  ].join('\n');
  const worker=spawn(process.execPath,['--input-type=module','-e',code,state,fixture,sha(content)],{stdio:['ignore','pipe','pipe'],windowsHide:true});
  try{
    const signal=AbortSignal.timeout(10000);
    const ready=await Promise.race([once(worker.stdout,'data',{signal}).then(([d])=>String(d)),once(worker,'exit',{signal}).then(()=>{throw Error('read host exited early');})]);
    assert.match(ready,/READ_IN_FLIGHT/);
    const original=saved();assert.equal(original.missions.length,1);
    const m=original.missions[0];assert.equal(m.state,'running');assert.equal(m.steps[0].state,'running');
    const stopped=once(worker,'exit',{signal:AbortSignal.timeout(10000)});assert.equal(worker.kill(),true);await stopped;
    assert.equal(saved().missions[0].steps[0].state,'running');
    writeFileSync(receipt,JSON.stringify({id:m.id,revision:m.revision,fixtureHash:sha(content),stage:'interrupted'}),{flag:'wx'});
    console.log('PASS: installed Node host terminated with a real read in flight and a persisted running checkpoint');
  }finally{if(worker.exitCode===null&&worker.signalCode===null)worker.kill();}
}else if(action==='startup'||action==='restart'){
  const r=JSON.parse(readFileSync(receipt,'utf8'));
  assert.equal(r.stage,action==='startup'?'interrupted':'startup_verified');
  const data=saved();assert.equal(data.missions.length,1);
  const m=data.missions[0];assert.equal(m.id,r.id);assert.equal(m.revision,r.revision);
  assert.equal(m.state,'paused');assert.equal(m.steps[0].state,'pending');assert.equal(m.steps[0].operation,'verify_text_file');
  assert.equal(sha(readFileSync(fixture)),r.fixtureHash);
  const checkpointHash=sha(readFileSync(state));
  if(action==='restart')assert.equal(checkpointHash,r.checkpointHash);
  writeFileSync(receipt,JSON.stringify({...r,checkpointHash,stage:action==='startup'?'startup_verified':'restart_verified'}));
  console.log('PASS: installed Desktop '+action+' durably preserved paused mission; no automatic dispatch');
  if(action==='restart')writeFileSync(join(dirname(receipt),'ALEC-installed-mission-recovery.json'),JSON.stringify({
    state:'verified_partial',commit:process.env.GITHUB_SHA,terminatedReadHost:true,installedDesktopRecovered:true,restartIdempotent:true,
    scope:'real terminated installed Node process with production mission engine and controlled read adapter; actual Desktop startup persisted recovery; manual resume and physical effects not tested'
  },null,2),{flag:'wx'});
}else throw Error('Unknown acceptance action');
