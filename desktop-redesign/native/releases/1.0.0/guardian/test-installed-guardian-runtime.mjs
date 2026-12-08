// Real installed Desktop, disposable hosted Windows runner only.
import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {randomBytes,createHash} from 'node:crypto';
import {createServer} from 'node:net';
import {readFileSync,writeFileSync} from 'node:fs';
import {join,dirname} from 'node:path';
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
// Fixed disposable server using real stdio JSON-RPC. No external account.
const fixture=join(profile,'connector-fixture.mjs');
writeFileSync(fixture,`import {createInterface} from 'node:readline';
for await(const line of createInterface({input:process.stdin})){
 const q=JSON.parse(line);if(q.id===undefined)continue;
 let result;
 if(q.method==='initialize')result={protocolVersion:'2025-11-25',capabilities:{tools:{},resources:{},prompts:{}},serverInfo:{name:'Installed fixture',version:'1'}};
 else if(q.method==='tools/list')result={tools:[{name:'read_count',inputSchema:{type:'object'}},{name:'unapproved',inputSchema:{type:'object'}}]};
 else if(q.method==='resources/list')result={resources:[{uri:'fixture://counter',name:'counter'}]};
 else if(q.method==='prompts/list')result={prompts:[{name:'counter_help'}]};
 else if(q.method==='tools/call'&&q.params.name==='read_count')result={content:[{type:'text',text:'17'}]};
 else if(q.method==='resources/read')result={contents:[{uri:q.params.uri,text:'17'}]};
 else if(q.method==='prompts/get')result={messages:[{role:'assistant',content:{type:'text',text:'external data'}}]};
 else{console.log(JSON.stringify({jsonrpc:'2.0',id:q.id,error:{code:-32601,message:'Unavailable'}}));continue;}
 console.log(JSON.stringify({jsonrpc:'2.0',id:q.id,result}));
}
`);
const connector={id:'installed-fixture',transport:'stdio',command:join(dirname(desktop),'roamies-node.exe'),args:[fixture],readTools:['read_count'],resources:['fixture://counter'],prompts:['counter_help']};
// This probe owns the exact Guardian receipt-count assertions below. Disable only
// the independent maintenance scheduler in this disposable child; the product
// default remains enabled and the Auto-Heal AppContainer acceptance covers it.
const app=spawn(desktop,['--panel'],{env:{...process.env,ROAMIES_DATA_DIR:profile,ALEC_TRANSFORM_MAINTENANCE:'0',ALEC_NATIVE_MCP_PORT:String(port),ALEC_NATIVE_MCP_SESSION_SECRET:secret,ALEC_NATIVE_MCP_TOOLS:'runtime_state,connector_catalog,connector_receipt',ALEC_NATIVE_MCP_CONNECTOR_IDS:connector.id,ALEC_APPROVED_MCP_PROFILE:JSON.stringify(connector),ALEC_GUARDIAN_CONFIG:'C:\\untrusted\\fake-guardian.json',ALEC_GUARDIAN_REQUIRED:'0'},stdio:'ignore',windowsHide:false});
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
 let after=guardian.state();
 assert.equal(after.count,before.count+2);
 const rows=readFileSync(join(journal,'events.jsonl'),'utf8').trimEnd().split('\n').map(JSON.parse);
 assert.equal(rows.at(-1).hash,after.head);
 assert.deepEqual(rows.slice(-2).map(x=>[x.body.action,x.body.outcome]),[['native_mcp_invoke','started'],['native_mcp_invoke','completed']]);
 assert.equal(rows.at(-1).body.correlation,rows.at(-2).body.correlation);
 console.log('PASS: actual installed Desktop launched sidecar with protected Guardian policy and produced signed MCP audit receipts');
 const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
 const call=async(name,args)=>{
  const result=await client.callTool({name,arguments:args});
  assert.ok(!result.isError);return JSON.parse(result.content[0].text);
 };
 const discovered=await call('connector_catalog',{server:connector.id});
 assert.deepEqual(discovered,{server:connector.id,tools:['read_count'],resources:['fixture://counter'],prompts:['counter_help']});
 for(const [kind,identifier,sha256] of [['tool','read_count',digest(['17'])],['resource','fixture://counter',digest(['17'])],['prompt','counter_help',digest([{role:'assistant',text:'external data'}])]]){
  const beforeConnector=guardian.state();
  assert.deepEqual(await call('connector_receipt',{server:connector.id,kind,identifier}),{server:connector.id,kind,identifier,sha256});
  const anchored=guardian.state();assert.equal(anchored.count,beforeConnector.count+4);
  const tail=readFileSync(join(journal,'events.jsonl'),'utf8').trimEnd().split('\n').map(JSON.parse).slice(-4);
  assert.deepEqual(tail.map(x=>[x.body.action,x.body.outcome]),[['native_mcp_invoke','started'],['mcp_outbound','started'],['mcp_outbound','recorded'],['native_mcp_invoke','completed']]);
  assert.equal(tail.at(-1).hash,anchored.head);
 }
 const outside=await client.callTool({name:'connector_receipt',arguments:{server:'unapproved',kind:'tool',identifier:'read_count'}}).catch(()=>({isError:true}));
 assert.equal(outside.isError,true);
 // A separate local writer revokes the persisted connector; no IPC test-only
 // privileges are added to the Desktop. Verify the next actual call is denied.
 const gatewayFile=join(dirname(journal),'alec-mcp-gateway-v1.json');
 writeFileSync(gatewayFile,JSON.stringify({version:1,servers:[{profile:connector,enabled:false}]}));
 const revoked=await client.callTool({name:'connector_receipt',arguments:{server:connector.id,kind:'tool',identifier:'read_count'}}).catch(()=>({isError:true}));
 assert.equal(revoked.isError,true);
 after=guardian.state();
 const last=readFileSync(join(journal,'events.jsonl'),'utf8').trimEnd().split('\n').map(JSON.parse).slice(-2);
 assert.deepEqual(last.map(x=>[x.body.action,x.body.outcome]),[['native_mcp_invoke','started'],['native_mcp_invoke','failed_or_uncertain']]);
 assert.equal(last.at(-1).hash,after.head);
 console.log('PASS: installed Desktop real stdio connector catalog, tool/resource/prompt receipts, Guardian nested audit and persisted revocation');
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
 // Leave service lifecycle to the enclosing fixture. On success it is
 // already stopped; do not race its cleanup with an asynchronous SCM start.
}
