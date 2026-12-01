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

test('explicit local panel approval acknowledges persistence and checks path',()=>run(({work,other,opts,access,local})=>{
 const folder=path.join(work,'Projectos com espaços');fs.mkdirSync(folder);
 const request={type:'alec_folder_grant',folder:'"'+folder.replace(/\\/g,'/')+'"'};
 assert.equal(access.panelRequest(request,{verified:false}),false);assert.equal(access.snapshot().roots.length,0);
 assert.equal(access.panelRequest(request,{verified:true,updating:true}),true);assert.equal(access.snapshot().lastPanel.ok,false);
 assert.equal(access.panelRequest(request,{verified:true}),true);assert.equal(access.snapshot().lastPanel.ok,true);
 assert.deepEqual(createFolderAccess(opts).snapshot().roots,[folder]);
 const f=path.join(folder,'Relatório.pdf');fs.writeFileSync(f,'synthetic');
 assert.equal(access.diagnose(f).authorized,true);fs.writeFileSync(path.join(other,'Relatório.pdf'),'synthetic');assert.equal(access.diagnose(path.join(other,'Relatório.pdf')).code,'folder_not_authorized');
 assert.equal(access.panelRequest({type:'alec_folder_check',folder:other},{verified:true}),true);assert.equal(access.snapshot().lastPanel.ok,false);
 local(false);assert.equal(access.panelRequest({type:'alec_folder_revoke',folder},{verified:true}),true);assert.equal(access.snapshot().lastPanel.ok,false);local(true);
 assert.equal(access.panelRequest({type:'alec_folder_revoke',folder},{verified:true}),true);assert.equal(access.snapshot().lastPanel.ok,true);assert.equal(access.diagnose(f).authorized,false);
}));

test('native picker batch grant is atomic, persistent, deduplicated and local only',()=>run(({work,other,opts,access,local})=>{
 const folder=path.join(work,'Academia de Vinhos');fs.mkdirSync(folder);
 const request={type:'alec_folder_grant_many',folders:[folder,other,folder]};
 assert.equal(access.panelRequest(request,{verified:false}),false);
 assert.deepEqual(access.snapshot().roots,[]);
 assert.equal(access.panelRequest(request,{verified:true,updating:true}),true);
 assert.equal(access.snapshot().lastPanel.ok,false);
 local(false);assert.equal(access.panelRequest(request,{verified:true}),true);assert.equal(access.snapshot().lastPanel.ok,false);local(true);
 for(const invalid of [[],[folder,path.parse(work).root],[folder,path.join(work,'missing')],[folder,42],Array(33).fill(folder)]){
  assert.equal(access.panelRequest({type:'alec_folder_grant_many',folders:invalid},{verified:true}),true);
  assert.equal(access.snapshot().lastPanel.ok,false);assert.deepEqual(access.snapshot().roots,[]);
 }
 assert.equal(access.panelRequest(request,{verified:true}),true);
 assert.equal(access.snapshot().lastPanel.ok,true);
 assert.deepEqual(createFolderAccess(opts).snapshot().roots,[folder,other]);
 assert.equal(access.panelRequest(request,{verified:true}),true);
 assert.deepEqual(access.snapshot().roots,[folder,other]);
 const pdf=path.join(folder,'Relatório.pdf');fs.writeFileSync(pdf,'synthetic');
 assert.equal(access.diagnose(pdf).authorized,true);
 fs.writeFileSync(path.join(work,'outside.pdf'),'synthetic');assert.equal(access.diagnose(path.join(work,'outside.pdf')).code,'folder_not_authorized');
 access.revoke(folder);assert.equal(access.diagnose(pdf).authorized,false);
}));

test('distinct real directories with identical suffixes: exact contextual grant, no guessing, no automatic grant',()=>run(({work,other,opts,local})=>{
 const wrong=path.join(work,'EDMILSON WORKS','ACADEMIA DE VINHOS'),right=path.join(work,'MULA','EDMILSON WORKS','ACADEMIA DE VINHOS');
 fs.mkdirSync(wrong,{recursive:true});fs.mkdirSync(right,{recursive:true});
 const pdf=path.join(right,'Relatório.pdf'),missing=path.join(right,'inexistente.pdf');fs.writeFileSync(pdf,'synthetic');
 let notified=[];const access=createFolderAccess({...opts,onBlocked:r=>notified.push(r)});
 access.grant(wrong);
 assert.equal(access.diagnose(missing).code,'document_not_found');assert.equal(access.snapshot().pending,null);assert.equal(notified.length,0);
 const denied=access.diagnose(pdf);assert.equal(denied.code,'folder_not_authorized');assert.equal(denied.folder,right);
 const request=access.snapshot().pending;assert.equal(request.path,pdf);assert.equal(request.folder,right);assert.equal(request.id,denied.requestId);
 assert.equal(access.diagnose(pdf).requestId,request.id);assert.equal(notified.length,1);assert.deepEqual(access.snapshot().roots,[wrong]);
 const approval={type:'alec_folder_grant_pending',id:request.id,folder:other};
 assert.equal(access.panelRequest(approval,{verified:false}),false);
 local(false);assert.equal(access.snapshot().pending,null);assert.equal(access.panelRequest(approval,{verified:true}),true);assert.equal(access.snapshot().lastPanel.ok,false);local(true);
 assert.equal(access.panelRequest({...approval,id:'wrong'},{verified:true}),true);assert.equal(access.snapshot().lastPanel.ok,false);
 assert.equal(access.panelRequest(approval,{verified:true}),true);assert.equal(access.snapshot().lastPanel.ok,true);
 assert.deepEqual(access.snapshot().roots,[wrong,right]);assert.equal(access.snapshot().pending,null);assert.equal(access.documentPath(pdf),pdf);
 assert.equal(createFolderAccess(opts).documentPath(pdf),pdf);
 assert.equal(access.diagnose(missing).code,'document_not_found');assert.equal(access.snapshot().pending,null);
 access.revoke(right);assert.equal(access.diagnose(pdf).code,'folder_not_authorized');
 const id=access.snapshot().pending.id;fs.unlinkSync(pdf);
 assert.equal(access.panelRequest({type:'alec_folder_grant_pending',id},{verified:true}),true);assert.equal(access.snapshot().lastPanel.ok,false);assert.deepEqual(access.snapshot().roots,[wrong]);
}));
test('contextual decline, output parent validation and no protected path grants',()=>run(({work,other,access,enable})=>{
 const pdf=path.join(other,'file.pdf');fs.writeFileSync(pdf,'x');
 assert.equal(access.diagnose(pdf).code,'folder_not_authorized');
 const id=access.snapshot().pending.id;
 assert.equal(access.panelRequest({type:'alec_folder_dismiss_pending',id},{verified:true}),true);
 assert.equal(access.snapshot().pending,null);assert.deepEqual(access.snapshot().roots,[]);
 assert.equal(access.panelRequest({type:'alec_folder_grant_pending',id},{verified:true}),true);assert.equal(access.snapshot().lastPanel.ok,false);
 assert.equal(access.diagnose(path.join(other,'missing','new.docx'),{write:true}).code,'document_not_found');
 enable(false);assert.equal(access.diagnose(path.join(other,'new.docx'),{write:true}).code,'native_actions_disabled');
 enable(true);assert.equal(access.diagnose(path.join(other,'new.docx'),{write:true}).code,'folder_not_authorized');
 assert.equal(access.snapshot().pending.folder,other);assert.deepEqual(access.snapshot().roots,[]);
}));
