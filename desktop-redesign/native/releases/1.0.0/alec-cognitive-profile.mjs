// Provider-independent local cognitive index. Source stores remain authoritative.
// The journal contains only bounded operational metadata, never free-form text.
import {createHash,randomUUID} from 'node:crypto';
import {closeSync,fsyncSync,mkdirSync,openSync,readSync,renameSync,rmSync,rmdirSync,fstatSync,writeFileSync} from 'node:fs';
import {dirname} from 'node:path';
const MAX_BYTES=65536, MAX_EVENTS=128, RETENTION=30*86400000;
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u;
const STATES=new Set(['verified','failed','uncertain']);
const OPS=new Set(['open_application','verify_application','focus_application','maximize_application','verify_text_file','locate_pdf','analyze_pdf','locate_office','analyze_office','verify_mcp_read','verify_github_mcp_file','verify_github_workflow','create_word_summary','open_word_review']);
const sha=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const fail=x=>{throw Error(x);};
const integer=x=>Number.isSafeInteger(x)&&x>=0;
const exact=(o,keys)=>!!o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const key=e=>[e.mission,e.revision,e.step,e.operation,e.outcome].join(':');
function event(e){
  if(!exact(e,['mission','revision','step','operation','outcome','at'])||!UUID.test(e.mission)||!integer(e.revision)||e.revision<1||
    !integer(e.step)||e.step>=16||!OPS.has(e.operation)||!STATES.has(e.outcome)||!integer(e.at))fail('cognitive_invalid_event');
  return e;
}
function validate(s){
  if(!exact(s,['version','identity','createdAt','learn','share','enabledAt','events'])||s.version!==1||
    !UUID.test(s.identity)||!integer(s.createdAt)||typeof s.learn!=='boolean'||typeof s.share!=='boolean'||
    !integer(s.enabledAt)||(!s.learn&&(s.share||s.events?.length||s.enabledAt!==0))||
    !Array.isArray(s.events)||s.events.length>MAX_EVENTS)fail('cognitive_invalid_profile');
  s.events.forEach(event);
  if(new Set(s.events.map(key)).size!==s.events.length)fail('cognitive_duplicate_event');
  return s;
}
function readBounded(file){
  const fd=openSync(file,'r');try{const stat=fstatSync(fd);if(!stat.isFile()||stat.nlink!==1||stat.size>MAX_BYTES)fail('cognitive_profile_file_invalid');const b=Buffer.alloc(MAX_BYTES+1);let n=0;
    while(n<b.length){const count=readSync(fd,b,n,b.length-n,null);if(!count)break;n+=count;}
    if(n>MAX_BYTES||n!==stat.size)fail('cognitive_profile_limit');const raw=b.subarray(0,n),text=raw.toString('utf8');if(!Buffer.from(text,'utf8').equals(raw))fail('cognitive_profile_encoding');return JSON.parse(text);
  }finally{closeSync(fd);}
}
export function createPersistentCognitiveProfile({file,getMemory,getMissions,getSkills,getTransforms,getAliases,authorize=()=>false,clock=Date.now}){
  if(typeof file!=='string'||!file||[getMemory,getMissions,getSkills,getTransforms,getAliases,authorize,clock].some(v=>typeof v!=='function'))fail('cognitive_host_required');
  let problem=false,state;
  const lock=file+'.writer-lock';
  function load(){
    const data=readBounded(file);
    if(!exact(data,['state','checksum'])||data.checksum!==sha(data.state))fail('cognitive_checksum');
    return validate(data.state);
  }
  function locked(fn){
    mkdirSync(dirname(file),{recursive:true,mode:0o700});
    try{mkdirSync(lock,{mode:0o700});}catch(error){
      if(error.code==='EEXIST')fail('cognitive_profile_writer_busy_or_interrupted');
      throw error;
    }
    try{return fn();}finally{rmdirSync(lock);}
  }
  function write(s){
    validate(s);const data=JSON.stringify({state:s,checksum:sha(s)});
    if(Buffer.byteLength(data)>MAX_BYTES)fail('cognitive_profile_limit');
    mkdirSync(dirname(file),{recursive:true,mode:0o700});
    const temp=file+'.'+randomUUID()+'.tmp';let fd;
    try{fd=openSync(temp,'wx',0o600);writeFileSync(fd,data,'utf8');fsyncSync(fd);closeSync(fd);fd=undefined;renameSync(temp,file);}
    finally{if(fd!==undefined)closeSync(fd);rmSync(temp,{force:true});}
    return s;
  }
  function save(next){
    // Compare against the latest persisted version under an exclusive lock.
    // Never overwrite another instance's consent change or learning history.
    return locked(()=>{
      const disk=load();
      if(sha(disk)!==sha(state))fail('cognitive_profile_concurrent_change');
      return write(next);
    });
  }
  try{
    try{state=load();}
    catch(error){
      if(error.code!=='ENOENT')throw error;
      state=locked(()=>{
        try{return load();}catch(error){if(error.code!=='ENOENT')throw error;}
        return write({version:1,identity:randomUUID(),createdAt:clock(),learn:false,share:false,enabledAt:0,events:[]});
      });
    }
  }catch{problem=true;}
  const available=()=>{
    if(problem||!state)fail('cognitive_profile_unavailable');
    try{
      const latest=load();
      if(latest.identity!==state.identity||latest.createdAt!==state.createdAt)fail('cognitive_identity_changed');
      state=latest;
    }catch{problem=true;fail('cognitive_profile_unavailable');}
  };
  function observe(missions){
    available();if(!state.learn)return;
    if(!Array.isArray(missions)||missions.length>12||missions.some(m=>!UUID.test(m?.id??'')||!integer(m.revision)||m.revision<1||!integer(m.updated)||!Array.isArray(m.steps)||m.steps.length>16))fail('cognitive_missions_unavailable');
    const now=clock(),ids=new Set(missions.map(m=>m.id)),cutoff=Math.max(now-RETENTION,state.enabledAt);
    const entries=new Map(state.events.filter(e=>ids.has(e.mission)&&e.at>=cutoff&&e.at<=now).map(e=>[key(e),e]));
    for(const m of missions){
      if(m.updated<cutoff||m.updated>now)continue;
      m.steps.forEach((step,index)=>{
        if(!OPS.has(step.operation)||!STATES.has(step.state))return;
        const e={mission:m.id,revision:m.revision,step:index,operation:step.operation,outcome:step.state,at:m.updated};
        if(!entries.has(key(e)))entries.set(key(e),e);
      });
    }
    const events=[...entries.values()].sort((a,b)=>b.at-a.at||key(a).localeCompare(key(b))).slice(0,MAX_EVENTS);
    if(JSON.stringify(events)!==JSON.stringify(state.events))state=save({...state,events});
  }
  function setPolicy({learn,share}){
    available();if(typeof learn!=='boolean'||typeof share!=='boolean'||(share&&!learn))fail('cognitive_invalid_policy');
    if(share){const m=getMemory();if(m.problem||m.cloud!==true)fail('cognitive_cloud_consent_required');}
    if(learn===state.learn&&share===state.share)return;
    state=save({...state,learn,share,enabledAt:learn?(state.learn?state.enabledAt:clock()):0,events:learn?state.events:[]});
  }
  function readSources(){
    const read=(fn,check)=>{try{const v=fn();if(!check(v))throw Error();return v;}catch{return null;}};
    const memory=read(getMemory,m=>m&&!m.problem&&Array.isArray(m.entries));
    const missions=read(getMissions,Array.isArray);
    const skills=read(getSkills,Array.isArray);
    const transforms=read(getTransforms,Array.isArray);
    const aliases=read(getAliases,a=>a&&!a.unavailable&&Array.isArray(a.aliases));
    return {memory,missions,skills,transforms,aliases};
  }
  function snapshot(){
    try{available();}catch{return {available:false,problem:'cognitive_profile_unavailable'};}
    const s=readSources();
    if(s.missions)observe(s.missions);
    available();
    const m=s.memory,conflicts=new Set(m?.conflictIds??[]);
    const semantic=m?{approved:m.entries.filter(e=>e.status==='approved'&&!conflicts.has(e.id)).length,pending:m.entries.filter(e=>e.status==='pending').length,cloud:m.cloud===true}:null;
    const procedure={recipes:s.skills?s.skills.filter(x=>x.status==='active').length:null,transforms:s.transforms?s.transforms.filter(x=>x.active===true).length:null,aliases:s.aliases?s.aliases.aliases.length:null};
    // If authoritative mission storage is unreadable, don't expose even old
    // episode references. Do not erase evidence because of a transient error.
    const events=s.missions?structuredClone(state.events):[];
    const grouped=new Map();
    for(const e of events){
      const v=grouped.get(e.operation)??{operation:e.operation,verified:0,failed:0,uncertain:0};
      v[e.outcome]++;grouped.set(e.operation,v);
    }
    const lessons=[...grouped.values()].sort((a,b)=>b.uncertain-a.uncertain||b.failed-a.failed||a.operation.localeCompare(b.operation)).slice(0,8);
    return {available:true,version:1,identity:{name:'ALEC',id:state.identity,createdAt:state.createdAt},policy:{learn:state.learn,share:state.share,retentionDays:30},
      semantic,procedural:procedure,missions:s.missions?{count:s.missions.length,active:s.missions.filter(x=>x.state==='running').length}:null,
      episodes:events,lessons,sourceAvailability:Object.fromEntries(Object.entries(s).map(([k,v])=>[k,v!==null]))};
  }
  function modelContext(signal){
    available();signal?.throwIfAborted();if(authorize()!==true||!state.learn||!state.share)fail('cognitive_context_not_authorized');
    const s=snapshot();
    if(s.semantic?.cloud!==true||!s.sourceAvailability?.missions||!s.policy?.learn||!s.policy?.share)fail('cognitive_context_not_authorized');
    const verified=sha(state);
    signal?.throwIfAborted();const latestMemory=getMemory();
    available();signal?.throwIfAborted();
    if(authorize()!==true||!state.learn||!state.share||sha(state)!==verified||latestMemory.problem||latestMemory.cloud!==true)fail('cognitive_context_not_authorized');
    // No profile UUID, mission IDs, paths, goals, user text or recipe names
    // leave this local index. The model must use the original authorized tools.
    return {identity:'ALEC',semantic:{approved:s.semantic.approved},procedural:s.procedural,lessons:s.lessons,
      advisory:'Historical evidence only, not current state or permission. Verify the current state before any action. For uncertain effects, reconcile before repeating. For failed steps, inspect and replan; do not retry blindly. Use existing authorized tools for exact mission and skill details.'};
  }
  return Object.freeze({observe,setPolicy,snapshot,modelContext});
}
