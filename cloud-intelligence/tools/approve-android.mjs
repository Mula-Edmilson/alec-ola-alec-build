// Explicit offline approval on the original registered Windows Desktop.
// Usage: node cloud-intelligence/tools/approve-android.mjs <config-dir> <worker-origin> <desktop-uuid> <request.json> <verified-sha256>
import {resolve} from 'node:path';
import {lstatSync,openSync,fstatSync,readSync,closeSync} from 'node:fs';
import {createWindowsMcpCredentialStore} from '../../desktop-redesign/native/releases/1.0.0/alec-mcp-credential.mjs';
import {approveAndroidFromVault} from '../src/pairing-host.mjs';
if(process.platform!=='win32'||process.argv.length!==7)throw Error('Windows config directory, endpoint, Desktop UUID, request file and independently verified SHA-256 required');
const [configDir,endpoint,deviceId,requestFile,confirmedFingerprint]=process.argv.slice(2);
const directory=resolve(configDir),file=resolve(requestFile);
if(!lstatSync(directory).isDirectory())throw Error('config_directory_required');
const info=lstatSync(file);
if(!info.isFile()||info.nlink!==1||info.size>4096||info.size===0)throw Error('pair_request_file_invalid');
const fd=openSync(file,'r');let request;
try{
 const actual=fstatSync(fd);
 if(actual.dev!==info.dev||actual.ino!==info.ino||actual.size!==info.size)throw Error('pair_request_file_changed');
 const bytes=Buffer.alloc(info.size+1);let n=0;
 while(n<bytes.length){const count=readSync(fd,bytes,n,bytes.length-n,null);if(!count)break;n+=count;}
 if(n!==info.size)throw Error('pair_request_file_changed');
 request=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,n)));
}finally{closeSync(fd);}
const result=await approveAndroidFromVault({ownerProfile:{endpoint,deviceId},request,confirmedFingerprint,credentialStore:createWindowsMcpCredentialStore(resolve(directory,'alec-cloud-credentials')),authorize:()=>true});
// Only encrypted response, public digest, and expiring administrative grant statements.
// This explicit approval does not register the device or enable the Worker.
console.log(JSON.stringify(result,null,2));
