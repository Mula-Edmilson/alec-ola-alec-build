import test from 'node:test';import assert from 'node:assert/strict';
import {reconcileReviewedHunks} from './reviewed-hunks.mjs';
test('unreviewed behavior or changed conflict is never selected',()=>{
 assert.equal(reconcileReviewedHunks('showcase/tauri/sidecar/sidekick.mjs','a'),null);
 assert.equal(reconcileReviewedHunks('showcase/tauri/sidecar/local.mjs','<<<<<<< HEAD\nfoo\n||||||| base\nbar\n=======\nbaz\n>>>>>>> next\n'),null);
});
test('only reviewed version conflict preserves ALEC version',()=>{
 const s='name = "roamies"\n<<<<<<< HEAD\nversion = "1.0.0"\n||||||| base\nversion = "0.1.51"\n=======\nversion = "0.1.64"\n>>>>>>> next\n';
 assert.equal(reconcileReviewedHunks('showcase/tauri/src-tauri/Cargo.lock',s).text,'name = "roamies"\nversion = "1.0.0"\n');
 assert.equal(reconcileReviewedHunks('showcase/tauri/src-tauri/Cargo.lock',s.replace('0.1.64','0.1.65')),null);
});
