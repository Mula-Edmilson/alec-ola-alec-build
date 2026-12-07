import { createGitHubRepositoryScope, normalizeGitHubFileReceipt } from './alec-github-reader.mjs';
import { isAbsolute } from 'node:path';
import { createHash } from 'node:crypto';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';

const TIMEOUT = 5_000;
export const GITHUB_MCP_ENDPOINT = 'https://api.githubcopilot.com/mcp/';
const MAX_LIST = 128;
const MAX_PAGES = 8;
const MAX_CURSOR_BYTES = 1024;
const SAFE_NAME = /^[a-zA-Z0-9_.:-]{1,96}$/u;
const SAFE_URI = /^[a-zA-Z][a-zA-Z0-9+.-]{0,24}:[^\p{C}\s]{1,400}$/u;

function allowlist(items, pattern) {
  if (!Array.isArray(items) || items.length > 32 ||
      items.some(item => typeof item !== 'string' || !pattern.test(item)) ||
      new Set(items).size !== items.length) throw Error('invalid_mcp_allowlist');
  return new Set(items);
}

function normalize(profile) {
  if (!profile || !SAFE_NAME.test(profile.id ?? '') || typeof profile.id !== 'string' ||
      !['stdio', 'http'].includes(profile.transport)) throw Error('invalid_mcp_profile');
  const readTools = allowlist(profile.readTools ?? [], SAFE_NAME);
  const resources = allowlist(profile.resources ?? [], SAFE_URI);
  const prompts = allowlist(profile.prompts ?? [], SAFE_NAME);
  if (profile.transport === 'stdio') {
    if (typeof profile.command !== 'string' || !isAbsolute(profile.command) || profile.command.length > 1024 ||
        /[\p{C}]/u.test(profile.command) || (process.platform === 'win32' && !/\.exe$/i.test(profile.command)) ||
        !Array.isArray(profile.args) || profile.args.length > 16 ||
        profile.args.some(arg => typeof arg !== 'string' || arg.length > 1024 || /[\p{C}]/u.test(arg))) {
      throw Error('invalid_mcp_stdio');
    }
    return { id: profile.id, transport: 'stdio', command: profile.command, args: [...profile.args], readTools, resources, prompts };
  }
  if (typeof profile.url !== 'string' || profile.url.length > 1024 || typeof profile.requiresBearer !== 'boolean') {
    throw Error('invalid_mcp_endpoint');
  }
  const endpoint = new URL(profile.url);
  const local = endpoint.hostname === '127.0.0.1' || endpoint.hostname === '[::1]';
  if ((endpoint.protocol !== 'https:' && !(endpoint.protocol === 'http:' && local)) ||
      endpoint.username || endpoint.password || endpoint.hash || endpoint.search) throw Error('invalid_mcp_endpoint');
  // Do not permit an alternate GitHub Copilot URL to enter the generic adapter.
  if(endpoint.hostname.replace(/\.$/u,'')==='api.githubcopilot.com'&&endpoint.href!==GITHUB_MCP_ENDPOINT)throw Error('invalid_github_mcp_endpoint');
  const githubRepos = profile.githubRepos;
  if (githubRepos !== undefined) {
    if (endpoint.href !== GITHUB_MCP_ENDPOINT) throw Error('invalid_github_mcp_endpoint');
    createGitHubRepositoryScope(githubRepos);
  }
  return { id: profile.id, transport: 'http', url: endpoint.href, requiresBearer: profile.requiresBearer, readTools, resources, prompts,
    ...(githubRepos === undefined ? {} : { githubRepos: [...githubRepos] }) };
}

