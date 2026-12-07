import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { createMcpHandler, McpServer } from '@modelcontextprotocol/server';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { toNodeHandler } from '@modelcontextprotocol/node';
import * as z from 'zod/v4';

const HOST = '127.0.0.1';
const TOOL = /^[a-z][a-z0-9_]{0,47}$/u;
const SECRET = /^[A-Za-z0-9_-]{43,128}$/u;
const MAX_BODY = 24_576;
const deny = { isError: true, content: [{ type: 'text', text: 'Operation unavailable or unauthorized.' }] };

export function createNativeMcpReadTools({ getWindowsOperations, getMemory, allowedMemoryIds }) {
  const memoryScope = new Set(allowedMemoryIds);
  return [
    {
      name: 'windows_app_state',
      description: 'Verify whether a supported Windows application has a visible window.',
      schema: z.object({ application: z.string().min(1).max(80) }).strict(),
      execute: async ({ application }, signal) => {
        const operation = getWindowsOperations().verify_application;
        const args = operation.normalize({ app: application });
        const bounded = signal ? AbortSignal.any([signal, AbortSignal.timeout(7_000)]) : AbortSignal.timeout(7_000);
        const visible = await operation.verify(args, bounded);
        return { application: args.app, visible: visible === true };
      },
    }, {
      name: 'memory_read',
      description: 'Read one currently approved local memory entry explicitly shared by the host.',
      schema: z.object({ id: z.string().uuid() }).strict(),
      execute: ({ id }) => {
        if (!memoryScope.has(id)) throw Error('native_memory_not_approved');
        const data = getMemory().snapshot();
        if (data.problem || data.conflictIds?.includes(id)) throw Error('native_memory_unavailable');
        const entry = data.entries.find(e => e.id === id && e.status === 'approved');
        if (!entry) throw Error('native_memory_not_approved');
        return { id: entry.id, category: entry.category, text: entry.text };
      },
    },
  ];
}

// A separate host scope is required for exposing outbound connector reads
// to native MCP clients. No profile edit, credential, raw prompt or GitHub
// file/write operation is exposed. Gateway revalidates its own permissions.
export function createNativeMcpConnectorTools({getGateway,allowedServerIds=[]}){
 if(!Array.isArray(allowedServerIds)||allowedServerIds.length>8||allowedServerIds.some(id=>typeof id!=='string'||!/^[a-zA-Z0-9_.:-]{1,96}$/u.test(id))||new Set(allowedServerIds).size!==allowedServerIds.length)throw Error('invalid_native_connector_scope');
 const scope=new Set(allowedServerIds);
 if(!scope.size)return [];
 const approved=server=>{
  if(!scope.has(server))throw Error('native_connector_not_approved');
  const gateway=getGateway();
  if(!gateway.list().some(x=>x.id===server&&x.enabled))throw Error('native_connector_not_approved');
  return gateway;
 };
 const server=z.string().min(1).max(96);
 return [{
  name:'connector_catalog',description:'Read approved identifiers from one explicitly shared enabled MCP connector.',
  schema:z.object({server}).strict(),
  execute:async({server},signal)=>{
   const result=await approved(server).discover(server,signal);
   approved(server);return result;
  }
 },{
  name:'connector_receipt',description:'Verify one explicitly shared approved connector identifier; return only a digest.',
  schema:z.object({server,kind:z.enum(['tool','resource','prompt']),identifier:z.string().min(1).max(426)}).strict(),
  execute:async({server,kind,identifier},signal)=>{
   const gateway=approved(server);
   const result=kind==='tool'?await gateway.readReceipt(server,identifier,signal)
    :kind==='resource'?await gateway.resourceReceipt(server,identifier,signal)
    :await gateway.promptReceipt(server,identifier,signal);
   approved(server);
   if(result.server!==server||result[kind]!==identifier||typeof result.sha256!=='string'||!/^[a-f0-9]{64}$/u.test(result.sha256))throw Error('native_connector_unverified');
   return {server,kind,identifier,sha256:result.sha256};
  }
 }];
}

// Pure transformations only. Host approves the exact tool names and active versions.
export function createNativeMcpTransformTools({ ids, getStore }) {
  if (!Array.isArray(ids) || ids.length > 16 || typeof getStore !== 'function') throw Error('invalid_native_transform_scope');
  const eligible = [...new Set(ids)].filter(id => typeof id === 'string' && /^[a-z][a-z0-9_]{0,37}$/u.test(id));
  return eligible.map(id => ({
    name: 'transform_' + id,
    description: 'Apply one approved pure data transformation to caller-provided JSON records; no file, network or process access.',
    schema: z.object({ input: z.string().max(8192) }).strict(),
    execute: async ({input}, signal) => {
      signal?.throwIfAborted();
      if (Buffer.byteLength(input) > 8192) throw Error('native_transform_input_limit');
      const result = await getStore().observe(id,input,signal);
      if (Buffer.byteLength(result.output) > 16000) throw Error('native_transform_output_limit');
      signal?.throwIfAborted();
      return result;
    },
  }));
}

