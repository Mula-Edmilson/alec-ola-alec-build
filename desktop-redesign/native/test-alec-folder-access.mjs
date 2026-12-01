import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createFolderAccess} from './alec-folder-access.mjs';
const run=(fn)=>{const dir=fs.mkdtempSync(path.join(process.cwd(),'alec-access-test-'));try{const work=path.join(dir,'work'),other=path.join(dir,'other'),home=path.join(dir,'home');for(const x of [work,other,home])fs.mkdirSync(x);let local=true,enabled=true;const opts={file:path.join(dir,'grants.json'),home,local:()=>local,enabled:()=>enabled,checkRead:()=>({level:'safe'}),checkWrite:()=>({level:'safe'})};fn({dir,work,other,opts,access:createFolderAccess(opts),local:v=>local=v,enable:v=>enabled=v});}finally{fs.rmSync(dir,{recursive:true,force:true});}};
test('explicit grant persists, scoped edit works, revocation and remote isolation',()=>run(({work,other,opts,access,local,enable})=>{
 const f=path.join(work,'note.txt');assert.equal(access.write(f,'a'),null);access.grant(work);assert.match(access.write(f,'a'),/Wrote/);assert.equal(fs.readFileSync(f,'utf8'),'a');assert.match(access.write(f,'b'),/Wrote/);assert.equal(fs.readFileSync(f,'utf8'),'b');
 assert.equal(access.write(path.join(other,'note.txt'),'x'),null);local(false);assert.equal(access.write(f,'x'),null);assert.throws(()=>access.grant(other));local(true);enable(false);assert.equal(access.write(f,'x'),null);enable(true);
 const next=createFolderAccess(opts);assert.deepEqual(next.snapshot().roots,[work]);next.revoke(work);assert.equal(next.write(f,'x'),null);assert.equal(fs.readFileSync(f,'utf8'),'b');
}));
test('protected, traversal, binary, symlink and hardlink cases',()=>run(({work,other,access})=>{
 access.grant(work);assert.throws(()=>access.grant(path.parse(work).root));assert.throws(()=>access.write(path.join(work,'.env'),'x'));assert.throws(()=>access.write(path.join(work,'bad.exe'),'x'));assert.throws(()=>access.write(work+path.sep+'..'+path.sep+'work'+path.sep+'note.txt','x'));assert.throws(()=>access.write(path.join(work,'missing','x.txt'),'x'));
 const binary=path.join(work,'b.txt');fs.writeFileSync(binary,Buffer.from([0,255]));assert.throws(()=>access.write(binary,'x'));
 const outside=path.join(other,'outside.txt');fs.writeFileSync(outside,'safe');const hard=path.join(work,'hard.txt');fs.linkSync(outside,hard);assert.throws(()=>access.write(hard,'x'));
 const link=path.join(work,'link');fs.symlinkSync(other,link,process.platform==='win32'?'junction':'dir');assert.throws(()=>access.write(path.join(link,'outside.txt'),'x'));assert.equal(fs.readFileSync(outside,'utf8'),'safe');
}));
test('native deny wins and corrupt grants fail closed',()=>run(({dir,work,opts,access})=>{
 access.grant(work);const blocked=createFolderAccess({...opts,checkWrite:()=>({level:'block'})});assert.throws(()=>blocked.write(path.join(work,'x.txt'),'x'));fs.writeFileSync(opts.file,'not json');const invalid=createFolderAccess(opts);assert.equal(invalid.snapshot().fault,true);assert.equal(invalid.write(path.join(work,'x.txt'),'x'),null);assert.throws(()=>invalid.grant(work));
}));

test('actual pinned native safety permits scoped edits and retains its original external-write block',{skip:!fs.existsSync(path.resolve('upstream/showcase/tauri/sidecar/safety.mjs'))},async()=>{
 const {pathToFileURL}=await import('node:url');
 const {checkRead,checkWrite}=await import(pathToFileURL(path.resolve('upstream/showcase/tauri/sidecar/safety.mjs')).href);
 run(({work,other,opts})=>{
  const f=path.join(work,'note.txt');assert.equal(checkWrite(f,opts.home,{exists:false}).level,'block');
  const access=createFolderAccess({...opts,checkRead,checkWrite});access.grant(work);assert.match(access.write(f,'Olá'),/Wrote/);assert.match(access.write(f,'Texto revisto'),/Wrote/);assert.equal(fs.readFileSync(f,'utf8'),'Texto revisto');assert.equal(access.write(path.join(other,'x.txt'),'x'),null);assert.throws(()=>access.write(path.join(work,'.ENV'),'x'));access.revoke(work);assert.equal(access.write(f,'x'),null);assert.equal(checkWrite(f,opts.home,{exists:true}).level,'block');
 });
});
