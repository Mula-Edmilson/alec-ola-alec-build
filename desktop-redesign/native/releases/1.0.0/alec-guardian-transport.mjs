// Loopback-only transport. Advance requests are HMAC authenticated and
// responses Ed25519 authenticated by the anchor protocol, not by TCP origin.
import {spawnSync} from 'node:child_process';
import {readFileSync,lstatSync} from 'node:fs';
import {isAbsolute} from 'node:path';
import {createGuardianClient} from './alec-guardian-anchor.mjs';
export function readGuardianFile(file,max){
 if(typeof file!=='string'||!isAbsolute(file))throw Error('guardian_file_path');
 const st=lstatSync(file);
 if(!st.isFile()||st.isSymbolicLink()||st.nlink!==1||st.size<1||st.size>max)throw Error('guardian_file_invalid');
 const data=readFileSync(file);if(data.length!==st.size)throw Error('guardian_file_changed');
 return data;
}
const clientSource=String.raw`
const http=require('node:http'),fs=require('node:fs');
const data=fs.readFileSync(0);
if(data.length>4096)process.exit(2);
const request=http.request({host:'127.0.0.1',port:Number(process.argv[1]),path:'/v1/anchor',method:'POST',headers:{'Content-Type':'application/json','Content-Length':data.length},timeout:3000},res=>{
 let size=0,chunks=[];if(res.statusCode!==200){res.resume();process.exitCode=3;return;}
 res.on('data',b=>{size+=b.length;if(size>4096){res.destroy();process.exitCode=4;}else chunks.push(b);});
 res.on('end',()=>{if(!process.exitCode)process.stdout.write(Buffer.concat(chunks));});
 res.on('error',()=>{process.exitCode=5;});
});
request.on('timeout',()=>request.destroy());request.on('error',()=>{process.exitCode=6;});request.end(data);
`;
export function createLoopbackGuardianTransport(port){
 if(!Number.isInteger(port)||port<1||port>65535)throw Error('guardian_port_invalid');
 return message=>{
  const input=JSON.stringify(message);
  if(Buffer.byteLength(input)>4096)throw Error('guardian_request_limit');
  const child=spawnSync(process.execPath,['-e',clientSource,String(port)],{input,encoding:'utf8',timeout:5000,maxBuffer:8192,windowsHide:true,stdio:['pipe','pipe','ignore'],env:Object.fromEntries(Object.entries(process.env).filter(([k])=>!['node_options','node_path'].includes(k.toLowerCase())))});
  if(child.error||child.status!==0||!child.stdout||Buffer.byteLength(child.stdout)>4096)throw Error('guardian_transport_unavailable');
  return JSON.parse(child.stdout);
 };
}
export function readGuardianClient(configFile){
 const config=JSON.parse(readGuardianFile(configFile,8192).toString('utf8'));
 if(!config||Object.keys(config).sort().join(',')!=='id,port,publicKeyFile,requestKeyFile,version'||config.version!==1)throw Error('guardian_config_invalid');
 return createGuardianClient({id:config.id,publicKey:readGuardianFile(config.publicKeyFile,8192),requestKey:readGuardianFile(config.requestKeyFile,32),transport:createLoopbackGuardianTransport(config.port)});
}
