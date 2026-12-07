import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, readSync, openSync, closeSync, fstatSync, fsyncSync, rmdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const MAX_RECORDS = 16;
const MAX_BYTES = 220 * 1024;
const OPERATION = /^[a-z][a-z0-9_]{0,47}$/;
const PERMISSIONS = new Set(['read_documents','write_documents','observe_windows','control_windows','network','process']);
function keys(values) {
  if (!Array.isArray(values) || !values.length || values.length > 12 || values.some(value => !OPERATION.test(value))) {
    throw Error('invalid_capability_request');
  }
  return [...new Set(values)];
}
function field(value, max) {
  if (typeof value !== 'string' || !value.trim() || value.length > max || /[\p{C}]/u.test(value)) throw Error('invalid_capability_field');
  return value.trim();
}
function testCases(value) {
  if (!Array.isArray(value) || !value.length || value.length > 8) throw Error('capability_tests_required');
  return value.map(item => field(item, 320));
}
function normalize(spec, requested) {
  if (!spec || !Array.isArray(spec.permissions) || spec.permissions.length > 6 ||
      spec.permissions.some(permission => !PERMISSIONS.has(permission))) throw Error('invalid_capability_manifest');
  const source = spec.source;
  if (source != null && (typeof source !== 'string' || Buffer.byteLength(source) > 8192 || /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(source))) {
    throw Error('invalid_quarantine_source');
  }
  return {
    requested, title: field(spec.title, 100), description: field(spec.description, 600),
    permissions: [...new Set(spec.permissions)], positive: testCases(spec.positive),
    negative: testCases(spec.negative), source: source ?? null,
  };
}
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

export function createCapabilityGaps({ file, getOperations }) {
  let seenFile=false;
  const lock=file+'.writer-lock';
  function locked(fn){
    mkdirSync(dirname(file),{recursive:true,mode:0o700});
    try{mkdirSync(lock,{mode:0o700});}catch(error){if(error.code==='EEXIST')throw Error('capability_writer_busy_or_interrupted');throw error;}
    try{return fn();}finally{rmdirSync(lock);}
  }
  function records() {
    try {
      const fd=openSync(file,'r');let bytes;
      try{
        const stat=fstatSync(fd);
        if(!stat.isFile()||stat.nlink!==1||stat.size>MAX_BYTES)throw Error('capability_store_limit');
        const buffer=Buffer.alloc(MAX_BYTES+1);let n=0;
        while(n<buffer.length){const count=readSync(fd,buffer,n,buffer.length-n,null);if(!count)break;n+=count;}
        if(n!==stat.size||n>MAX_BYTES)throw Error('capability_store_limit');
        bytes=buffer.subarray(0,n);
      }finally{closeSync(fd);}
      seenFile=true;
      const text=bytes.toString('utf8');
      if(!Buffer.from(text,'utf8').equals(bytes))throw Error('capability_store_encoding');
      const data=JSON.parse(text);
      if (data.version !== 1 || !Array.isArray(data.entries) || data.entries.length > MAX_RECORDS) throw Error('invalid_capability_store');
      const seen = new Set();
      return data.entries.map(entry => {
        if (typeof entry.id !== 'string' || !/^[0-9a-f-]{36}$/i.test(entry.id) || seen.has(entry.id)) throw Error('invalid_capability_record');
        seen.add(entry.id);
        const spec = normalize(entry.spec, keys(entry.spec.requested));
        if (digest(spec) !== entry.digest) throw Error('capability_integrity_failed');
        return { id: entry.id, spec, digest: entry.digest };
      });
    } catch (error) {
      if (error.code !== 'ENOENT'||seenFile) throw Error('capability_quarantine_unavailable', { cause: error });
      return [];
    }
  }
  function save(next) {
    const data = JSON.stringify({ version: 1, entries: next });
    if (next.length > MAX_RECORDS || Buffer.byteLength(data) > MAX_BYTES) throw Error('capability_quarantine_full');
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
    const temp = file + '.' + randomUUID() + '.tmp';
    let fd;
    try{
      fd=openSync(temp,'wx',0o600);writeFileSync(fd,data,'utf8');fsyncSync(fd);closeSync(fd);fd=undefined;
      renameSync(temp,file);seenFile=true;
    }finally{if(fd!==undefined)closeSync(fd);rmSync(temp,{force:true});}
  }
  function inspect(values) {
    const requested = keys(values);
    const inventory = getOperations();
    return {
      available: requested.filter(operation => Object.hasOwn(inventory, operation)),
      missing: requested.filter(operation => !Object.hasOwn(inventory, operation)),
    };
  }
  function view({ id, spec, digest }) {
    return { id, digest, title: spec.title, requested: [...spec.requested], permissions: [...spec.permissions],
      positiveTests: spec.positive.length, negativeTests: spec.negative.length, sourcePresent: spec.source !== null,
      state: 'quarantined', reason: 'no_verified_code_isolation' };
  }
  function quarantine(values, info) {
    const { missing } = inspect(values);
    if (!missing.length) throw Error('requested_capability_exists');
    const spec = normalize(info, missing);
    const signature = digest(spec);
    return locked(()=>{
      const current=records();
      if(current.some(entry=>entry.digest===signature))throw Error('duplicate_capability_proposal');
      const entry={id:randomUUID(),spec,digest:signature};
      save([entry,...current]);return view(entry);
    });
  }
  function discard(id) {
    return locked(()=>{
      const current=records(),next=current.filter(entry=>entry.id!==id);
      if(next.length===current.length)return false;
      save(next);return true;
    });
  }
  return Object.freeze({ inspect, quarantine, discard, list: () => records().map(view) });
}