async function listApproved(client, method, itemsKey, identifierKey, allowed, options, check) {
  const approved = new Set();
  const seenCursors = new Set();
  let cursor;
  for (let page = 0; page < MAX_PAGES; page++) {
    check();options.signal.throwIfAborted();
    // The SDK's high-level list methods auto-aggregate and can return a partial catalog.
    const result = await client.request({ method, ...(cursor === undefined ? {} : { params: { cursor } }) }, options);
    const entries = result[itemsKey];
    if (!Array.isArray(entries) || entries.length > MAX_LIST) throw Error('mcp_catalog_limit');
    for (const entry of entries) {
      const identifier = entry?.[identifierKey];
      if (allowed.has(identifier)) approved.add(identifier);
    }
    cursor = result.nextCursor;
    if (cursor === undefined || approved.size === allowed.size) return [...approved].sort();
    if (typeof cursor !== 'string' || Buffer.byteLength(cursor) > MAX_CURSOR_BYTES || seenCursors.has(cursor)) {
      throw Error('mcp_catalog_cursor');
    }
    seenCursors.add(cursor);
  }
  throw Error('mcp_catalog_limit');
}

async function resolveBearer(getBearer, id, signal) {
  signal.throwIfAborted();
  let abort;
  try {
    const halted = new Promise((_, reject) => {
      abort = () => reject(signal.reason);
      signal.addEventListener('abort', abort, { once: true });
    });
    return await Promise.race([halted, Promise.resolve().then(() => getBearer(id, signal))]);
  } finally {
    signal.removeEventListener('abort', abort);
  }
}

export function validateApprovedMcpProfile(profile) {
  const settings = normalize(profile);
  const keys = ['id', 'transport', 'readTools', 'resources', 'prompts',
    ...(settings.transport === 'stdio' ? ['command', 'args'] : ['url', 'requiresBearer', 'githubRepos'])];
  if (Object.keys(profile).some(key => !keys.includes(key))) throw Error('invalid_mcp_profile_fields');
  return { ...settings, readTools: [...settings.readTools], resources: [...settings.resources], prompts: [...settings.prompts] };
}

export function readApprovedMcpProfile(raw) {
  if (raw == null || raw === '') return null;
  if (typeof raw !== 'string' || Buffer.byteLength(raw) > 16_384) throw Error('invalid_mcp_profile');
  return JSON.parse(raw);
}

