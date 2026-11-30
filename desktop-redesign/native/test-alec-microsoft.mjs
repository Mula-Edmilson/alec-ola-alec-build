import test from 'node:test';
import assert from 'node:assert/strict';
import {microsoftClient,microsoftAuthorization,createMicrosoft} from './alec-microsoft.mjs';
const id='12345678-1234-1234-1234-123456789abc';
test('Microsoft public client PKCE with minimal delegated scopes',()=>{
 assert.deepEqual(microsoftClient(id),{clientId:id});assert.throws(()=>microsoftClient('bad'));
 const a=microsoftAuthorization({clientId:id},{outlook:true,calendar:true},'http://localhost:12345/'),u=new URL(a.url);
 assert.equal(u.origin,'https://login.microsoftonline.com');assert.equal(u.searchParams.get('scope'),'offline_access Mail.ReadBasic Calendars.ReadBasic');assert.equal(u.searchParams.get('code_challenge_method'),'S256');assert.equal(u.searchParams.has('client_secret'),false);
});
test('Microsoft baseline, unread delta and calendar reminder, no secret or content in Inbox',async()=>{
 const t=Date.now();let ids=['a'],stored=JSON.stringify({clientId:id,refresh:'secret-refresh',selection:{outlook:true,calendar:true}}),events=[],calls=[],bad=false;
 const m=createMicrosoft({now:()=>t,store:{get:async()=>stored,set:async(k,v)=>stored=v,delete:async()=>stored=null},receive:e=>events.push(...e),fetcher:async(url,opts)=>{
  calls.push(url);assert.equal(opts.redirect,'error');
  if(url.includes('/token')){assert.equal(opts.body.has('client_secret'),false);return Response.json({access_token:'secret-access',token_type:'Bearer',expires_in:3600});}
  assert.equal(opts.headers.Authorization,'Bearer secret-access');assert.equal(new URL(url).origin,'https://graph.microsoft.com');assert.equal(opts.method,undefined);
  if(url.includes('/messages'))return Response.json({value:ids.map(id=>({id,isRead:false,body:'private'})),...(bad?{'@odata.nextLink':'https://evil.example/messages'}:{})});
  return Response.json({value:[{id:'evt',subject:'private event',start:{dateTime:new Date(t+600000).toISOString().slice(0,-1),timeZone:'UTC'}}]});
 }});
 assert.equal(await m.restore(),true);assert.equal(await m.tick(),false);m.setEnabled(true);
 assert.equal(await m.tick({manual:true}),true);assert.equal(m.snapshot().unread,1);assert.deepEqual(events.map(x=>x.app),['Microsoft Calendar']);
 ids.push('b');assert.equal(await m.tick({manual:true}),true);assert.deepEqual(events.map(x=>x.app),['Microsoft Calendar','Outlook']);
 assert.ok(!JSON.stringify(events).includes('private'));assert.ok(!JSON.stringify(m.snapshot()).includes('secret'));
 bad=true;assert.equal(await m.tick({manual:true}),false);assert.ok(calls.every(u=>!u.includes('evil.example')));
 m.setEnabled(false);const length=calls.length;assert.equal(await m.tick({manual:true}),false);assert.equal(calls.length,length);assert.equal(await m.disconnect(),true);assert.equal(stored,null);
});
