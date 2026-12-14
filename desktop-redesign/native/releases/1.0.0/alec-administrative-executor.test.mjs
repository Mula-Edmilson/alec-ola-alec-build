import test from 'node:test';
import assert from 'node:assert/strict';
import {createAdministrativeExecutor} from './alec-administrative-executor.mjs';
test('closed catalogue, local consent and exact fixed native operation',async()=>{
 let consent=false,allowed=true,calls=0;const events=[];
 const e=createAdministrativeExecutor({platform:'win32',allowed:()=>allowed,confirm:async()=>consent,audit:x=>events.push(x),run:async script=>{calls++;assert.match(script,/ipconfig\.exe/u);assert.match(script,/\/flushdns/u);assert.match(script,/-Verb RunAs/u);return 'ALEC_ADMIN_TOKEN:0\nALEC_ADMIN_EXIT:0\n';}});
 await assert.rejects(e.execute('powershell -command arbitrary'),/admin_action_unavailable/);
 await assert.rejects(e.execute('flush_dns_cache'),/admin_not_approved/);assert.equal(calls,0);
 consent=true;allowed=false;await assert.rejects(e.execute('flush_dns_cache'),/admin_not_authorized/);assert.equal(calls,0);
 allowed=true;const result=await e.execute('flush_dns_cache');assert.equal(result.status,'command_completed');assert.equal(result.exitCode,0);assert.equal(calls,1);
 assert.deepEqual(events.map(x=>x.outcome),['requested','denied','requested','approved','started','completed']);
});
test('OS denial, nonzero exit, and uncertain effect are distinct; no retry after uncertainty',async()=>{
 let calls=0,reply='ALEC_ADMIN_DENIED';const e=createAdministrativeExecutor({platform:'win32',allowed:()=>true,confirm:async()=>true,audit:()=>{},run:async()=>{calls++;return reply;}});
 assert.equal((await e.execute('resync_system_clock')).status,'denied');
 reply='ALEC_ADMIN_EXIT:5';assert.equal((await e.execute('resync_system_clock')).status,'command_failed');
 reply='unknown';assert.equal((await e.execute('resync_system_clock')).status,'effect_unknown');
 await assert.rejects(e.execute('resync_system_clock'),/admin_busy_or_effect_uncertain/);assert.equal(calls,3);
});
test('cancellation during approval prevents dispatch and unavailable audit prevents execution',async()=>{
 const ctl=new AbortController();let calls=0;
 const e=createAdministrativeExecutor({platform:'win32',allowed:()=>true,confirm:async()=>{ctl.abort();return true;},audit:()=>{},run:async()=>{calls++;}});
 await assert.rejects(e.execute('flush_dns_cache',ctl.signal),/admin_not_approved/);assert.equal(calls,0);
 const b=createAdministrativeExecutor({platform:'win32',allowed:()=>true,confirm:async()=>true,audit:()=>{throw Error('audit');},run:async()=>{calls++;}});
 await assert.rejects(b.execute('flush_dns_cache'),/audit/);assert.equal(calls,0);
});
test('Windows real token and real DNS cache maintenance on CI host',{skip:process.env.ALEC_ADMIN_WINDOWS_ACCEPTANCE!=='1'},async()=>{
 assert.equal(process.platform,'win32');const events=[];
 const e=createAdministrativeExecutor({allowed:()=>true,confirm:async()=>true,audit:x=>events.push(x)});
 const status=await e.status();assert.equal(status.status,'observed');assert.equal(status.effectiveToken,'administrator','CI must be elevated; never prompt unattended');
 const result=await e.execute('flush_dns_cache');assert.equal(result.status,'command_completed');assert.equal(result.exitCode,0);assert.equal(events.at(-1).outcome,'completed');
});
