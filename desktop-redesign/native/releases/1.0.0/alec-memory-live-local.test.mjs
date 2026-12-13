import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createMemory} from '../alec-adaptive-memory.mjs';
import {createLiveContext,createLiveTranscript,createDirectLiveActions} from '../alec-live-transport.mjs';
import {recallSavedConversations,normalConversationContext} from '../alec-conversation-store.mjs';
import {saveExplicitConversationMemory} from '../alec-conversation-learning.mjs';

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
