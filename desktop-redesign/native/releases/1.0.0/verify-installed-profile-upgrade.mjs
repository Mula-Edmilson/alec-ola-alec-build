// Acceptance-only. Never run on a real user profile: disposable CI runner only.
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {existsSync,mkdirSync,readFileSync,writeFileSync,lstatSync} from 'node:fs';
import {join,resolve,dirname} from 'node:path';
import {homedir} from 'node:os';
const [action,rootArg,receiptArg]=process.argv.slice(2);
assert.equal(process.platform,'win32');
assert.equal(process.env.GITHUB_ACTIONS,'true');
assert.equal(process.env.RUNNER_ENVIRONMENT,'github-hosted');
assert.equal(resolve(rootArg).toLowerCase(),resolve(homedir()).toLowerCase());
const root=join(rootArg,'Roamies'),data=join(root,'Data'),receipt=resolve(receiptArg);
const memory=join(data,'alec-adaptive-memory.json'),settings=join(data,'settings.json');
const skill=join(root,'Skills','qa-legacy-profile','SKILL.md');
const targets=[settings,memory,skill];
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
function regular(file){
 const s=lstatSync(file);assert.ok(s.isFile()&&!s.isSymbolicLink(),'Expected regular file');assert.ok(s.size<150000,'Fixture size limit');
 return readFileSync(file);
}
const bytes=()=>targets.map(f=>digest(regular(f)));
const json=f=>JSON.parse(regular(f).toString('utf8'));
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u;
if(action==='seed'){
 assert.ok(!existsSync(receipt),'Receipt already exists');
 for(const path of [...targets,join(data,'alec-cognitive-profile-v1.json'),join(data,'alec-missions-v1.json')])assert.ok(!existsSync(path),'Existing profile; refuse to overwrite');
 const id=randomUUID(),pending=randomUUID(),disabled=randomUUID();
 const old={version:1,traits:[85,65,75,35,80,90],cloud:false,entries:[
  {id,category:'preference',status:'approved',text:'Prefiro português'},
  {id:pending,category:'project',status:'pending',text:'Projecto QA Alfa'},
  {id:disabled,category:'note',status:'disabled',text:'Nota antiga de ensaio'}
 ]};
 const conf={onboarded:true,setupVersion:2,voice:false,alecRemoteEnabled:false,seenVersion:'0.1.51'};
 const body='---\nname: "QA legacy profile"\ndescription: "Procedimento local de ensaio"\n---\n\nVerificar o estado antes de responder. Não executar acções.\n';
 for(const [file,content] of [[settings,JSON.stringify(conf)],[memory,JSON.stringify(old)],[skill,body]]){
   mkdirSync(dirname(file),{recursive:true});writeFileSync(file,content,{flag:'wx',encoding:'utf8'});
 }
 writeFileSync(receipt,JSON.stringify({hashes:bytes(),old,stage:'seeded'}),{flag:'wx'});
 console.log('PASS: representative legacy v1 memory and SKILL.md seeded without overwriting existing files');
}else{
 const r=json(receipt);assert.equal(r.hashes.length,3);
 if(action==='installer'){
  assert.equal(r.stage,'seeded');
  assert.deepEqual(bytes(),r.hashes);
  writeFileSync(receipt,JSON.stringify({...r,stage:'installer_verified'}));
  console.log('PASS: signed 0.8.5 to integration installer preserves all three profile files byte-for-byte');
 }else if(action==='startup'||action==='restart'){
  assert.equal(r.stage,action==='startup'?'installer_verified':'startup_verified');
  assert.equal(digest(regular(memory)),r.hashes[1]);assert.equal(digest(regular(skill)),r.hashes[2]);
  assert.deepEqual(json(memory),r.old);
  const conf=json(settings);assert.equal(conf.voice,false);assert.equal(conf.onboarded,true);
  const profile=json(join(data,'alec-cognitive-profile-v1.json'));
  assert.equal(profile.checksum,digest(JSON.stringify(profile.state)));
  assert.equal(profile.state.version,1);assert.match(profile.state.identity,uuid);
  assert.equal(profile.state.learn,false);assert.equal(profile.state.share,false);
  assert.deepEqual(profile.state.events,[]);
  if(action==='restart')assert.equal(profile.state.identity,r.identity);
  const next={...r,stage:action==='startup'?'startup_verified':'restart_verified',identity:profile.state.identity};
  writeFileSync(receipt,JSON.stringify(next));
  console.log('PASS: installed Desktop '+action+' preserved legacy memory and skill, voice preference and persistent cognitive identity');
  if(action==='restart'){
   const report=join(dirname(receipt),'ALEC-installed-profile-upgrade.json');
   writeFileSync(report,JSON.stringify({state:'verified_partial',baseline:'0.8.5',target:'integration-build',commit:process.env.GITHUB_SHA,
      installerPreserved:3,legacyMemoryEntries:r.old.entries.length,legacySkillPreserved:true,desktopRestart:true,identityPreserved:true,
      scope:'synthetic CI profile; no real user data; not final version or signed updater migration'},null,2),{flag:'wx'});
  }
 }else throw Error('Unknown acceptance action');
}
