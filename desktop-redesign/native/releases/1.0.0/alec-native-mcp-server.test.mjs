import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile, unlink } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import * as z from 'zod/v4';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { createNativeMcpEndpoint, createNativeMcpReadTools, createNativeMcpTransformTools, createNativeMcpConnectorTools } from '../alec-native-mcp-server.mjs';
import { createTransformSkills } from '../alec-transform-skills.mjs';
import { createMemory } from '../alec-adaptive-memory.mjs';
import { createMissionEngine } from '../alec-mission-engine.mjs';
import { createSecurityJournal } from '../alec-security-journal.mjs';

test('native MCP HTTP authenticates, reports a real local mission and revokes the tool', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'alec-native-mcp-'));
  const secret = randomBytes(32).toString('base64url');
  const events = [];
  let enabled = true;
  const observed = path.join(directory, 'evidence.txt');
  await writeFile(observed, 'ALEC native MCP verification');
  const missions = createMissionEngine({
    file: path.join(directory, 'missions.json'),
    operations: { verify_file: { effect: false, normalize: () => ({}),
      verify: async (_, signal) => (await readFile(observed, { encoding: 'utf8', signal })) === 'ALEC native MCP verification' } },
    authorize: () => true,
  });
  const mission = missions.create('Verify local mission metadata', [{ id: 'step', operation: 'verify_file', args: {}, dependsOn: [] }]);
  await missions.start(mission.id).finished;
  const endpoint = createNativeMcpEndpoint({
    tools: [{
      name: 'mission_state', description: 'Read mission state.', schema: z.object({ id: z.string().uuid() }),
      execute: ({ id }) => { const { id: actual, state } = missions.status(id); return { id: actual, state }; },
    }], authorize: () => enabled, audit: event => events.push(event),
  });
  const listener = await endpoint.listen({ port: 0, secret });
  const client = new Client({ name: 'native-mcp-test', version: '1.0.0' });
  try {
    assert.equal((await fetch(listener.url)).status, 401);
    assert.equal((await fetch(listener.url, { headers: { authorization: 'Bearer ' + secret, origin: 'https://example.invalid' } })).status, 403);
    const transport = new StreamableHTTPClientTransport(new URL(listener.url), {
      requestInit: { headers: { authorization: 'Bearer ' + secret } },
    });
    await client.connect(transport);
    assert.deepEqual((await client.listTools(undefined, { bypassCache: true })).tools.map(tool => tool.name), ['mission_state']);
    const receipt = await client.callTool({ name: 'mission_state', arguments: { id: mission.id } });
    assert.equal(receipt.isError || false, false);
    assert.deepEqual(JSON.parse(receipt.content[0].text), { id: mission.id, state: 'completed' });
    enabled = false;
    const revoked = await client.callTool({ name: 'mission_state', arguments: { id: mission.id } }).catch(() => ({ isError: true }));
    assert.equal(revoked.isError, true);
    const fresh = new Client({ name: 'native-mcp-revocation-test', version: '1.0.0' });
    try {
      await fresh.connect(new StreamableHTTPClientTransport(new URL(listener.url), {
        requestInit: { headers: { authorization: 'Bearer ' + secret } },
      }));
      assert.deepEqual((await fresh.listTools()).tools, []);
    } finally { await fresh.close(); }
    assert.ok(events.some(event => event.tool === 'connection' && event.outcome === 'denied'));
    assert.ok(events.some(event => event.tool === 'mission_state' && event.outcome === 'observed'));
  } finally {
    await client.close();
    await listener.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test('native MCP stdio uses an actual child process and requires a trusted host', async () => {
  const refused = createNativeMcpEndpoint({ tools: [], authorize: () => false });
  await assert.rejects(refused.connectStdio({ input: process.stdin, output: process.stdout }), /native_mcp_stdio_not_authorized/);
  const directory = await mkdtemp(path.join(os.tmpdir(), 'alec-native-stdio-'));
  const daemon = path.join(directory, 'server.mjs');
  const serverURL = new URL('../alec-native-mcp-server.mjs', import.meta.url).href;
  await writeFile(daemon, `import { createNativeMcpEndpoint } from ${JSON.stringify(serverURL)};
    const server = createNativeMcpEndpoint({ tools: [{
      name: 'status', description: 'Read server version.', execute: () => ({ alive: true }),
    }], authorize: () => true });
    await server.connectStdio({ input: process.stdin, output: process.stdout, trustedHost: true });`);
  const client = new Client({ name: 'native-stdio-test', version: '1.0.0' });
  try {
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [daemon], stderr: 'ignore' }));
    assert.deepEqual((await client.listTools()).tools.map(tool => tool.name), ['status']);
    const receipt = await client.callTool({ name: 'status', arguments: {} });
    assert.deepEqual(JSON.parse(receipt.content[0].text), { alive: true });
  } finally {
    await client.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test('Native MCP memory scope excludes unshared and revoked entries from a real stored profile', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'alec-native-mcp-memory-'));
  const secret = randomBytes(32).toString('base64url');
  const file = path.join(directory, 'adaptive-memory.json');
  const memory = createMemory(file);
  const [shared] = memory.propose('note', 'Alec integration fixture', 'panel').entries;
  memory.review(shared.id, 'approved');
  const unshared = memory.propose('note', 'Other integration fixture', 'panel').entries.find(entry => entry.id !== shared.id);
  memory.review(unshared.id, 'approved');
  const endpoint = createNativeMcpEndpoint({
    tools: createNativeMcpReadTools({ getMemory: () => createMemory(file), allowedMemoryIds: [shared.id] }),
    authorize: tool => tool === 'memory_read',
  });
  const listener = await endpoint.listen({ port: 0, secret });
  const client = new Client({ name: 'native-mcp-memory', version: '1.0.0' });
  try {
    await client.connect(new StreamableHTTPClientTransport(new URL(listener.url), {
      requestInit: { headers: { authorization: 'Bearer ' + secret } },
    }));
    const call = id => client.callTool({ name: 'memory_read', arguments: { id } });
    const allowed = await call(shared.id);
    assert.deepEqual(JSON.parse(allowed.content[0].text), { id: shared.id, category: 'note', text: shared.text });
    assert.equal((await call(unshared.id)).isError, true);
    memory.review(shared.id, 'disabled');
    assert.equal((await call(shared.id)).isError, true);
  } finally {
    await client.close();
    await listener.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test('a real authenticated MCP client discovers a newly active restricted skill and cannot call it after revocation', async () => {
  const directory=await mkdtemp(path.join(os.tmpdir(),'alec-native-transform-'));
  const secret=randomBytes(32).toString('base64url');
  const example=(input,expected)=>({input:JSON.stringify([{name:input}]),expected:JSON.stringify([{name:expected}])});
  const spec={id:'clean',gate:[example(' a ','a'),example('b ','b')],trial:[example(' c','c'),example('d ','d')]};
  const source=JSON.stringify({version:1,columns:[{name:'name',expr:{op:'trim',arg:{op:'field',name:'name'}}}]});
  const store=createTransformSkills({root:directory,getContracts:()=>[spec],authorize:()=>true});
  const endpoint=createNativeMcpEndpoint({
    tools:createNativeMcpTransformTools({ids:['clean','unapproved'],getStore:()=>store}),
    authorize:name=>name==='transform_clean'&&store.canObserve('clean'),
  });
  const listener=await endpoint.listen({port:0,secret});
  const connect=async()=>{
    const client=new Client({name:'native-transform-test',version:'1.0.0'});
    await client.connect(new StreamableHTTPClientTransport(new URL(listener.url),{requestInit:{headers:{authorization:'Bearer '+secret}}}));
    return client;
  };
  let client;
  try {
    assert.equal((await fetch(listener.url)).status,401);
    client=await connect();assert.deepEqual((await client.listTools()).tools,[]);
    await client.close();client=null;
    const active=store.activate('clean',source);
    client=await connect();
    assert.deepEqual((await client.listTools()).tools.map(t=>t.name),['transform_clean']);
    const call=()=>client.callTool({name:'transform_clean',arguments:{input:'[{"name":" Mula "}]'}});
    const receipt=await call();assert.equal(receipt.isError||false,false);
    assert.deepEqual(JSON.parse(receipt.content[0].text),{id:'clean',digest:active.digest,output:'[{"name":"Mula"}]'});
    store.disable('clean');
    assert.equal((await call().catch(()=>({isError:true}))).isError,true);
    await client.close();client=null;
    client=await connect();assert.deepEqual((await client.listTools()).tools,[]);
  } finally {
    if(client)await client.close();
    await listener.close();
    await rm(directory,{recursive:true,force:true});
  }
});


test('native MCP discards an in-flight read result after authorization is revoked',async()=>{
  const secret=randomBytes(32).toString('base64url');let enabled=true,entered,release;
  const waiting=new Promise(resolve=>{entered=resolve;}),blocked=new Promise(resolve=>{release=resolve;});
  const marker='synthetic revocation canary';
  const events=[];
  const endpoint=createNativeMcpEndpoint({tools:[{name:'status',description:'Read fixture.',execute:async()=>{entered();await blocked;return {marker};}}],authorize:()=>enabled,audit:e=>events.push(e)});
  const listener=await endpoint.listen({port:0,secret});
  const c=new Client({name:'revocation-during-read',version:'1'});
  try{
    await c.connect(new StreamableHTTPClientTransport(new URL(listener.url),{requestInit:{headers:{authorization:'Bearer '+secret}}}));
    const pending=c.callTool({name:'status',arguments:{}});
    await waiting;enabled=false;release();
    const result=await pending;
    assert.equal(result.isError,true);assert.ok(!JSON.stringify(result).includes(marker));
    assert.ok(events.some(e=>e.tool==='status'&&e.outcome==='denied'));
    assert.ok(!JSON.stringify(events).includes(marker));
  }finally{release?.();await c.close();await listener.close();}
});

test('authenticated MCP invocation requires durable audit before execution and before disclosing a result',async()=>{
 const directory=await mkdtemp(path.join(os.tmpdir(),'alec-native-mcp-audit-'));
 const root=path.join(directory,'audit'),journal=createSecurityJournal({root});
 const secret=randomBytes(32).toString('base64url');
 const marker='private synthetic output';let calls=0,failCompletion=false;
 const endpoint=createNativeMcpEndpoint({
  tools:[{name:'status',description:'Read fixture.',execute:async()=>{
   calls++;if(failCompletion)await unlink(path.join(root,'checkpoint.json'));return {marker};
  }}],authorize:()=>true,auditInvocation:e=>journal.append(e),
 });
 const listener=await endpoint.listen({port:0,secret});
 const c=new Client({name:'native-audit-test',version:'1'});
 try{
  await c.connect(new StreamableHTTPClientTransport(new URL(listener.url),{requestInit:{headers:{authorization:'Bearer '+secret}}}));
  const call=()=>c.callTool({name:'status',arguments:{}});
  const first=await call();assert.equal(first.isError||false,false);
  const raw=await readFile(path.join(root,'events.jsonl'),'utf8');
  const events=raw.trimEnd().split('\n').map(l=>JSON.parse(l).body);
  assert.deepEqual(events.map(e=>e.outcome),['started','completed']);
  assert.equal(events[0].correlation,events[1].correlation);
  assert.ok(!raw.includes(marker)&&!raw.includes(secret));
  failCompletion=true;
  const withheld=await call();assert.equal(withheld.isError,true);assert.ok(!JSON.stringify(withheld).includes(marker));
  assert.equal(calls,2);
  const blocked=await call();assert.equal(blocked.isError,true);assert.equal(calls,2);
 }finally{await c.close();await listener.close();await rm(directory,{recursive:true,force:true});}
});


test('native connector exposure requires an independent exact host scope and returns only digest',async()=>{
 let called=0,enabled=true;
 const gateway={list:()=>[{id:'approved',enabled}],readReceipt:async(server,tool)=>{called++;return {server,tool,sha256:'a'.repeat(64),content:'private canary'};}};
 assert.deepEqual(createNativeMcpConnectorTools({getGateway:()=>gateway}),[]);
 const tools=createNativeMcpConnectorTools({getGateway:()=>gateway,allowedServerIds:['approved']});
 const receipt=tools.find(t=>t.name==='connector_receipt');
 await assert.rejects(receipt.execute({server:'other',kind:'tool',identifier:'read'}),/not_approved/);
 assert.equal(called,0);
 assert.deepEqual(await receipt.execute({server:'approved',kind:'tool',identifier:'read'}),{server:'approved',kind:'tool',identifier:'read',sha256:'a'.repeat(64)});
 enabled=false;await assert.rejects(receipt.execute({server:'approved',kind:'tool',identifier:'read'}),/not_approved/);
 assert.equal(called,1);
});
