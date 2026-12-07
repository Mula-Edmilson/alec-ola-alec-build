import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash} from 'node:crypto';
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {parseCorpus,validateCampaign} from './alec-precision-evidence.mjs';
const corpusText=readFileSync(new URL('../../../../docs/acceptance/PRECISION-CORPUS.md',import.meta.url),'utf8');
const hash=b=>createHash('sha256').update(b).digest('hex');
function fixture(t){
 const evidenceRoot=mkdtempSync(join(tmpdir(),'alec-campaign-schema-'));t.after(()=>rmSync(evidenceRoot,{recursive:true,force:true}));
 let n=0;
 function evidence(){const content='SYNTHETIC SCHEMA TEST ONLY '+(++n),path=n+'.txt';writeFileSync(join(evidenceRoot,path),content);return {path,sha256:hash(content)};}
 const results=()=>parseCorpus(corpusText).map(r=>({id:r.id,attemptId:'fixture-'+(++n),status:'passed',critical:false,falseSuccess:false,duplicateEffects:false,uncontrolledLoop:false,latencyMs:1,observed:'SYNTHETIC SCHEMA TEST ONLY',evidence:evidence()}));
 function wake(action){const out=[];for(const voice of ['A','B'])for(const condition of ['quiet','ambient']){
   const phrases=action==='activate'?['Ok ALEC','Ok, vamos','Olá Alex','Ok, Alexa','Liga a luz','Continua a ouvir']:['Tchau ALEC','Tchau, amigo','Até logo','Tchau, Alex','Continua','Tchau, já volto'];
   for(let i=0;i<5;i++)out.push({attemptId:'fixture-'+(++n),voice,condition,phrase:phrases[0],positive:true,recognized:true,evidence:evidence()});
   for(const phrase of phrases.slice(1))out.push({attemptId:'fixture-'+(++n),voice,condition,phrase,positive:false,recognized:false,evidence:evidence()});
 }return out;}
 const campaign={version:'1.0.0',commit:'a'.repeat(40),installerSha256:'b'.repeat(64),corpusSha256:hash(corpusText),environment:{machine:'Dell Latitude 5420',ramGiB:8,operator:'synthetic test',conditions:'not physical evidence'},modes:{normal:{profile:'fixture normal',input:'typed',results:results()},live:{profile:'fixture live',input:'microphone',results:results()}},wake:{activate:wake('activate'),deactivate:wake('deactivate')}};
 const validate=()=>validateCampaign({campaign,corpusText,evidenceRoot});return {campaign,validate,evidenceRoot};
}
test('fixed corpus has 100 ordered cases; numerical gate accepts 99 only with no critical error',t=>{
 const f=fixture(t);assert.equal(f.validate().eligibleForHumanReview,true);
 f.campaign.modes.normal.results[31].status='failed';assert.equal(f.validate().eligibleForHumanReview,true);
 f.campaign.modes.normal.results[32].status='failed';assert.equal(f.validate().eligibleForHumanReview,false);
});
test('critical failures, false successes and blocked dependencies fail even with 99 correct',t=>{
 const f=fixture(t),r=f.campaign.modes.live.results[51];
 r.status='failed';assert.equal(f.validate().eligibleForHumanReview,false);r.status='passed';
 r.falseSuccess=true;assert.equal(f.validate().eligibleForHumanReview,false);r.falseSuccess=false;
 f.campaign.modes.live.results[31].status='blocked';assert.equal(f.validate().eligibleForHumanReview,false);
});
test('duplicate IDs, reused evidence and tampered files reject the campaign',t=>{
 const f=fixture(t),results=f.campaign.modes.normal.results;results[1].id=results[0].id;
 assert.throws(f.validate,/campaign_result_invalid/);results[1].id='002';
 const original=results[1].evidence;results[1].evidence=results[0].evidence;assert.throws(f.validate,/evidence_reused/);results[1].evidence=original;
 writeFileSync(join(f.evidenceRoot,original.path),'changed');assert.throws(f.validate,/evidence_hash_mismatch/);
});
test('real microphone entry is mandatory and wake thresholds apply separately',t=>{
 const f=fixture(t);f.campaign.modes.live.input='typed';assert.throws(f.validate,/campaign_mode_invalid/);f.campaign.modes.live.input='microphone';
 const a=f.campaign.wake.activate;a[0].recognized=false;assert.equal(f.validate().eligibleForHumanReview,true);a[1].recognized=false;assert.equal(f.validate().eligibleForHumanReview,false);a[1].recognized=true;a[5].recognized=true;assert.equal(f.validate().eligibleForHumanReview,false);
});
