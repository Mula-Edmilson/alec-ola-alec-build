// Real native implementation integration. No external API, personal files or user secrets.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import vm from 'node:vm';
const root=path.resolve(process.argv[2],'showcase/tauri/sidecar');
const {createTools}=await import(pathToFileURL(path.join(root,'tools.mjs')).href);
const {createLiveCore,createUnifiedLiveActions,createDirectLiveActions}=await import(pathToFileURL(path.join(root,'alec-live-transport.mjs')).href);
const dir=await fs.mkdtemp(path.join(os.homedir(),'alec-live-fixture-'));
let allow=true,skip=true,asks=0,duplicate=0;const events=[];
const signal=new AbortController().signal;
try{
 const {tools}=createTools({allowActions:()=>allow,skipAllow:()=>allow&&skip,workdir:dir,userName:'test',ui:()=>{},ask:async()=>{asks++;return 'Allow';},openUrl:()=>{},onCommitments:()=>{},showList:()=>{},fmtWhen:()=>'',commitmentsText:()=>''});
 const core=createLiveCore({registry:()=>tools,nativePolicy:true,actionsAllowed:()=>allow,skipAllow:()=>allow&&skip,confirm:async()=>{duplicate++;return false;},invoke:async(t,args,ctx)=>{events.push(['start',t.name]);try{return await t.execute(args,ctx);}finally{events.push(['end',t.name]);}}});
 const execute=(name,args)=>core.execute(name,args,signal,'fixture-'+events.length);
 const file=path.join(dir,'project.txt');
 await fs.writeFile(file,'original');
 const normal=tools.find(t=>t.name==='list_files');
 const listed=await normal.execute({dir},{signal,toolCallId:'normal'});
 assert.equal((await execute('list_files',{dir})).output,listed);
 assert.equal((await execute('read_file',{path:file})).output,'original');
 assert.equal((await execute('write_file',{path:file,content:'modified'})).fileVerified,true);
 assert.equal(await fs.readFile(file,'utf8'),'modified');
 assert.match((await execute('run_command',{command:'echo ALEC_LIVE_REAL_EXECUTION'})).output,/ALEC_LIVE_REAL_EXECUTION/);
 assert.equal(asks,0);assert.equal(duplicate,0);
 // Native protected paths stay protected even when automatic confirmation is enabled.
 await assert.rejects(execute('read_file',{path:path.join(dir,'.env')}),/Blocked for safety/);
 allow=false;await assert.rejects(execute('write_file',{path:file,content:'blocked'}));assert.equal(await fs.readFile(file,'utf8'),'modified');
 allow=true;skip=false;await execute('write_file',{path:file,content:'reviewed'});assert.equal(asks,1);assert.equal(duplicate,0);
 assert.equal(events.filter(e=>e[0]==='start').length,events.filter(e=>e[0]==='end').length);
 console.log('Legacy low-level native tools regression: read, list, write/readback, command and permissions verified.');
 const directCore=createLiveCore({registry:()=>tools,nativePolicy:true,actionsAllowed:()=>allow,skipAllow:()=>allow&&skip,schema:()=>({type:'object'}),confirm:async()=>false});
 const direct=createDirectLiveActions({core:directCore,authorize:()=>true});
 try{
  const read=await direct.call({id:'real-read',name:'read_file',args:{path:file}});
  assert.equal(read.result.output,'reviewed');
  const result=await direct.call({id:'real-command',name:'run_command',args:{command:'echo ALEC_DIRECT_NATIVE_EXECUTION'}});
  assert.match(result.result.output,/ALEC_DIRECT_NATIVE_EXECUTION/);
  allow=false;
  const denied=await direct.call({id:'real-denied',name:'write_file',args:{path:file,content:'forbidden'}});
  assert.equal(denied.status,'failed');assert.equal(await fs.readFile(file,'utf8'),'reviewed');
 }finally{direct.close();allow=true;}
 console.log('Direct native adapter: actual native read, command and denied write verified.');
 // Test the real prepared channel-to-prompt adapter, with the model loop represented by a deterministic
 // fixture using the same actual native tool objects. No claim of a live Gemini/provider integration test.
 const side=await fs.readFile(path.join(root,'sidekick.mjs'),'utf8');
 const from=side.indexOf('async function alecRunUnifiedGoal(goal,signal){');
 const to=side.indexOf('function alecLiveChanged(items)',from);
 assert.ok(from>=0&&to>from);
 const queued=[];let promptCalls=0;
 const context=vm.createContext({alecLiveLocked:true,alecUnifiedTask:null,busy:false,queued:0,alecLiveCoreInFlight:0,saidCap:null,saidPending:false,alecUnifiedTranscript:[],clearTimeout,holdWake:()=>{},menu:()=>{},alecLiveRecord:()=>{},redact:x=>x});
 vm.runInContext(side.slice(from,to),context);
 context.prompt=async(goal,_image,_note,_byVoice,_news,_listenAfter)=>{
  promptCalls++;assert.equal(goal,'find and read the project file');
  const ctx=context.alecUnifiedTask;assert.ok(ctx);
  try{await normal.execute({dir:path.join(dir,'missing-folder')},{signal:ctx.signal,toolCallId:'first'});}catch{}
  ctx.receipts.push({tool:'list_files',error:true});
  const actual=await tools.find(t=>t.name==='read_file').execute({path:file},{signal:ctx.signal,toolCallId:'second'});
  ctx.receipts.push({tool:'read_file',error:false});
  context.alecUnifiedOutput({kind:'say',text:actual});
 };
 const shared=createUnifiedLiveActions({runGoal:context.alecRunUnifiedGoal,authorize:()=>true,schedule:f=>queued.push(f)});
 const req=shared.call({id:'shared-goal',name:'alec_execute_goal',args:{goal:'find and read the project file'}});
 queued.shift()();let answer;
 for(let i=0;i<100;i++){await new Promise(r=>setTimeout(r,10));answer=shared.call({id:'status'+i,name:'alec_task_status',args:{task_id:req.task_id}});if(answer.state!=='running')break;}
 assert.equal(answer.state,'complete');assert.equal(answer.result.reply,'reviewed');assert.equal(answer.result.tools.length,2);assert.equal(promptCalls,1);assert.equal(context.alecLiveCoreInFlight,0);
 shared.close();console.log('Prepared production goal adapter: one shared prompt invocation, alternative native operation fixture, result and lock release verified.');
}finally{await fs.rm(dir,{recursive:true,force:true});}


