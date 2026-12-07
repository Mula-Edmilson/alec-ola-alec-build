import {readFileSync} from 'node:fs';
import {validateCampaign} from './alec-precision-evidence.mjs';
const [campaignPath,corpusPath,evidenceRoot]=process.argv.slice(2);
if(!campaignPath||!corpusPath||!evidenceRoot)throw Error('Usage: node verify-precision-campaign.mjs campaign.json PRECISION-CORPUS.md evidence-directory');
const result=validateCampaign({campaign:JSON.parse(readFileSync(campaignPath,'utf8')),corpusText:readFileSync(corpusPath,'utf8'),evidenceRoot});
console.log(JSON.stringify(result,null,2));if(!result.eligibleForHumanReview)process.exitCode=1;
