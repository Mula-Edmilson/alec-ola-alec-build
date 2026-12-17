// Real Edge layout checks of generated UI before Rust packaging; retain screenshots on failures.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const root=path.resolve(process.argv[2]||'upstream','showcase'),out=path.resolve(process.argv[3]||'ui-evidence');
const require=createRequire(path.join(root,'tauri','agent-runtime','package.json'));
const {chromium}=require('playwright');
fs.mkdirSync(out,{recursive:true});
const types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.woff2':'font/woff2','.png':'image/png','.svg':'image/svg+xml'};
const server=http.createServer((req,res)=>{
 try{const f=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);if(!f.startsWith(root+path.sep))throw Error();
 const data=fs.readFileSync(f);res.writeHead(200,{'Content-Type':types[path.extname(f)]||'application/octet-stream'});res.end(data);}catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
const routes=['home','memory','abilities','model','appearance','speaking','listening','shortcuts','general','conversations','vision','remote','settings','about','whatsnew'];
const evidence=[],failures=[];
let browser;
async function audit(page,name){
 await page.waitForTimeout(150);
 const result=await page.evaluate(()=>{
  const header=document.querySelector('.head'),pane=document.querySelector('.pane:not([hidden])');
  if(!header||!pane)return {errors:['Missing header/pane']};
  const errors=[],rect=n=>n.getBoundingClientRect();
  const box=rect(pane),head=rect(header);
  const visible=n=>{const r=rect(n),s=getComputedStyle(n);return r.width>2&&r.height>2&&s.visibility!=='hidden'&&s.display!=='none'&&!n.closest('[hidden]');};
  const id=n=>n.id||n.dataset.k||n.getAttribute('aria-label')||n.textContent.trim().slice(0,40)||n.tagName;
  const overlap=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>2&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>2;
  const headerControls=[...header.children].filter(visible);
  for(let i=0;i<headerControls.length;i++){
   const a=headerControls[i],r=rect(a);
   if(r.left<head.left-2||r.right>head.right+2||r.top<head.top-2||r.bottom>head.bottom+2)errors.push('header outside '+id(a));
   for(const b of headerControls.slice(i+1))if(overlap(r,rect(b)))errors.push('header overlap '+id(a)+' / '+id(b));
  }
  if(head.height>Math.min(160,innerHeight*.45))errors.push('header consumes too much window');
  const controls=[...pane.querySelectorAll('button,input:not([type=hidden]),select,textarea')].filter(visible);
  for(const a of controls){
   const r=rect(a);
   if(r.left<box.left-3||r.right>box.right+3)errors.push('outside pane '+id(a));
   for(const b of [...a.parentElement.children].filter(n=>n!==a&&controls.includes(n)))if(overlap(r,rect(b)))errors.push('sibling controls overlap '+id(a)+' / '+id(b));
  }
  const dialog=document.querySelector('dialog[open]');
  if(dialog){const r=rect(dialog);if(r.left<0||r.right>innerWidth||r.top<0||r.bottom>innerHeight)errors.push('dialog outside viewport');}
  const scroller=pane.querySelector('.page-body')||pane;
  if(scroller.scrollHeight>scroller.clientHeight+3&&!['scroll','auto'].includes(getComputedStyle(scroller).overflowY))errors.push('clipped content without scroll');
  return {pane:pane.id,headerHeight:head.height,controls:controls.length,errors:[...new Set(errors)]};
 });
 evidence.push({name,...result});
 if(result.errors.length)failures.push({name,errors:result.errors});
 await page.screenshot({path:path.join(out,name+'.png'),animations:'disabled'});
}
try{
 browser=await chromium.launch({channel:'msedge',headless:true});
 for(const viewport of [{width:380,height:470},{width:640,height:640},{width:800,height:720}]){
  const page=await browser.newPage({viewport,reducedMotion:'reduce'});
  const tag=viewport.width+'x'+viewport.height;
  const url=base+'/panel/index.html?alec-layout-test&alec-folder-test&many&local';
  await page.goto(url);await page.waitForSelector('#alec-main-orb');
  for(const route of routes){
   await page.locator('#nav-'+route).evaluate(n=>n.click());
   await page.waitForFunction(r=>!document.querySelector('#pane-'+r).hidden,route);
   await audit(page,tag+'-'+route);
   // Every exposed tab of the current page; remember tab IDs across redraw.
   const tabs=await page.locator('#pane-'+route+' [role=tab]').evaluateAll(list=>list.map(n=>n.id).filter(Boolean));
   for(const tab of tabs){
    await page.locator('#'+tab).evaluate(n=>n.click());
    await audit(page,tag+'-'+route+'-'+tab);
   }
  }
  await page.locator('#nav-general').evaluate(n=>n.click());
  const location=page.locator('[data-k="alec-location-consent"]');
  assert.equal(await location.getAttribute('aria-checked'),'false');
  await location.click();await page.waitForFunction(()=>document.querySelector('[data-k="alec-location-consent"]')?.getAttribute('aria-checked')==='true');
  await audit(page,tag+'-location-consent');
  await location.click();await page.waitForFunction(()=>document.querySelector('[data-k="alec-location-consent"]')?.getAttribute('aria-checked')==='false');
  await page.locator('#nav-settings').evaluate(n=>n.click());
  await page.locator('[data-k="alec-folder-pending-approve"]').evaluate(n=>n.click());
  await page.waitForSelector('#alec-confirm-dialog[open]');
  await audit(page,tag+'-confirmation');
  await page.locator('[data-k="alec-dialog-cancel"]').click();
  await page.locator('#nav-appearance').evaluate(n=>n.click());
  const pick=async id=>{await page.locator('[data-k="orb-'+id+'"]').click();await page.waitForFunction(id=>document.querySelector('[data-k="orb-'+id+'"]')?.getAttribute('aria-checked')==='true',id);};
  const color=async value=>{await page.locator('#alec-orb-color').evaluate((n,v)=>{n.value=v;n.dispatchEvent(new Event('change',{bubbles:true}));},value);await page.waitForFunction(v=>document.querySelector('.alec-color-value')?.textContent===v,value);};
  await pick('original');await color('#ff4620');await pick('gyro');await color('#20dd86');await pick('original');
  assert.equal(await page.locator('#alec-orb-color').inputValue(),'#ff4620');
  await pick('gyro');assert.equal(await page.locator('#alec-orb-color').inputValue(),'#20dd86');await audit(page,tag+'-custom-orbs');
  // Verify XL grows the actual panel canvas and selecting each style does not erase other colours.
  await page.locator('#nav-home').evaluate(n=>n.click());
  const before=await page.locator('#alec-main-orb').evaluate(n=>n.clientWidth);
  await page.locator('#nav-appearance').evaluate(n=>n.click());
  await page.locator('[data-k="size:xl"]').click();await page.waitForFunction(()=>document.querySelector('#frame').dataset.orbSize==='xl');
  await page.locator('#nav-home').evaluate(n=>n.click());const after=await page.locator('#alec-main-orb').evaluate(n=>n.clientWidth);
  assert.ok(after>before,'XL must enlarge the canvas');await audit(page,tag+'-xl-orb');
  await page.close();
 }
 // Real setup window; no credential or device-permission actions.
 for(const viewport of [{width:480,height:520},{width:800,height:640}]){
  const page=await browser.newPage({viewport,reducedMotion:'reduce'});
  await page.goto(base+'/onboarding/index.html');
  await page.screenshot({path:path.join(out,viewport.width+'-setup.png'),animations:'disabled'});
  const result=await page.evaluate(()=>{const p=document.querySelector('.shell .panel');const r=p?.getBoundingClientRect();return !!r&&r.right<=innerWidth+2&&r.left>=-2&&r.width>100;});
  assert.ok(result,'Setup window out of bounds');await page.close();
 }
}finally{
 await browser?.close();server.close();
 fs.writeFileSync(path.join(out,'layout-report.json'),JSON.stringify({routes,evidence,failures},null,2));
}
assert.equal(failures.length,0,JSON.stringify(failures,null,2));
console.log('Edge visual audit: '+evidence.length+' screen and state captures passed');