// The profile is provided by the trusted host at startup. Remote catalogs cannot grant permissions.
export function createApprovedMcpClient(profile, { getBearer = async () => undefined, clock = Date.now, assertDispatch=()=>{} } = {}) {
  if(typeof assertDispatch!=='function')throw Error('invalid_mcp_dispatch_gate');
  const settings = normalize(profile);
  let busy = false;
  let failures = 0;
  let blockedUntil = 0;
  async function invoke(operation, signal, timeout = TIMEOUT) {
    signal?.throwIfAborted();
    if (busy) throw Error('mcp_request_in_progress');
    if (clock() < blockedUntil) throw Error('mcp_cooldown');
    busy = true;
    const client = new Client({ name: 'ALEC MCP Client', version: '0.1.0' });
    try {
      // DPAPI has a bounded 30s attempt and one retry only on confirmed timeout.
      // Do not spend the network deadline waiting for the local credential vault.
      assertDispatch();
      const credentialDeadline=AbortSignal.timeout(65_000);
      const credentialSignal=signal?AbortSignal.any([signal,credentialDeadline]):credentialDeadline;
      const bearer=settings.transport==='http'&&settings.requiresBearer
        ?await resolveBearer(getBearer,settings.id,credentialSignal):undefined;
      credentialSignal.throwIfAborted();assertDispatch();
      const deadline=AbortSignal.timeout(timeout);
      const options={timeout,signal:signal?AbortSignal.any([signal,deadline]):deadline};
      let transport;
      if (settings.transport === 'stdio') {
        transport = new StdioClientTransport({ command: settings.command, args: settings.args, stderr: 'ignore' });
      } else {
        options.signal.throwIfAborted();
        if (settings.requiresBearer && (typeof bearer !== 'string' || !/^[A-Za-z0-9._~+/=-]{16,4096}$/u.test(bearer))) {
          throw Error('mcp_credentials_unavailable');
        }
        const headers = bearer ? { Authorization: 'Bearer ' + bearer } : {};
        if (settings.url === GITHUB_MCP_ENDPOINT) {
          headers['X-MCP-Readonly'] = 'true';
          if (settings.readTools.size) headers['X-MCP-Tools'] = [...settings.readTools].join(',');
        }
        transport = new StreamableHTTPClientTransport(new URL(settings.url), {
          requestInit: { redirect: 'error', headers },
        });
      }
      const check=()=>{options.signal.throwIfAborted();assertDispatch();};
      check();await client.connect(transport, options);
      check();const result = await operation(client, options, check);
      check();
      failures = 0;
      blockedUntil = 0;
      return result;
    } catch (error) {
      if (signal?.aborted) signal.throwIfAborted();
      failures = Math.min(failures + 1, 5);
      blockedUntil = clock() + 1000 * 2 ** (failures - 1);
      if (['mcp_credentials_unavailable','playwright_mcp_navigation_unconfirmed','playwright_mcp_page_unconfirmed','mcp_server_configuration_changed','mcp_invocation_not_authorized','mcp_gateway_unavailable'].includes(error?.message)) {
        throw Error(error.message);
      }
      // Remote error bodies may contain credentials, URLs or instructions.
      throw Error('mcp_request_failed');
    } finally {
      try { await client.close(); } catch {}
      busy = false;
    }
  }

  function readTool(name, signal) {
    if (settings.url===GITHUB_MCP_ENDPOINT||!settings.readTools.has(name)) throw Error('mcp_tool_not_approved');
    return invoke(async (client, options, check) => {
      check();const result = await client.callTool({ name, arguments: {} }, options);
      if (result.isError || result.inputRequests?.length) throw Error('mcp_tool_read_unconfirmed');
      if (Buffer.byteLength(JSON.stringify(result)) > 65_536) throw Error('mcp_tool_result_limit');
      return { server: settings.id, tool: name, kind: 'external_data', content: result.content ?? [] };
    }, signal);
  }

  return Object.freeze({
    discover(signal) {
      return invoke(async (client, options, check) => {
        const supported = client.getServerCapabilities() ?? {};
        // Expose only identifiers approved in the profile, never remote instructions or descriptions.
        const tools = supported.tools && settings.readTools.size
          ? await listApproved(client, 'tools/list', 'tools', 'name', settings.readTools, options, check) : [];
        const resources = supported.resources && settings.resources.size
          ? await listApproved(client, 'resources/list', 'resources', 'uri', settings.resources, options, check) : [];
        const prompts = supported.prompts && settings.prompts.size
          ? await listApproved(client, 'prompts/list', 'prompts', 'name', settings.prompts, options, check) : [];
        return { server: settings.id, tools, resources, prompts };
      }, signal);
    },
    githubFileReceipt(input, signal) {
      if (settings.url !== GITHUB_MCP_ENDPOINT || !settings.requiresBearer || !settings.readTools.has('get_file_contents')) {
        throw Error('mcp_tool_not_approved');
      }
      const { repository, path, commit } = normalizeGitHubFileReceipt(input);
      if (!settings.githubRepos) throw Error('github_repository_not_approved');
      createGitHubRepositoryScope(settings.githubRepos)(repository);
      const [owner, repo] = repository.split('/');
      const resourceUri = 'repo://' + owner + '/' + repo + '/sha/' + commit + '/contents/' +
        path.split('/').map(encodeURIComponent).join('/');
      return invoke(async (client, options, check) => {
        check();const result = await client.callTool({
          name: 'get_file_contents', arguments: { owner, repo, path, sha: commit },
        }, options);
        if (result.isError || result.inputRequests?.length || !Array.isArray(result.content)) {
          throw Error('github_mcp_file_unverified');
        }
        const resources = result.content.filter(item => item.type === 'resource');
        const resource = resources[0]?.resource;
        if (resources.length !== 1 || resource?.uri !== resourceUri || typeof resource.text !== 'string' ||
            Buffer.byteLength(resource.text) > 65_536) throw Error('github_mcp_file_unverified');
        return { server: settings.id, repository, path, commit, bytes: Buffer.byteLength(resource.text),
          sha256: createHash('sha256').update(resource.text).digest('hex') };
      }, signal);
    },
    observePlaywrightPage(url, signal) {
      if (settings.id !== 'playwright' || settings.transport !== 'stdio' ||
          !settings.readTools.has('browser_navigate') || !settings.readTools.has('browser_snapshot')) {
        throw Error('mcp_tool_not_approved');
      }
      const target = new URL(url);
      if (target.protocol !== 'http:' || target.hostname !== '127.0.0.1' || !target.port ||
          target.username || target.password || target.search || target.hash) throw Error('invalid_playwright_mcp_page');
      return invoke(async (client, options, check) => {
        check();const navigation = await client.callTool({
          name: 'browser_navigate', arguments: { url: target.href },
        }, options);
        if (navigation.isError || navigation.inputRequests?.length) throw Error('playwright_mcp_navigation_unconfirmed');
        check();const snapshot = await client.callTool({ name: 'browser_snapshot', arguments: {} }, options);
        const parts = snapshot.content ?? [];
        if (snapshot.isError || snapshot.inputRequests?.length || !parts.length ||
            parts.some(item => item.type !== 'text' || typeof item.text !== 'string')) throw Error('playwright_mcp_page_unconfirmed');
        const text = parts.map(item => item.text).join('\n');
        if (Buffer.byteLength(text) > 65_536 || !text.split('\n').some(line => line.trim() === '- Page URL: ' + target.href)) {
          throw Error('playwright_mcp_page_unconfirmed');
        }
        return { server: settings.id, sha256: createHash('sha256').update(text).digest('hex'), snapshot: text };
      }, signal, 15_000);
    },
    resourceReceipt(uri,signal){
      // Official GitHub uses the separate repository + commit scoped adapter.
      if(settings.url===GITHUB_MCP_ENDPOINT||!settings.resources.has(uri))throw Error('mcp_resource_not_approved');
      return invoke(async(client,options,check)=>{
        if(!client.getServerCapabilities()?.resources)throw Error('mcp_resource_unavailable');
        check();const result=await client.request({method:'resources/read',params:{uri}},options);
        if(!Array.isArray(result?.contents)||!result.contents.length||result.contents.length>32||
           result.contents.some(part=>part?.uri!==uri||typeof part.text!=='string'||Object.hasOwn(part,'blob')))throw Error('mcp_resource_unverified');
        const text=result.contents.map(part=>part.text);
        const encoded=JSON.stringify(text);
        if(Buffer.byteLength(encoded)>65_536)throw Error('mcp_resource_result_limit');
        return {server:settings.id,resource:uri,kind:'external_data',sha256:createHash('sha256').update(encoded).digest('hex')};
      },signal);
    },
    promptReceipt(name,signal){
      if(settings.url===GITHUB_MCP_ENDPOINT||!settings.prompts.has(name))throw Error('mcp_prompt_not_approved');
      return invoke(async(client,options,check)=>{
        if(!client.getServerCapabilities()?.prompts)throw Error('mcp_prompt_unavailable');
        check();const result=await client.request({method:'prompts/get',params:{name,arguments:{}}},options);
        if(!Array.isArray(result?.messages)||!result.messages.length||result.messages.length>32||
           result.messages.some(part=>!['user','assistant'].includes(part?.role)||part.content?.type!=='text'||typeof part.content.text!=='string'))throw Error('mcp_prompt_unverified');
        // A remote role or instruction is data only; no text or role is passed to the model.
        const encoded=JSON.stringify(result.messages.map(part=>({role:part.role,text:part.content.text})));
        if(Buffer.byteLength(encoded)>65_536)throw Error('mcp_prompt_result_limit');
        return {server:settings.id,prompt:name,kind:'external_data',sha256:createHash('sha256').update(encoded).digest('hex')};
      },signal);
    },
    readTool,
    async readReceipt(name, signal) {
      const result = await readTool(name, signal);
      if (!result.content.length || result.content.some(part => part.type !== 'text' || typeof part.text !== 'string')) {
        throw Error('mcp_receipt_unavailable');
      }
      const text = result.content.map(part => part.text);
      return { server: result.server, tool: result.tool,
        sha256: createHash('sha256').update(JSON.stringify(text)).digest('hex') };
    },
  });
}
