import assert from 'node:assert/strict';
import {test} from 'node:test';
import {repairTransform} from './alec-transform-repair.mjs';
import {compileTransform} from './alec-transform-runtime.mjs';
const field={op:'field',name:'name'};
const program=expr=>JSON.stringify({version:1,columns:[{name:'name',expr}]});
const fixture=(a,b)=>({input:JSON.stringify([{name:a}]),expected:JSON.stringify([{name:b}])});
const gate=[fixture(' a ','a'),fixture('b ','b')],trial=[fixture(' c','c'),fixture(' d ','d')];
test('locates and repairs missing trim without changing the independent regression',()=>{
  const before=JSON.stringify([gate,trial]);
  const fixed=repairTransform(program(field),gate,trial);
  assert.equal(fixed.changed,true);assert.ok(fixed.attempts<=48);
  assert.equal(compileTransform(fixed.source).run('[{"name":" Mula "}]'),'[{"name":"Mula"}]');
  assert.equal(JSON.stringify([gate,trial]),before);
  assert.equal(repairTransform(fixed.source,gate,trial).changed,false);
});
test('held-out mismatch blocks repair and cannot be optimized away',()=>{
  assert.throws(()=>repairTransform(program(field),gate,[fixture(' c','WRONG'),trial[1]]),/trial_rejected/);
});
test('never repairs unknown operations or accepts unavailable solutions',()=>{
  assert.throws(()=>repairTransform(program({op:'fetch'}),gate,trial),/unknown_operation/);
  assert.throws(()=>repairTransform(program(field),[fixture('a','not-a'),fixture('b','not-b')],trial),/repair_not_found|budget_exhausted/);
});
