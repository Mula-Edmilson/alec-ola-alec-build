import test from 'node:test';
import assert from 'node:assert/strict';
import {createProactive,settings,cpuPercent,sampleSystem,diagnosticTimeout,diagnosticFailure,diagnosticScript,queryWindows,rankPressureProcesses,samplePressureProcesses,pressureSetting,PRESSURE_PROCESS_SCRIPT,meetingContext,sampleMeetingContext,monitorNotice,resolveLiveNotice,liveMonitorKind} from './alec-proactive.mjs';
const q={cpu:95,ram:93,totalMiB:8192,freeMiB:500,diskFreeGiB:20,battery:12,ac:false,app:'Code',clipSeq:1,clipType:'text',processes:[],partial:false};
test('default disabled, manual read-only sample and no clipboard without consent',async()=>{let calls=0;const e=createProactive({sample:async(s,o)=>{calls++;assert.equal(s.clipboard,false);assert.equal(s.foreground,false);assert.equal(o.details,true);return q;}});assert.equal(await e.tick(),false);assert.equal(calls,0);assert.equal(await e.tick(true),true);assert.equal(calls,1);assert.equal(e.snapshot().alerts.length,0);assert.equal(Object.hasOwn(e.snapshot().latest,'clipSeq'),false);});
test('pressure duration, global and per-kind cooldown, no repeated alerts',async()=>{
 let t=0,notes=[];const e=createProactive({now:()=>t,pressureClock:()=>t,pressureSample:async()=>q,processSample:async()=>[],notify:x=>notes.push(x)});
 e.configure({enabled:true,system:true,alerts:true});
 for(t=0;t<=20000;t+=5000){await e.tickPressure();assert.equal(notes.length,t<20000?0:1);}
 for(;t<=140000;t+=5000)await e.tickPressure();
 assert.equal(notes.length,2);assert.match(notes[0],/CPU acima de 90%/);assert.match(notes[1],/RAM acima de 85%/);
 assert.ok(e.snapshot().alerts.length<=5);
});
test('pressure resets on threshold, missing observation, long gap and blocked polling',async()=>{
 let t=0,ok=true,value={cpu:90,ram:85},notes=[];
 const e=createProactive({now:()=>t,pressureClock:()=>t,pressureSample:async()=>value,allowed:()=>ok,notify:x=>notes.push(x)});
 e.configure({enabled:true,system:true,alerts:true});
 for(t=0;t<=40000;t+=5000)await e.tickPressure();assert.equal(notes.length,0);
 value={cpu:91,ram:86};await e.tickPressure();t+=5000;await e.tickPressure();
 ok=false;t+=5000;assert.equal(await e.tickPressure(),false);ok=true;
 for(let n=0;n<4;n++){t+=5000;await e.tickPressure();}assert.equal(notes.length,0);
 t+=30000;await e.tickPressure();assert.equal(notes.length,0);
 value={cpu:null,ram:86};t+=5000;await e.tickPressure();value={cpu:91,ram:86};t+=5000;await e.tickPressure();
 assert.equal(notes.length,0);
});
test('pressure is opt-in, separate from manual diagnostics and discards revoked samples',async()=>{
 let resolve,calls=0;const e=createProactive({sample:async()=>q,pressureSample:()=>{calls++;return new Promise(r=>resolve=r);}});
 assert.equal(await e.tickPressure(),false);await e.tick(true);assert.equal(calls,0);
 e.configure({enabled:true,system:true,alerts:true});const pending=e.tickPressure();e.configure({enabled:false});resolve(q);
 assert.equal(await pending,false);assert.equal(e.snapshot().alerts.length,0);
});
test('clipboard sequence only; no alert for initial observation, no repeated alert',async()=>{let seq=5,t=0,notes=[];const e=createProactive({now:()=>t,sample:async()=>({...q,clipSeq:seq}),notify:x=>notes.push(x)});e.configure({enabled:true,system:false,clipboard:true,alerts:true});await e.tick();assert.equal(notes.length,0);seq++;t+=60000;await e.tick();assert.equal(notes.length,1);t+=900000;await e.tick();assert.equal(notes.length,1);});
test('busy gate and discard result after revoking consent',async()=>{let ok=false,resolve,calls=0;const e=createProactive({allowed:()=>ok,sample:()=>{calls++;return new Promise(r=>resolve=r);}});e.configure({enabled:true});assert.equal(await e.tick(),false);ok=true;const task=e.tick();assert.equal(await e.tick(),false);e.configure({enabled:false});resolve(q);assert.equal(await task,false);assert.equal(calls,1);assert.equal(e.snapshot().latest,null);});
test('strict booleans and valid CPU delta',()=>{assert.equal(settings({enabled:'true'}).enabled,false);assert.equal(cpuPercent({idle:100,total:200},{idle:120,total:300}),80);assert.equal(cpuPercent({idle:1,total:1},{idle:1,total:1}),null);});
test('real read-only diagnostic sample on runner',async()=>{const r=await sampleSystem({system:true,foreground:false,clipboard:false},{details:true});assert.ok(r.totalMiB>0);assert.ok(r.ram>=0&&r.ram<=100);assert.equal(r.app,null);assert.equal(r.clipSeq,null);if(process.platform==='win32'){assert.equal(r.partial,false,'Windows diagnostic provider must succeed: '+(r.providerIssue||r.diskIssue||'unknown'));assert.ok(r.processes.length>0);}});

