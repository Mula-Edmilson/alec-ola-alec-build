import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import * as z from 'zod/v4';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { createNativeMcpEndpoint, createNativeMcpReadTools } from '../alec-native-mcp-server.mjs';
import { createMemory } from '../alec-adaptive-memory.mjs';
import { createMissionEngine } from '../alec-mission-engine.mjs';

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
