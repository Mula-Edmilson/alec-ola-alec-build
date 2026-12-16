import test from 'node:test';
import assert from 'node:assert/strict';
import {replaceReviewed,replacements} from './runtime-repair.mjs';
test('runtime repairs retain explicit checked anchors and fail closed',()=>{
 assert.equal(replacements.length,3);
 for(const p of replacements){assert.equal(replaceReviewed(p.from,p),p.to);assert.throws(()=>replaceReviewed('',p),/runtime_repair_anchor/);}
 const speech=replacements[0].to;
 assert.match(speech,/m === P\.freeModel/);assert.match(speech,/model = m; if \(key\) \{ stopAll\(\); warm\(\); \}/);
});