test('manual inventory has a bounded cold-start allowance; background limit unchanged',()=>{assert.equal(diagnosticTimeout(false),10000);assert.equal(diagnosticTimeout(true),25000);assert.equal(diagnosticFailure({killed:true}),'timeout');assert.equal(diagnosticFailure(new SyntaxError('private data')),'invalid_json');assert.equal(diagnosticFailure(new Error('private path')),'provider_error');});

test('normal system inventory never starts the C# compiler or captures private context',()=>{
 const s=diagnosticScript({system:true,foreground:false,clipboard:false},{details:true});
 assert.ok(!s.includes('Add-Type -TypeDefinition'));
 assert.ok(!s.includes('DllImport'));
 assert.ok(s.includes('System.Windows.Forms.SystemInformation'));
 assert.ok(s.includes('Get-Process | Sort-Object WorkingSet64'));
 assert.ok(!s.includes('GetClipboardData'));
 assert.ok(s.includes('if ($false)'));
 const optional=diagnosticScript({system:false,foreground:true,clipboard:false});
 assert.ok(optional.includes('Add-Type -TypeDefinition'));
 assert.ok(!optional.includes('GetClipboardData'));
});
test('manual timeout retries once, background and non-timeout errors never retry',async()=>{
 const script=diagnosticScript({system:true},{details:true});let calls=0;
 const q=await queryWindows(script,{details:true,exe:'fixed-powershell',execute:async(exe,args,opts)=>{
   assert.equal(exe,'fixed-powershell');assert.equal(opts.timeout,25000);
   assert.equal(Buffer.from(args.at(-1),'base64').toString('utf16le'),script);
   if(++calls===1)throw Object.assign(new Error('timeout'),{killed:true});
   return {stdout:'{"processes":[]}'};
 }});
 assert.equal(calls,2);assert.deepEqual(q,{processes:[]});
 for(const [details,killed,max] of [[false,true,1],[true,false,1],[true,true,2]]){
  calls=0;await assert.rejects(queryWindows(script,{details,execute:async()=>{calls++;throw Object.assign(new Error('error'),{killed});}}));assert.equal(calls,max);
 }
 await assert.rejects(queryWindows(script,{execute:async()=>({stdout:'{"unexpected":true}'})}),SyntaxError);
});

test('second real Windows inventory succeeds after the first, with no context permission',async()=>{if(process.platform!=='win32')return;const r=await sampleSystem({system:true,foreground:false,clipboard:false},{details:true});assert.equal(r.partial,false,'Repeated Windows diagnostic failed: '+(r.providerIssue||r.diskIssue||'unknown'));assert.ok(r.processes.length>0);assert.equal(r.app,null);assert.equal(r.clipSeq,null);});


