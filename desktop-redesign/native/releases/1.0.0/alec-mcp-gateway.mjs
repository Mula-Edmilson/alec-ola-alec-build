import { randomUUID } from 'node:crypto';
import { mkdirSync, lstatSync, fstatSync, openSync, closeSync, readSync, readFileSync, fsyncSync, renameSync, rmSync, rmdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { createApprovedMcpClient, validateApprovedMcpProfile } from './alec-mcp-client.mjs';

const MAX_PROFILES = 8;
const MAX_FILE_BYTES = 32_768;

export function createMcpGateway({ file, startupProfile, getBearer, credentialStore, audit = () => {}, auditInvocation = () => {}, authorizeInvocation = () => true }) {
  const startup = startupProfile && validateApprovedMcpProfile(startupProfile);
  const clients = new Map();
  const diagnostics = new Map();
  // A continuity marker prevents fallback to the startup grant after a
  // previously initialized store disappears. It is not an independent root
  // of trust against a process that can erase both files.
  const marker=file+'.initialized',lock=file+'.writer-lock';
  let seen=false;
  function regularBytes(path,limit){
    const before=lstatSync(path);
    if(!before.isFile()||before.isSymbolicLink()||before.nlink!==1||before.size>limit)throw Error('invalid_mcp_gateway_store');
    const fd=openSync(path,'r');
    try{
      const stat=fstatSync(fd);
      if(!stat.isFile()||stat.nlink!==1||stat.ino!==before.ino||stat.dev!==before.dev||stat.size!==before.size)throw Error('invalid_mcp_gateway_store');
      const bytes=Buffer.alloc(limit+1);let n=0;
      while(n<bytes.length){const count=readSync(fd,bytes,n,bytes.length-n,null);if(!count)break;n+=count;}
      if(n!==stat.size||n>limit)throw Error('mcp_gateway_storage_limit');
      const raw=bytes.subarray(0,n),text=raw.toString('utf8');
      if(!Buffer.from(text,'utf8').equals(raw))throw Error('invalid_mcp_gateway_encoding');
      return text;
    }finally{closeSync(fd);}
  }
  function initialized(){
    try{if(regularBytes(marker,32)!=='ALEC-MCP-GATEWAY-v1\n')throw Error('invalid_mcp_gateway_marker');return true;}
    catch(error){if(error.code==='ENOENT')return false;throw error;}
  }
  function mark(){
    if(initialized())return;
    const fd=openSync(marker,'wx',0o600);
    try{writeFileSync(fd,'ALEC-MCP-GATEWAY-v1\n','utf8');fsyncSync(fd);}finally{closeSync(fd);}
  }
  function locked(operation){
    mkdirSync(dirname(file),{recursive:true,mode:0o700});
    try{mkdirSync(lock,{mode:0o700});}catch(error){throw Error('mcp_gateway_unavailable',{cause:error});}
    try{return operation();}finally{rmdirSync(lock);}
  }
  function readProfiles(){
    const marked=initialized();
    let text;
    try{text=regularBytes(file,MAX_FILE_BYTES);}
    catch(error){
      if(error.code==='ENOENT'&&!marked&&!seen)return null;
      throw error;
    }
    const data=JSON.parse(text);
    if(data.version!==1||!Array.isArray(data.servers)||data.servers.length>MAX_PROFILES)throw Error('invalid_mcp_gateway_store');
    const records=data.servers.map(record=>{
      if(typeof record?.enabled!=='boolean')throw Error('invalid_mcp_gateway_record');
      return {profile:validateApprovedMcpProfile(record.profile),enabled:record.enabled};
    });
    if(new Set(records.map(({profile})=>profile.id)).size!==records.length)throw Error('invalid_mcp_gateway_store');
    seen=true;
    // Adopt existing v1 records once without changing grants.
    if(!marked)mark();
    return records;
  }
  function persist(records){
    if(records.length>MAX_PROFILES)throw Error('mcp_gateway_storage_limit');
    const data=JSON.stringify({version:1,servers:records});
    if(Buffer.byteLength(data)>MAX_FILE_BYTES)throw Error('mcp_gateway_storage_limit');
    const temp=file+'.'+randomUUID()+'.tmp';let fd,renamed=false;
    try{
      fd=openSync(temp,'wx',0o600);writeFileSync(fd,data,'utf8');fsyncSync(fd);closeSync(fd);fd=undefined;
      // Marker precedes the first published configuration. A crash in
      // between fails closed rather than recreating an enabled profile.
      mark();renameSync(temp,file);renamed=true;seen=true;
    }finally{if(fd!==undefined)closeSync(fd);if(!renamed)rmSync(temp,{force:true});}
  }
  function current(){
    const records=readProfiles();
    if(records!==null)return records;
    if(!startup)return [];
    const initial=[{profile:startup,enabled:true}];persist(initial);return initial;
  }
  function list(){
    try{return locked(current);}catch(error){throw Error('mcp_gateway_unavailable',{cause:error});}
  }
  function change(id,action,transform){
    locked(()=>persist(transform(current())));
    clients.get(id)?.controller.abort(Error('mcp_server_configuration_changed'));
    clients.delete(id);diagnostics.delete(id);
    audit({server:id,action,outcome:'saved'});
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
      const controller=new AbortController();
      const assertDispatch=()=>{
        controller.signal.throwIfAborted();
        if(authorizeInvocation()!==true)throw Error('mcp_invocation_not_authorized');
        const current=list().find(x=>x.enabled&&x.profile.id===id);
        if(!current||JSON.stringify(current.profile)!==key||clients.get(id)?.controller!==controller)throw Error('mcp_server_configuration_changed');
      };
      entry={key,controller,client:createApprovedMcpClient(record.profile,{
        getBearer:getBearer??(credentialStore?(server,signal)=>credentialStore.load(server,record.profile.url,signal):undefined),
        assertDispatch,
      })};
      clients.set(id,entry);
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
    let started=false;
    try {
      gate();recordEvent('started');started=true;gate();
      const result = await operation(entry.client, combined);
      gate();recordEvent('recorded');gate();
      diagnostics.set(id, { state: 'available', at: new Date().toISOString() });
      audit({ server: id, action, outcome: 'verified' });
      gate();return result;
    } catch (error) {
      if(started){try{recordEvent('failed_or_uncertain');}catch{throw Error('security_audit_outcome_unconfirmed');}}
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
      change(approved.id,'configure',records=>records.filter(record=>record.profile.id!==approved.id)
        .concat({profile:approved,enabled:false}));
    },
    setEnabled(id, enabled) {
      if (typeof enabled !== 'boolean') throw Error('invalid_mcp_gateway_record');
      change(id,enabled?'enable':'disable',records=>{
        const record=records.find(item=>item.profile.id===id);
        if(!record)throw Error('mcp_server_not_approved');
        return records.filter(item=>item.profile.id!==id).concat({profile:record.profile,enabled});
      });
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
