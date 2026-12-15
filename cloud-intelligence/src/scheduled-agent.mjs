// Bounded metadata-only scheduled agent. No model calls, no personal text,
// no desktop commands and no external network. Disabled unless explicitly enabled.
// DB must be the dedicated ALEC D1 binding, schema >=2.
const JOB_TYPES=Object.freeze({
 reflection:'memory', proactive:'suggestion', mission_monitor:'mission', heal_monitor:'heal'
});
const LEASE=120, PERIOD=3600, MAX_JOBS=2, LIMIT=100;
const time=()=>Math.floor(Date.now()/1000);
const validTime=n=>Number.isSafeInteger(n)&&n>=0;
const validJob=j=>j&&typeof j.job_id==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,95}$/u.test(j.job_id)&&
 Object.hasOwn(JOB_TYPES,j.job_type)&&Number.isSafeInteger(j.attempts)&&j.attempts>=0&&j.attempts<2147483647;
export const SQL=Object.freeze({
 due:"SELECT job_id,job_type,attempts FROM cloud_jobs WHERE status='pending' AND next_run_at<=? ORDER BY next_run_at,job_id LIMIT 2",
 expired:"SELECT job_id,job_type,attempts FROM cloud_jobs WHERE status='running' AND lease_until<=? ORDER BY lease_until,job_id LIMIT 2",
 claim:"UPDATE cloud_jobs SET status='running',lease_until=?,attempts=attempts+1,updated_at=? WHERE job_id=? AND job_type=? AND attempts=? AND ((status='pending' AND next_run_at<=?) OR (status='running' AND lease_until<=?)) RETURNING job_id,job_type,attempts,lease_until",
 sample:"SELECT updated_at,expires_at,deleted FROM cloud_records WHERE kind=? ORDER BY updated_at DESC,record_id LIMIT 101",
 observe:"INSERT INTO cloud_job_observations(job_id,attempt,job_type,sampled,stale,expired,truncated,observed_at) SELECT job_id,attempts,job_type,?,?,?,?,? FROM cloud_jobs WHERE job_id=? AND job_type=? AND status='running' AND attempts=? AND lease_until>? ON CONFLICT(job_id) DO UPDATE SET attempt=excluded.attempt,job_type=excluded.job_type,sampled=excluded.sampled,stale=excluded.stale,expired=excluded.expired,truncated=excluded.truncated,observed_at=excluded.observed_at WHERE excluded.attempt>cloud_job_observations.attempt",
 finish:"UPDATE cloud_jobs SET status='pending',next_run_at=?,lease_until=NULL,updated_at=? WHERE job_id=? AND job_type=? AND status='running' AND attempts=? AND lease_until>? AND EXISTS(SELECT 1 FROM cloud_job_observations o WHERE o.job_id=cloud_jobs.job_id AND o.attempt=cloud_jobs.attempts)"
});
export function summarizeRows(rows,now){
 if(!validTime(now)||!Array.isArray(rows)||rows.length>LIMIT+1)throw Error('invalid_observation_input');
 let stale=0,expired=0;
 for(const r of rows.slice(0,LIMIT)){
  if(!r||!validTime(r.updated_at)||!([0,1].includes(r.deleted))||
    !(r.expires_at===null||validTime(r.expires_at)))throw Error('invalid_observation_row');
  if(r.deleted===0){
   if(r.expires_at!==null&&r.expires_at<=now)expired++;
   else if(now-r.updated_at>=86400)stale++;
  }
 }
 return {sampled:Math.min(rows.length,LIMIT),stale,expired,truncated:Number(rows.length>LIMIT)};
}
const all=async(db,sql,...args)=>{const r=await db.prepare(sql).bind(...args).all();if(!r.success||!Array.isArray(r.results))throw Error('cloud_query_failed');return r.results;};
export async function runScheduledAgent(env,{clock=time}={}){
 if(env?.ALEC_CLOUD_ENABLED!=='1'||env?.ALEC_AGENT_ENABLED!=='1')return {status:'disabled',processed:0};
 const db=env.DB;
 if(!db||typeof db.batch!=='function')throw Error('cloud_db_unavailable');
 const now=clock();
 if(!validTime(now))throw Error('invalid_clock');
 const expired=await all(db,SQL.expired,now),due=await all(db,SQL.due,now);
 const jobs=[...new Map([...expired,...due].map(x=>[x.job_id,x])).values()].slice(0,MAX_JOBS);
 let processed=0,skipped=0;
 for(const job of jobs){
  if(!validJob(job)){skipped++;continue;}
  const start=clock();
  if(!validTime(start))throw Error('invalid_clock');
  const claimed=await all(db,SQL.claim,start+LEASE,start,job.job_id,job.job_type,job.attempts,start,start);
  if(claimed.length!==1){skipped++;continue;}
  const lease=claimed[0];
  if(lease.attempts!==job.attempts+1||lease.job_id!==job.job_id||lease.job_type!==job.job_type||lease.lease_until!==start+LEASE)throw Error('invalid_claim_receipt');
  const summary=summarizeRows(await all(db,SQL.sample,JOB_TYPES[job.job_type]),start);
  const finish=clock();
  if(!validTime(finish)||finish<start||finish>=lease.lease_until){skipped++;continue;}
  const batch=await db.batch([
   db.prepare(SQL.observe).bind(summary.sampled,summary.stale,summary.expired,summary.truncated,finish,job.job_id,job.job_type,lease.attempts,finish),
   db.prepare(SQL.finish).bind(finish+PERIOD,finish,job.job_id,job.job_type,lease.attempts,finish)
  ]);
  if(!Array.isArray(batch)||batch.length!==2||batch.some(r=>!r.success))throw Error('cloud_job_commit_unverified');
  if(batch.every(r=>r.meta?.changes===1))processed++;
  else if(batch.every(r=>r.meta?.changes===0))skipped++;
  else throw Error('cloud_job_commit_unverified');
 }
 return {status:'observed',processed,skipped};
}
