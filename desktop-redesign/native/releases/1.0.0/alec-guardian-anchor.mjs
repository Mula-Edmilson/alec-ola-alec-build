// Fixed monotonic anchor protocol. Run the authority under a distinct OS
// identity; a key in the agent's account is not an independent trust root.
import {createHash,createHmac,randomUUID,sign,verify,timingSafeEqual,createPrivateKey,createPublicKey} from 'node:crypto';
import {closeSync,fsyncSync,lstatSync,openSync,readFileSync,writeFileSync} from 'node:fs';
import {isAbsolute} from 'node:path';
const ZERO='0'.repeat(64),SHA=/^[a-f0-9]{64}$/u,UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u;
const exact=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(v=>Object.hasOwn(x,v));
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const MAX=64*1024*1024;
function assertKey(key){if(!Buffer.isBuffer(key)||key.length!==32)throw Error('guardian_auth_key_invalid');}
function signed(body,key){return {body,signature:sign(null,Buffer.from(JSON.stringify(body)),key).toString('base64')};}
function verifyReceipt(receipt,key){
 if(!exact(receipt,['body','signature'])||typeof receipt.signature!=='string'||receipt.signature.length!==88||
   !verify(null,Buffer.from(JSON.stringify(receipt.body)),key,Buffer.from(receipt.signature,'base64')))throw Error('guardian_signature_invalid');
 const b=receipt.body;
 if(!exact(b,['version','id','count','head','previous','nonce'])||b.version!==1||!UUID.test(b.id)||!Number.isSafeInteger(b.count)||b.count<0||
   !SHA.test(b.head)||!SHA.test(b.previous)||!UUID.test(b.nonce))throw Error('guardian_receipt_invalid');
 return b;
}
function mac(body,key){return createHmac('sha256',key).update(JSON.stringify(body)).digest('hex');}
function authenticate(request,key){
 if(!exact(request,['body','mac'])||typeof request.mac!=='string'||!SHA.test(request.mac)||
   !timingSafeEqual(Buffer.from(request.mac,'hex'),Buffer.from(mac(request.body,key),'hex')))throw Error('guardian_request_unauthorized');
 const b=request.body;
 if(!exact(b,['version','id','count','previous','head','nonce'])||b.version!==1||!UUID.test(b.id)||!Number.isSafeInteger(b.count)||b.count<1||
   !SHA.test(b.previous)||!SHA.test(b.head)||b.previous===b.head||!UUID.test(b.nonce))throw Error('guardian_request_invalid');
 return b;
}
function append(file,value,flag){
 const line=JSON.stringify(value)+'\n';let fd;
 try{fd=openSync(file,flag,0o600);writeFileSync(fd,line,'utf8');fsyncSync(fd);}finally{if(fd!==undefined)closeSync(fd);}
}
// Provisioning is deliberately a separate, exclusive engineering/admin action.
// Never auto-bootstrap an absent authority ledger during runtime.
export function initializeGuardian({file,id,privateKey,baseline={count:0,head:ZERO}}){
 if(!isAbsolute(file)||!UUID.test(id))throw Error('guardian_provision_invalid');
 const key=createPrivateKey(privateKey);
 if(key.asymmetricKeyType!=='ed25519')throw Error('guardian_key_type');
 if(!exact(baseline,['count','head'])||!Number.isSafeInteger(baseline.count)||baseline.count<0||!SHA.test(baseline.head)||(baseline.count===0)!==(baseline.head===ZERO))throw Error('guardian_baseline_invalid');
 append(file,signed({version:1,id,count:baseline.count,head:baseline.head,previous:ZERO,nonce:randomUUID()},key),'wx');
}
export function createGuardianAuthority({file,id,privateKey,requestKey}){
 if(!isAbsolute(file)||!UUID.test(id))throw Error('guardian_configuration');
 assertKey(requestKey);
 const key=createPrivateKey(privateKey),pub=createPublicKey(key);
 if(key.asymmetricKeyType!=='ed25519')throw Error('guardian_key_type');
 let blocked=false,known=null,verifiedDigest=null,verifiedNonces=null;
 function checked(){
  if(blocked)throw Error('guardian_blocked');
  try{
   const stat=lstatSync(file);
   if(!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1||stat.size<1||stat.size>MAX)throw Error('guardian_ledger_invalid');
   const raw=readFileSync(file,'utf8');
   if(Buffer.byteLength(raw)!==stat.size||!raw.endsWith('\n'))throw Error('guardian_ledger_truncated');
   // Re-read and hash every byte on every request. After the initial full
   // signature verification, an identical digest is sufficient; any external
   // change blocks even if it contains a valid signed prefix.
   const digest=createHash('sha256').update(raw).digest('hex');
   if(known){
    if(digest!==verifiedDigest)throw Error('guardian_external_change');
    return {last:known,nonces:verifiedNonces,bytes:stat.size,raw};
   }
   let last=null;const nonces=new Set();
   for(const line of raw.slice(0,-1).split('\n')){
    const b=verifyReceipt(JSON.parse(line),pub);
    if(b.id!==id||b.previous!==(last?.head??ZERO)||nonces.has(b.nonce)||
      (last?b.count!==last.count+1||b.head===b.previous:(b.count===0)!==(b.head===ZERO)))throw Error('guardian_chain_invalid');
    nonces.add(b.nonce);last=b;
   }
   if(known&&(known.count!==last.count||known.head!==last.head||known.nonce!==last.nonce))throw Error('guardian_external_change');
   known=last;verifiedDigest=digest;verifiedNonces=nonces;return {last,nonces,bytes:stat.size,raw};
  }catch{blocked=true;throw Error('guardian_blocked');}
 }
 function advance(request){
  const b=authenticate(request,requestKey);
  const {last,nonces,bytes,raw}=checked();
  if(b.id!==id||b.count!==last.count+1||b.previous!==last.head||nonces.has(b.nonce))throw Error('guardian_nonmonotonic_request');
  const receipt=signed({version:1,id,count:b.count,head:b.head,previous:b.previous,nonce:b.nonce},key);
  if(bytes+Buffer.byteLength(JSON.stringify(receipt))+1>MAX)throw Error('guardian_capacity');
  try{append(file,receipt,'a');verifiedDigest=createHash('sha256').update(raw).update(JSON.stringify(receipt)+'\n').digest('hex');nonces.add(b.nonce);known=receipt.body;return receipt;}
  catch{blocked=true;throw Error('guardian_write_unconfirmed');}
 }
 // Fresh challenge, signed by the separate authority, defeats replay of a
 // stale state response. It does not confer access to OS operations.
 function attest(nonce){
  if(!UUID.test(nonce))throw Error('guardian_challenge_invalid');
  const {last}=checked();
  return signed({...last,nonce},key);
 }
 return Object.freeze({advance,attest});
}
export function createGuardianClient({id,publicKey,requestKey,transport}){
 if(!UUID.test(id)||typeof transport!=='function')throw Error('guardian_configuration');
 assertKey(requestKey);
 const key=createPublicKey(publicKey);
 if(key.asymmetricKeyType!=='ed25519')throw Error('guardian_key_type');
 function state(){
  const nonce=randomUUID(),body=verifyReceipt(transport({type:'attest',nonce}),key);
  if(body.id!==id||body.nonce!==nonce)throw Error('guardian_attestation_mismatch');
  return Object.freeze({count:body.count,head:body.head});
 }
 function advance({count,previous,head}){
  const nonce=randomUUID(),body={version:1,id,count,previous,head,nonce};
  const receipt=verifyReceipt(transport({type:'advance',request:{body,mac:mac(body,requestKey)}}),key);
  if(receipt.id!==id||receipt.nonce!==nonce||receipt.count!==count||receipt.previous!==previous||receipt.head!==head)throw Error('guardian_receipt_mismatch');
  return Object.freeze({count,head});
 }
 return Object.freeze({state,advance});
}
export function guardianDispatch(authority,message){
 if(exact(message,['type','nonce'])&&message.type==='attest')return authority.attest(message.nonce);
 if(exact(message,['type','request'])&&message.type==='advance')return authority.advance(message.request);
 throw Error('guardian_unknown_operation');
}
