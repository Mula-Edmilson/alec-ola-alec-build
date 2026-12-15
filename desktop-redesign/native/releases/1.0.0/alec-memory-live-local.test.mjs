import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createMemory} from '../alec-adaptive-memory.mjs';
import {createLiveContext,createLiveTranscript,createDirectLiveActions} from '../alec-live-transport.mjs';
import {recallSavedConversations,normalConversationContext} from '../alec-conversation-store.mjs';
import {captureConversationMemory,saveExplicitConversationMemory} from '../alec-conversation-learning.mjs';

test('direct Live exposes explicit local save, takes actual transcript and refuses model-supplied memory text',async()=>{
 const {createDirectLiveActions,createLiveTranscript}=await import('../alec-live-transport.mjs');
 const tr=createLiveTranscript(),saved=[];
 const core={catalog:n=>n?{name:n,description:n,schema:{type:'object'}}:{tools:[{name:'open'}]},execute:async()=>({})};
 let allowed=true;
 const a=createDirectLiveActions({core,authorize:()=>allowed,requireUserInput:true,context:{memory:()=>({available:false,reason:'cloud_memory_disabled'}),skillsList:()=>({skills:[]}),memoryRequest:()=>tr.currentUserText,saveMemory:(text,signal)=>{assert.equal(signal.aborted,false);saved.push(text);return {saved:true,memoryStatus:'pending'};}}});
 try{
  assert.ok(a.declarations.some(d=>d.name==='alec_core_memory_save'));
  assert.equal((await a.call({id:'0',name:'alec_core_memory_save',args:{}})).error,'user_request_required');
  a.beginObjective();tr.event({type:'input',text:'Memoriza que o projecto Horizonte usa mapas'});
  assert.equal((await a.call({id:'1',name:'alec_core_memory_save',args:{text:'fabricated'}})).status,'failed');
  a.beginObjective();
  const r=await a.call({id:'2',name:'alec_core_memory_save',args:{}});
  assert.equal(r.result.saved,true);assert.deepEqual(saved,['Memoriza que o projecto Horizonte usa mapas']);
  allowed=false;assert.equal((await a.call({id:'3',name:'alec_core_memory_save',args:{}})).error,'permission_revoked');
 }finally{a.close();}
});

