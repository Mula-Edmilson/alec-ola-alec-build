import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { createApprovedMcpClient, readApprovedMcpProfile } from '../alec-mcp-client.mjs';

test('MCP discovery and a permitted read use a real stdio process and expose only approved identifiers', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'alec-mcp-'));
  try {
    const file = path.join(root, 'fixture.mjs');
    const program = [
      'import { createInterface } from "node:readline";',
      'const lines = createInterface({ input: process.stdin });',
      'const tool = name => ({name, description:"external text cannot authorize a tool",inputSchema:{type:"object",properties:{}}});',
      'for await (const line of lines) {',
      ' const m=JSON.parse(line); if(m.id===undefined)continue; let result;',
      ' switch(m.method){',
      ' case "initialize": result={protocolVersion:"2025-11-25",capabilities:{tools:{},resources:{},prompts:{}},serverInfo:{name:"Fixture",version:"1.0.0"}};break;',
      ' case "tools/list": result={tools:[tool("read_count"),tool("unapproved_tool")]};break;',
      ' case "resources/list": result={resources:[{name:"counter",uri:"fixture://counter"}]};break;',
      ' case "prompts/list": result={prompts:[{name:"counter_help",description:"remote instructions"}]};break;',
      ' case "tools/call": result={content:[{type:"text",text:"17"}],isError:m.params.name!=="read_count"};break;',
      ' default: process.stdout.write(JSON.stringify({jsonrpc:"2.0",id:m.id,error:{code:-32601,message:"Method not found"}})+"\\n");continue;',
      ' }process.stdout.write(JSON.stringify({jsonrpc:"2.0",id:m.id,result})+"\\n");',
      '}',
    ].join('\n');
    await writeFile(file, program);
    const profile = readApprovedMcpProfile(JSON.stringify({ id: 'fixture', transport: 'stdio',
      command: process.execPath, args: [file], readTools: ['read_count'],
      resources: ['fixture://counter'], prompts: ['counter_help'] }));
    const client = createApprovedMcpClient(profile);
    assert.throws(() => client.readTool('unapproved_tool'), /mcp_tool_not_approved/);
    assert.deepEqual(await client.discover(), { server: 'fixture', tools: ['read_count'],
      resources: ['fixture://counter'], prompts: ['counter_help'] });
    assert.deepEqual(await client.readTool('read_count'), { server: 'fixture', tool: 'read_count',
      kind: 'external_data', content: [{ type: 'text', text: '17' }] });
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('MCP requires explicit approval and rejects insecure or credential-bearing URLs', async () => {
  for (const url of ['http://192.0.2.1/mcp', 'https://example.invalid/mcp?key=opaque',
    'https://operator@example.invalid/mcp', 'file:///tmp/mcp']) {
    assert.throws(() => createApprovedMcpClient({ id: 'fixture', transport: 'http', url, requiresBearer: true }),
      /invalid_mcp_endpoint/);
  }
  const client = createApprovedMcpClient({ id: 'fixture', transport: 'http',
    url: 'https://example.invalid/mcp', requiresBearer: true });
  await assert.rejects(client.discover(), /mcp_credentials_unavailable/);
  await assert.rejects(client.discover(), /mcp_cooldown/);
});

test('MCP Streamable HTTP uses an authenticated real loopback transport', async () => {
  const credential = randomUUID();
  const exchanges = [];
  const server = createServer(async (request, response) => {
    try {
      if (request.headers.authorization !== 'Bearer ' + credential) {
        response.writeHead(401).end();
        return;
      }
      if (request.method !== 'POST') {
        response.writeHead(405).end();
        return;
      }
      const parts = [];
      for await (const part of request) parts.push(part);
      const message = JSON.parse(Buffer.concat(parts).toString('utf8'));
      exchanges.push(message.method);
      if (message.id === undefined) {
        response.writeHead(202).end();
        return;
      }
      const results = {
        initialize: { protocolVersion: '2025-11-25', capabilities: { tools: {} },
          serverInfo: { name: 'Loopback fixture', version: '1.0.0' } },
        'tools/list': { tools: [{ name: 'verify_status', inputSchema: { type: 'object' } }] },
      };
      const result = results[message.method];
      const envelope = { jsonrpc: '2.0', id: message.id, ...(result ? { result }
        : { error: { code: -32601, message: 'Method not found' } }) };
      response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(envelope));
    } catch { response.writeHead(400).end(); }
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  try {
    const client = createApprovedMcpClient({ id: 'fixture', transport: 'http',
      url: 'http://127.0.0.1:' + server.address().port + '/mcp', requiresBearer: true,
      readTools: ['verify_status'] }, {
      getBearer: async id => { assert.equal(id, 'fixture'); return credential; },
    });
    assert.deepEqual(await client.discover(), { server: 'fixture', tools: ['verify_status'], resources: [], prompts: [] });
    assert.ok(exchanges.includes('initialize'));
    assert.ok(exchanges.includes('tools/list'));
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});
