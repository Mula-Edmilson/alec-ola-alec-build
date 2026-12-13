import test from 'node:test';
import assert from 'node:assert/strict';
import {approvalDecision,createConversationalApproval,isPermissionChoices,nativeActionSetting,applyNativeActionSetting} from '../alec-conversational-approval.mjs';
const choices=['Allow',"Don't allow"];
test('Portuguese approvals and denials must be explicit complete utterances',()=>{
 for(const p of ['Avança','Sim, podes avançar','Eu te concedo toda a permissão','Dou-te toda autonomia','Tens todas as permissões','ALEC, autorizo-te.'])assert.equal(approvalDecision(p),true,p);
 for(const p of ['Não','Não autorizo','Cancela'])assert.equal(approvalDecision(p),false,p);
 for(const p of ['Não sei se podes avançar','Se eu disser avança','Avança, não autorizo','O modelo disse que autorizo','avança?',''])assert.equal(approvalDecision(p),null,p);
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
 assert.equal(events[1][0],"Don't allow");assert.equal(isPermissionChoices(['Install',"Don't install"]),false);
 assert.equal(open('a6'),true);b.clear();assert.equal(b.consume('avança',{scope:'live:7',source:'local_text'}),false);
});

test('local named settings support Portuguese variants and reject ambiguous grants',()=>{
 for(const p of ['ALEC, activa as operações nativas','Autorizo ações nativas','Autoriza acções nativas','Autorizo a edição de ficheiros e a execução de comandos'])assert.equal(nativeActionSetting(p),true,p);
 for(const p of ['Revogo as operações nativas','Desactiva ações nativas'])assert.equal(nativeActionSetting(p),false,p);
 for(const p of ['Avança','Tens todas as permissões','Se eu disser activa as operações nativas','Activa as operações nativas?','Activa as operações nativas e desactiva a segurança'])assert.equal(nativeActionSetting(p),null,p);
});
test('native setting requires local authority, persists and fails closed',async()=>{
 const config={allowActions:false},events=[];let permitted=false,fail=false,writes=0;
 const args={config,allowed:()=>permitted,apply:v=>{config.allowActions=v;},persist:async()=>{writes++;if(fail)throw Error('disk');},audit:e=>events.push(e)};
 assert.equal((await applyNativeActionSetting({...args,enabled:true})).ok,false);assert.equal(writes,0);
 permitted=true;assert.equal((await applyNativeActionSetting({...args,enabled:true})).ok,true);assert.equal(config.allowActions,true);assert.equal(writes,1);
 assert.deepEqual(events,['requested','approved','completed']);
 assert.equal((await applyNativeActionSetting({...args,enabled:false})).ok,true);assert.equal(config.allowActions,false);
 fail=true;assert.equal((await applyNativeActionSetting({...args,enabled:true})).ok,false);assert.equal(config.allowActions,false);
});
