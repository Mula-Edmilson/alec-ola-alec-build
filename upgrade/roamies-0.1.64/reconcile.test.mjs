import test from 'node:test';import assert from 'node:assert/strict';
import {mergeJson,palette,reconcileKnown} from './reconcile.mjs';
test('independent nested changes preserve both; overlapping behavioral edits stay blocked',()=>{
 const b={name:'a',deps:{old:'1',x:'1'}},o={name:'a',deps:{old:'1',x:'1',alec:'2'}},t={name:'a',deps:{x:'2',gmail:'8'}};
 const r=mergeJson(b,o,t);assert.deepEqual(JSON.parse(JSON.stringify(r.value)),{name:'a',deps:{x:'2',alec:'2',gmail:'8'}});assert.deepEqual(r.conflicts,[]);
 assert.deepEqual(mergeJson({x:1},{x:2},{x:3}).conflicts,['x']);
 assert.equal(reconcileKnown('showcase/tauri/sidecar/sidekick.mjs',{base:'a',ours:'b',theirs:'c'}),null);
});
test('palette-only collisions retain upstream behavior and ALEC colors',()=>{
 const base="const c='#78ffe2';\nfunction f(){return 1;}\n";
 const ours=palette(base),theirs="const c='#78ffe2';\nfunction f(){return 2;}\n";
 const r=reconcileKnown('showcase/roamies/agent.js',{base,ours,theirs});
 assert.equal(r.text,palette(theirs));assert.match(r.text,/return 2/);
 const x=reconcileKnown('showcase/roamies/agent.js',{base,ours:ours.replace('return 1','return 3'),theirs});
 assert.equal(x,null);
});
test('Tauri identity and disabled updater are retained while independent upstream settings merge',()=>{
 const b={version:'0.1.51',identifier:'com.kenkai.roamies',bundle:{createUpdaterArtifacts:true},plugins:{updater:{pubkey:'upstream'}}};
 const o={version:'1.0.0',identifier:'com.digitalreachout.alec',bundle:{createUpdaterArtifacts:false},plugins:{updater:{pubkey:''}}};
 const t={...b,version:'0.1.64',app:{newFlag:true}};
 const r=JSON.parse(reconcileKnown('showcase/tauri/src-tauri/tauri.conf.json',{base:JSON.stringify(b),ours:JSON.stringify(o),theirs:JSON.stringify(t)}).text);
 assert.equal(r.version,'1.0.0');assert.equal(r.identifier,o.identifier);assert.equal(r.bundle.createUpdaterArtifacts,false);assert.equal(r.app.newFlag,true);
});
