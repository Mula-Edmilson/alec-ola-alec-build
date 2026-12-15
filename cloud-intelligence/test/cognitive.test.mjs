import test from 'node:test';
import assert from 'node:assert/strict';
import {reflectAuthorized,createProactiveEngine} from '../src/reflection.mjs';
import {summarizeRows,runScheduledAgent,SQL} from '../src/scheduled-agent.mjs';

const now=2000000000000;
const memory={entries:[{id:'one',status:'approved'},{id:'two',status:'approved'},{id:'three',status:'pending'}],conflictIds:['one','two','three']};
const cognitive={available:true,policy:{learn:true},sourceAvailability:{missions:true},lessons:[
 {operation:'open_application',verified:1,failed:2,uncertain:0},
 {operation:'verify_application',verified:0,failed:0,uncertain:1}
]};
const missions=[{id:'mission-one',state:'paused',updated:now-90000000}];
test('reflection respects authorization and authoritative evidence',()=>{
 const input={memory,cognitive,missions,now,authorize:()=>true};
 const r=reflectAuthorized(input);
 assert.equal(reflectAuthorized({...input,authorize:()=>false}).available,false);
 assert.deepEqual(r.items.find(x=>x.type==='memory_review').refs,['one','two']);
 assert.equal(r.items[0].type,'verify_effect');
 assert.ok(r.items.some(x=>x.type==='diagnose_pattern'));
 assert.ok(r.items.some(x=>x.type==='review_mission'));
 assert.ok(!reflectAuthorized({...input,memory:{...memory,conflictIds:[]}}).items.some(x=>x.type==='memory_review'));
});
test('proactivity tracks delivery, deduplicates and revokes',()=>{
 let state={version:1,deliveries:[]},allow=true;
 const opts={authorize:()=>allow,clock:()=>now,readState:()=>state,writeState:s=>{state=s;return true}};
 const engine=createProactiveEngine(opts),sources={memory,cognitive,missions};
 const offered=engine.next(sources).items[0];
 assert.ok(offered);
 assert.equal(engine.markDelivered('fake'),false);
 assert.equal(engine.markDelivered(offered.key),true);
 assert.notEqual(createProactiveEngine(opts).next(sources).items[0].key,offered.key);
 allow=false;
 assert.equal(engine.next(sources).available,false);
});
test('agent disabled without both gates',async()=>{
 assert.equal((await runScheduledAgent({})).status,'disabled');
 assert.equal((await runScheduledAgent({ALEC_CLOUD_ENABLED:'1'})).status,'disabled');
});
test('bounded metadata observations',()=>{
 const rows=[{updated_at:1000,expires_at:null,deleted:0},{updated_at:2000,expires_at:4000,deleted:0},{updated_at:1000,expires_at:null,deleted:1}];
 assert.deepEqual(summarizeRows(rows,100000),{sampled:3,stale:1,expired:1,truncated:0});
 assert.equal(summarizeRows(Array(101).fill(rows[0]),100000).truncated,1);
 assert.throws(()=>summarizeRows([{updated_at:-1,expires_at:null,deleted:0}],100000));
 assert.ok(!SQL.sample.includes('ciphertext'));
});
