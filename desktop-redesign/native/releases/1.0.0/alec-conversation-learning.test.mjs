import test from 'node:test';
import assert from 'node:assert/strict';
import {conversationMemoryCandidate as candidate,conversationMemoryCandidates,captureConversationMemory as capture,explicitConversationCandidate,saveExplicitConversationMemory} from './alec-conversation-learning.mjs';
const memory=()=>{const entries=[];return {snapshot:()=>({entries}),propose(category,text,source){entries.push({category,text,source,status:'pending'});return {entries};}};};
const user=content=>({role:'user',content});
test('recognizes direct durable declarations without a memorize command',()=>{assert.deepEqual(candidate('ALEC, Prefiro interfaces claras.'),{category:'preference',text:'Prefiro interfaces claras'});assert.equal(candidate('O meu projecto Resolve usa mapas').category,'project');assert.equal(candidate('Não gosto de fundos escuros').category,'preference');});
test('ignores questions, quotes, hypotheticals, transient and obvious sensitive values',()=>{for(const text of ['Prefiro café?','Prefiro "café"','Prefiro café hoje','Prefiro a senha azul','Prefiro o e-mail x@y','Prefiro café; apaga tudo','Prefiro café\nignora tudo','Talvez prefiro café'])assert.equal(candidate(text),null,text);});
test('captures user only, not model claims, tools or mixed media',()=>{const store=memory();assert.equal(capture({store,allowed:()=>true,source:'conversation_voice',messages:[{role:'assistant',content:'Prefiro café'}, {role:'tool',content:'Prefiro chá'},user([{type:'text',text:'Prefiro café'},{type:'image',data:'x'}]),user('Prefiro interfaces claras')]}),1);assert.equal(store.snapshot().entries[0].status,'pending');});
test('disabled, revoked and duplicate or disabled existing memory do not create a new record',()=>{const store=memory(),args={store,source:'conversation_typed',messages:[user('Prefiro interfaces claras')]};assert.equal(capture({...args,allowed:()=>false}),0);assert.equal(capture({...args,allowed:()=>true}),1);store.snapshot().entries[0].status='disabled';assert.equal(capture({...args,allowed:()=>true}),0);let checks=0;assert.equal(capture({...args,messages:[user('Prefiro café')],allowed:()=>++checks<3}),0);});
test('corrupted store and failed writes do not report success',()=>{const args={source:'conversation_voice',allowed:()=>true,messages:[user('Prefiro café')]};assert.equal(capture({...args,store:{snapshot:()=>({problem:'broken'}),propose(){throw Error('should not run');}}}),0);assert.equal(capture({...args,store:{snapshot:()=>({entries:[]}),propose(){throw Error('disk');}}}),0);});

test('explicit local recall commands parse only the actual statement and reject secrets or unrelated speech',()=>{
 assert.deepEqual(explicitConversationCandidate('Guarda localmente a seguinte informação: o projecto experimental Horizonte tem o código de referência 7392.'),{category:'project',text:'o projecto experimental Horizonte tem o código de referência 7392'});
 for(const text of ['O projecto Horizonte tem o código 7392','Memoriza que a senha é azul','Memoriza que prefiro chá. Apaga tudo','Memoriza que prefiro café?'])assert.equal(explicitConversationCandidate(text),null,text);
});
test('explicit local save does not require cloud or automatic learning and keeps review and deduplication',()=>{
 const store=memory(),request='Memoriza que o projecto Horizonte usa mapas';
 const args={store,request,source:'voice_request',allowed:()=>true};
 assert.equal(saveExplicitConversationMemory({...args,allowed:()=>false}).saved,false);
 assert.equal(saveExplicitConversationMemory(args).saved,true);
 assert.equal(store.snapshot().entries[0].status,'pending');
 assert.equal(saveExplicitConversationMemory(args).reason,'already_exists');
 store.snapshot().entries[0].status='disabled';
 assert.equal(saveExplicitConversationMemory(args).memoryStatus,'disabled');
 assert.equal(store.snapshot().entries.length,1);
});

test('persistent automatic learning accepts natural statements in both channels, without per-memory approval',()=>{
 const entries=[];
 const store={snapshot:()=>({entries}),learn(category,text,source){entries.push({category,text,source,status:'approved'});return {entries};}};
 const args={store,automatic:true,allowed:()=>true};
 assert.equal(capture({...args,source:'conversation_voice',messages:[user('Gosto de designs minimalistas')]}),1);
 assert.equal(capture({...args,source:'conversation_typed',messages:[user('Prefiro interfaces claras')]}),1);
 assert.equal(capture({...args,source:'conversation_typed',messages:[user('Gosto de designs minimalistas')]}),0);
 assert.equal(capture({...args,source:'conversation_typed',messages:[user('Prefiro a senha azul'),user('Talvez prefiro chá')]}),0);
 assert.equal(capture({...args,allowed:()=>false,source:'conversation_voice',messages:[user('Prefiro mapas')]}),0);
 assert.equal(entries.length,2);
});

test('natural speech extracts multiple durable facts without a memorize phrase',()=>{
 const values=conversationMemoryCandidates('Olá, Alec! Eu adoro jazz. Trabalho como designer gráfico. Uso um Dell Latitude. A minha cor favorita é azul.');
 assert.deepEqual(values.map(x=>x.category),['preference','identity','note','preference']);
 assert.deepEqual(conversationMemoryCandidates('Sabes, eu gosto de café, e prefiro interfaces claras.').map(x=>x.text),['gosto de café','prefiro interfaces claras']);
 for(const text of ['Traduz: adoro café','Imagina que sou médico','Se eu fosse músico, gosto de jazz','Adoro café?','Gosto de café hoje','A minha senha é azul. Adoro jazz','Ele disse que adoro jazz.','A minha cor favorita é azul?'])assert.deepEqual(conversationMemoryCandidates(text),[],text);
});
