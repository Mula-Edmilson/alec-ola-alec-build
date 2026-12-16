import test from 'node:test';
import assert from 'node:assert/strict';
import {replaceReviewed,replacements} from './runtime-repair.mjs';
test('runtime repairs retain explicit checked anchors and fail closed',()=>{
 assert.equal(replacements.length,11);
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

test('shortcut controls and Fish voice choices retain accessibility and no automatic paid fallback',()=>{
 const rule=name=>replacements.find(p=>p.rule===name).to;
 assert.match(rule('restore_accessible_voice_shortcut_chords'),/shortcutPicks\('Teclas de voz', 'talk', sc\.talk\)/);
 assert.match(rule('restore_accessible_typing_shortcut_chords'),/shortcutPicks\('Teclas para escrever', 'write'/);
 assert.match(rule('show_fish_price_once_in_accessible_tooltip'),/\.trim\(\)\]\)\), null\)/);
 const options=new Function('state',rule('offer_only_strictly_cheaper_paid_long_reply_models')+'return cheaper.map(c=>c.id);');
 const fishModels=[{id:'free',perM:0},{id:'premium',perM:30},{id:'standard',perM:12}];
 assert.deepEqual(options({fishModels,fishModel:'free'}),[]);
 assert.deepEqual(options({fishModels,fishModel:'premium'}),['standard']);
 assert.deepEqual(options({fishModels,fishModel:'standard'}),[]);
 assert.deepEqual(options({fishModels,fishModel:'unknown'}),[]);
});
