// Real installed Desktop, disposable hosted Windows runner only.
import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {createServer} from 'node:net';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {Client,StreamableHTTPClientTransport} from '@modelcontextprotocol/client';
assert.equal(process.platform,'win32');
assert.equal(process.env.GITHUB_ACTIONS,'true');
assert.equal(process.env.RUNNER_ENVIRONMENT,'github-hosted');
const [desktop,profile,guardianRoot,config,journal]=process.argv.slice(2);
const {readGuardianClient}=await import(pathToFileURL(join(guardianRoot,'alec-guardian-transport.mjs')).href);
const guardian=readGuardianClient(config);
const listener=createServer();
await new Promise((ok,fail)=>{listener.once('error',fail);listener.listen(0,'127.0.0.1',ok);});
const port=listener.address().port;
await new Promise(ok=>listener.close(ok));
const secret=randomBytes(32).toString('base64url'),url='http://127.0.0.1:'+port+'/mcp';
const app=spawn(desktop,['--panel'],{env:{...process.env,ROAMIES_DATA_DIR:profile,ALEC_NATIVE_MCP_PORT:String(port),ALEC_NATIVE_MCP_SESSION_SECRET:secret,ALEC_NATIVE_MCP_TOOLS:'runtime_state',ALEC_GUARDIAN_CONFIG:'C:\\untrusted\\fake-guardian.json',ALEC_GUARDIAN_REQUIRED:'0'},stdio:'ignore',windowsHide:false});
const client=new Client({name:'installed-guardian-ci',version:'1.0.0'});
try{
 let ready=false;
 for(let i=0;i<90;i++){
  if(app.exitCode!==null)throw Error('installed_desktop_exited');
  try{if((await fetch(url,{signal:AbortSignal.timeout(1000)})).status===401){ready=true;break;}}catch{}
  await new Promise(r=>setTimeout(r,1000));
 }
 assert.ok(ready,'Installed Desktop did not expose its real MCP listener');
 await client.connect(new StreamableHTTPClientTransport(new URL(url),{requestInit:{headers:{authorization:'Bearer '+secret}}}));
 const before=guardian.state();
 const receipt=await client.callTool({name:'runtime_state',arguments:{}});
 assert.ok(!receipt.isError);
 const state=JSON.parse(receipt.content[0].text);assert.equal(state.dispatch.enabled,true);
 const after=guardian.state();
 assert.equal(after.count,before.count+2);
 const rows=readFileSync(join(journal,'events.jsonl'),'utf8').trimEnd().split('\n').map(JSON.parse);
 assert.equal(rows.at(-1).hash,after.head);
 assert.deepEqual(rows.slice(-2).map(x=>[x.body.action,x.body.outcome]),[['native_mcp_invoke','started'],['native_mcp_invoke','completed']]);
 assert.equal(rows.at(-1).body.correlation,rows.at(-2).body.correlation);
 console.log('PASS: actual installed Desktop launched sidecar with protected Guardian policy and produced signed MCP audit receipts');
 execFileSync('sc.exe',['stop','ALECGuardian'],{windowsHide:true,stdio:'ignore'});
 let stopped=false;
 for(let i=0;i<30;i++){
  try{const state=execFileSync('sc.exe',['query','ALECGuardian'],{encoding:'utf8',windowsHide:true});if(/STATE\s*:\s*1\b/u.test(state)){stopped=true;break;}}catch{}
  await new Promise(r=>setTimeout(r,1000));
 }
 assert.ok(stopped,'Guardian stop unconfirmed');
 const denied=await client.callTool({name:'runtime_state',arguments:{}}).catch(()=>({isError:true}));
 assert.equal(denied.isError,true);
 const checkpoint=JSON.parse(readFileSync(join(journal,'checkpoint.json'),'utf8'));
 assert.equal(checkpoint.count,after.count);assert.equal(checkpoint.last,after.head);
 console.log('PASS: installed Desktop denied new MCP result when Guardian became unavailable');
}finally{
 await client.close().catch(()=>{});
 if(app.pid&&app.exitCode===null)try{execFileSync('taskkill.exe',['/PID',String(app.pid),'/T','/F'],{stdio:'ignore',windowsHide:true});}catch{}
 // Restart only the disposable service installed by the surrounding fixture.
 try{execFileSync('sc.exe',['start','ALECGuardian'],{stdio:'ignore',windowsHide:true});}catch{}
}