export function createNativeMcpEndpoint({ tools, authorize, audit = () => {}, auditInvocation = () => {} }) {
  const names = new Set();
  for (const tool of tools) {
    if (!TOOL.test(tool.name) || names.has(tool.name)) throw Error('invalid_native_mcp_tool');
    names.add(tool.name);
  }
  function createServerForTransport() {
    const server = new McpServer({ name: 'ALEC Native MCP', version: '0.1.0' });
    const registered = new Map();
    function refresh() {
      for (const tool of tools) {
        const existing = registered.get(tool.name);
        if (!authorize(tool.name)) {
          if (existing) { existing.remove(); registered.delete(tool.name); }
          continue;
        }
        if (existing) continue;
        registered.set(tool.name, server.registerTool(tool.name, {
          description: tool.description, inputSchema: tool.schema ?? z.object({}).strict(), annotations: { readOnlyHint: true },
        }, async (args, context) => {
          if (!authorize(tool.name) || context.signal?.aborted) {
            audit({ tool: tool.name, outcome: 'denied' });
            return deny;
          }
          const correlation=randomUUID();
          const record=outcome=>auditInvocation({action:'native_mcp_invoke',resource:tool.name,correlation,outcome});
          // A diagnostic log is not the durable invocation receipt. Do not
          // start a tool or disclose a result when the latter is unavailable.
          try{record('started');}
          catch{audit({tool:tool.name,outcome:'failed'});return deny;}
          try {
            if(!authorize(tool.name)||context.signal?.aborted){record('denied');audit({tool:tool.name,outcome:'denied'});return deny;}
            const value = await tool.execute(args, context.signal);
            if (!authorize(tool.name) || context.signal?.aborted) {
              record('denied');
              audit({ tool: tool.name, outcome: 'denied' });
              return deny;
            }
            const text = JSON.stringify(value);
            if (typeof text !== 'string' || Buffer.byteLength(text) > 32_768) throw Error('native_mcp_result_limit');
            record('completed');
            audit({ tool: tool.name, outcome: 'observed' });
            return { content: [{ type: 'text', text }] };
          } catch {
            try{record('failed_or_uncertain');}catch{}
            audit({ tool: tool.name, outcome: 'failed' });
            return deny;
          }
        }));
      }
    }
    refresh();
    return { server, refresh };
  }

  return Object.freeze({
    async connectStdio({ input, output, trustedHost }) {
      if (trustedHost !== true || !input || !output) throw Error('native_mcp_stdio_not_authorized');
      const { server, refresh } = createServerForTransport();
      await server.connect(new StdioServerTransport(input, output, { maxBufferSize: MAX_BODY }));
      return { refresh, close: () => server.close() };
    },

    async listen({ port, secret }) {
      if (!Number.isInteger(port) || port < 0 || port > 65535 || typeof secret !== 'string' || !SECRET.test(secret)) {
        throw Error('invalid_native_mcp_listener');
      }
      const digest = raw => createHash('sha256').update(raw).digest();
      const expected = digest('Bearer ' + secret);
      const nodeHandler = toNodeHandler(createMcpHandler(() => createServerForTransport().server));
      const listener = createServer({ requestTimeout: 5000, headersTimeout: 5000, maxHeaderSize: 8192 }, (req, res) => {
        if (req.url !== '/mcp' || req.headers.host !== HOST + ':' + listener.address()?.port) {
          res.writeHead(404).end();
          return;
        }
        if (req.headers.origin !== undefined || req.socket.remoteAddress !== HOST) {
          res.writeHead(403).end();
          return;
        }
        const credential = req.headers.authorization;
        if (typeof credential !== 'string' || !timingSafeEqual(expected, digest(credential))) {
          audit({ tool: 'connection', outcome: 'denied' });
          res.writeHead(401, { 'WWW-Authenticate': 'Bearer' }).end();
          return;
        }
        if (req.method === 'POST') {
          const length = req.headers['content-length'];
          if (typeof length !== 'string' || !/^\d{1,6}$/u.test(length) || req.headers['transfer-encoding']) {
            res.writeHead(411).end();
            return;
          }
          if (Number(length) > MAX_BODY) { res.writeHead(413).end(); return; }
        }
        Promise.resolve().then(() => nodeHandler(req, res)).catch(() => {
          audit({ tool: 'connection', outcome: 'failed' });
          if (!res.headersSent) res.writeHead(500);
          res.end();
        });
      });
      listener.maxConnections = 8;
      await new Promise((resolve, reject) => {
        listener.once('error', reject);
        listener.listen(port, HOST, resolve);
      });
      listener.unref();
      return {
        url: 'http://' + HOST + ':' + listener.address().port + '/mcp',
        close: () => new Promise((resolve, reject) => {
          listener.close(error => error ? reject(error) : resolve());
          listener.closeAllConnections();
        }),
      };
    },
  });
}
