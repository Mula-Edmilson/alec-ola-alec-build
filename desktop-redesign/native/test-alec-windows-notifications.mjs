import test from 'node:test';
import assert from 'node:assert/strict';
import {createWindowsNotifications,windowsSelection} from './alec-windows-notifications.mjs';
test('Windows opt-in, baseline, new metadata, priority, duplicate and revocation',async()=>{
 let t=Date.now(),items=[{id:'a'.repeat(64),app:'Outlook',at:t}],status='allowed',calls=0,received=[],alerts=[],duplicate=false;
 const w=createWindowsNotifications({platform:'win32',now:()=>t,read:async()=>{calls++;return {status,items};},receive:r=>received.push(...r),notify:(...r)=>alerts.push(r),duplicate:()=>duplicate,priority:a=>a==='Spotify'?'silent':'normal'});
 assert.deepEqual(windowsSelection(['Spotify','unknown','Spotify']),['Spotify']);
 assert.equal(await w.tick(),false);assert.equal(calls,0);
 w.configure({enabled:true,apps:['Outlook','Spotify'],crossDevice:true});assert.equal(await w.tick(),true);assert.equal(received.length,0);
 items.push({id:'b'.repeat(64),app:'Outlook',at:t},{id:'c'.repeat(64),app:'Spotify',at:t},{id:'d'.repeat(64),app:'WhatsApp',at:t},{id:'e'.repeat(64),app:'Outlook',at:t,body:'private'});
 await w.tick();assert.deepEqual(received.map(x=>x.app),['Outlook','Spotify']);assert.deepEqual(alerts,[['Outlook',1]]);
 duplicate=true;items.push({id:'f'.repeat(64),app:'Outlook',at:t});await w.tick();assert.equal(received.length,3);assert.equal(alerts.length,1);
 status='denied';await w.tick();assert.equal(w.snapshot().status,'denied');status='allowed';await w.tick();assert.equal(received.length,3);
 w.configure({enabled:false});const before=calls;assert.equal(await w.tick(),false);assert.equal(calls,before);
});
