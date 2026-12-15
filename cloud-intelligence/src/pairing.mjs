// Local/offline pairing protocol. Transport the public request and response
// directly between devices. Confirm both SHA-256 fingerprints out of band.
// A fingerprint from the same untrusted transport is NOT authentication.
import {generateKeyPairSync,createPublicKey,diffieHellman,hkdfSync,randomBytes,randomUUID,createHash,createCipheriv,createDecipheriv,timingSafeEqual} from 'node:crypto';
import {parseBackupProfile} from './memory-backup.mjs';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u,hex=/^[a-f0-9]{64}$/u,b64=/^[A-Za-z0-9_-]+$/u;
const hash=v=>createHash('sha256').update(v).digest('hex');
const fp=v=>hash(JSON.stringify(v));
const check=(actual,expected)=>{if(typeof expected!=='string'||!hex.test(expected)||!timingSafeEqual(Buffer.from(actual,'hex'),Buffer.from(expected,'hex')))throw Error('pair_fingerprint_mismatch');};
const time=()=>Math.floor(Date.now()/1000);
function pub(value){
 if(typeof value!=='string'||value.length>256||!b64.test(value))throw Error('pair_public_key_invalid');
 const key=createPublicKey({key:Buffer.from(value,'base64url'),format:'der',type:'spki'});
 if(key.asymmetricKeyType!=='ec'||key.asymmetricKeyDetails?.namedCurve!=='prime256v1')throw Error('pair_public_key_invalid');
 return key;
}
const encode=key=>key.export({format:'der',type:'spki'}).toString('base64url');
function requestShape(r,now){
 if(!r||Object.keys(r).sort().join(',')!=='deviceId,expiresAt,publicKey,requestId,tokenDigest,version'||r.version!==1||
 !uuid.test(r.deviceId??'')||!uuid.test(r.requestId??'')||!hex.test(r.tokenDigest??'')||!Number.isSafeInteger(r.expiresAt)||r.expiresAt<=now||r.expiresAt>now+600)throw Error('pair_request_invalid');
 pub(r.publicKey);return {version:1,deviceId:r.deviceId,requestId:r.requestId,publicKey:r.publicKey,tokenDigest:r.tokenDigest,expiresAt:r.expiresAt};
}
function derive(privateKey,publicKey,requestId){
 const shared=diffieHellman({privateKey,publicKey});
 try{return Buffer.from(hkdfSync('sha256',shared,Buffer.from(requestId),Buffer.from('ALEC-pair-v1'),32));}finally{shared.fill(0);}
}
export function createPairRequest({clock=time}={}){
 const token=randomBytes(32).toString('hex'),keys=generateKeyPairSync('ec',{namedCurve:'prime256v1'}),now=clock();
 const request={version:1,deviceId:randomUUID(),requestId:randomUUID(),publicKey:encode(keys.publicKey),tokenDigest:hash(token),expiresAt:now+600};
 let consumed=false;
 return Object.freeze({request:Object.freeze(request),fingerprint:fp(request),
  accept(response,confirmedFingerprint){
   if(consumed||request.expiresAt<=clock())throw Error('pair_request_expired_or_consumed');
   if(!response||Object.keys(response).sort().join(',')!=='ciphertext,ephemeralKey,iv,requestId,tag,version'||response.version!==1||response.requestId!==request.requestId||
    typeof response.ciphertext!=='string'||response.ciphertext.length>2000||!b64.test(response.ciphertext)||typeof response.iv!=='string'||response.iv.length!==16||!b64.test(response.iv)||typeof response.tag!=='string'||response.tag.length!==22||!b64.test(response.tag))throw Error('pair_response_invalid');
   check(fp(response),confirmedFingerprint);
   const k=derive(keys.privateKey,pub(response.ephemeralKey),request.requestId);
   try{
    const d=createDecipheriv('aes-256-gcm',k,Buffer.from(response.iv,'base64url'));
    d.setAAD(Buffer.from(JSON.stringify(request)));d.setAuthTag(Buffer.from(response.tag,'base64url'));
    const plain=Buffer.concat([d.update(Buffer.from(response.ciphertext,'base64url')),d.final()]);
    try{
     const p=JSON.parse(plain.toString('utf8'));
     if(!p||p.version!==1||p.deviceId!==request.deviceId||p.requestId!==request.requestId||p.expiresAt!==request.expiresAt||!hex.test(p.memoryKey??'')||!uuid.test(p.ownerId??''))throw Error('pair_payload_invalid');
     const owner=parseBackupProfile(JSON.stringify({endpoint:p.endpoint,deviceId:p.ownerId}));
     consumed=true;
     return {endpoint:owner.endpoint,deviceId:request.deviceId,ownerId:p.ownerId,recordId:owner.recordId,token,memoryKey:p.memoryKey};
    }finally{plain.fill(0);}
   }finally{k.fill(0);}
  }
 });
}
export function approvePairRequest({request,confirmedFingerprint,ownerProfile,memoryKey,authorize=()=>false,clock=time}={}){
 if(authorize()!==true)throw Error('pair_not_authorized');
 const r=requestShape(request,clock());check(fp(r),confirmedFingerprint);
 const owner=parseBackupProfile(JSON.stringify({endpoint:ownerProfile?.endpoint,deviceId:ownerProfile?.deviceId}));
 if(r.deviceId===owner.deviceId||typeof memoryKey!=='string'||!hex.test(memoryKey))throw Error('pair_owner_invalid');
 const keys=generateKeyPairSync('ec',{namedCurve:'prime256v1'}),k=derive(keys.privateKey,pub(r.publicKey),r.requestId),iv=randomBytes(12);
 try{
  const c=createCipheriv('aes-256-gcm',k,iv);c.setAAD(Buffer.from(JSON.stringify(r)));
  const plaintext=Buffer.from(JSON.stringify({version:1,endpoint:owner.endpoint,ownerId:owner.deviceId,deviceId:r.deviceId,requestId:r.requestId,expiresAt:r.expiresAt,memoryKey}));
  try{
   const ciphertext=Buffer.concat([c.update(plaintext),c.final()]);
   const response={version:1,requestId:r.requestId,ephemeralKey:encode(keys.publicKey),iv:iv.toString('base64url'),ciphertext:ciphertext.toString('base64url'),tag:c.getAuthTag().toString('base64url')};
   if(authorize()!==true)throw Error('pair_not_authorized');
   return {response,fingerprint:fp(response),enrollment:{deviceId:r.deviceId,tokenDigest:r.tokenDigest,deviceType:'android',scopes:['memory:read'],ownerId:owner.deviceId,recordId:owner.recordId,expiresAt:r.expiresAt}};
  }finally{plaintext.fill(0);}
 }finally{k.fill(0);}
}
