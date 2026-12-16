import test from 'node:test';
import assert from 'node:assert/strict';
import {replaceReviewed,replacements} from './runtime-repair.mjs';
test('runtime repairs retain explicit checked anchors and fail closed',()=>{
 assert.equal(replacements.length,7);
 for(const p of replacements){assert.equal(replaceReviewed(p.from,p),p.to);assert.throws(()=>replaceReviewed('',p),/runtime_repair_anchor/);}
 const speech=replacements[0].to;
 assert.match(speech,/m === P\.freeModel/);assert.match(speech,/model = m; if \(key\) \{ stopAll\(\); warm\(\); \}/);
});

test('new repairs preserve bounded guidance and use measured page navigation',()=>{
 const memory=replacements.find(p=>p.rule==='restore_memory_search_with_measured_pagination');
 assert.match(memory.to,/f\.length > 0/);assert.doesNotMatch(memory.to,/ui\.per/);
 const guide=replacements.find(p=>p.rule==='keep_lite_context_compact_with_full_manual_available_as_tool');
 assert.match(guide.to,/call about_roamies/);assert.ok(guide.to.length<220);
});
