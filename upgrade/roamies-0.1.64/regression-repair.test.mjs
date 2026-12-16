import test from 'node:test';import assert from 'node:assert/strict';
import {patches,applyReviewedChanges} from './regression-repair.mjs';
test('reviewed patches target only failing test fixtures and retain fail-closed anchors',()=>{
 assert.ok(patches.length>=20);
 assert.ok(patches.every(p=>p.path.startsWith('showcase/tauri/sidecar/test/')));
 for(const p of patches){assert.equal(applyReviewedChanges(p.from,[p]),p.to);assert.throws(()=>applyReviewedChanges('',[p]),/regression_anchor_changed/);}
});
