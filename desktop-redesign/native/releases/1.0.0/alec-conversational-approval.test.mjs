import test from 'node:test';
import assert from 'node:assert/strict';
import {approvalDecision,createConversationalApproval,isPermissionChoices,nativeActionSetting,applyNativeActionSetting,requestNativeActionSetting} from '../alec-conversational-approval.mjs';
const choices=['Allow',"Don't allow"];
test('Portuguese approvals and denials must be explicit complete utterances',()=>{
 for(const p of ['Avança','Sim, podes avançar','Eu te concedo toda a permissão','Dou-te toda autonomia','Tens todas as permissões','ALEC, autorizo-te.','Concedo-te toda a permissão. Podes avançar.','Autorizo-te, avança!'])assert.equal(approvalDecision(p),true,p);
 for(const p of ['Não','Não autorizo','Cancela'])assert.equal(approvalDecision(p),false,p);
 for(const p of ['Não sei se podes avançar','Se eu disser avança','Avança, não autorizo','O modelo disse que autorizo','avança?','Autorizo-te. Não avances.','Avança, se for possível',''])assert.equal(approvalDecision(p),null,p);
});
test('only the actual pending permission is resolved once, in its own scope',()=>{
 let now=100;const b=createConversationalApproval({clock:()=>now,ttlMs:20}),events=[];
 const open=(id='a1',signal)=>b.open({id,choices,scope:'live:7',turn:3,signal,settle:(...v)=>events.push(v)});
 assert.equal(b.consume('avança',{scope:'live:7',source:'live_voice',turn:4}),false);
 assert.equal(open(),true);assert.equal(open('a2'),false);
 assert.equal(b.consume('avança',{scope:'live:7',source:'model',turn:4}),false);
 assert.equal(b.consume('avança',{scope:'live:8',source:'live_voice',turn:4}),false);
 assert.equal(b.consume('avança',{scope:'live:7',source:'live_voice',turn:3}),false);
 assert.equal(b.consume('avança',{scope:'live:7',source:'local_text',id:'a2'}),false);
 assert.equal(b.consume('avança',{scope:'live:7',source:'live_voice',turn:4}),true);
 assert.deepEqual(events,[['Allow',true,'live_voice']]);
 assert.equal(b.consume('avança',{scope:'live:7',source:'live_voice',turn:5}),false);
 assert.equal(open('a3'),true);now=121;assert.equal(b.consume('avança',{scope:'live:7',source:'local_text'}),false);b.close('a3');
 const ctl=new AbortController();assert.equal(open('a4',ctl.signal),true);ctl.abort();assert.equal(b.consume('avança',{scope:'live:7',source:'local_text'}),false);b.close('a4');
 assert.equal(open('a5'),true);assert.equal(b.consume('Não autorizo',{scope:'live:7',source:'local_text'}),true);
 assert.deepEqual(events.slice(1,3),[[null,null,'expired'],[null,null,'cancelled']]);assert.equal(events[3][0],"Don't allow");assert.equal(isPermissionChoices(['Install',"Don't install"]),false);
 assert.equal(open('a6'),true);b.clear();assert.equal(b.consume('avança',{scope:'live:7',source:'local_text'}),false);
});

