import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fingerprint,loadSigmaToken,createSigmaSupervisor} from './alec-sigma-supervisor.mjs';
test('token stored protected and reused',async()=>{const dir=await fs.mkdtemp(path.join(os.tmpdir(),'alec-sigma-'));try{const protect=async(mode,v)=>mode==='protect'?Buffer.from(v).toString('base64'):Buffer.from(v,'base64').toString();const token=await loadSigmaToken(dir,protect);assert.match(token,/^[a-f0-9]{64}$/);assert.equal(await loadSigmaToken(dir,protect),token);assert.ok(!(await fs.readFile(path.join(dir,'sigma-token.dpapi'),'utf8')).includes(token));}finally{await fs.rm(dir,{recursive:true,force:true});}});
test('never stores plaintext or silently replaces corrupt token',async()=>{const dir=await fs.mkdtemp(path.join(os.tmpdir(),'alec-sigma-'));try{await assert.rejects(loadSigmaToken(dir,async(_,v)=>v),/Protecção/);await fs.writeFile(path.join(dir,'sigma-token.dpapi'),'corrupt');await assert.rejects(loadSigmaToken(dir,async()=>''),/indisponível/);assert.equal(await fs.readFile(path.join(dir,'sigma-token.dpapi'),'utf8'),'corrupt');}finally{await fs.rm(dir,{recursive:true,force:true});}});
test('fingerprint detects changes',async()=>{const dir=await fs.mkdtemp(path.join(os.tmpdir(),'alec-sigma-'));try{const f=path.join(dir,'x');await fs.writeFile(f,'a');const a=await fingerprint(f);await fs.writeFile(f,'b');assert.notEqual(await fingerprint(f),a);}finally{await fs.rm(dir,{recursive:true,force:true});}});
test('existing authenticated service must match scope; no process launched',async()=>{const s={exe:'C:\\Sigma\\sigma-file-manager.exe',roots:['C:\\Projects'],sha256:'a'.repeat(64)};const token='b'.repeat(64);let calls=0,allowed=true;const supervisor=createSigmaSupervisor({settings:()=>s,enabled:()=>allowed,checkRoot:()=>true,folder:'ignored',loadToken:async()=>token,probe:async()=>({protocol:1,roots:s.roots,indexReady:true}),launch:()=>{calls++;throw Error('unexpected');}});await supervisor.ensure();assert.equal(supervisor.snapshot().phase,'connected');assert.equal(calls,0);allowed=false;supervisor.reset();await assert.rejects(supervisor.ensure(),/Configura/);assert.equal(supervisor.getToken(),null);});
test('mismatched server scope fails closed',async()=>{const s={exe:'C:\\Sigma\\sigma-file-manager.exe',roots:['C:\\Projects'],sha256:'a'.repeat(64)};const supervisor=createSigmaSupervisor({settings:()=>s,enabled:()=>true,checkRoot:()=>true,folder:'ignored',loadToken:async()=>'b'.repeat(64),probe:async()=>({protocol:1,roots:['C:\\Other']}),launch:()=>{throw Error('must not launch');}});await assert.rejects(supervisor.ensure(),/outras permissões/);assert.equal(supervisor.snapshot().phase,'unavailable');});

test('Windows DPAPI protects and reopens a synthetic Sigma credential', { skip: process.platform !== 'win32' }, async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'alec-sigma-dpapi-'));
  try {
    const token = await loadSigmaToken(dir);
    const protectedToken = await fs.readFile(path.join(dir, 'sigma-token.dpapi'), 'utf8');
    assert.match(token, /^[a-f0-9]{64}$/);
    assert.ok(protectedToken && !protectedToken.includes(token));
    assert.equal(await loadSigmaToken(dir), token);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});
