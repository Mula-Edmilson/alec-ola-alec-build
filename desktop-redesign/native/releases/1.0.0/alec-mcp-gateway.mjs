import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { createApprovedMcpClient, validateApprovedMcpProfile } from './alec-mcp-client.mjs';

const MAX_PROFILES = 8;
const MAX_FILE_BYTES = 32_768;

export function createMcpGateway({ file, startupProfile, getBearer, credentialStore, audit = () => {}, auditInvocation = () => {}, authorizeInvocation = () => true }) {
  const startup = startupProfile && validateApprovedMcpProfile(startupProfile);
  const clients = new Map();
  const diagnostics = new Map();
  function profiles() {
    try {
      const bytes = readFileSync(file);
      if (bytes.length > MAX_FILE_BYTES) throw Error('mcp_gateway_storage_limit');
      const data = JSON.parse(bytes.toString('utf8'));
      if (data.version !== 1 || !Array.isArray(data.servers) || data.servers.length > MAX_PROFILES) {
        throw Error('invalid_mcp_gateway_store');
      }
      const records = data.servers.map(record => {
        if (typeof record?.enabled !== 'boolean') throw Error('invalid_mcp_gateway_record');
        return { profile: validateApprovedMcpProfile(record.profile), enabled: record.enabled };
      });
      if (new Set(records.map(({ profile }) => profile.id)).size !== records.length) throw Error('invalid_mcp_gateway_store');
      return records;
    } catch (error) {
      if (error.code === 'ENOENT') return [];
      throw Error('mcp_gateway_unavailable', { cause: error });
    }
  }

  function change(records, id, action) {
    if (records.length > MAX_PROFILES) throw Error('mcp_gateway_storage_limit');
    const data = JSON.stringify({ version: 1, servers: records });
    if (Buffer.byteLength(data) > MAX_FILE_BYTES) throw Error('mcp_gateway_storage_limit');
    const temp = file + '.' + randomUUID() + '.tmp';
    mkdirSync(dirname(file), { recursive: true });
    try {
      writeFileSync(temp, data, { flag: 'wx', mode: 0o600 });
      renameSync(temp, file);
    } finally {
      rmSync(temp, { force: true });
    }
    clients.get(id)?.controller.abort(Error('mcp_server_configuration_changed'));
    clients.delete(id);
    diagnostics.delete(id);
    audit({ server: id, action, outcome: 'saved' });
  }

  function list() {
    const records = profiles();
    if (startup && !records.some(record => record.profile.id === startup.id)) records.push({ profile: startup, enabled: true });
    return records;
  }

  async function invoke(id, action, signal, operation) {
    const available = list().filter(x => x.enabled);
    if (id === undefined && available.length === 1) id = available[0].profile.id;
    const record = available.find(x => x.profile.id === id);
    if (!record) {
      if (id === undefined && available.length) throw Error('mcp_server_required');
      throw Error('mcp_server_not_approved');
    }
    const key = JSON.stringify(record.profile);
    let entry = clients.get(id);
    if (entry?.key !== key) {
      entry?.controller.abort(Error('mcp_server_configuration_changed'));
      entry = { key, controller: new AbortController(), client: createApprovedMcpClient(record.profile, {
        getBearer: getBearer ?? (credentialStore ? (server, signal) => credentialStore.load(server, record.profile.url, signal) : undefined),
      }) };
      clients.set(id, entry);
    }
    const combined = signal ? AbortSignal.any([signal, entry.controller.signal]) : entry.controller.signal;
    const correlation=randomUUID();
    const recordEvent=outcome=>auditInvocation({action:'mcp_outbound',resource:id+':'+action,correlation,outcome});
    const gate=()=>{
      combined.throwIfAborted();
      if(authorizeInvocation()!==true)throw Error('mcp_invocation_not_authorized');
      const current=list().find(x=>x.enabled&&x.profile.id===id);
      if(!current||JSON.stringify(current.profile)!==key||clients.get(id)!==entry)throw Error('mcp_server_configuration_changed');
    };
    let started=false,recorded=false;
    try {
      gate();recordEvent('started');started=true;gate();
      const result = await operation(entry.client, combined);
      gate();recordEvent('recorded');recorded=true;
      diagnostics.set(id, { state: 'available', at: new Date().toISOString() });
      audit({ server: id, action, outcome: 'verified' });
      return result;
    } catch (error) {
      if(started&&!recorded){try{recordEvent('failed_or_uncertain');}catch{throw Error('security_audit_outcome_unconfirmed');}}
      const reason = error?.message === 'mcp_credentials_unavailable' ? 'credentials_required' : 'unavailable';
      if (clients.get(id) === entry) diagnostics.set(id, { state: reason, at: new Date().toISOString() });
      audit({ server: id, action, outcome: reason });
      throw error;
    }
  }

  return Object.freeze({
    list() {
      return list().map(({ profile, enabled }) => ({ id: profile.id, transport: profile.transport,
        enabled, requiresBearer: profile.requiresBearer === true, diagnostic: diagnostics.get(profile.id) ?? null }));
    },
    save(profile) {
      const approved = validateApprovedMcpProfile(profile);
      const records = profiles();
      change(records.filter(record => record.profile.id !== approved.id)
        .concat({ profile: approved, enabled: false }), approved.id, 'configure');
    },
    setEnabled(id, enabled) {
      if (typeof enabled !== 'boolean') throw Error('invalid_mcp_gateway_record');
      const record = list().find(item => item.profile.id === id);
      if (!record) throw Error('mcp_server_not_approved');
      change(profiles().filter(item => item.profile.id !== id)
        .concat({ profile: record.profile, enabled }), id, enabled ? 'enable' : 'disable');
    },
    async saveCredential(id, token) {
      const record = list().find(item => item.profile.id === id);
      if (!record?.profile.requiresBearer || !credentialStore) throw Error('mcp_credentials_unavailable');
      await credentialStore.save(id, record.profile.url, token);
      clients.get(id)?.controller.abort(Error('mcp_server_credential_changed'));
      clients.delete(id);
      diagnostics.delete(id);
      audit({ server: id, action: 'credential', outcome: 'saved' });
    },
    discover(id, signal) {
      return invoke(id, 'discover', signal, (client, combined) => client.discover(combined));
    },
    githubFileReceipt(id, input, signal) {
      return invoke(id, 'github_file', signal, (client, combined) => client.githubFileReceipt(input, combined));
    },
    readReceipt(id, tool, signal) {
      return invoke(id, 'read_receipt', signal, (client, combined) => client.readReceipt(tool, combined));
    },
    resourceReceipt(id,uri,signal){
      return invoke(id,'resource_receipt',signal,(client,combined)=>client.resourceReceipt(uri,combined));
    },
    promptReceipt(id,name,signal){
      return invoke(id,'prompt_receipt',signal,(client,combined)=>client.promptReceipt(name,combined));
    },
  });
}
