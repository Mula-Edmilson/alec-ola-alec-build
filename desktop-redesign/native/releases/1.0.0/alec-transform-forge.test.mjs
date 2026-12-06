import assert from 'node:assert/strict';
import {test} from 'node:test';
import {forgeTransform,assertForgeSeparation} from './alec-transform-forge.mjs';
const fixture=(input,expected)=>({input:JSON.stringify([input]),expected:JSON.stringify([expected])});
const training=[fixture({name:' Ana ',amount:'2.5',first:'A',last:'B'},{name:'ANA',total:2.5,label:'A B'}),fixture({name:' b ',amount:'-3',first:'C',last:'D'},{name:'B',total:-3,label:'C D'})];
test('synthesizes a new program from examples without hardcoded expected outputs',()=>{
  const result=forgeTransform(training);
  assert.equal(result.trainingRows,2);assert.ok(result.attempts<=4096);
  const source=JSON.parse(result.source),cols=Object.fromEntries(source.columns.map(c=>[c.name,c.expr]));
  assert.deepEqual(cols.name,{op:'upper',arg:{op:'trim',arg:{op:'field',name:'name'}}});
  assert.deepEqual(cols.total,{op:'number',arg:{op:'field',name:'amount'}});
  assert.deepEqual(cols.label,{op:'concat',args:[{op:'field',name:'first'},{op:'literal',value:' '},{op:'field',name:'last'}]});
  assert.equal(forgeTransform(training).source,result.source);
});
test('rejects ambiguous shape, repeated training, prototype fields and impossible program',()=>{
  assert.throws(()=>forgeTransform([training[0],training[0]]),/duplicate_training/);
  assert.throws(()=>forgeTransform([training[0],fixture({name:'x'},{other:'y'})]),/training_shape/);
  assert.throws(()=>forgeTransform([fixture({name:'x'},{name:'z'}),fixture({name:'y'},{name:'q'})]),/no_program/);
  assert.throws(()=>forgeTransform([{input:'[{"__proto__":"x"}]',expected:'[{"name":"x"}]'},training[1]]),/invalid_training/);
  assert.throws(()=>forgeTransform([training[0]]),/training_required/);
});
test('independent fixtures cannot repeat a training row even with reordered fields',()=>{
  assert.throws(()=>assertForgeSeparation(training,[fixture({last:'B',first:'A',amount:'2.5',name:' Ana '},{name:'ANA'})]),/training_gate_overlap/);
  assert.doesNotThrow(()=>assertForgeSeparation(training,[fixture({name:' C ',amount:'4',first:'E',last:'F'},{name:'C'})]));
});