test('Connections: opt-in marker, local metadata, grouping and persistent duplicate claims',async()=>{
 const {createConnections}=await import('./alec-proactive.mjs');
 const {mkdtemp,writeFile,readFile,readdir,rm}=await import('node:fs/promises');
 const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const root=await mkdtemp(join(tmpdir(),'alec-social-')),dir=join(root,'social-v1');
 const notes=[];let idle=false;const e=createConnections({dir,allowed:()=>idle,notify:(...a)=>notes.push(a)});
 try{
  assert.equal(await e.tick(),false);e.configure({social:true});await e.tick();
  assert.equal(await readFile(join(dir,'enabled'),'utf8'),'1');
  for(const id of ['a'.repeat(32),'b'.repeat(32)])await writeFile(join(dir,'event-'+id+'.json'),JSON.stringify({id,app:'com.instagram.android',at:Date.now()/1000}));
  const bad='c'.repeat(32);await writeFile(join(dir,'event-'+bad+'.json'),JSON.stringify({id:bad,app:'com.instagram.android',at:Date.now()/1000,body:'private'}));
  assert.equal(await e.tick(),false);assert.equal(notes.length,0);
  idle=true;assert.equal(await e.tick(),true);assert.deepEqual(notes,[['Novas notificações: Instagram (2).',false]]);
  assert.equal(e.snapshot().recent[0].count,2);
  assert.equal((await readdir(dir)).filter(x=>x.startsWith('seen-')).length,2);
  await writeFile(join(dir,'event-'+'a'.repeat(32)+'.json'),JSON.stringify({id:'a'.repeat(32),app:'com.instagram.android',at:Date.now()/1000}));
  assert.equal(await e.tick(),false);assert.equal(notes.length,1);
  e.configure({social:false});await e.tick();assert.deepEqual(await readdir(dir),[]);assert.equal(e.snapshot().recent.length,0);
 }finally{await rm(root,{recursive:true,force:true});}
});


test('Inbox: metadata only, read state, local opt-in persistence and expiry',async()=>{
 const {createInbox}=await import('./alec-proactive.mjs');
 const {mkdtemp,readFile,rm,stat}=await import('node:fs/promises');
 const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const root=await mkdtemp(join(tmpdir(),'alec-inbox-')),file=join(root,'history.json');let t=Date.now();
 try{
  const a=createInbox({file,now:()=>t});a.configure({history:false,priority:{Instagram:'high',Spotify:'silent',Unknown:'high'}});
  a.add([{app:'Instagram',count:2,at:t,body:'private'},{app:'Unknown',count:1,at:t}]);
  assert.equal(a.snapshot().unread,2);assert.equal(a.snapshot().records[0].priority,'high');assert.equal(a.priority('Spotify'),'silent');
  assert.equal(Object.hasOwn(a.snapshot().records[0],'body'),false);await assert.rejects(stat(file),{code:'ENOENT'});
  a.configure({history:true});assert.equal(JSON.parse(await readFile(file,'utf8')).length,1);
  a.read(a.snapshot().records[0].id);assert.equal(a.snapshot().unread,0);
  const b=createInbox({file,now:()=>t});b.configure({history:true});assert.equal(b.snapshot().records.length,1);assert.equal(b.snapshot().unread,0);
  t+=8*86400000;assert.equal(b.prune(),true);assert.deepEqual(b.snapshot().records,[]);
  b.configure({history:false});await assert.rejects(stat(file),{code:'ENOENT'});
 }finally{await rm(root,{recursive:true,force:true});}
});
test('Inbox: limits, mark all, clear and app priorities',async()=>{
 const {createInbox}=await import('./alec-proactive.mjs');const e=createInbox();const at=Date.now();
 e.configure({priority:{Instagram:'high',Spotify:'silent',Gmail:'bogus'}});
 for(let i=0;i<210;i++)e.add([{app:'Instagram',count:1,at}]);
 assert.equal(e.snapshot().records.length,200);assert.equal(e.snapshot().unread,200);assert.equal(e.priority('Gmail'),'normal');
 e.readAll();assert.equal(e.snapshot().unread,0);e.clear();assert.deepEqual(e.snapshot().records,[]);
});
test('Connections: muted app still enters inbox without alert',async()=>{
 const {createConnections,createInbox}=await import('./alec-proactive.mjs');
 const {mkdtemp,writeFile,rm}=await import('node:fs/promises');
 const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const dir=await mkdtemp(join(tmpdir(),'alec-muted-'));const inbox=createInbox();inbox.configure({priority:{Spotify:'silent'}});
 const notes=[];const c=createConnections({dir,priority:inbox.priority,receive:inbox.add,notify:t=>notes.push(t)});
 try{c.configure({social:true});const id='e'.repeat(32);await writeFile(join(dir,'event-'+id+'.json'),JSON.stringify({id,app:'com.spotify.music',at:Date.now()/1000}));assert.equal(await c.tick(),true);assert.equal(notes.length,0);assert.equal(inbox.snapshot().unread,1);}
 finally{await rm(dir,{recursive:true,force:true});}
});


test('Inbox: Microsoft metadata source and opt-in preference suggestions',async()=>{
 const {createInbox}=await import('./alec-proactive.mjs');const at=Date.now();const i=createInbox({now:()=>at});
 i.configure({learning:true});
 for(let x=0;x<3;x++){i.add([{app:'Outlook',source:'microsoft',count:1,at}]);i.read(i.snapshot().records.find(r=>!r.read).id);}
 assert.deepEqual(i.snapshot().suggestions,[{app:'Outlook',count:3}]);assert.equal(i.priority('Outlook'),'normal');
 assert.equal(i.snapshot().records[0].source,'microsoft');i.configure({learning:false});assert.deepEqual(i.snapshot().suggestions,[]);
});


