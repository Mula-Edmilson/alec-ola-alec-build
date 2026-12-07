import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,rmSync,symlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,parse} from 'node:path';
import {validateBridgeProtectedRoots} from '../../alec-bridge-supervisor.mjs';
test('Bridge cannot authorize protected Guardian paths, ancestors or drive root',t=>{
 const root=mkdtempSync(join(tmpdir(),'alec-bridge-roots-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const guardian=join(root,'guardian'),client=join(guardian,'client'),ordinary=join(root,'ordinary');
 mkdirSync(client,{recursive:true});mkdirSync(ordinary);
 assert.doesNotThrow(()=>validateBridgeProtectedRoots([ordinary],[guardian]));
 for(const denied of [root,guardian,client,parse(root).root])assert.throws(()=>validateBridgeProtectedRoots([denied],[guardian]),/protegida/);
 assert.throws(()=>validateBridgeProtectedRoots([ordinary],[join(ordinary,'future-secret')]),/protegida/);
});
test('real junction or directory symlink cannot hide protected Guardian client root',t=>{
 const root=mkdtempSync(join(tmpdir(),'alec-bridge-junction-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const guardian=join(root,'guardian'),client=join(guardian,'client'),alias=join(root,'alias');
 mkdirSync(client,{recursive:true});
 symlinkSync(client,alias,process.platform==='win32'?'junction':'dir');
 assert.throws(()=>validateBridgeProtectedRoots([alias],[guardian]),/protegida/);
});
