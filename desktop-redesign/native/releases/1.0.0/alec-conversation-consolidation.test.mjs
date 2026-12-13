import test from 'node:test';
import assert from 'node:assert/strict';
import { consolidateConversationEvidence as consolidate } from './alec-conversation-consolidation.mjs';
const row=(id,user,assistant,at,extra={})=>({sessionId:id,user,assistant,sessionStartedAt:at,sessionLastActiveAt:at,...extra});
test('consolidates repeated evidence across distinct sessions',()=>{const rows=consolidate([row('a','Prefiro azul','Confirmado',1),row('b','Prefiro azul','Confirmado',2)]);assert.equal(rows.length,1);assert.equal(rows[0].repeatedEvidence.distinctSessions,2);assert.equal(rows[0].repeatedEvidence.latestSessionLastActiveAt,2);});
test('preserves contradictions and changed responses',()=>{assert.equal(consolidate([row('a','Prefiro azul','Confirmado',1),row('b','Não prefiro azul','Confirmado',2),row('c','Prefiro azul','Proposta',3)]).length,3);});
test('does not inflate count for repeated copies within one session and prefers direct evidence',()=>{const rows=consolidate([row('a','X','Y',1,{association:{kind:'related'}}),row('a','X','Y',1)]);assert.equal(rows.length,1);assert.equal(rows[0].association,undefined);assert.equal(rows[0].repeatedEvidence,undefined);});
test('bounds displayed sources while retaining count',()=>{const rows=consolidate(Array.from({length:8},(_,i)=>row('s'+i,'X','Y',i)));assert.equal(rows[0].repeatedEvidence.sources.length,3);assert.equal(rows[0].repeatedEvidence.distinctSessions,8);});
test('same session id cannot inflate evidence when session bounds change',()=>{const rows=consolidate([row('a','X','Y',1),row('a','X','Y',2)]);assert.equal(rows[0].repeatedEvidence,undefined);});