test('local named settings support Portuguese variants and reject ambiguous grants',()=>{
 for(const p of ['ALEC, activa as operações nativas','Autorizo ações nativas','Autoriza acções nativas','Autorizo a edição de ficheiros e a execução de comandos'])assert.equal(nativeActionSetting(p),true,p);
 for(const p of ['Revogo as operações nativas','Desactiva ações nativas'])assert.equal(nativeActionSetting(p),false,p);
 for(const p of ['Avança','Tens todas as permissões','Se eu disser activa as operações nativas','Activa as operações nativas?','Activa as operações nativas e desactiva a segurança'])assert.equal(nativeActionSetting(p),null,p);
});
test('native setting requires local authority, persists and fails closed',async()=>{
 const config={allowActions:false},events=[];let permitted=false,fail=false,silentFail=false,writes=0,disk=false;
 const args={config,allowed:()=>permitted,apply:v=>{config.allowActions=v;},persist:async()=>{writes++;if(fail)throw Error('disk');if(!silentFail)disk=config.allowActions;},verify:async v=>disk===v,audit:e=>events.push(e)};
 assert.equal((await applyNativeActionSetting({...args,enabled:true})).ok,false);assert.equal(writes,0);
 permitted=true;assert.equal((await applyNativeActionSetting({...args,enabled:true})).ok,true);assert.equal(config.allowActions,true);assert.equal(writes,1);
 assert.deepEqual(events,['requested','approved','completed']);
 assert.equal((await applyNativeActionSetting({...args,enabled:false})).ok,true);assert.equal(config.allowActions,false);
 fail=true;assert.equal((await applyNativeActionSetting({...args,enabled:true})).ok,false);assert.equal(config.allowActions,false);
 fail=false;silentFail=true;assert.equal((await applyNativeActionSetting({...args,enabled:true})).ok,false);assert.equal(config.allowActions,false);assert.equal(disk,false);
});

test('expiry and session close settle the actual pending promise exactly once',async()=>{
 const b=createConversationalApproval({ttlMs:15});let settlements=0;
 const result=await new Promise(resolve=>{
  b.open({id:'expiry',choices,scope:'normal',settle:(...v)=>{settlements++;resolve(v);}});
  // Keep the test event loop alive independently of the production unref timer.
  setTimeout(()=>{},25);
 });
 assert.deepEqual(result,[null,null,'expired']);assert.equal(settlements,1);
 assert.equal(b.open({id:'new',choices,scope:'normal',settle:()=>settlements++}),true);
 b.clear();b.clear();assert.equal(settlements,2);
});
test('blocked operation preflight never dispatches before real setting approval',async()=>{
 let approved=false,enabled=false,dispatches=0,authorized=true;
 const ctl=new AbortController();
 const args={allowed:()=>authorized,signal:ctl.signal,confirm:async()=>approved,activate:async()=>{enabled=true;return {ok:true,enabled};}};
 if(await requestNativeActionSetting(args))dispatches++;
 assert.equal(dispatches,0);assert.equal(enabled,false);
 approved=true;if(await requestNativeActionSetting(args))dispatches++;
 assert.equal(dispatches,1);assert.equal(enabled,true);
 authorized=false;assert.equal(await requestNativeActionSetting(args),false);
 authorized=true;ctl.abort();assert.equal(await requestNativeActionSetting(args),false);
});
test('all existing native action adapters resume once after explicit preflight; no denial or cancellation dispatches',async()=>{
 const {mediateInheritedTools}=await import('../alec-evolution-boundary.mjs');
 const names=['open','write_file','run_command','act_in_app','window_control'];
 for(const name of names){
  let enabled=false,approvals=0,executions=0,consent=false,available=true;
  const ctl=new AbortController();
  const actualArgs=Object.freeze({target:'fixture'});
  const [tool]=mediateInheritedTools({tools:[{name,execute:async(args)=>{assert.equal(args,actualArgs);executions++;return 'done';}}],
   available:()=>available,actionsAllowed:()=>enabled,audit:()=>{},
   requestActions:async(n,args)=>{assert.equal(n,name);assert.equal(args,actualArgs);approvals++;if(consent)enabled=true;return consent;}});
  await assert.rejects(tool.execute(actualArgs,{}),/permission_revoked/);assert.equal(executions,0);assert.equal(approvals,1);
  consent=true;assert.equal(await tool.execute(actualArgs,{}),'done');assert.equal(executions,1);assert.equal(approvals,2);
  assert.equal(await tool.execute(actualArgs,{}),'done');assert.equal(approvals,2);assert.equal(executions,2);
  enabled=false;available=false;await assert.rejects(tool.execute(actualArgs,{}),/permission_revoked/);assert.equal(approvals,2);
  available=true;ctl.abort();await assert.rejects(tool.execute(actualArgs,{signal:ctl.signal}),/permission_revoked/);assert.equal(approvals,2);
 }
});
test('denied preflight never dispatches even if an independent setting changed concurrently',async()=>{
 const {mediateInheritedTools}=await import('../alec-evolution-boundary.mjs');
 let enabled=false,calls=0;
 const [tool]=mediateInheritedTools({tools:[{name:'open',execute:async()=>calls++}],available:()=>true,actionsAllowed:()=>enabled,audit:()=>{},requestActions:async()=>{enabled=true;return false;}});
 await assert.rejects(tool.execute({},{}),/permission_revoked/);assert.equal(calls,0);
});

