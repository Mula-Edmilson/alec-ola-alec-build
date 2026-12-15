import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync,writeFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {selectMissionArchive} from '../src/mission-archive.mjs';
import {restoreMissingMissionStore} from '../src/mission-restore.mjs';
import {createMissionEngine} from '../../desktop-redesign/native/releases/1.0.0/alec-mission-engine.mjs';
import {createMissionOperations} from '../../desktop-redesign/native/releases/1.0.0/alec-mission-operations.mjs';
const id='12345678-1234-1234-1234-123456789abc';
function fixture(t,state='running',operation='open_application'){
 const directory=mkdtempSync(join(tmpdir(),'alec-mission-restore-'));t.after(()=>rmSync(directory,{recursive:true,force:true}));
 const store={version:1,missions:[{id,goal:'Open application fixture',state,revision:1,updated:1000,steps:[{id:'step-1',operation,args:{app:'notepad'},dependsOn:[],state:state==='running'?'running':'pending'}]}]};
 const payload=selectMissionArchive(store).payload,verified={revision:3,payload};
 return {directory,verified,expectedRevision:3,expectedDigest:payload.digest,authorize:()=>true};
}
test('restore a missing store with real registry, interrupted effect uncertain and dispatch suspended',t=>{
 const f=fixture(t),result=restoreMissingMissionStore(f);
 assert.equal(result.status,'restored_suspended');assert.equal(result.resumeAuthorized,false);
 const file=join(f.directory,'alec-missions-v1.json');
 const restored=JSON.parse(readFileSync(file,'utf8'));
 assert.equal(restored.missions[0].state,'paused');assert.equal(restored.missions[0].steps[0].state,'uncertain');
 const operations=createMissionOperations({registry:()=>{throw Error('must not dispatch');},evidence:{},authorize:()=>true});
 const engine=createMissionEngine({file,operations,authorize:()=>true});
 assert.equal(engine.dispatchStatus().enabled,false);
 assert.throws(()=>engine.start(id),/suspended/);
 assert.throws(()=>restoreMissingMissionStore(f),/existing_store/);
});
test('reject stale review, revoked consent, unsupported operation and enabled dispatch before publish',t=>{
 const f=fixture(t,'ready');
 assert.throws(()=>restoreMissingMissionStore({...f,expectedRevision:2}),/review_changed/);
 assert.throws(()=>restoreMissingMissionStore({...f,authorize:()=>false}),/denied/);
 const bad=fixture(t,'ready','unsupported_fixture');
 assert.throws(()=>restoreMissingMissionStore(bad),/mission_store_unavailable/);
 assert.equal(existsSync(join(bad.directory,'alec-missions-v1.json')),false);
 writeFileSync(join(f.directory,'alec-missions-v1.json.dispatch.json'),JSON.stringify({version:1,enabled:true}));
 assert.throws(()=>restoreMissingMissionStore(f),/dispatch_not_disabled/);
 assert.equal(existsSync(join(f.directory,'alec-missions-v1.json')),false);
});
