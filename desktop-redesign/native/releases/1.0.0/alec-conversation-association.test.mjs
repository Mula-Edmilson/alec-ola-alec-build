import test from 'node:test';
import assert from 'node:assert/strict';
import { associateConversationTurns as associate } from './alec-conversation-association.mjs';
const row=(id,words,score=0)=>({sessionId:id,words:words.split(' '),score,sessionLastActiveAt:1,order:1});
test('finds a cross-session association only from at least two distinctive shared terms',()=>{
  const records=[row('a','resolve supabase authentication',1),row('b','supabase authentication tabelas'),row('c','supabase compras')];
  assert.deepEqual(associate(records,['resolve']).map(x=>x.sessionId),['b']);
  assert.deepEqual(associate(records,['resolve'])[0].association.terms,['supabase','authentication']);
});
test('generic requests and one shared term cannot expand',()=>{
  const records=[row('a','projecto supabase authentication',1),row('b','supabase authentication'),row('c','supabase')];
  assert.deepEqual(associate(records,['projecto']),[]);
  assert.deepEqual(associate([row('a','resolve supabase',1),row('b','supabase')],['resolve']),[]);
});
test('no recursive association and no combination of separate seed terms',()=>{
  const records=[row('a','resolve supabase authentication',1),row('b','resolve react typescript',1),row('c','supabase react'),row('d','supabase authentication tabelas'),row('e','authentication tabelas')];
  assert.deepEqual(associate(records,['resolve']).map(x=>x.sessionId),['d']);
});
test('common tokens cannot become anchors and output is bounded',()=>{
  const common=[row('a','resolve comum outra',1),...Array.from({length:12},(_,i)=>row('x'+i,'comum outra'))];
  assert.deepEqual(associate(common,['resolve']),[]);
  const records=[row('a','resolve alpha bravo charlie delta echo foxtrot golf hotel',1),row('b','alpha bravo'),row('c','charlie delta'),row('d','echo foxtrot'),row('e','golf hotel')];
  assert.equal(associate(records,['resolve']).length,3);
});