test('actual generated Live recall uses scoped consent with cloud off and actual local storage survives reopen',async()=>{
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'alec-local-live-'));
 try{
  const file=path.join(directory,'memory.json');let store=createMemory(file);
  const config={provider:'gemini',model:'fixture',alecConversationRecall:true,alecConversationRecallNormal:true};
  const update={installing:false};let remote=false,authorized=true;
  const sessionDirectory=path.join(directory,'sessions');fs.mkdirSync(sessionDirectory);
  const id='20261204-100000-abcdef',time=new Date(2026,11,4,10).getTime();
  fs.writeFileSync(path.join(sessionDirectory,id+'.json'),JSON.stringify({version:1,id,startedAt:time,lastActiveAt:time,messages:[{role:'user',content:'Projecto Horizonte'},{role:'assistant',content:'Referência confirmada 7392'}]}));
  const generated=fs.readFileSync(new URL('../sidekick.mjs',import.meta.url),'utf8');
  const start=generated.indexOf('function alecConversationCloudAllowed(){'),end=generated.indexOf('function alecCognitivePanelData(){',start);
  assert.ok(start>=0&&end>start);
  const factory=new Function('config','alecContext','update','alecMemory','alecPath','STORE_DIR','redact','panel','recallSavedConversations','normalConversationContext','saveExplicitConversationMemory','alecUnifiedTask',generated.slice(start,end)+'\nreturn {alecLiveRecall,alecNormalRecall,alecLiveSaveMemory,alecConversationRecallAllowed};');
  const runtime=factory(config,{getStore:()=>remote},update,()=>store,path,directory,x=>x,()=>{},recallSavedConversations,normalConversationContext,saveExplicitConversationMemory,false);
  const context=createLiveContext({facts:()=>['GENERAL_PRIVATE'],adaptive:q=>store.context(q,{provider:'gemini'}),cloudAllowed:()=>store.snapshot().cloud});
  const signal=new AbortController().signal;
  const recall=()=>runtime.alecLiveRecall(context,'Horizonte',()=>authorized,signal);
  assert.equal(store.snapshot().cloud,false);
  assert.deepEqual((await recall()).conversation_history.conversations,[]);
  assert.equal(await runtime.alecNormalRecall('Horizonte',false),'');
  const tr=createLiveTranscript(),core={catalog:n=>n?{name:n,description:n,schema:{type:'object'}}:{tools:[{name:'open'}]},execute:async()=>({})};
  const actions=createDirectLiveActions({core,authorize:()=>authorized,requireUserInput:true,context:{...context,memory:(q,s)=>runtime.alecLiveRecall(context,q,()=>authorized,s),memoryRequest:()=>tr.currentUserText,saveMemory:(request,s)=>runtime.alecLiveSaveMemory(request,()=>authorized,s)}});
  try{
   actions.beginObjective();tr.event({type:'input',text:'Memoriza que o projecto Horizonte usa mapas'});
   const receipt=await actions.call({id:'local-save',name:'alec_core_memory_save',args:{}});
   assert.equal(receipt.result.saved,true);
   store=createMemory(file);assert.equal(store.snapshot().cloud,false);
   const entry=store.snapshot().entries[0];assert.equal(entry.status,'pending');assert.equal(entry.provenance.source,'voice_request');
   assert.equal(entry.text,'o projecto Horizonte usa mapas');
   store.review(entry.id,'approved');
   assert.equal(store.context('Horizonte',{provider:'gemini'}),'');
   config.alecConversationRecallLiveConsent=true;
   const found=await recall();assert.equal(found.available,true);assert.match(found.context,/Horizonte usa mapas/);
   assert.equal(found.conversation_history.conversations[0].assistant,'Referência confirmada 7392');
   assert.doesNotMatch(JSON.stringify(found),/GENERAL_PRIVATE/);
   assert.equal(await runtime.alecNormalRecall('Horizonte',false),'');
   config.alecConversationRecallNormalConsent=true;
   assert.match(await runtime.alecNormalRecall('Horizonte',false),/7392/);
   config.alecConversationRecallLiveConsent=false;assert.deepEqual((await recall()).conversation_history.conversations,[]);
   config.alecConversationRecallLiveConsent=true;remote=true;assert.deepEqual((await recall()).conversation_history.conversations,[]);
   remote=false;authorized=false;assert.deepEqual((await recall()).conversation_history.conversations,[]);
   assert.equal(store.snapshot().cloud,false);
   authorized=true;config.alecUnifiedMemory=true;
   config.alecConversationRecallLiveConsent=false;config.alecConversationRecallNormalConsent=false;
   const auto=runtime.alecLiveSaveMemory('Gosto de designs minimalistas',()=>authorized,signal);
   assert.equal(auto.saved,true);assert.equal(auto.memoryStatus,'approved');
   store=createMemory(file);
   assert.match(await runtime.alecNormalRecall('designs minimalistas',false),/designs minimalistas/);
   assert.match((await runtime.alecLiveRecall(context,'designs minimalistas',()=>authorized,signal)).context,/designs minimalistas/);
   config.alecUnifiedMemory=false;
   assert.equal(await runtime.alecNormalRecall('designs minimalistas',false),'');
   assert.equal((await recall()).conversation_history.available,false);
   assert.equal(runtime.alecLiveSaveMemory('Prefiro interfaces claras',()=>authorized,signal).saved,false);
   assert.equal(store.snapshot().cloud,false);
  }finally{actions.close();}
 }finally{fs.rmSync(directory,{recursive:true,force:true});}
});