test('Disabled Connections sweeps once per minute, revokes immediately on disable, never delays active receipt',async()=>{
 const {createConnections}=await import('./alec-proactive.mjs');
 const {mkdtemp,writeFile,readdir,rm}=await import('node:fs/promises');
 const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const dir=await mkdtemp(join(tmpdir(),'alec-idle-'));let t=Date.now();
 const e=createConnections({dir,now:()=>t});
 try{
  await writeFile(join(dir,'enabled'),'1');await e.tick();assert.deepEqual(await readdir(dir),[]);
  await writeFile(join(dir,'enabled'),'1');t+=2000;await e.tick();assert.deepEqual(await readdir(dir),['enabled']);
  t+=58000;await e.tick();assert.deepEqual(await readdir(dir),[]);
  e.configure({social:true});await e.tick();assert.deepEqual(await readdir(dir),['enabled']);
  e.configure({social:false});await e.tick();assert.deepEqual(await readdir(dir),[]);
 }finally{await rm(dir,{recursive:true,force:true});}
});

test('event-only attribution, ranked metrics, generic spoken text and cooldown',async()=>{
 let t=0,calls=0,notes=[];
 const e=createProactive({now:()=>t,pressureClock:()=>t,pressureSample:async()=>({cpu:95,ram:70}),processSample:async()=>{calls++;return [{name:'Code',cpuPct:25,ramMiB:100},{name:'Browser',cpuPct:5,ramMiB:500}]},notify:(...a)=>notes.push(a)});
 e.configure({enabled:true,alerts:true,systemVoice:true});
 for(t=0;t<20000;t+=5000)await e.tickPressure();
 assert.equal(calls,0);await e.tickPressure();assert.equal(calls,1);assert.equal(notes.length,1);
 assert.match(notes[0][0],/Code \(25% CPU\)/);assert.equal(notes[0][1].voice,true);assert.ok(!notes[0][1].voiceText.includes('Code'));
 for(t+=5000;t<100000;t+=5000)await e.tickPressure();
 assert.equal(calls,1);
});
test('manual quiet keeps an alert in panel but never notifies; adjustable timing',async()=>{
 let t=0,notes=[];
 const e=createProactive({now:()=>t,pressureClock:()=>t,pressureSample:async()=>({cpu:70,ram:81}),processSample:async()=>[{name:'Code',ramMiB:300}],notify:x=>notes.push(x)});
 e.configure({enabled:true,alerts:true,quiet:true,ramThreshold:80,ramSeconds:10});
 for(t=0;t<=10000;t+=5000)await e.tickPressure();
 assert.equal(notes.length,0);assert.equal(e.snapshot().alerts.length,1);assert.match(e.snapshot().alerts[0].text,/RAM acima de 80%/);
 assert.equal(settings({ramThreshold:'80',cpuSeconds:1}).ramThreshold,85);assert.equal(settings({cpuSeconds:1}).cpuSeconds,20);
 assert.equal(pressureSetting('ramThreshold',80),true);assert.equal(pressureSetting('quiet',1),false);
});
test('revocation during process attribution discards output',async()=>{
 let t=0,resolve,notes=[];
 const e=createProactive({now:()=>t,pressureClock:()=>t,pressureSample:async()=>({cpu:99,ram:0}),processSample:()=>new Promise(r=>resolve=r),notify:x=>notes.push(x)});
 e.configure({enabled:true,alerts:true,cpuSeconds:5});
 await e.tickPressure();t=5000;const pending=e.tickPressure();await Promise.resolve();await Promise.resolve();
 assert.equal(typeof resolve,'function');e.configure({enabled:false});resolve([{name:'Code',cpuPct:30}]);assert.equal(await pending,false);assert.deepEqual(notes,[]);assert.deepEqual(e.snapshot().alerts,[]);
});
test('attribution validates metrics and names and never claims missing CPU data',async()=>{
 const rows=[{name:'Browser',cpuPct:null,ramMiB:800},{name:'Code',cpuPct:20,ramMiB:50},{name:'code',cpuPct:30,ramMiB:55},{name:'bad/path',cpuPct:100,ramMiB:9999},{name:'Invalid',cpuPct:101,ramMiB:-1}];
 assert.deepEqual(rankPressureProcesses(rows,'cpu'),[{name:'code',value:30}]);
 assert.deepEqual(rankPressureProcesses(rows,'ram'),[{name:'Browser',value:800},{name:'code',value:55}]);
 let calls=0;assert.deepEqual(await samplePressureProcesses({platform:'linux',query:()=>{calls++;}}),[]);assert.equal(calls,0);
 assert.deepEqual(await samplePressureProcesses({platform:'win32',query:async(script,opts)=>{assert.equal(script,PRESSURE_PROCESS_SCRIPT);assert.equal(opts.details,false);return {processes:rows};}}),rows);
});
test('real event attribution provider returns bounded process data on Windows',{skip:process.platform!=='win32'},async()=>{
 const rows=await samplePressureProcesses();assert.ok(Array.isArray(rows));assert.ok(rows.length<=10);
 assert.ok(rankPressureProcesses(rows,'ram').length>0);
});

