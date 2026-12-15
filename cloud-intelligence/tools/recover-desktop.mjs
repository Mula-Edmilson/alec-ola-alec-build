// Explicit local recovery, with ALEC stopped. Never overwrite an existing profile.
import {resolve,join} from 'node:path';
import {existsSync,lstatSync,openSync,writeFileSync,fsyncSync,closeSync,linkSync,unlinkSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {createWindowsMcpCredentialStore} from '../../desktop-redesign/native/releases/1.0.0/alec-mcp-credential.mjs';
import {DEFAULT_TRAITS} from '../../desktop-redesign/native/alec-adaptive-memory.mjs';
import {readCloudMemoryRecovery} from '../src/memory-backup.mjs';
if(process.platform!=='win32'||process.argv.length!==6||!['--preview','--restore-missing'].includes(process.argv[2]))throw Error('Windows: --preview|--restore-missing <config-dir> <worker-origin> <device-uuid>');
const [mode,configDir,endpoint,deviceId]=process.argv.slice(2),dir=resolve(configDir),target=join(dir,'alec-adaptive-memory.json');
if(!lstatSync(dir).isDirectory())throw Error('config_directory_required');
if(mode==='--restore-missing'&&existsSync(target))throw Error('existing_memory_preserved');
const result=await readCloudMemoryRecovery({profile:{endpoint,deviceId},credentialStore:createWindowsMcpCredentialStore(join(dir,'alec-cloud-credentials')),authorize:()=>true,audit:v=>console.error('cloud_recovery:'+v)});
if(mode==='--restore-missing'){
 const temp=target+'.'+randomUUID()+'.tmp';let fd;
 try{
  fd=openSync(temp,'wx',0o600);
  writeFileSync(fd,JSON.stringify({version:1,traits:[...DEFAULT_TRAITS],cloud:false,retentionDays:result.retentionDays,entries:result.entries}),'utf8');fsyncSync(fd);closeSync(fd);fd=undefined;
  linkSync(temp,target);
 }finally{if(fd!==undefined)closeSync(fd);try{unlinkSync(temp);}catch{}}
}
console.log(JSON.stringify({status:mode==='--preview'?'verified_preview':'restored_missing_profile',revision:result.revision,entries:result.entries.length,retentionDays:result.retentionDays}));
