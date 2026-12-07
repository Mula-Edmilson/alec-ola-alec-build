import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {prepareInternal100,writeInternalReceipt} from './prepare-internal-100.mjs';
function fixture(t){
 const root=mkdtempSync(join(tmpdir(),'alec-internal-build-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const dir=join(root,'showcase','tauri'),cfg=join(dir,'src-tauri','tauri.conf.json'),side=join(dir,'sidecar','sidekick.mjs');
 mkdirSync(join(dir,'src-tauri','src'),{recursive:true});mkdirSync(join(dir,'sidecar'));
 writeFileSync(cfg,JSON.stringify({version:'0.8.5',identifier:'com.alec.fixture',bundle:{createUpdaterArtifacts:false},plugins:{updater:{pubkey:''}}}));
 writeFileSync(side,'const VERSION = "0.8.5";\nconst ALEC_SIGNED_UPDATE = false;\n');
 writeFileSync(join(dir,'src-tauri','src','main.rs'),'const ALEC_SIGNED_UPDATE: bool = false;');
 for(const file of ['Cargo.toml','Cargo.lock'])writeFileSync(join(dir,'src-tauri',file),'name = "roamies"\r\nversion = "0.1.51"\r\n');
 return {root,dir,cfg,side};
}
test('stamps actual application version and preserves package identity and disabled updater',t=>{
 const f=fixture(t);assert.equal(prepareInternal100(f.root).version,'1.0.0');
 const cfg=JSON.parse(readFileSync(f.cfg,'utf8'));assert.equal(cfg.version,'1.0.0');assert.equal(cfg.identifier,'com.alec.fixture');assert.equal(cfg.bundle.createUpdaterArtifacts,false);
 assert.match(readFileSync(f.side,'utf8'),/VERSION = "1\.0\.0"/);
 for(const file of ['Cargo.toml','Cargo.lock'])assert.match(readFileSync(join(f.dir,'src-tauri',file),'utf8'),/version = "1\.0\.0"/);
 assert.throws(()=>prepareInternal100(f.root),/unexpected_base_version/);
});
test('rejects unexpected generated source or an enabled updater before any version change',t=>{
 const f=fixture(t),before=readFileSync(f.cfg,'utf8');
 writeFileSync(f.side,'const VERSION = "0.8.5";\nconst ALEC_SIGNED_UPDATE = true;');
 assert.throws(()=>prepareInternal100(f.root),/disabled_updater/);
 assert.equal(readFileSync(f.cfg,'utf8'),before);
});
test('receipt verifies actual bytes and refuses updater manifests, incorrect hashes and old installed version',t=>{
 const f=fixture(t),asset='ALEC-Desktop-1.0.0-INTERNAL-x64-setup.exe',bytes=Buffer.alloc(128);bytes.write('MZ');
 writeFileSync(join(f.root,asset),bytes);
 const hash=createHash('sha256').update(bytes).digest('hex'),shaFile=join(f.root,'SHA256.txt');
 const identity={commit:'a'.repeat(40),runId:'1',installedVersion:'1.0.0'};
 writeFileSync(shaFile,'wrong');assert.throws(()=>writeInternalReceipt(f.root,identity),/hash_mismatch/);
 writeFileSync(shaFile,hash+'  '+asset+'\n');
 assert.throws(()=>writeInternalReceipt(f.root,{...identity,installedVersion:'0.8.5'}),/invalid_internal_receipt_identity/);
 writeFileSync(join(f.root,'latest.json'),'{}');assert.throws(()=>writeInternalReceipt(f.root,identity),/signed_payload_forbidden/);
 rmSync(join(f.root,'latest.json'));const receipt=writeInternalReceipt(f.root,identity);
 assert.equal(receipt.sha256,hash);assert.equal(receipt.releaseAuthorized,false);
});
