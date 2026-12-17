// Additional real Edge acceptance: visible routes, cross-container overlap and actual desktop pointer behaviour.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {auditPane} from './panel-geometry.mjs';
const root=path.resolve(process.argv[2]||'upstream','showcase'),out=path.resolve(process.argv[3]||'fine-ui-evidence');
const {chromium}=createRequire(path.join(root,'tauri','agent-runtime','package.json'))('playwright');
fs.mkdirSync(out,{recursive:true});
const types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.woff2':'font/woff2','.png':'image/png','.svg':'image/svg+xml'};
const server=http.createServer((req,res)=>{try{const f=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);if(!f.startsWith(root+path.sep))throw Error();const data=fs.readFileSync(f);res.writeHead(200,{'Content-Type':types[path.extname(f)]||'application/octet-stream'});res.end(data);}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
const routes=['home','memory','abilities','model','appearance','speaking','listening','shortcuts','general','conversations','vision','remote','settings','about','whatsnew'];
const results=[],failures=[];
let browser;
const record=(name,details)=>{results.push({name,...details});if(details.errors?.length)failures.push({name,errors:details.errors});};
async function visual(page,name,route){
 await page.waitForTimeout(100);
 const details=await page.evaluate(auditPane,route);
 record(name,details);
 await page.screenshot({path:path.join(out,name+'.png'),animations:'disabled'});
 const scroller=page.locator('#pane-'+route);
 const scroll=await scroller.evaluate(n=>{const e=n.querySelector('.page-body')||n;return e.scrollHeight>e.clientHeight+10;});
 if(scroll){
  await scroller.evaluate(n=>{const e=n.querySelector('.page-body')||n;e.scrollTop=e.scrollHeight;});
  await page.screenshot({path:path.join(out,name+'-bottom.png'),animations:'disabled'});
  await scroller.evaluate(n=>{const e=n.querySelector('.page-body')||n;e.scrollTop=0;});
 }
}
// First press must show just the confirmation; Escape must restore the icon without deleting anything.
async function verifyMemoryConfirmation(page,tag){
 const control=page.locator('#pane-memory .ibtn[data-k^="forget:"]').first();
 const state=()=>control.evaluate(b=>{
  const shown=e=>{const s=getComputedStyle(e),r=e.getBoundingClientRect();return s.visibility==='visible'&&s.display!=='none'&&Number(s.opacity)>0&&r.width>0&&r.height>0;};
  return {armed:b.getAttribute('aria-pressed'),icon:shown(b.querySelector('.no')),caption:shown(b.querySelector('.yes'))};
 });
 await control.scrollIntoViewIfNeeded();
 assert.deepEqual(await state(),{armed:'false',icon:true,caption:false});
 await control.click();
 assert.deepEqual(await state(),{armed:'true',icon:false,caption:true});
 await page.screenshot({path:path.join(out,tag+'-memory-confirmation.png'),animations:'disabled'});
 await page.keyboard.press('Escape');
 await page.waitForFunction(()=>document.querySelector('#pane-memory .ibtn[data-k^="forget:"]')?.getAttribute('aria-pressed')==='false');
 assert.deepEqual(await state(),{armed:'false',icon:true,caption:false});
 record(tag+'-memory-confirmation',{errors:[]});
}
async function overlay(motion,width,height,dpr){
 const tag='overlay-'+motion+'-'+width+'x'+height;
 const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:dpr,reducedMotion:motion});
 const runtime=[];page.setDefaultTimeout(12000);page.on('pageerror',e=>runtime.push(e.message));
 try{
  await page.goto(base+'/desktop.html?only=sidekick');
  await page.waitForFunction(()=>window.Roamie?.tiles?.[0]?.creature?.agent);
  await page.evaluate(()=>{const c=Roamie.tiles[0].creature;c.setLook('jarvis');c.agent.setAuto(false);c.setForm('default');c.agent.show({summoned:true});Roamie.wake?.();window.fineRatings=[];});
  await page.waitForTimeout(1200);
  const normal=await page.evaluate(()=>Roamie.tiles[0].creature.mover.radius);
  const xl=await page.evaluate(()=>{const c=Roamie.tiles[0].creature;c.setForm('xl');return c.mover.radius;});
  assert.ok(xl>normal,'XL radius must exceed Normal');
  for(const size of ['large','xl']){
   const result=await page.evaluate(async size=>{const c=Roamie.tiles[0].creature,a=c.agent;c.setForm(size);const before=c.mover.radius;await a.pen.take('fine-audit');const temporary=c.form;await a.pen.release();return {temporary,form:c.form,before,after:c.mover.radius};},size);
   assert.equal(result.temporary,'cursor');assert.equal(result.form,size);assert.equal(result.before,result.after);
  }
  const interrupted=await page.evaluate(async()=>{const c=Roamie.tiles[0].creature,a=c.agent;await a.pen.take('fine-audit');c.setForm('large');c.setForm('xl');a.hide({instant:true});return c.form;});
  assert.equal(interrupted,'xl');
  await page.evaluate(()=>{const c=Roamie.tiles[0].creature;c.agent.show({summoned:true});Roamie.wake?.();});
  await page.waitForTimeout(900);
  for(const answer of [true,false]){
   await page.evaluate(()=>{const c=Roamie.tiles[0].creature,a=c.agent;Roamie.ptr(120,140);a.say('Resposta de teste. '.repeat(18));if(!a.rate(g=>window.fineRatings.push(g)))throw Error('No rateable speech');Roamie.wake?.();});
   const geometry=()=>page.evaluate(()=>{const b=Roamie.tiles[0].creature.agent.bubble;return b?.rate?.rects?.map(r=>r.map(v=>Math.round(v)));});
   await page.waitForFunction(()=>Roamie.tiles[0].creature.agent.bubble?.rate?.rects.length===2);
   const first=await geometry();
   for(const [x,y] of [[30,35],[width-35,height-40],[width/2,height/2],[first[1][0]+4,first[1][1]+6]]){
    await page.mouse.move(x,y);await page.evaluate(([x,y])=>Roamie.ptr(x,y),[x,y]);await page.waitForTimeout(200);
    assert.deepEqual(await geometry(),first,'Rating buttons moved with cursor');
   }
   await page.waitForTimeout(900);assert.deepEqual(await geometry(),first);
   for(const [x,y,w,h] of first)assert.ok(x>=0&&y>=0&&x+w<=width&&y+h<=height,'Rating control offscreen');
   await page.screenshot({path:path.join(out,tag+'-'+(answer?'yes':'no')+'.png')});
   const [x,y,w,h]=first[answer?0:1];
   assert.ok(await page.evaluate(([x,y])=>Roamie.hitTest(x,y),[x+w/2,y+h/2]),'Native hit test would reject feedback');
   await page.mouse.click(x+w/2,y+h/2);
   await page.waitForFunction(answer=>window.fineRatings.includes(answer),answer);
   await page.mouse.click(x+w/2,y+h/2);
   assert.deepEqual(await page.evaluate(()=>window.fineRatings.slice()),answer?[true]:[true,false],'Feedback must be emitted once');
  }
  record(tag,{normal,xl,errors:runtime});
 }catch(e){record(tag,{errors:[...runtime,String(e.stack||e)]});await page.screenshot({path:path.join(out,tag+'-failure.png')}).catch(()=>{});}
 finally{await page.close();}
}
try{
 browser=await chromium.launch({channel:'msedge',headless:true});
 for(const [width,height,dpr] of [[380,470,1.25],[640,640,1.5],[800,720,2]]){
  const tag=width+'x'+height+'-dpi'+dpr;
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:dpr,reducedMotion:'reduce'});
  const runtime=[];page.setDefaultTimeout(12000);page.on('pageerror',e=>runtime.push(e.message));
  try{
   await page.goto(base+'/panel/index.html?alec-layout-test&alec-folder-test&many&local');
   await page.waitForSelector('#alec-main-orb');
   for(const route of routes){
    const nav=page.locator('#nav-'+route);
    await nav.scrollIntoViewIfNeeded();await nav.click();
    await page.waitForFunction(r=>!document.querySelector('#pane-'+r).hidden,route);
    await visual(page,tag+'-'+route,route);
    if(route==='memory')await verifyMemoryConfirmation(page,tag);
    const keys=await page.locator('#pane-'+route+' [role=tab],#pane-'+route+' [data-k^=alec070-tab-]').evaluateAll(ns=>ns.map(n=>({id:n.id,key:n.dataset.k})).filter(n=>n.id||n.key));
    for(const {id,key} of keys){
     const tab=page.locator(id?'#'+id:'[data-k="'+key+'"]');
     await tab.scrollIntoViewIfNeeded();await tab.click();
     await visual(page,tag+'-'+route+'-'+(id||key),route);
    }
   }
   record(tag+'-runtime',{errors:runtime});
  }catch(e){record(tag,{errors:[...runtime,String(e.stack||e)]});}
  finally{await page.close();}
 }
 await overlay('no-preference',800,600,1.25);
 await overlay('reduce',640,480,1.5);
}finally{
 await browser?.close();server.close();
 fs.writeFileSync(path.join(out,'fine-report.json'),JSON.stringify({routes,results,failures},null,2));
}
assert.equal(failures.length,0,JSON.stringify(failures,null,2));
console.log('Fine Edge acceptance: '+results.length+' checks passed');

