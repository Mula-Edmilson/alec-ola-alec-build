// Run only in a trusted local Windows terminal with ALEC stopped.
// Separate explicit archive opt-in: encrypted mission goals, arguments, paths and
// verified checkpoints are included. No cloud code restoration or automatic replay.
import {join,resolve} from 'node:path';
import {lstatSync} from 'node:fs';
import {createWindowsMcpCredentialStore} from '../../desktop-redesign/native/releases/1.0.0/alec-mcp-credential.mjs';
import {createMissionArchiveBackup,provisionMissionRecoveryKey,readMissionStore,readMissionArchive,stageMissionArchive} from '../src/mission-archive.mjs';
import {restoreMissingMissionStore} from '../src/mission-restore.mjs';
const [mode,configDir,endpoint,deviceId,consent,digest,revision,stopped]=process.argv.slice(2);
if(process.platform!=='win32'||!['--provision-key','--backup','--stage','--restore-missing'].includes(mode)||consent!=='--explicit-mission-archive-consent'||(mode==='--restore-missing'?(process.argv.length!==10||stopped!=='--alec-stopped'||! /^[a-f0-9]{64}$/.test(digest??'')||! /^[1-9][0-9]{0,9}$/.test(revision??'')):process.argv.length!==7))throw Error('Windows: --provision-key|--backup|--stage|--restore-missing <config-dir> <origin> <device-uuid> --explicit-mission-archive-consent [reviewed-digest reviewed-revision --alec-stopped]');
const dir=resolve(configDir);if(!lstatSync(dir).isDirectory())throw Error('config_directory_required');
const profile={endpoint,deviceId},authorize=()=>true,credentialStore=createWindowsMcpCredentialStore(join(dir,'alec-cloud-credentials'));
const opts={profile,credentialStore,authorize,audit:o=>console.error('mission_archive:'+o)};
let receipt;
if(mode==='--provision-key')receipt=await provisionMissionRecoveryKey(opts);
else if(mode==='--backup')receipt=await createMissionArchiveBackup({...opts,file:join(dir,'alec-mission-archive-'+deviceId+'.json'),getSnapshot:()=>readMissionStore(join(dir,'alec-missions-v1.json'))}).run();
else{
 const verified=await readMissionArchive(opts);
 receipt=mode==='--restore-missing'?restoreMissingMissionStore({directory:dir,verified,expectedDigest:digest,expectedRevision:Number(revision),authorize}):stageMissionArchive({verified,authorize,target:join(dir,'alec-'+deviceId+'.mission-recovery-review.json')});
}
console.log(JSON.stringify(receipt));
