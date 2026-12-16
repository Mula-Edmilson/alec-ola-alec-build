import test from 'node:test';
import assert from 'node:assert/strict';
import {reconcileCore} from './core.mjs';
import {reconcilePanel} from './panel.mjs';
import {extendPanelPolicy} from './upgrade-guards.mjs';
const fixture='<<<<<<< HEAD\nchanged\n||||||| base\nold\n=======\nnew\n>>>>>>> upstream\n';
test('remaining adapters reject changed source and unknown paths',()=>{
 assert.equal(reconcileCore('showcase/tauri/sidecar/sidekick.mjs',fixture),null);
 assert.equal(reconcilePanel('showcase/panel/panel.js',fixture),null);
 assert.equal(reconcileCore('unexpected',fixture),null);
 assert.equal(reconcilePanel('unexpected',fixture),null);
});
test('panel policy additions are exact and refuse ambiguous input',()=>{
 const source="const panelConfigActions=new Set(['alec_mcp_diagnose','alec_mcp_credential']);\nconst inheritedPanelActions=new Set(['alec_update_install','alec_update_now','alec_skill_approve','panel_local_add',]);";
 const next=extendPanelPolicy(source);
 assert.match(next,/'alec_mcp_credential','panel_local_models','panel_fishvoice'/);
 assert.match(next,/'panel_local_add','panel_local_models','panel_fishvoice','panel_ask'/);
 assert.throws(()=>extendPanelPolicy(next));
 assert.throws(()=>extendPanelPolicy(''));
});
