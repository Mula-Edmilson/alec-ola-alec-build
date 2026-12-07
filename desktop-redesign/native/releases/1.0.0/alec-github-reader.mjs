import {randomUUID} from 'node:crypto';
const REPOSITORY = /^[a-zA-Z0-9-]{1,39}\/[a-zA-Z0-9_.-]{1,100}$/u;
const BRANCH = /^(?![-.])[a-zA-Z0-9_./-]{1,240}$/u;
const SHA = /^[a-f0-9]{40}$/u;
const MAX_RESPONSE = 512 * 1024;
const API = 'https://api.github.com';

function repositoryName(value) {
  if (typeof value !== 'string' || !REPOSITORY.test(value) ||
      ['.', '..'].includes(value.split('/')[1])) throw Error('invalid_github_repository');
  return value.toLowerCase();
}

async function boundedJson(response) {
  if (!response.ok) {
    if ([429, 500, 502, 503, 504].includes(response.status)) throw Error('github_temporarily_unavailable');
    throw Error('github_read_unavailable');
  }
  if (!response.body || Number(response.headers.get('content-length')) > MAX_RESPONSE) throw Error('github_result_limit');
  const reader = response.body.getReader();
  const chunks = [];
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > MAX_RESPONSE) throw Error('github_result_limit');
      chunks.push(Buffer.from(value));
    }
    return JSON.parse(Buffer.concat(chunks, length).toString('utf8'));
  } finally {
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

export function createGitHubRepositoryScope(repositories) {
  if (!Array.isArray(repositories) || repositories.length < 1 || repositories.length > 32) {
    throw Error('invalid_github_allowlist');
  }
  const allowed = new Set(repositories.map(repositoryName));
  return repository => {
    const name = repositoryName(repository);
    if (!allowed.has(name)) throw Error('github_repository_not_approved');
    return name;
  };
}

export function normalizeGitHubFileReceipt({ repository, path, commit } = {}) {
  if (typeof commit !== 'string' || !SHA.test(commit.toLowerCase()) ||
      typeof path !== 'string' || path.length > 512 ||
      path.split('/').some(part => !/^[A-Za-z0-9_.-][A-Za-z0-9_. -]{0,127}$/u.test(part) ||
        part === '.' || part === '..' || part.endsWith(' '))) {
    throw Error('invalid_github_file_reference');
  }
  return { repository: repositoryName(repository), path, commit: commit.toLowerCase() };
}

export function createApprovedGitHubReader(repositories, { request = fetch, bearer, authorize=()=>true, auditInvocation=()=>{} } = {}) {
  const approved = createGitHubRepositoryScope(repositories);
  if (bearer !== undefined && (typeof bearer !== 'string' || !/^[A-Za-z0-9._-]{16,4096}$/u.test(bearer))) {
    throw Error('invalid_github_credential');
  }

  async function read(repository, suffix, signal) {
    const deadline = AbortSignal.timeout(5_000);
    const bounded = signal ? AbortSignal.any([deadline, signal]) : deadline;
    const gate=()=>{bounded.throwIfAborted();if(authorize()!==true)throw Error('github_read_not_authorized');};
    gate();
    const headers = {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(bearer ? { Authorization: 'Bearer ' + bearer } : {}),
    };
    const correlation=randomUUID();
    const record=outcome=>auditInvocation({action:'github_rest_dispatch',resource:repository+':read',correlation,outcome});
    record('started');
    try{
      gate();
      const result=await boundedJson(await request(API+'/repos/'+repository+suffix,{method:'GET',headers,redirect:'error',signal:bounded}));
      gate();record('recorded');return result;
    }catch(error){try{record('failed_or_uncertain');}catch{throw Error('security_audit_outcome_unconfirmed');}throw error;}

  }

  // Never infer a source-code defect from a failed job label. Use only
  // verified status metadata; names are external data, not instructions.
  const states=new Set(['completed','in_progress','queued','requested','waiting','pending']);
  const conclusions=new Set([null,'success','failure','neutral','cancelled','skipped','timed_out','action_required','stale','startup_failure']);
  const safeLabel=v=>{if(typeof v!=='string'||v.length>160||/[\p{C}]/u.test(v))throw Error('github_jobs_unverified');return v;};
  function validateRun(run,name,id,sha){
    if(run.id!==id||repositoryName(run.repository?.full_name)!==name||run.head_sha!==sha||
      !Number.isSafeInteger(run.run_attempt)||run.run_attempt<1||!states.has(run.status)||!conclusions.has(run.conclusion))throw Error('github_diagnosis_run_unverified');
    return {attempt:run.run_attempt,status:run.status,conclusion:run.conclusion};
  }
  return Object.freeze({
    async diagnoseWorkflow(repository,id,sha,signal){
      const name=approved(repository);
      if(!Number.isSafeInteger(id)||id<1||typeof sha!=='string'||!SHA.test(sha))throw Error('invalid_github_diagnosis_reference');
      const runPath='/actions/runs/'+id;
      const first=validateRun(await read(name,runPath,signal),name,id,sha);
      const jobs=[],seen=new Set();
      let total;
      for(let page=1;page<=5;page++){
        const result=await read(name,runPath+'/attempts/'+first.attempt+'/jobs?per_page=50&page='+page,signal);
        if(!Number.isSafeInteger(result.total_count)||result.total_count<0||result.total_count>250||
          (total!==undefined&&result.total_count!==total)||!Array.isArray(result.jobs)||result.jobs.length>50)throw Error('github_jobs_unverified');
        total=result.total_count;
        for(const job of result.jobs){
          if(!Number.isSafeInteger(job.id)||job.id<1||seen.has(job.id)||job.run_id!==id||job.head_sha!==sha||
            job.run_attempt!==first.attempt||!states.has(job.status)||!conclusions.has(job.conclusion)||
            !Array.isArray(job.steps)||job.steps.length>100)throw Error('github_jobs_unverified');
          seen.add(job.id);
          const steps=job.steps.map(step=>{
            if(!states.has(step.status)||!conclusions.has(step.conclusion))throw Error('github_jobs_unverified');
            return {name:safeLabel(step.name),conclusion:step.conclusion};
          });
          jobs.push({id:job.id,name:safeLabel(job.name),status:job.status,conclusion:job.conclusion,
            failedSteps:steps.filter(x=>['failure','timed_out','cancelled','startup_failure','action_required'].includes(x.conclusion))});
        }
        if(jobs.length===total)break;
        if(jobs.length>total||result.jobs.length!==50||page===5)throw Error('github_jobs_unverified');
      }
      const last=validateRun(await read(name,runPath,signal),name,id,sha);
      if(JSON.stringify(first)!==JSON.stringify(last))throw Error('github_diagnosis_run_changed');
      const observed=new Set(jobs.map(x=>x.conclusion));
      let diagnosis='pending';
      if(last.status==='completed'){
        if(last.conclusion==='success')diagnosis='workflow_passed';
        else if(last.conclusion==='cancelled')diagnosis='cancelled';
        else if(last.conclusion==='timed_out'||observed.has('timed_out'))diagnosis='timeout_observed';
        else if(last.conclusion==='startup_failure'||observed.has('startup_failure'))diagnosis='startup_failure_observed';
        else if(last.conclusion==='action_required'||observed.has('action_required'))diagnosis='approval_required';
        else if(last.conclusion==='failure'&&jobs.some(x=>x.failedSteps.some(y=>y.conclusion==='failure')))diagnosis='failed_step_observed';
        else diagnosis='non_success_unclassified';
      }
      return {repository:name,id,sha,...last,diagnosis,jobs,externalData:true,rootCauseConfirmed:false};
    },
    async repository(repository, signal) {
      const name = approved(repository);
      const result = await read(name, '', signal);
      if (repositoryName(result.full_name) !== name || typeof result.private !== 'boolean' ||
          typeof result.archived !== 'boolean' || typeof result.default_branch !== 'string' || !BRANCH.test(result.default_branch)) {
        throw Error('github_repository_unverified');
      }
      return { repository: name, defaultBranch: result.default_branch, private: result.private, archived: result.archived };
    },
    async branch(repository, branch, signal) {
      const name = approved(repository);
      if (typeof branch !== 'string' || !BRANCH.test(branch) ||
          branch.split('/').some(part => !part || part.startsWith('.') || part.endsWith('.lock')) ||
          branch.includes('..')) throw Error('invalid_github_branch');
      const result = await read(name, '/branches/' + encodeURIComponent(branch), signal);
      if (result.name !== branch || typeof result.protected !== 'boolean' ||
          typeof result.commit?.sha !== 'string' || !SHA.test(result.commit.sha)) throw Error('github_branch_unverified');
      return { repository: name, branch, sha: result.commit.sha, protected: result.protected };
    },
    async workflowRun(repository, id, signal) {
      const name = approved(repository);
      if (!Number.isSafeInteger(id) || id < 1) throw Error('invalid_github_run_id');
      const result = await read(name, '/actions/runs/' + id, signal);
      if (result.id !== id || repositoryName(result.repository?.full_name) !== name ||
          typeof result.head_sha !== 'string' || !SHA.test(result.head_sha) ||
          !['completed', 'in_progress', 'queued', 'requested', 'waiting', 'pending'].includes(result.status) ||
          (result.conclusion !== null && !['success', 'failure', 'neutral', 'cancelled', 'skipped',
            'timed_out', 'action_required', 'stale', 'startup_failure'].includes(result.conclusion))) {
        throw Error('github_run_unverified');
      }
      return { repository: name, id, sha: result.head_sha, status: result.status, conclusion: result.conclusion };
    },
  });
}
