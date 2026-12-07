// Restricted GitHub write broker. Never executes remote text or merges a PR.
// The host owns the scope, credential, test workflow and local receipt journal.
import {createHash,randomUUID} from 'node:crypto';
import {mkdirSync,readFileSync,readdirSync,writeFileSync,renameSync,rmSync,openSync,closeSync,fsyncSync} from 'node:fs';
import {join} from 'node:path';
import {createGitHubRepositoryScope,normalizeGitHubFileReceipt} from './alec-github-reader.mjs';
const SHA=/^[a-f0-9]{40}$/u, ID=/^[a-f0-9]{32}$/u;
const API='https://api.github.com', LIMIT=1024*1024, TEXT=16384;
const fail=reason=>{throw Error(reason);};
const hash=(value,kind='sha256')=>createHash(kind).update(value).digest('hex');
const blob=value=>hash(Buffer.concat([Buffer.from('blob '+Buffer.byteLength(value)+'\0'),Buffer.from(value)]),'sha1');
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const sameRepo=(value,repository)=>typeof value==='string'&&value.toLowerCase()===repository;
function safePath(value){
  // Initial scope: existing non-executable text/source files. No tests,
  // workflow definitions, manifests, credentials, hidden files or root config.
  if(typeof value!=='string'||value.length>200||! /^(?:src|docs)\/[a-zA-Z0-9_/-][a-zA-Z0-9_./-]*\.(?:md|txt|js|mjs|ts|tsx|css|html|py)$/u.test(value)||
    value.split('/').some(v=>!v||v.startsWith('.')||v==='..')||
    /(?:^|\/)(?:test[s]?|__tests__|fixtures|secrets?|credentials?|trust|security|release[s]?|scripts?)(?:\/|[._-]|$)|(?:^|[._-])(?:test|spec|lock)\./iu.test(value))fail('github_write_path_forbidden');
  return value;
}
function safeBase(value){
  if(typeof value!=='string'||! /^(?!alec\/)[a-zA-Z0-9_][a-zA-Z0-9_/-]{0,100}$/u.test(value)||value.split('/').some(x=>!x||x.endsWith('.lock')))fail('github_write_invalid_base');
  return value;
}
export function readGitHubWriteProfile(raw){
  if(raw==null||raw==='')return null;
  if(typeof raw!=='string'||Buffer.byteLength(raw)>8192)fail('github_write_profile_limit');
  let v;try{v=JSON.parse(raw);}catch{fail('github_write_profile_invalid');}
  if(!exact(v,['repository','base','files','workflowId','private'])||typeof v.private!=='boolean'||
    !Array.isArray(v.files)||!v.files.length||v.files.length>16||!Number.isSafeInteger(v.workflowId)||v.workflowId<1)fail('github_write_profile_invalid');
  const repository=createGitHubRepositoryScope([v.repository])(v.repository);
  // The installed agent cannot modify its own source in this initial broker.
  if(repository==='mula-edmilson/alec-ola-alec-build')fail('github_write_self_repository_reserved');
  const files=v.files.map(safePath);
  if(new Set(files).size!==files.length)fail('github_write_profile_invalid');
  return Object.freeze({repository,base:safeBase(v.base),files:Object.freeze(files),workflowId:v.workflowId,private:v.private});
}
export const gitHubWriteCredentialTarget=profile=>API+'/repos/'+profile.repository;
async function responseJson(response){
  if(!response.ok)fail('github_write_http_'+response.status);
  if(!response.body||Number(response.headers.get('content-length'))>LIMIT)fail('github_write_response_limit');
  const reader=response.body.getReader(),chunks=[];let bytes=0;
  try{
    for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>LIMIT)fail('github_write_response_limit');chunks.push(Buffer.from(value));}
    return JSON.parse(Buffer.concat(chunks,bytes).toString('utf8'));
  }finally{void reader.cancel().catch(()=>{});reader.releaseLock();}
}
export function createGitHubWorkBroker({profile,root,getBearer,authorize,authorizeWrite=()=>false,audit=()=>{},auditInvocation=()=>{},request=fetch}){
  const scope=readGitHubWriteProfile(JSON.stringify(profile));
  if(!scope||typeof root!=='string'||!root||typeof getBearer!=='function'||typeof authorize!=='function')fail('github_write_host_required');
  let busy=false;
  const target=gitHubWriteCredentialTarget(scope);
  const scopeDigest=hash(JSON.stringify(scope));
  const journal=join(root,scopeDigest),MAX_RECEIPTS=128;
  const check=signal=>{signal?.throwIfAborted();if(authorize()!==true)fail('github_write_not_authorized');};
  const validId=id=>{if(typeof id!=='string'||!ID.test(id))fail('github_write_invalid_id');return id;};
  const pathApproved=path=>{safePath(path);if(!scope.files.includes(path))fail('github_write_file_not_approved');return path;};
  function load(id){
    const file=join(journal,validId(id)+'.json');let text;
    try{text=readFileSync(file,'utf8');}catch{fail('github_write_receipt_unavailable');}
    if(Buffer.byteLength(text)>8192)fail('github_write_receipt_invalid');
    const data=JSON.parse(text),r=data.record;
    if(!r||data.checksum!==hash(JSON.stringify(r))||r.id!==id||r.scope!==scopeDigest||r.repository!==scope.repository||r.base!==scope.base||
       r.branch!=='alec/'+id||!SHA.test(r.baseSha)||!scope.files.includes(r.path)||!['prepared','commit_created','branch_uncertain','branch_verified','pr_uncertain','pr_verified'].includes(r.stage)||
       (r.commit!==null&&!SHA.test(r.commit)))fail('github_write_receipt_invalid');
    return r;
  }
  function save(r){
    mkdirSync(journal,{recursive:true,mode:0o700});
    const file=join(journal,r.id+'.json'),temp=file+'.'+randomUUID()+'.tmp';
    const data=JSON.stringify({record:r,checksum:hash(JSON.stringify(r))});
    let fd;try{fd=openSync(temp,'wx',0o600);writeFileSync(fd,data,'utf8');fsyncSync(fd);closeSync(fd);fd=undefined;renameSync(temp,file);}
    finally{if(fd!==undefined)closeSync(fd);rmSync(temp,{force:true});}
    return r;
  }
  function stage(r,next,extra={}){return save({...r,...extra,stage:next});}
  function records(){
    let files;try{files=readdirSync(journal);}catch(error){if(error.code==='ENOENT')return [];throw error;}
    const ids=files.filter(name=>/^[a-f0-9]{32}\.json$/u.test(name));
    if(ids.length>MAX_RECEIPTS)fail('github_write_journal_limit');
    return ids.map(name=>load(name.slice(0,-5)));
  }
  function list(signal){check(signal);return records().map(view);}
  async function session(signal,operation,write=null){
    const gate=s=>{check(s);if(write&&authorizeWrite(write.action,write.resource)!==true)fail('github_write_reserved_not_authorized');};
    gate(signal);if(busy)fail('github_write_busy');busy=true;
    try{
      const deadline=AbortSignal.timeout(45000),bounded=signal?AbortSignal.any([signal,deadline]):deadline;
      const token=await getBearer(bounded);
      gate(bounded);
      if(typeof token!=='string'||! /^[A-Za-z0-9._-]{16,4096}$/u.test(token))fail('github_write_credentials_unavailable');
      const api=async(method,suffix,body)=>{
        gate(bounded);
        const timeout=AbortSignal.any([bounded,AbortSignal.timeout(8000)]);
        // All suffixes are constructed by the broker; no redirects or URL input.
        // Audit the dispatch, not remote content or a claim that a write succeeded.
        const category=method==='POST'?({'/git/trees':'tree','/git/commits':'commit','/git/refs':'branch','/pulls':'draft_pr'})[suffix]
          :method==='GET'?'read':null;
        if(!category)fail('github_write_endpoint_not_approved');
        const correlation=randomUUID();
        const record=outcome=>auditInvocation({action:'github_rest_dispatch',resource:scope.repository+':'+category,correlation,outcome});
        record('started');
        let result;
        try{
          gate(timeout);
          try{result=await responseJson(await request(target+suffix,{method,redirect:'error',signal:timeout,
            headers:{Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28',Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},
            ...(body?{body:JSON.stringify(body)}:{})}));}
          catch(error){if(/^github_write_(?:http_\d{3}|response_limit)$/u.test(error?.message??''))throw error;fail('github_write_transport_unconfirmed');}
          gate(timeout);
          record('recorded');
          return result;
        }catch(error){
          try{record('failed_or_uncertain');}catch{fail('security_audit_outcome_unconfirmed');}
          throw error;
        }
      };
      const repository=await api('GET','');
      if(!sameRepo(repository.full_name,scope.repository)||repository.private!==scope.private||repository.archived!==false||repository.disabled===true)fail('github_write_repository_unverified');
      return await operation(api,bounded);
    }finally{busy=false;}
  }
  const branchRef=async(api,branch)=>{
    const value=await api('GET','/git/ref/heads/'+branch.split('/').map(encodeURIComponent).join('/'));
    if(value.ref!=='refs/heads/'+branch||value.object?.type!=='commit'||!SHA.test(value.object.sha))fail('github_write_ref_unverified');
    return value.object.sha;
  };
  const commitInfo=async(api,sha)=>{
    if(!SHA.test(sha))fail('github_write_invalid_commit');
    const c=await api('GET','/git/commits/'+sha);
    if(c.sha!==sha||!SHA.test(c.tree?.sha))fail('github_write_commit_unverified');
    return c;
  };
  async function tree(api,sha){
    const t=await api('GET','/git/trees/'+sha+'?recursive=1');
    if(t.sha!==sha||t.truncated!==false||!Array.isArray(t.tree)||t.tree.length>20000)fail('github_write_tree_unverified');
    return t.tree;
  }
  async function fileAt(api,path,sha){
    pathApproved(path);
    const commit=await commitInfo(api,sha),entries=await tree(api,commit.tree.sha);
    const item=entries.find(e=>e.path===path);
    if(!item||item.type!=='blob'||item.mode!=='100644'||!SHA.test(item.sha))fail('github_write_regular_file_required');
    const result=await api('GET','/git/blobs/'+item.sha);
    if(result.sha!==item.sha||result.encoding!=='base64'||typeof result.content!=='string'||!Number.isSafeInteger(result.size)||result.size>TEXT||result.size<0)fail('github_write_blob_unverified');
    const data=Buffer.from(result.content.replace(/\s/gu,''),'base64'),content=data.toString('utf8');
    if(data.length!==result.size||!Buffer.from(content).equals(data)||blob(content)!==item.sha||content.includes('\0'))fail('github_write_blob_unverified');
    return {content,sha:item.sha,tree:commit.tree.sha,entries};
  }
  function view(r){return {id:r.id,repository:r.repository,base:r.base,branch:r.branch,baseSha:r.baseSha,path:r.path,commit:r.commit,stage:r.stage,pr:r.pr??null};}
  async function read(path,signal){
    pathApproved(path);
    return session(signal,async api=>{const baseSha=await branchRef(api,scope.base),file=await fileAt(api,path,baseSha);return {repository:scope.repository,base:scope.base,baseSha,path,blobSha:file.sha,content:file.content,externalData:true};});
  }
  async function propose({path,baseSha,content},signal){
    pathApproved(path);
    normalizeGitHubFileReceipt({repository:scope.repository,path,commit:baseSha});
    if(typeof content!=='string'||Buffer.byteLength(content)>TEXT||!content.trim()||content.includes('\0'))fail('github_write_content_invalid');
    return session(signal,async(api,bounded)=>{
      if(await branchRef(api,scope.base)!==baseSha)fail('github_write_base_changed');
      const original=await fileAt(api,path,baseSha),digest=blob(content);
      if(digest===original.sha)fail('github_write_no_change');
      const existing=records();
      const duplicate=existing.find(r=>r.baseSha===baseSha&&r.path===path&&r.blob===digest);
      // A repeated proposal is only a receipt lookup, including after restart.
      // Never resend the branch or commit write when the outcome is uncertain.
      if(duplicate)return {...view(duplicate),reused:true};
      if(existing.length>=MAX_RECEIPTS)fail('github_write_journal_limit');
      const id=randomUUID().replace(/-/gu,'');
      let r=save({id,scope:scopeDigest,repository:scope.repository,base:scope.base,baseSha,path,branch:'alec/'+id,blob:digest,commit:null,stage:'prepared',pr:null});
      audit({id,action:'github_proposal_prepared',repository:r.repository,path,digest});
      // Create an unreferenced tree/commit, verify every other leaf is unchanged,
      // and create a new ref exactly once. Never update an existing reference.
      const next=await api('POST','/git/trees',{base_tree:original.tree,tree:[{path,mode:'100644',type:'blob',content}]});
      if(!SHA.test(next.sha))fail('github_write_tree_unverified');
      const leaves=entries=>entries.filter(e=>e.type!=='tree').map(e=>[e.path,e.mode,e.type,e.path===path?digest:e.sha]).sort((a,b)=>a[0].localeCompare(b[0]));
      const after=await tree(api,next.sha);
      if(JSON.stringify(leaves(original.entries))!==JSON.stringify(after.filter(e=>e.type!=='tree').map(e=>[e.path,e.mode,e.type,e.sha]).sort((a,b)=>a[0].localeCompare(b[0]))))fail('github_write_unexpected_tree_change');
      const c=await api('POST','/git/commits',{message:'ALEC: proposed update to '+path,tree:next.sha,parents:[baseSha]});
      if(!SHA.test(c.sha))fail('github_write_commit_unverified');
      const verified=await commitInfo(api,c.sha);
      if(verified.tree.sha!==next.sha||verified.parents?.length!==1||verified.parents[0].sha!==baseSha)fail('github_write_commit_unverified');
      r=stage(r,'commit_created',{commit:c.sha});
      if(await branchRef(api,scope.base)!==baseSha)fail('github_write_base_changed');
      check(bounded);
      r=stage(r,'branch_uncertain'); // persist BEFORE effect
      const created=await api('POST','/git/refs',{ref:'refs/heads/'+r.branch,sha:r.commit});
      if(created.ref!=='refs/heads/'+r.branch||created.object?.sha!==r.commit||await branchRef(api,r.branch)!==r.commit)fail('github_write_ref_unverified');
      r=stage(r,'branch_verified');audit({id,action:'github_branch_verified',commit:r.commit});
      return view(r);
    },{action:'github_propose',resource:path});
  }
  async function checkRun(api,r){
    if(!r.commit||await branchRef(api,r.branch)!==r.commit)fail('github_write_branch_changed');
    const result=await api('GET','/actions/workflows/'+scope.workflowId+'/runs?branch='+encodeURIComponent(r.branch)+'&head_sha='+r.commit+'&per_page=20');
    if(!Array.isArray(result.workflow_runs)||result.workflow_runs.length>20)fail('github_write_workflow_unverified');
    const runs=result.workflow_runs.filter(x=>x.workflow_id===scope.workflowId&&x.head_sha===r.commit&&x.head_branch===r.branch&&sameRepo(x.repository?.full_name,scope.repository)&&sameRepo(x.head_repository?.full_name,scope.repository)&&x.event==='push'&&Number.isSafeInteger(x.id));
    if(!runs.length)return {state:'waiting',runId:null};
    runs.sort((a,b)=>b.id-a.id);const run=runs[0];
    return {state:run.status==='completed'?(run.conclusion==='success'?'success':'failed'):'pending',runId:run.id};
  }
  async function inspect(id,signal){
    const initial=load(id);
    return session(signal,async api=>{
      let r=load(id);
      if(r.stage==='branch_uncertain'){
        let actual;
        try{actual=await branchRef(api,r.branch);}catch(error){if(error?.message==='github_write_http_404')return view(r);throw error;}
        if(actual!==r.commit)fail('github_write_branch_changed');
        r=stage(r,'branch_verified');
      }
      if(r.stage==='pr_uncertain'){
        const prs=await api('GET','/pulls?state=all&head='+encodeURIComponent(scope.repository.split('/')[0]+':'+r.branch)+'&base='+encodeURIComponent(r.base)+'&per_page=20');
        const match=Array.isArray(prs)&&prs.find(x=>x.draft===true&&x.head?.sha===r.commit&&x.head.ref===r.branch&&x.base?.ref===r.base&&sameRepo(x.head.repo?.full_name,r.repository)&&sameRepo(x.base.repo?.full_name,r.repository)&&Number.isSafeInteger(x.number));
        if(match)r=stage(r,'pr_verified',{pr:match.number});
      }
      if(!['branch_verified','pr_verified','pr_uncertain'].includes(r.stage))return view(r);
      const ci=await checkRun(api,r);
      return {...view(r),ci};
    });
  }
  async function draftPr(id,signal){
    load(id);
    return session(signal,async(api,bounded)=>{
      let r=load(id);
      if(r.stage!=='branch_verified')fail('github_write_pr_not_ready');
      const ci=await checkRun(api,r);if(ci.state!=='success')fail('github_write_tests_not_approved');
      if(await branchRef(api,r.base)!==r.baseSha)fail('github_write_base_changed');
      const prs=await api('GET','/pulls?state=all&head='+encodeURIComponent(scope.repository.split('/')[0]+':'+r.branch)+'&base='+encodeURIComponent(r.base)+'&per_page=20');
      if(!Array.isArray(prs)||prs.length)fail('github_write_pr_already_exists_or_unverified');
      check(bounded);r=stage(r,'pr_uncertain');
      const created=await api('POST','/pulls',{title:'ALEC: proposed update to '+r.path,head:r.branch,base:r.base,draft:true,
        body:'Automated proposal for human review.\nCommit: '+r.commit+'\nVerified workflow run: '+ci.runId+'\nLocal audit receipt: '+r.id+'\nNo merge or publication authorized.'});
      if(created.draft!==true||created.head?.sha!==r.commit||created.head.ref!==r.branch||created.base?.ref!==r.base||
         !sameRepo(created.head.repo?.full_name,r.repository)||!sameRepo(created.base.repo?.full_name,r.repository)||!Number.isSafeInteger(created.number))fail('github_write_pr_unverified');
      r=stage(r,'pr_verified',{pr:created.number});audit({id,action:'github_draft_pr_verified',commit:r.commit,pr:r.pr,runId:ci.runId});
      return {...view(r),ci};
    },{action:'github_pr',resource:id});
  }
  async function diagnose(id,signal){
    load(id);
    return session(signal,async api=>{
      const r=load(id),ci=await checkRun(api,r);
      if(ci.runId===null)return {...view(r),ci,jobs:[]};
      const result=await api('GET','/actions/runs/'+ci.runId+'/jobs?per_page=50');
      if(!Array.isArray(result.jobs)||result.jobs.length>50||!Number.isSafeInteger(result.total_count)||result.total_count!==result.jobs.length)fail('github_write_jobs_unverified');
      const safeLabel=v=>{if(typeof v!=='string'||v.length>160||/[\p{C}]/u.test(v))fail('github_write_jobs_unverified');return v;};
      const state=v=>{if(!['queued','in_progress','completed','waiting','requested','pending'].includes(v))fail('github_write_jobs_unverified');return v;};
      const conclusion=v=>{if(v!==null&&!['success','failure','cancelled','skipped','neutral','timed_out','action_required','stale','startup_failure'].includes(v))fail('github_write_jobs_unverified');return v;};
      const jobs=result.jobs.map(j=>{
        if(j.run_id!==ci.runId||j.head_sha!==r.commit||!Number.isSafeInteger(j.id)||!Array.isArray(j.steps)||j.steps.length>100)fail('github_write_jobs_unverified');
        return {id:j.id,name:safeLabel(j.name),status:state(j.status),conclusion:conclusion(j.conclusion),
          failedSteps:j.steps.filter(x=>['failure','timed_out','cancelled'].includes(x.conclusion)).map(x=>({name:safeLabel(x.name),conclusion:conclusion(x.conclusion)}))};
      });
      return {...view(r),ci,jobs,externalData:true};
    });
  }
  return Object.freeze({list,read,propose,inspect,diagnose,draftPr});
}
