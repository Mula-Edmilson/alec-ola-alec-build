// Windows hosted-runner only: user-independent isolated Edge profile, two harmless local fixture tabs.
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {randomUUID} from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createRequire} from 'node:module';
const [hands,agentRuntime,report]=process.argv.slice(2);
assert.equal(process.platform,'win32');assert.ok(hands&&agentRuntime&&report);
const require=createRequire(path.resolve(agentRuntime,'package.json'));
const {chromium}=require('playwright');
const edge=path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft','Edge','Application','msedge.exe');
const profile=await fs.mkdtemp(path.join(os.tmpdir(),'alec-tabs-'));
const exec=promisify(execFile);
const native=async(...args)=>{let stdout;try{({stdout}=await exec(hands,args,{timeout:20000,maxBuffer:4*1024*1024,windowsHide:true}));}catch(e){if(!e.stdout?.trim())throw e;stdout=e.stdout;}return JSON.parse(stdout.trim().split('\n').at(-1));};
let browser;
const token=randomUUID().slice(0,8),keep='ALEC keep '+token,close='ALEC close '+token;
try{
 browser=await chromium.launchPersistentContext(profile,{executablePath:edge,headless:false,args:['--force-renderer-accessibility','--no-first-run','--no-default-browser-check']});
 const first=browser.pages()[0]||await browser.newPage();
 await first.setContent('<title>'+keep+'</title><p>Keep this fixture</p>');
 const second=await browser.newPage();
 await second.setContent('<title>'+close+'</title><p>Close this fixture</p>');
 await second.bringToFront();
 let win,tab;
 for(let i=0;i<15&&!tab;i++){
  const all=await native('windows');
  win=all.windows?.find(w=>String(w.title).includes(close));
  if(win){const ui=await native('ui','window:'+win.id);tab=ui.controls?.find(c=>c.role==='tab'&&String(c.label).includes(close));}
  if(!tab)await new Promise(r=>setTimeout(r,400));
 }
 assert.ok(win&&tab,'Exact fixture browser tab is not exposed by native accessibility');
 const missing=await native('act',JSON.stringify({window:win.id,steps:[{do:'close_tab',text:'missing '+token}]}));
 assert.equal(missing.ok,false);assert.equal(missing.error,'browser_tab_target_not_found');assert.equal(second.isClosed(),false);
 const result=await native('act',JSON.stringify({window:win.id,steps:[{do:'close_tab',text:tab.label}]}));
 assert.equal(result.ok,true,JSON.stringify(result));
 for(let i=0;i<24&&!second.isClosed();i++)await new Promise(r=>setTimeout(r,500));
 assert.equal(first.isClosed(),false);assert.equal(second.isClosed(),true);
 assert.ok(result.done?.some(x=>x.startsWith('verified closed browser tab ')));
 await fs.writeFile(report,JSON.stringify({status:'verified',scenario:'isolated Edge two tabs',targetClosed:true,otherPreserved:true,missingRejected:true},null,2)+'\n');
 console.log('PASS: installed native browser tab close verified by browser and UIA');
}finally{await browser?.close().catch(()=>{});await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
