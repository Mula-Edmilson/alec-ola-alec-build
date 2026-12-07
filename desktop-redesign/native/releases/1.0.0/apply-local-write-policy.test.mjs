import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {mkdtemp,readFile,writeFile,readdir,rm,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {applyLocalWritePolicy} from './apply-local-write-policy.mjs';

const original=readFileSync(new URL('../../alec-folder-access.mjs',import.meta.url),'utf8').replace(/\r\n/g,'\n');

test('actual pinned local access source transforms identically on LF, CRLF and BOM',()=>{
  const expected=applyLocalWritePolicy(original);
  assert.equal(applyLocalWritePolicy(original.replace(/\n/g,'\r\n')),expected);
  assert.equal(applyLocalWritePolicy('\uFEFF'+original.replace(/\n/g,'\r\n')),expected);
  assert.equal(expected.includes('enabled=()=>true'),true);
  assert.equal(expected.split('if(write&&!enabled())throw Error("permission_revoked");').length,2);
  assert.equal(expected.split('if(!enabled())throw Error("permission_revoked");').length,2);
  assert.throws(()=>applyLocalWritePolicy(original.replace('const file=write?destination(value)','const file=write?unexpected(value)')),/Unexpected ALEC local write policy integration point/);
  assert.throws(()=>applyLocalWritePolicy(expected),/Unexpected ALEC local write policy integration point/);
});

test('transformed real local writer preserves full local read/write when enabled and refuses writes when disabled',async t=>{
  const root=await mkdtemp(join(tmpdir(),'alec-policy-real-'));t.after(()=>rm(root,{recursive:true,force:true}));
  const url='data:text/javascript;base64,'+Buffer.from(applyLocalWritePolicy(original.replace(/\n/g,'\r\n'))).toString('base64');
  const {createDesktopFileAccess}=await import(url);
  let enabled=true,local=true;
  const access=createDesktopFileAccess({local:()=>local,enabled:()=>enabled});
  const dest=join(root,'note.txt'),absent=join(root,'absent.txt');
  await writeFile(dest,'initial');
  assert.equal((await access.writeFile(dest,Buffer.from('verified'))).verified,true);
  assert.equal(await readFile(dest,'utf8'),'verified');
  enabled=false;
  await assert.rejects(access.writeFile(dest,Buffer.from('denied')),/permission_revoked/);
  await assert.rejects(access.writeDocument(absent,Buffer.from('denied')),/permission_revoked/);
  await assert.rejects(stat(absent),{code:'ENOENT'});
  assert.equal((await access.readBytes(dest,0,32)).base64,Buffer.from('verified').toString('base64'));
  assert.equal(await readFile(dest,'utf8'),'verified');
  assert.deepEqual(await readdir(root),['note.txt']);
  enabled=true;local=false;
  await assert.rejects(access.writeFile(dest,Buffer.from('remote')),/permission_revoked/);
  assert.equal(await readFile(dest,'utf8'),'verified');
});

test('revocation before publication leaves existing file unchanged and no temporary files',async t=>{
  const root=await mkdtemp(join(tmpdir(),'alec-policy-revoke-'));t.after(()=>rm(root,{recursive:true,force:true}));
  const {createDesktopFileAccess}=await import('data:text/javascript;base64,'+Buffer.from(applyLocalWritePolicy(original)).toString('base64'));
  const dest=join(root,'note.txt');await writeFile(dest,'original');
  let checks=0;
  const access=createDesktopFileAccess({local:()=>true,enabled:()=>++checks===1});
  await assert.rejects(access.writeFile(dest,Buffer.from('never publish')),/permission_revoked/);
  assert.ok(checks>=2);
  assert.equal(await readFile(dest,'utf8'),'original');
  assert.deepEqual(await readdir(root),['note.txt']);
});
