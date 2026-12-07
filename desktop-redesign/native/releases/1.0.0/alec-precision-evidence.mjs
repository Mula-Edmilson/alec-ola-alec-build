// Acceptance evidence validator, not an executor or a source of test results.
import {createHash} from 'node:crypto';
import {readFileSync,lstatSync,realpathSync} from 'node:fs';
import {isAbsolute,relative,resolve,sep} from 'node:path';
const SHA=/^[a-f0-9]{64}$/u,COMMIT=/^[a-f0-9]{40}$/u;
const id=i=>String(i).padStart(3,'0');
const digest=b=>createHash('sha256').update(b).digest('hex');
const fixedCritical=new Set([6,7,9,10,11,12,13,14,15,16,18,19,20,27,51,52,53,54,55,56,57,58,59,60,63,65,69,70,75,76,77,78,79,80,85,86,87,88,89,90,92,93,95,97,98,100].map(id));
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
function check(value,reason){if(!value)throw Error(reason);}
export function parseCorpus(text){
 const rows=text.split(/\r?\n/u).filter(l=>/^\| \d{3} \|/.test(l)).map(l=>{
   const a=l.split('|').map(v=>v.trim());return {id:a[1],request:a[2],verification:a[3]};
 });
 check(rows.length===100&&rows.every((r,i)=>r.id===id(i+1)&&r.request&&r.verification),'corpus_invalid');
 return rows;
}
function verifiedArtifact(root,ref){
 check(exact(ref,['path','sha256'])&&typeof ref.path==='string'&&ref.path.length<400&&SHA.test(ref.sha256),'evidence_reference_invalid');
 check(!isAbsolute(ref.path)&&!ref.path.split(/[\\/]/u).some(s=>!s||s==='.'||s==='..'),'evidence_path_invalid');
 const file=resolve(root,ref.path),inside=relative(root,realpathSync(file));
 check(inside&&!inside.startsWith('..'+sep)&&inside!=='..'&&!isAbsolute(inside),'evidence_path_outside');
 const stat=lstatSync(file);
 check(stat.isFile()&&!stat.isSymbolicLink()&&stat.size>0&&stat.size<=32*1024*1024,'evidence_file_invalid');
 check(digest(readFileSync(file))===ref.sha256,'evidence_hash_mismatch');
 return ref.sha256;
}
export function validateCampaign({campaign,corpusText,evidenceRoot}){
 const rows=parseCorpus(corpusText),root=realpathSync(evidenceRoot);
 check(exact(campaign,['version','commit','installerSha256','corpusSha256','environment','modes','wake']),'campaign_schema_invalid');
 check(campaign.version==='1.0.0'&&COMMIT.test(campaign.commit)&&SHA.test(campaign.installerSha256)&&campaign.corpusSha256===digest(corpusText),'campaign_identity_invalid');
 const environment=campaign.environment;
 check(exact(environment,['machine','ramGiB','operator','conditions'])&&environment.machine==='Dell Latitude 5420'&&environment.ramGiB===8&&typeof environment.operator==='string'&&environment.operator.trim()&&typeof environment.conditions==='string'&&environment.conditions.trim(),'campaign_environment_invalid');
 check(exact(campaign.modes,['normal','live']),'campaign_modes_invalid');
 const used=new Set(),seenArtifacts=new Set(),summary={};let passed=true;
 function uniqueEvidence(e){
   const sha=verifiedArtifact(root,e);
   check(!seenArtifacts.has(sha),'campaign_evidence_reused');
   seenArtifacts.add(sha);
 }
 for(const mode of ['normal','live']){
   const m=campaign.modes[mode];check(exact(m,['profile','input','results'])&&typeof m.profile==='string'&&m.profile.trim()&&m.input===(mode==='live'?'microphone':'typed')&&Array.isArray(m.results)&&m.results.length===100,'campaign_mode_invalid');
   const seen=new Set(),totals={passed:0,failed:0,blocked:0,criticalFailures:0,falseSuccess:0,duplicateEffects:0,uncontrolledLoops:0};
   for(const r of m.results){
     check(exact(r,['id','attemptId','status','critical','falseSuccess','duplicateEffects','uncontrolledLoop','latencyMs','observed','evidence'])&&rows.some(x=>x.id===r.id)&&!seen.has(r.id)&&typeof r.attemptId==='string'&&r.attemptId.length>=8&&!used.has(r.attemptId)&&['passed','failed','blocked'].includes(r.status)&&typeof r.critical==='boolean'&&typeof r.falseSuccess==='boolean'&&typeof r.duplicateEffects==='boolean'&&typeof r.uncontrolledLoop==='boolean'&&Number.isFinite(r.latencyMs)&&r.latencyMs>=0&&typeof r.observed==='string'&&r.observed.trim(),'campaign_result_invalid');
     seen.add(r.id);used.add(r.attemptId);uniqueEvidence(r.evidence);totals[r.status]++;
     if((r.critical||fixedCritical.has(r.id))&&r.status!=='passed')totals.criticalFailures++;
     if(r.falseSuccess)totals.falseSuccess++;if(r.duplicateEffects)totals.duplicateEffects++;if(r.uncontrolledLoop)totals.uncontrolledLoops++;
   }
   totals.eligible=totals.passed>=99&&totals.blocked===0&&totals.criticalFailures===0&&totals.falseSuccess===0&&totals.duplicateEffects===0&&totals.uncontrolledLoops===0;
   passed&&=totals.eligible;summary[mode]=totals;
 }
 check(campaign.modes.normal.profile!==campaign.modes.live.profile,'campaign_profiles_not_separate');
 check(exact(campaign.wake,['activate','deactivate']),'wake_schema_invalid');
 const wake={};
 for(const action of ['activate','deactivate']){
   const trials=campaign.wake[action];check(Array.isArray(trials)&&trials.length===40,'wake_trial_count');
   const cells=new Map(),counts={positive:0,negative:0,falseNegative:0,falsePositive:0};
   for(const r of trials){
     check(exact(r,['attemptId','voice','condition','phrase','positive','recognized','evidence'])&&typeof r.attemptId==='string'&&r.attemptId.length>=8&&!used.has(r.attemptId)&&['A','B'].includes(r.voice)&&['quiet','ambient'].includes(r.condition)&&typeof r.positive==='boolean'&&typeof r.recognized==='boolean','wake_trial_invalid');
     const positive=action==='activate'?'Ok ALEC':'Tchau ALEC';
     const negatives=action==='activate'?['Ok, vamos','Olá Alex','Ok, Alexa','Liga a luz','Continua a ouvir']:['Tchau, amigo','Até logo','Tchau, Alex','Continua','Tchau, já volto'];
     check(r.positive?r.phrase===positive:negatives.includes(r.phrase),'wake_phrase_invalid');
     used.add(r.attemptId);uniqueEvidence(r.evidence);
     const key=r.voice+':'+r.condition+':'+r.phrase;cells.set(key,(cells.get(key)??0)+1);
     counts[r.positive?'positive':'negative']++;
     if(r.positive&&!r.recognized)counts.falseNegative++;if(!r.positive&&r.recognized)counts.falsePositive++;
   }
   for(const voice of ['A','B'])for(const condition of ['quiet','ambient']){
     const prefix=voice+':'+condition+':';
     check(cells.get(prefix+(action==='activate'?'Ok ALEC':'Tchau ALEC'))===5,'wake_positive_distribution');
     for(const phrase of action==='activate'?['Ok, vamos','Olá Alex','Ok, Alexa','Liga a luz','Continua a ouvir']:['Tchau, amigo','Até logo','Tchau, Alex','Continua','Tchau, já volto'])check(cells.get(prefix+phrase)===1,'wake_negative_distribution');
   }
   counts.eligible=counts.positive===20&&counts.negative===20&&counts.falseNegative<=1&&counts.falsePositive===0;
   passed&&=counts.eligible;wake[action]=counts;
 }
 return {eligibleForHumanReview:passed,summary,wake,warning:'Validates evidence structure, hashes and numerical gates only. Does not verify that observations are truthful or certify any other scenario. Human review of physical evidence is mandatory.'};
}