// Actual prepared native writer + direct Live transport, with synthetic folder and grant store.
if(await fs.stat(path.join(root,'alec-folder-access.mjs')).then(()=>true,()=>false)){
 const {createFolderAccess}=await import(pathToFileURL(path.join(root,'alec-folder-access.mjs')).href);
 const {checkRead,checkWrite}=await import(pathToFileURL(path.join(root,'safety.mjs')).href);
 const temp=await fs.mkdtemp(path.join(process.cwd(),'alec-native-grant-'));
 const work=path.join(temp,'work');await fs.mkdir(work);
 let local=true,on=true,questions=0;
 try{
  const access=createFolderAccess({file:path.join(temp,'grants.json'),home:os.homedir(),checkRead,checkWrite,local:()=>local,enabled:()=>on});
  const {tools}=createTools({allowActions:()=>on,skipAllow:()=>false,folderWrite:(p,c,ctx)=>access.write(p,c,ctx),workdir:work,userName:'test',ui:()=>{},ask:async()=>{questions++;return 'No';},openUrl:()=>{},onCommitments:()=>{},showList:()=>{},fmtWhen:()=>'',commitmentsText:()=>''});
  const dest=path.join(work,'test.txt'),writer=tools.find(t=>t.name==='write_file');
  access.grant(work);
  await writer.execute({path:dest,content:'normal'},{signal,toolCallId:'scope-normal'});
  const core=createLiveCore({registry:()=>tools,nativePolicy:true,actionsAllowed:()=>on,schema:()=>({type:'object'})});
  const live=createDirectLiveActions({core,authorize:()=>true});
  try{
   const res=await live.call({id:'scope-live',name:'write_file',args:{path:dest,content:'live'}});
   assert.equal(res.result?.fileVerified,true);assert.equal(await fs.readFile(dest,'utf8'),'live');assert.equal(questions,0);
   on=false;const denied=await live.call({id:'scope-off',name:'write_file',args:{path:dest,content:'blocked'}});assert.equal(denied.status,'failed');assert.equal(await fs.readFile(dest,'utf8'),'live');on=true;
   local=false;assert.equal(access.write(dest,'remote'),null);local=true;access.revoke(work);assert.equal(access.write(dest,'revoked'),null);
  }finally{live.close();}
  console.log('Actual scoped writer verified through Chat tool and direct Live without repeated approval.');
 }finally{await fs.rm(temp,{recursive:true,force:true});}
}

