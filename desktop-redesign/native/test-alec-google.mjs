import test from 'node:test';
import assert from 'node:assert/strict';
import {googleClient,googleAuthorization,createGoogle} from './alec-google.mjs';
const c={clientId:'123-test.apps.googleusercontent.com',clientSecret:'local-test-secret'};
test('Google Desktop JSON and PKCE scopes; no secret in browser URL',()=>{
 assert.deepEqual(googleClient(JSON.stringify({installed:{client_id:c.clientId,client_secret:c.clientSecret}})),c);
 assert.throws(()=>googleClient(JSON.stringify({web:{client_id:c.clientId,client_secret:c.clientSecret}})));
 const a=googleAuthorization(c,{gmail:true},'http://127.0.0.1:1234/callback'),u=new URL(a.url);
 assert.equal(u.origin,'https://accounts.google.com');assert.equal(u.searchParams.get('code_challenge_method'),'S256');
 assert.equal(u.searchParams.get('scope'),'https://www.googleapis.com/auth/gmail.metadata');
 assert.equal(u.searchParams.has('client_secret'),false);assert.equal(u.searchParams.get('access_type'),'offline');
});
test('Google read-only polling: baseline, new unread, calendar reminder once, no private body or token in notices',async()=>{
 let t=Date.now(),ids=['a'],stored=JSON.stringify({...c,refresh:'refresh-test',selection:{gmail:true,calendar:true}}),events=[],notes=[],calls=[];
 const g=createGoogle({now:()=>t,store:{get:async()=>stored,set:async(k,v)=>stored=v,delete:async()=>{stored=null;}},receive:e=>events.push(...e),notify:(...a)=>notes.push(a),fetcher:async(url,opts)=>{
  calls.push(url);assert.equal(opts.redirect,'error');
  if(url.includes('/token'))return Response.json({access_token:'access-test',token_type:'Bearer',expires_in:3600});
  assert.equal(opts.headers.Authorization,'Bearer access-test');assert.ok(!opts.method);
  if(url.includes('gmail.googleapis.com')){const q=new URL(url).searchParams;assert.deepEqual(q.getAll('labelIds'),['INBOX','UNREAD']);return Response.json({messages:ids.map(id=>({id,body:'private'}))});}
  return Response.json({items:[{id:'event',summary:'Private meeting',start:{dateTime:new Date(t+600000).toISOString()}}]});
 }});
 assert.equal(await g.restore(),true);assert.equal(await g.tick(),false);g.setEnabled(true);
 assert.equal(await g.tick({manual:true}),true);assert.equal(g.snapshot().unread,1);assert.equal(events.length,1);assert.equal(events[0].app,'Google Calendar');
 ids.push('b');assert.equal(await g.tick({manual:true}),true);assert.equal(g.snapshot().unread,2);
 assert.deepEqual(events.map(x=>x.app),['Google Calendar','Gmail']);assert.ok(!JSON.stringify(events).includes('private'));assert.ok(!JSON.stringify(g.snapshot()).includes('secret'));
 g.setEnabled(false);const count=calls.length;assert.equal(await g.tick({manual:true}),false);assert.equal(calls.length,count);
 assert.equal(await g.disconnect(),true);assert.equal(stored,null);
});
test('No network without saved permission, reject unsupported client',async()=>{const g=createGoogle({store:{get:async()=>null},fetcher:()=>{throw Error('unexpected network');}});assert.equal(await g.restore(),false);assert.equal(await g.connect('{}',{gmail:true}),false);assert.equal(await g.tick({manual:true}),false);});
