// Administrative provisioning only. Run from admin-owned installed files.
import {generateKeyPairSync,randomBytes,randomUUID} from 'node:crypto';
import {writeFileSync,readFileSync,lstatSync,existsSync} from 'node:fs';
import {join,dirname,isAbsolute} from 'node:path';
import {fileURLToPath} from 'node:url';
import {initializeGuardian} from './alec-guardian-anchor.mjs';
import {inspectLegacyJournalForGuardian} from './alec-security-journal.mjs';
import {readGuardianClient} from './alec-guardian-transport.mjs';
const root=dirname(fileURLToPath(import.meta.url)),clientDir=join(root,'client'),privateDir=join(root,'private');
const clientConfig=join(clientDir,'client.json');
if(process.argv[2]==='--verify'){
 const client=readGuardianClient(clientConfig);
 const expected=JSON.parse(readFileSync(join(privateDir,'baseline.json'),'utf8'));
 const observed=client.state();
 if(observed.count!==expected.count||observed.head!==expected.head)throw Error('guardian_provision_attestation');
 console.log('PASS: installed Guardian attests exact provisioned baseline');
}else{
 if(process.argv.length!==4||!['--new','--legacy'].includes(process.argv[2]))throw Error('guardian_provision_mode');
 const legacy=process.argv[2]==='--legacy';
 if(!isAbsolute(process.argv[3]))throw Error('guardian_provision_journal_path');
 // Fresh installation must not accidentally discard an existing journal.
 const journal=process.argv[3];
 if(!legacy&&['','.continuity.json','.rotation.json','.rotation-key.dpapi','.writer-lock'].some(s=>existsSync(journal+s)))throw Error('guardian_existing_history_requires_migration');
 const baseline=legacy?inspectLegacyJournalForGuardian({root:journal}):{count:0,head:'0'.repeat(64)};
 const id=randomUUID(),port=48943;
 const pair=generateKeyPairSync('ed25519'),requestKey=randomBytes(32);
 const privateKeyFile=join(privateDir,'private.pem'),publicKeyFile=join(clientDir,'public.pem'),requestKeyFile=join(clientDir,'request.key'),privateRequestKey=join(privateDir,'request.key');
 const file=join(privateDir,'ledger','anchor.jsonl');
 const put=(p,data)=>writeFileSync(p,data,{flag:'wx',mode:0o600});
 try{
  const privateKey=pair.privateKey.export({type:'pkcs8',format:'pem'});
  put(privateKeyFile,privateKey);put(publicKeyFile,pair.publicKey.export({type:'spki',format:'pem'}));
  put(requestKeyFile,requestKey);put(privateRequestKey,requestKey);
  initializeGuardian({file,id,privateKey,baseline});
  put(join(privateDir,'baseline.json'),JSON.stringify(baseline));
  put(join(privateDir,'server.json'),JSON.stringify({version:1,id,file,port,privateKeyFile,requestKeyFile:privateRequestKey}));
  put(clientConfig,JSON.stringify({version:1,id,port,publicKeyFile,requestKeyFile}));
 }finally{requestKey.fill(0);}
}