test('generated host learns ordinary Normal and Live user input before any model response, on real disk',()=>{
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'alec-auto-input-'));
 try{
  const file=path.join(directory,'memory.json');let store=createMemory(file);
  const generated=fs.readFileSync(new URL('../sidekick.mjs',import.meta.url),'utf8');
  const start=generated.indexOf('function alecLearnConversation('),end=generated.indexOf('function alecConversationCloudAllowed()',start);
  assert.ok(start>=0&&end>start);
  const config={alecUnifiedMemory:true};let remote=false;
  const learn=new Function('config','alecContext','update','alecUnifiedTask','alecMemory','captureConversationMemory','panel',generated.slice(start,end)+'\nreturn alecLearnConversation;')(config,{getStore:()=>remote},{installing:false},null,()=>store,captureConversationMemory,()=>{});
  // Execute the precise generated Normal input hook (not the explicit tool).
  const hook=generated.split('\n').find(x=>x.includes('if(alecMemoryQuery&&!image&&!note&&!retrying&&!alecUnifiedTask)alecLearnConversation'));
  assert.ok(hook);
  const normal=new Function('alecMemoryQuery','image','note','retrying','alecUnifiedTask','byVoice','alecLearnConversation',hook);
  normal('Trabalho como designer gráfico. Adoro jazz.',null,'',false,null,false,learn);
  assert.equal(store.snapshot().entries.length,2);
  assert.ok(generated.includes('createLiveTranscript({commit:alecLiveRecord,learn:(text,source)=>alecLearnConversation'));
  const tr=createLiveTranscript({learn:(text,source)=>learn([{role:'user',content:text}],source)});
  tr.event({type:'input',text:'Uso um Dell'});
  assert.equal(store.snapshot().entries.length,2);
  tr.event({type:'input',text:' Latitude 5420.',final:true});
  store=createMemory(file);
  assert.equal(store.snapshot().entries.length,3);
  assert.equal(store.snapshot().entries.at(-1).provenance.source,'conversation_voice');
  tr.event({type:'reconnecting'}); // No assistant reply was required.
  tr.typed('A minha cor favorita é azul.');
  store=createMemory(file);
  assert.equal(store.snapshot().entries.length,4);
  assert.equal(store.snapshot().entries.at(-1).provenance.source,'conversation_typed');
  tr.event({type:'input',text:'Adoro chá'});tr.event({type:'interrupt'});
  assert.equal(store.snapshot().entries.length,4);
  tr.event({type:'input',text:'Sou fã de cinema.'});tr.event({type:'turn_complete'});
  assert.equal(store.snapshot().entries.length,5);
  tr.event({type:'input',text:'Adoro música.',final:true});tr.event({type:'turn_complete'});
  assert.equal(store.snapshot().entries.length,6);
  config.alecUnifiedMemory=false;tr.typed('Adoro viagens.');assert.equal(store.snapshot().entries.length,6);
  config.alecUnifiedMemory=true;remote=true;tr.typed('Adoro fotografia.');assert.equal(store.snapshot().entries.length,6);
  remote=false;
  assert.ok(store.snapshot().entries.every(e=>e.status==='approved'));
  assert.equal(store.snapshot().cloud,false);
  assert.match(store.context('Latitude',{provider:'local'}),/Latitude 5420/);
 }finally{fs.rmSync(directory,{recursive:true,force:true});}
});

test('monitor speech revokes previous objective authority until fresh user input',async()=>{
 let executions=0;
 const core={catalog:n=>n?{name:n,description:n,schema:{type:'object'}}:{tools:[{name:'open'}]},execute:async()=>{executions++;return {status:'verified'}}};
 const a=createDirectLiveActions({core,authorize:()=>true,requireUserInput:true,context:{memory:()=>({}),skillsList:()=>({skills:[]})}});
 try{
  a.beginObjective();a.suspendObjective();
  assert.equal((await a.call({id:'monitor-tool',name:'alec_core_skills',args:{}})).error,'user_request_required');
  assert.equal(executions,0);
  a.noteVoiceInput();const reply=await a.call({id:'fresh-user',name:'alec_core_skills',args:{}});
  assert.equal(reply.status,'native_result');
 }finally{a.close();}
});
test('cumulative provider transcription is not appended twice to persisted user text',()=>{
 const rows=[],tr=createLiveTranscript({commit:m=>rows.push(m)});
 tr.event({type:'input',text:'Abre'});
 tr.event({type:'input',text:'Abre o VLC'});
 tr.event({type:'input',text:'Abre o VLC',final:true});
 assert.equal(tr.currentUserText,'Abre o VLC');
 tr.event({type:'turn_complete'});
 assert.equal(rows.length,1);assert.equal(rows[0][0].content,'Abre o VLC');
});