test('generated Live write preflight obtains real authorization before dispatch and retains readback',async()=>{
 const {createLiveCore}=await import('../alec-live-transport.mjs');
 let enabled=false,consent=false,asks=0,writes=0,disk='',available=true;
 const schema={safeParse:a=>({success:typeof a?.path==='string'&&(!Object.hasOwn(a,'content')||typeof a.content==='string'),data:a})};
 const tools=[{name:'write_file',parameters:schema,execute:async a=>{writes++;disk=a.content;return 'written';}},
 {name:'read_file',parameters:schema,execute:async()=>disk}];
 const core=createLiveCore({registry:()=>tools,nativePolicy:true,available:()=>available,actionsAllowed:()=>enabled,
  requestActions:async(n,a)=>{assert.equal(n,'write_file');assert.equal(a.path,'fixture.txt');asks++;if(consent)enabled=true;return consent;}});
 const ctl=new AbortController(),args={path:'fixture.txt',content:'authorized fixture'};
 await assert.rejects(core.execute('write_file',{},ctl.signal,'invalid'),/invalid_native_arguments/);assert.equal(asks,0);
 await assert.rejects(core.execute('write_file',args,ctl.signal,'denied'),/permission_revoked/);assert.equal(writes,0);assert.equal(asks,1);
 consent=true;const result=await core.execute('write_file',args,ctl.signal,'approved');assert.equal(result.status,'file_verified');assert.equal(writes,1);assert.equal(asks,2);
 enabled=false;available=false;await assert.rejects(core.execute('write_file',args,ctl.signal,'unavailable'),/tool_unavailable/);assert.equal(asks,2);
 available=true;ctl.abort();await assert.rejects(core.execute('write_file',args,ctl.signal,'cancelled'),/cancelled/);assert.equal(writes,1);
});
test('generated shared registry resumes a validated write with no duplicate confirmation',async()=>{
 const {createReliableRegistry}=await import('../alec-live-transport.mjs');
 let enabled=false,consent=false,asks=0,writes=0,disk='';
 const schema={safeParse:a=>({success:typeof a?.path==='string',data:a})};
 const tools=[{name:'write_file',parameters:schema,execute:async a=>{writes++;disk=a.content;return 'written';}},
 {name:'read_file',parameters:schema,execute:async()=>disk}];
 const registry=createReliableRegistry({registry:()=>tools,allowed:()=>enabled,requestActions:async()=>{asks++;if(consent)enabled=true;return consent;}});
 const write=registry.tools().find(t=>t.name==='write_file'),args={path:'fixture.txt',content:'fixture'};
 await assert.rejects(write.execute({},{}),/invalid_native_arguments/);assert.equal(asks,0);
 await assert.rejects(write.execute(args,{}),/permission_revoked/);assert.equal(writes,0);
 consent=true;const result=await write.execute(args,{});assert.equal(result.fileVerified,true);assert.equal(writes,1);assert.equal(asks,2);
 await write.execute({...args,content:'new fixture'},{});assert.equal(asks,2);assert.equal(writes,2);
});
