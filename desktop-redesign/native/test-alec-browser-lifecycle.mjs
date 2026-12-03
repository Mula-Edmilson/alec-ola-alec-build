import test from 'node:test';
import assert from 'node:assert/strict';
import {createBrowserAdapter} from './alec-browser-adapter.mjs';

const scope = 'https://example.test';
const request = action => ({kind:'browser',scope,step:{action,target:action==='navigate'?scope:'page'}});

test('a browser operation remains active until its snapshot completes', async t => {
 let snapshotStarted, finishSnapshot;
 const started = new Promise(resolve => {snapshotStarted = resolve;});
 const pending = new Promise(resolve => {finishSnapshot = resolve;});
 let reads = 0;
 const page = {
  url:()=>scope,
  title:async ()=>'Fixture',
  setDefaultTimeout(){},
  on(){},
  locator(selector){
   return selector==='body'
    ? {innerText:async ()=>{if (++reads===1){snapshotStarted();await pending;}return 'Ready';}}
    : {count:async ()=>0};
  },
 };
 const context = {route:async()=>{},routeWebSocket:async()=>{},newPage:async()=>page,close:async()=>{}};
 const adapter = await createBrowserAdapter({browser:{newContext:async()=>context},scope});
 t.after(()=>adapter.close());
 const reading = adapter.execute(request('read'));
 try{
  await started;
  await assert.rejects(adapter.execute(request('read')), /Invalid browser request/);
 }finally{
  finishSnapshot();
  await reading;
 }
 assert.equal((await adapter.execute(request('read'))).text,'Ready');
});

test('failed browser page setup closes the newly created context', async () => {
 let closes=0;
 const context = {
  route:async()=>{},routeWebSocket:async()=>{},
  newPage:async()=>{throw Error('Fixture page closed during setup');},
  close:async()=>{closes++;},
 };
 await assert.rejects(createBrowserAdapter({browser:{newContext:async()=>context},scope}), /Fixture page closed/);
 assert.equal(closes,1);
});
