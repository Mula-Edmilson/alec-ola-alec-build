// Loopback-only transport. Advance requests are HMAC authenticated and
// responses Ed25519 authenticated by the anchor protocol, not by TCP origin.
import {spawnSync} from 'node:child_process';
import {Worker} from 'node:worker_threads';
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
// Original bounded subprocess transport retained for a comparative CI benchmark.
export function createSubprocessGuardianTransport(port){
 if(!Number.isInteger(port)||port<1||port>65535)throw Error('guardian_port_invalid');
 return message=>{
  const input=JSON.stringify(message);
  if(Buffer.byteLength(input)>4096)throw Error('guardian_request_limit');
  const child=spawnSync(process.execPath,['-e',clientSource,String(port)],{input,encoding:'utf8',timeout:5000,maxBuffer:8192,windowsHide:true,stdio:['pipe','pipe','ignore'],env:Object.fromEntries(Object.entries(process.env).filter(([k])=>!['node_options','node_path'].includes(k.toLowerCase())))});
  if(child.error||child.status!==0||!child.stdout||Buffer.byteLength(child.stdout)>4096)throw Error('guardian_transport_unavailable');
  return JSON.parse(child.stdout);
 };
}
// The journal API is synchronous; only the network worker performs async I/O.
// Shared memory carries one bounded reply, not private keys or a command line.
// No event-loop callback in the calling thread is needed to complete a request.
const workerSource=String.raw`
const {parentPort,workerData}=require('node:worker_threads');
const http=require('node:http');
parentPort.on('message',({input,shared})=>{
 const control=new Int32Array(shared,0,2),out=new Uint8Array(shared,8);
 let done=false;
 function finish(status,buffer){
  if(done)return;done=true;
  if(buffer&&buffer.length<=out.length){out.set(buffer);Atomics.store(control,1,buffer.length);}
  else if(buffer)status=-1;
  Atomics.store(control,0,status);Atomics.notify(control,0);
 }
 try{
  const req=http.request({host:'127.0.0.1',port:workerData.port,path:'/v1/anchor',method:'POST',headers:{'Content-Type':'application/json','Content-Length':Buffer.byteLength(input)},timeout:3000},res=>{
   if(res.statusCode!==200){res.resume();finish(-1);return;}
   let size=0,chunks=[];
   res.on('data',b=>{size+=b.length;if(size>4096){finish(-1);res.destroy();}else chunks.push(b);});
   res.on('end',()=>finish(1,Buffer.concat(chunks)));
   res.on('error',()=>finish(-1));
  });
  req.on('timeout',()=>req.destroy());req.on('error',()=>finish(-1));req.end(input);
 }catch{finish(-1);}
});
`;
export function createLoopbackGuardianTransport(port){
 if(!Number.isInteger(port)||port<1||port>65535)throw Error('guardian_port_invalid');
 let worker=null,blocked=false;
 const stop=()=>{blocked=true;if(worker){void worker.terminate().catch(()=>{});worker=null;}};
 return message=>{
  if(blocked)throw Error('guardian_transport_unavailable');
  const input=JSON.stringify(message);
  if(Buffer.byteLength(input)>4096)throw Error('guardian_request_limit');
  try{
   if(!worker){
    worker=new Worker(workerSource,{eval:true,workerData:{port},execArgv:[],
      env:Object.fromEntries(Object.entries(process.env).filter(([k])=>!['node_options','node_path'].includes(k.toLowerCase()))),
      resourceLimits:{maxOldGenerationSizeMb:32,maxYoungGenerationSizeMb:8}});
    worker.on('error',()=>stop());worker.on('exit',()=>{blocked=true;});worker.unref();
   }
   const shared=new SharedArrayBuffer(4104),control=new Int32Array(shared,0,2);
   worker.postMessage({input,shared});
   const result=Atomics.wait(control,0,0,5000);
   const size=Atomics.load(control,1);
   if(result==='timed-out'||Atomics.load(control,0)!==1||size<1||size>4096)throw Error('guardian_transport_unavailable');
   return JSON.parse(Buffer.from(new Uint8Array(shared,8,size)).toString('utf8'));
  }catch{stop();throw Error('guardian_transport_unavailable');}
 };
}
export function readGuardianClient(configFile){
 const config=JSON.parse(readGuardianFile(configFile,8192).toString('utf8'));
 if(!config||Object.keys(config).sort().join(',')!=='id,port,publicKeyFile,requestKeyFile,version'||config.version!==1)throw Error('guardian_config_invalid');
 return createGuardianClient({id:config.id,publicKey:readGuardianFile(config.publicKeyFile,8192),requestKey:readGuardianFile(config.requestKeyFile,32),transport:createLoopbackGuardianTransport(config.port)});
}
