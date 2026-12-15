// Explicit trusted local inspection. Never submits cloud writes or runs a mission.
// Use local terminal only: search results can contain personal memory text.
import {resolve,join} from 'node:path';
import {lstatSync} from 'node:fs';
import {createWindowsMcpCredentialStore} from '../../desktop-redesign/native/releases/1.0.0/alec-mcp-credential.mjs';
import {searchCloudMemory,reviewCloudCheckpoint} from '../src/cloud-recovery-review.mjs';
import {createLocalCloudEmbedder} from '../src/local-cloud-embeddings.mjs';
const [mode,dir,endpoint,deviceId,query]=process.argv.slice(2);
if(process.platform!=='win32'||!['--search-memory','--review-mission','--review-heal'].includes(mode)||!dir||!endpoint||!deviceId||(mode==='--search-memory'?process.argv.length!==7:process.argv.length!==6))throw Error('Windows: --search-memory <config-dir> <origin> <device-id> <query> | --review-mission/--review-heal <config-dir> <origin> <device-id>');
if(!lstatSync(resolve(dir)).isDirectory())throw Error('config_directory_required');
const authorize=()=>true;
const options={profile:{endpoint,deviceId},credentialStore:createWindowsMcpCredentialStore(join(resolve(dir),'alec-cloud-credentials')),authorize,audit:outcome=>console.error('cloud_review:'+outcome)};
const model=process.env.ALEC_MEMORY_EMBEDDING_MODEL;
const embed=model?createLocalCloudEmbedder({model,port:Number(process.env.ALEC_MEMORY_EMBEDDING_PORT??9931),authorize}):undefined;
const result=mode==='--search-memory'?await searchCloudMemory({...options,query,embed}):await reviewCloudCheckpoint({...options,kind:mode==='--review-mission'?'mission':'heal'});
console.log(JSON.stringify(result,null,2));