test('meeting heuristic is explicit, conservative and reads foreground process name only',async()=>{
 assert.equal(meetingContext('MS-Teams.exe'),'possible_meeting');assert.equal(meetingContext('Zoom'),'possible_meeting');
 assert.equal(meetingContext('chrome'),'other');assert.equal(meetingContext(null),'unknown');
 let calls=0;assert.equal(await sampleMeetingContext({platform:'linux',query:()=>{calls++;}}),'unknown');assert.equal(calls,0);
 assert.equal(await sampleMeetingContext({platform:'win32',query:async(script,opts)=>{
  assert.equal(opts.details,false);assert.ok(script.includes('GetForegroundWindow'));assert.ok(!script.includes('GetClipboardData'));
  return {app:'Zoom',processes:[]};
 }}),'possible_meeting');
 assert.equal(await sampleMeetingContext({platform:'win32',query:async()=>{throw Error('unavailable')}}),'unknown');
});
test('meeting detection is event-only and unavailable context suppresses delivery',async()=>{
 for(const [meetingQuiet,context,expected] of [[false,'possible_meeting',1],[true,'possible_meeting',0],[true,'unknown',0],[true,'other',1]]){
  let t=0,calls=0,notes=[];
  const e=createProactive({now:()=>t,pressureClock:()=>t,pressureSample:async()=>({cpu:99,ram:0}),processSample:async()=>[],meetingProbe:async()=>{calls++;return context},notify:x=>notes.push(x)});
  e.configure({enabled:true,alerts:true,meetingQuiet,cpuSeconds:10});
  await e.tickPressure();t=5000;await e.tickPressure();assert.equal(calls,0);t=10000;await e.tickPressure();
  assert.equal(calls,meetingQuiet?1:0);assert.equal(notes.length,expected);assert.equal(e.snapshot().alerts.length,1);
  if(meetingQuiet&&!expected)assert.ok(e.snapshot().alerts[0].suppressed);
 }
});
test('Live monitor notices expire and are discarded after revocation or quiet mode',()=>{
 const s={enabled:true,alerts:true},notice=monitorNotice('CPU pressure',{at:1000});
 assert.equal(resolveLiveNotice(notice,s,1001),'CPU pressure');
 assert.equal(resolveLiveNotice(notice,{...s,quiet:true},1001),null);
 assert.equal(resolveLiveNotice(notice,{...s,meetingQuiet:true},1001),null);
 assert.equal(resolveLiveNotice(notice,{...s,alerts:false},1001),null);
 assert.equal(resolveLiveNotice(notice,s,61001),null);
 assert.equal(resolveLiveNotice(notice,s,999),null);
 assert.equal(resolveLiveNotice('legacy integration notice',{},1001),'legacy integration notice');
});

test('spoken Live notices require current consent, a bounded lifetime and fixed CPU/RAM category',()=>{
 const s={enabled:true,alerts:true,systemVoice:true};
 const entry=monitorNotice('Code private local detail',{kind:'cpu',voice:true,at:1000});
 assert.equal(liveMonitorKind(entry,s,1001),'cpu');
 for(const opts of [{systemVoice:false},{quiet:true},{meetingQuiet:true},{enabled:false},{alerts:false}])
  assert.equal(liveMonitorKind(entry,{...s,...opts},1001),null);
 assert.equal(liveMonitorKind(entry,s,61001),null);
 assert.equal(liveMonitorKind(monitorNotice('arbitrary',{kind:'clipboard',voice:true,at:1000}),s,1001),null);
 assert.equal(liveMonitorKind(monitorNotice('CPU',{kind:'cpu',voice:false,at:1000}),s,1001),null);
});
