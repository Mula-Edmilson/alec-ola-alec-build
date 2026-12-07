// Engineering-owned standalone authority, intended to run as the separately
// provisioned Windows guardian account. No installation/elevation in this file.
import {createServer} from 'node:http';
import {createGuardianAuthority,guardianDispatch} from './alec-guardian-anchor.mjs';
import {readGuardianFile} from './alec-guardian-transport.mjs';
const config=JSON.parse(readGuardianFile(process.argv[2],8192).toString('utf8'));
if(!config||Object.keys(config).sort().join(',')!=='file,id,port,privateKeyFile,requestKeyFile,version'||config.version!==1||!Number.isInteger(config.port)||config.port<0||config.port>65535)throw Error('guardian_config_invalid');
const authority=createGuardianAuthority({file:config.file,id:config.id,privateKey:readGuardianFile(config.privateKeyFile,8192),requestKey:readGuardianFile(config.requestKeyFile,32)});
const server=createServer({requestTimeout:4000,headersTimeout:3000,maxHeaderSize:4096},(req,res)=>{
 const deny=()=>{if(!res.headersSent){res.writeHead(403,{'Content-Type':'application/json','Connection':'close'});res.end('{"error":"guardian_denied"}');}};
 if(req.method!=='POST'||req.url!=='/v1/anchor'||req.socket.remoteAddress!=='127.0.0.1'){deny();req.resume();return;}
 let size=0,chunks=[];
 req.on('data',b=>{size+=b.length;if(size>4096){deny();req.destroy();}else chunks.push(b);});
 req.on('end',()=>{
  if(size>4096||res.headersSent)return;
  try{const result=guardianDispatch(authority,JSON.parse(Buffer.concat(chunks).toString('utf8')));res.writeHead(200,{'Content-Type':'application/json','Connection':'close'});res.end(JSON.stringify(result));}
  catch{deny();}
 });
 req.on('error',()=>deny());
});
server.maxConnections=8;
server.listen(config.port,'127.0.0.1',()=>console.log('GUARDIAN_READY '+server.address().port));
