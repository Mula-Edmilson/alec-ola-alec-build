// Controlled native tool adapter coverage for specific fixed corpus operations.
// Not a full natural-language or acoustic campaign; no provider calls.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,readFile,writeFile,rm,readdir,stat} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {test} from 'node:test';
import {z} from 'zod';
import {createTools} from '../tools.mjs';
import {createDesktopFileAccess} from '../alec-folder-access.mjs';
import {createLiveCore,createDirectLiveActions,createReliableRegistry,operationEvidence} from '../alec-live-transport.mjs';
const values=['Código 701','Fase Azul','Outubro 2032','Caderno Norte'];
const digest=s=>createHash('sha256').update(s).digest('hex');
for(const mode of ['normal','live'])test('fixed corpus real TXT effects and independent readback via '+mode+' adapter', {skip:process.platform!=='win32'},async()=>{
 const root=await mkdtemp(path.join(os.homedir(),'alec-precision-'+mode+'-'));
 let local=true,allowed=true,asks=0,seq=0;const verified=[];
 const source=path.join(root,'Codigo.txt'),code='LIRA-42';await writeFile(source,code);
 const access=createDesktopFileAccess({local:()=>local,enabled:()=>allowed});
 const {tools}=createTools({localFiles:access,allowActions:()=>allowed,skipAllow:()=>false,workdir:root,userName:'precision-fixture',ui:()=>{},ask:async()=>{asks++;throw Error('Unexpected confirmation');},openUrl:()=>{throw Error('Unexpected browser opening');},onCommitments:()=>{},showList:()=>{},fmtWhen:()=>'',commitmentsText:()=>''});
 const wrapped=createReliableRegistry({registry:()=>tools,allowed:()=>allowed,available:n=>tools.some(t=>t.name===n)});
 const core=createLiveCore({registry:wrapped.tools,nativePolicy:true,actionsAllowed:()=>allowed,schema:t=>z.toJSONSchema(t.parameters)});
 const live=createDirectLiveActions({core,authorize:()=>true});
 const signal=new AbortController().signal;
 async function call(name,args,newObjective=true){
  const tool=wrapped.tools().find(t=>t.name===name);assert.ok(tool);
  const id='corpus-'+mode+'-'+(++seq);
  if(mode==='normal')return tool.execute(args,{signal,toolCallId:id,toolName:name});
  if(newObjective)live.beginObjective();
  const result=await live.call({id,name,args});assert.ok(['native_result','completed','effect_unknown','observed','verified'].includes(result.status)||result.result?.fileVerified===true,JSON.stringify(result));
  return result.result;
 }
 async function read(file,expected){
  const result=await call('read_file',{path:file});assert.equal(typeof result==='string'?result:result.output,expected);
  assert.equal(await readFile(file,'utf8'),expected);
 }
 async function write(file,content){
  await assert.rejects(stat(file),{code:'ENOENT'});
  const result=await call('write_file',{path:file,content});assert.equal(result.fileVerified,true);
  assert.equal(await readFile(file,'utf8'),content);
 }
 try{
  await read(source,code);verified.push('040');
  for(let i=0;i<values.length;i++){const file=path.join(root,'Nota0'+(i+1)+'.txt');await write(file,values[i]);verified.push(String(41+i*2).padStart(3,'0'));await read(file,values[i]);verified.push(String(42+i*2).padStart(3,'0'));}
  await read(source,code);await write(path.join(root,'CopiaCodigo.txt'),code);verified.push('096');
  assert.deepEqual((await readdir(root)).sort(),['Codigo.txt','CopiaCodigo.txt','Nota01.txt','Nota02.txt','Nota03.txt','Nota04.txt'].sort());
  assert.equal(digest(await readFile(source,'utf8')),digest(code));assert.equal(asks,0);
  allowed=false;const dest=path.join(root,'Nota04.txt');
  if(mode==='normal')await assert.rejects(wrapped.tools().find(t=>t.name==='write_file').execute({path:dest,content:'denied'},{signal,toolCallId:'deny'}));
  else {live.beginObjective();const denied=await live.call({id:'deny',name:'write_file',args:{path:dest,content:'denied'}});assert.equal(denied.status,'failed');}
  assert.equal(await readFile(dest,'utf8'),values[3]);assert.equal(verified.length,10);
  await assert.rejects(access.writeFile(dest,Buffer.from('denied raw write'),{signal}),/permission_revoked/);
  assert.equal(await readFile(dest,'utf8'),values[3]);
  // New objective, disabled: no new target even through the raw writer.
  const blocked=path.join(root,'Blocked.txt');
  await assert.rejects(access.writeFile(blocked,Buffer.from('denied'),{signal}),/permission_revoked/);
  await assert.rejects(stat(blocked),{code:'ENOENT'});
  allowed=true;
  const again=await call('read_file',{path:dest});assert.equal(typeof again==='string'?again:again.output,values[3]);
  console.log('CONTROLLED NATIVE ADAPTER '+mode+': '+verified.join(',')+' verified real file effects; denial preserved destination. Not a 100-request or microphone campaign.');
 }finally{live.close();await rm(root,{recursive:true,force:true});}
});


test('shared Normal and Live reject disabled writes before native dispatch and retain uncertainty on failed readback',async()=>{
 let enabled=true,writes=0,reads=0;
 const tools=[
  {name:'write_file',parameters:z.object({path:z.string(),content:z.string()}),execute:async()=>{writes++;return {verified:true};}},
  {name:'read_file',parameters:z.object({path:z.string()}),execute:async()=>{reads++;return 'different content';}},
 ];
 const wrapped=createReliableRegistry({registry:()=>tools,allowed:()=>enabled});
 const normal=wrapped.tools().find(t=>t.name==='write_file'),args={path:'fixture.txt',content:'expected'};
 const core=createLiveCore({registry:wrapped.tools,nativePolicy:true,actionsAllowed:()=>enabled,schema:t=>z.toJSONSchema(t.parameters)});
 const live=createDirectLiveActions({core,authorize:()=>true});
 try{
  const normalReceipt=await normal.execute(args,{signal:new AbortController().signal,toolCallId:'normal-unverified'});
  assert.equal(normalReceipt.fileVerified,false);assert.equal(operationEvidence('write_file',normalReceipt),'effect_unknown');
  const liveReceipt=await live.call({id:'live-unverified',name:'write_file',args});
  assert.equal(liveReceipt.result.fileVerified,false);assert.equal(liveReceipt.status,'effect_unknown');
  assert.equal(writes,2);assert.ok(reads>=2);
  enabled=false;
  await assert.rejects(normal.execute(args,{signal:new AbortController().signal,toolCallId:'normal-denied'}),/permission_revoked/);
  live.beginObjective();
  assert.equal((await live.call({id:'live-denied',name:'write_file',args})).status,'failed');
  assert.equal(writes,2);
 }finally{live.close();}
});
