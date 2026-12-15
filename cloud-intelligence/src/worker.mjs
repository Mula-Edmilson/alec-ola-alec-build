import {runScheduledAgent} from './scheduled-agent.mjs';
// ALEC Cloud Intelligence: isolated, opt-in, single-workspace API.
// No public deployment until a separate host security review and device enrolment.
// Cloud records contain only client-encrypted envelopes; cloud responses are data.
const kinds = ['memory','mission','heal','reflection','suggestion'];
const idPattern = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,95}$/u;
const tokenPattern = /^[a-f0-9]{64}$/u;
const reply = (status, body) => new Response(JSON.stringify(body), {
  status, headers: {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}
});
const error = (status, code) => reply(status, {error:code});
const now = () => Math.floor(Date.now()/1000);
async function sha256(value) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))), b=>b.toString(16).padStart(2,'0')).join('');
}
async function bodyLimited(request) {
  if (!request.body || !/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||'')) throw Error('invalid_body');
  const reader=request.body.getReader(), decoder=new TextDecoder('utf-8',{fatal:true});
  let size=0, text='';
  try {
    while(true) {
      const {value,done}=await reader.read();
      if(done) break;
      size+=value.byteLength;
      if(size>40000) { await reader.cancel(); throw Error('body_too_large'); }
      text+=decoder.decode(value,{stream:true});
    }
    return JSON.parse(text+decoder.decode());
  } finally { reader.releaseLock(); }
}
export function normalizeMutation(value, timestamp=now()) {
  if(!value||typeof value!=='object'||Array.isArray(value)||
    Object.keys(value).some(k=>!['kind','id','baseRevision','ciphertext','deleted','expiresAt'].includes(k))||
    !kinds.includes(value.kind)||typeof value.id!=='string'||!idPattern.test(value.id)||
    !Number.isSafeInteger(value.baseRevision)||value.baseRevision<0||value.baseRevision>=2147483647||
    typeof value.deleted!=='boolean') throw Error('invalid_mutation');
  const expires=value.expiresAt??null;
  const ciphertext=value.ciphertext??null;
  if(value.deleted) {
    if(value.baseRevision===0||ciphertext!==null||expires!==null) throw Error('invalid_mutation');
  } else {
    // Versioned AES-GCM envelope: v1.<96-bit IV base64url>.<ciphertext+tag base64url>.
    // This validates framing, not proof of encryption or authenticity; clients must use AES-GCM.
    if(typeof ciphertext!=='string'||ciphertext.length>32768||
      !/^v1\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]{23,32740}$/u.test(ciphertext)||
      !(expires===null||(Number.isSafeInteger(expires)&&expires>0&&expires<=timestamp+31536000))) throw Error('invalid_mutation');
  }
  return {kind:value.kind,id:value.id,baseRevision:value.baseRevision,ciphertext,deleted:value.deleted,expiresAt:expires};
}
const first=(db,sql,...args)=>db.prepare(sql).bind(...args).first();
const all=async(db,sql,...args)=>(await db.prepare(sql).bind(...args).all()).results;
const run=(db,sql,...args)=>db.prepare(sql).bind(...args).run();
async function authenticate(request,db) {
  const match=/^Bearer ([a-f0-9]{64})$/u.exec(request.headers.get('authorization')||'');
  if(!match||!tokenPattern.test(match[1]))return null;
  const digest=await sha256(match[1]);
  const row=await first(db,'SELECT device_id,device_type,scopes FROM cloud_devices WHERE token_digest=? AND revoked_at IS NULL',digest);
  if(!row)return null;
  const scopes=JSON.parse(row.scopes);
  if(!Array.isArray(scopes)||scopes.length>20||scopes.some(s=>typeof s!=='string'||!kinds.some(k=>s===k+':read'||s===k+':write')))return null;
  return {id:row.device_id,type:row.device_type,scopes,digest};
}
async function stillAuthorized(db,auth) {
  const current=await first(db,'SELECT scopes,device_type FROM cloud_devices WHERE device_id=? AND token_digest=? AND revoked_at IS NULL',auth.id,auth.digest);
  return !!current&&current.device_type===auth.type&&JSON.stringify(JSON.parse(current.scopes))===JSON.stringify(auth.scopes);
}
async function audit(db,auth,action,outcome,requestId=null) {
  await run(db,'INSERT INTO cloud_audit(device_id,action,outcome,request_id,recorded_at) VALUES(?,?,?,?,?)',auth.id,action,outcome,requestId,now());
}
async function receipt(db,auth,requestId) {
  return first(db,'SELECT seq,kind,record_id,revision,deleted,changed_at FROM cloud_changes WHERE device_id=? AND request_id=?',auth.id,requestId);
}
// The archive namespace is separate from the automatic metadata checkpoint.
// Android never receives archive scopes or the independent archive key.
function ownerAllows(auth,kind,id){
  if(!/^desktop-/i.test(id))return true;
  return auth.type==='desktop'&&(id==='desktop-'+auth.id||
    (kind==='mission'&&id==='desktop-'+auth.id+'-recovery'));
}
async function mutate(request,db,auth) {
  let value;
  try {value=normalizeMutation(await bodyLimited(request));}
  catch(e){return error(e.message==='body_too_large'?413:400,'invalid_body');}
  if(auth.type==='android'){await audit(db,auth,'record_write','denied');return error(403,'read_only_device');}
  if(!ownerAllows(auth,value.kind,value.id)){
    await audit(db,auth,'record_write','denied');return error(403,'owner_denied');
  }
  if(!auth.scopes.includes(value.kind+':write')){await audit(db,auth,'record_write','denied');return error(403,'scope_denied');}
  // Deterministic idempotency key binds the exact normalized request.
  const requestId=await sha256(JSON.stringify(value));
  await audit(db,auth,'record_write_attempt','allowed',requestId);
  if(!await stillAuthorized(db,auth))return error(403,'revoked');
  let observed=await receipt(db,auth,requestId);
  if(observed){
    if(!await stillAuthorized(db,auth))return error(403,'revoked');
    await audit(db,auth,'record_write_replay','allowed',requestId);
    return reply(200,{receipt:observed,replayed:true});
  }
  if(value.expiresAt!==null&&value.expiresAt<=now())return error(400,'expired_record');
  const timestamp=now(), next=value.baseRevision+1, deleted=value.deleted?1:0;
  try {
    if(value.baseRevision===0){
      await first(db,'INSERT INTO cloud_records(kind,record_id,revision,ciphertext,deleted,updated_at,expires_at,device_id,request_id) SELECT ?,?,?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM cloud_devices d,json_each(d.scopes) s WHERE d.device_id=? AND d.token_digest=? AND d.revoked_at IS NULL AND s.value=?) ON CONFLICT(kind,record_id) DO NOTHING RETURNING revision',value.kind,value.id,next,value.ciphertext,deleted,timestamp,value.expiresAt,auth.id,requestId,auth.id,auth.digest,value.kind+':write');
    } else {
      await first(db,'UPDATE cloud_records SET revision=?,ciphertext=?,deleted=?,updated_at=?,expires_at=?,device_id=?,request_id=? WHERE kind=? AND record_id=? AND revision=? AND deleted=0 AND EXISTS (SELECT 1 FROM cloud_devices d,json_each(d.scopes) s WHERE d.device_id=? AND d.token_digest=? AND d.revoked_at IS NULL AND s.value=?) RETURNING revision',next,value.ciphertext,deleted,timestamp,value.expiresAt,auth.id,requestId,value.kind,value.id,value.baseRevision,auth.id,auth.digest,value.kind+':write');
    }
  } catch {
    observed=await receipt(db,auth,requestId);
    if(!observed)throw Error('write_unverified');
  }
  observed=observed||await receipt(db,auth,requestId);
  if(!await stillAuthorized(db,auth))return error(403,'revoked_effect_may_exist');
  await audit(db,auth,'record_write',observed?'allowed':'conflict',requestId);
  return observed?reply(200,{receipt:observed}):error(409,'revision_conflict');
}
async function androidMayRead(db,auth,kind,id){
  if(auth.type!=='android')return ownerAllows(auth,kind,id);
  if(kind!=='memory')return false;
  const row=await first(db,"SELECT g.reader_id FROM cloud_pair_grants g JOIN cloud_devices d ON d.device_id=g.owner_id WHERE g.reader_id=? AND g.record_id=? AND g.revoked_at IS NULL AND d.revoked_at IS NULL AND d.device_type='desktop'",auth.id,id);
  return !!row;
}
async function getRecord(db,auth,kind,id) {
  if(!kinds.includes(kind)||!idPattern.test(id))return error(400,'invalid_record');
  if(!auth.scopes.includes(kind+':read')||!await androidMayRead(db,auth,kind,id)){await audit(db,auth,'record_read','denied');return error(403,'scope_denied');}
  const timestamp=now();
  const record=await first(db,'SELECT kind,record_id,revision,CASE WHEN expires_at IS NOT NULL AND expires_at<=? THEN NULL ELSE ciphertext END AS ciphertext,deleted,updated_at,expires_at,CASE WHEN deleted=0 AND expires_at IS NOT NULL AND expires_at<=? THEN 1 ELSE 0 END AS expired FROM cloud_records WHERE kind=? AND record_id=?',timestamp,timestamp,kind,id);
  if(!await stillAuthorized(db,auth))return error(403,'revoked');
  if(!await androidMayRead(db,auth,kind,id))return error(403,'grant_revoked');
  await audit(db,auth,'record_read','allowed');
  return record?reply(200,{record}):error(404,'not_found');
}
async function changes(db,auth,url) {
  const cursorText=url.searchParams.get('cursor')||'0';
  const cursor=Number(cursorText);
  if(!/^\d{1,15}$/u.test(cursorText)||!Number.isSafeInteger(cursor))return error(400,'invalid_cursor');
  const permitted=kinds.filter(k=>auth.scopes.includes(k+':read')&&(auth.type!=='android'||k==='memory'));
  if(!permitted.length){await audit(db,auth,'sync_read','denied');return error(403,'scope_denied');}
  const placeholders=permitted.map(()=>'?').join(',');
  const items=auth.type==='android'
    ?await all(db,"SELECT c.seq,c.kind,c.record_id,c.revision,c.deleted,c.changed_at FROM cloud_changes c JOIN cloud_pair_grants g ON c.record_id=g.record_id JOIN cloud_devices d ON d.device_id=g.owner_id WHERE c.seq>? AND c.kind='memory' AND g.reader_id=? AND g.revoked_at IS NULL AND d.revoked_at IS NULL AND d.device_type='desktop' ORDER BY c.seq LIMIT 100",cursor,auth.id)
    :await all(db,"SELECT seq,kind,record_id,revision,deleted,changed_at FROM cloud_changes WHERE seq>? AND kind IN ("+placeholders+") AND (record_id NOT LIKE 'desktop-%' OR (record_id=? AND ?='desktop') OR (kind='mission' AND record_id=? AND ?='desktop')) ORDER BY seq LIMIT 100",cursor,...permitted,'desktop-'+auth.id,auth.type,'desktop-'+auth.id+'-recovery',auth.type);
  if(!await stillAuthorized(db,auth))return error(403,'revoked');
  if(auth.type==='android')for(const item of items)if(!await androidMayRead(db,auth,item.kind,item.record_id))return error(403,'grant_revoked');
  await audit(db,auth,'sync_read','allowed');
  return reply(200,{changes:items,nextCursor:items.at(-1)?.seq??cursor,hasMore:items.length===100});
}
export default {
  async scheduled(_controller,env) {
    await runScheduledAgent(env);
  },
  async fetch(request,env) {
    if(env.ALEC_CLOUD_ENABLED!=='1'||!env.DB)return error(503,'disabled');
    try {
      const auth=await authenticate(request,env.DB);
      if(!auth)return error(401,'unauthorized');
      const url=new URL(request.url);
      if(request.method==='POST'&&url.pathname==='/v1/records')return await mutate(request,env.DB,auth);
      if(request.method==='GET'&&url.pathname==='/v1/changes')return await changes(env.DB,auth,url);
      const match=/^\/v1\/records\/([^/]+)\/([^/]+)$/u.exec(url.pathname);
      if(request.method==='GET'&&match)return await getRecord(env.DB,auth,match[1],match[2]);
      return error(404,'not_found');
    } catch { return error(503,'operation_unverified'); }
  }
};