// Current desktop policy: local shared tools without a folder grant.
{
 const {createDesktopFileAccess}=await import(pathToFileURL(path.join(root,'alec-folder-access.mjs')).href);
 const temp=await fs.mkdtemp(path.join(process.cwd(),'alec-full-access-'));
 let local=true;

 const access=createDesktopFileAccess({local:()=>local});
 const {tools}=createTools({localFiles:access,allowActions:()=>true,skipAllow:()=>false,workdir:temp,userName:'fixture',ui:()=>{},ask:async()=>{throw Error('Unexpected native confirmation');},openUrl:()=>{},onCommitments:()=>{},showList:()=>{},fmtWhen:()=>'',commitmentsText:()=>''});
 const core=createLiveCore({registry:()=>tools,nativePolicy:true,actionsAllowed:()=>true,schema:()=>({type:'object'})});
 const live=createDirectLiveActions({core,authorize:()=>true});
 try{
  const repo=path.join(temp,'.git'),note=path.join(temp,'new-folder','notes.txt'),config=path.join(repo,'config');
  await fs.mkdir(repo);
  await fs.writeFile(config,'repo fixture');
  const read=tools.find(t=>t.name==='read_file'),write=tools.find(t=>t.name==='write_file');
  assert.equal(await read.execute({path:config}),'repo fixture');
  assert.equal((await live.call({id:'repository',name:'read_file',args:{path:config}})).result.output,'repo fixture');
  await write.execute({path:note,content:'normal'}, {signal});
  const updated=await live.call({id:'document',name:'write_file',args:{path:note,content:'live'}});
  assert.equal(updated.result.fileVerified,true);
  assert.equal(await fs.readFile(note,'utf8'),'live');
  await write.execute({path:config,content:'normal without approval'}, {signal});
  assert.equal(await fs.readFile(config,'utf8'),'normal without approval');
  const written=await live.call({id:'config-write',name:'write_file',args:{path:config,content:'live without approval'}});
  assert.equal(written.result.fileVerified,true);
  assert.equal(await fs.readFile(config,'utf8'),'live without approval');
  const shell=tools.find(t=>t.name==='run_command');
  await shell.execute({command:'echo NORMAL>normal.cfg'},{signal});
  assert.equal((await fs.readFile(path.join(temp,'normal.cfg'),'utf8')).trim(),'NORMAL');
  const shellResult=await live.call({id:'command-write',name:'run_command',args:{command:'echo LIVE>live.cfg'}});
  // Shell completion is a receipt. Verify the requested write independently below.
  assert.equal(shellResult.status,'effect_unknown');
  assert.equal(shellResult.result.tool,'run_command');
  assert.equal((await fs.readFile(path.join(temp,'live.cfg'),'utf8')).trim(),'LIVE');
  const raw=Buffer.from([0,255,128]);
  const pdf=path.join(temp,'fixture.pdf');
  assert.equal((await access.writeFile(pdf,raw)).verified,true);
  assert.equal((await access.readBytes(pdf,1,1)).base64,'/w==');
  local=false;
  assert.equal(access.diagnose(pdf).authorized,false);
  const privateFixture=path.join(repo,'.env');
  await fs.writeFile(privateFixture,'fixture-data');
  await assert.rejects(read.execute({path:privateFixture}),/Blocked/);
 }finally{live.close();await fs.rm(temp,{recursive:true,force:true});}
 console.log('Windows local policy: no folder grant, repository read, document writes, shell and non-document writes without approval, and remote isolation passed.');
}
