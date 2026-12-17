// Real Chromium/Edge native-overlay UI acceptance. IPC only is mocked; no external traffic.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const root=path.resolve(process.argv[2]||'upstream','showcase'),out=path.resolve(process.argv[3]||'live-visual-evidence');
const {chromium}=createRequire(path.join(root,'tauri','agent-runtime','package.json'))('playwright');
fs.mkdirSync(out,{recursive:true});
const types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.woff2':'font/woff2','.png':'image/png','.svg':'image/svg+xml'};
const server=http.createServer((req,res)=>{try{const f=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);if(!f.startsWith(root+path.sep))throw Error();const data=fs.readFileSync(f);res.writeHead(200,{'Content-Type':types[path.extname(f)]||'application/octet-stream'});res.end(data);}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
const results=[];let browser;
const src='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0XcAAAAASUVORK5CYII=';
async function audit(width,height,deviceScaleFactor){
 const tag=width+'x'+height+'-'+deviceScaleFactor,page=await browser.newPage({viewport:{width,height},deviceScaleFactor,reducedMotion:'reduce'});
 const runtime=[];page.on('pageerror',e=>runtime.push(e.message));page.setDefaultTimeout(10000);
 await page.addInitScript(()=>{window.__visualIpc=[];window.__TAURI__={core:{invoke:async(cmd,args)=>{window.__visualIpc.push({cmd,args});return true;}}};});
 try{
  await page.goto(base+'/desktop.html?only=sidekick');await page.waitForFunction(()=>window.__roamieHost&&window.Roamie?.alecVisual&&Roamie.tiles?.[0]?.creature?.agent);
  await page.evaluate(()=>{__roamieHost({kind:'alec_ready_ack'});const c=Roamie.tiles[0].creature;c.setLook('jarvis');c.setForm('xl');c.agent.setAuto(false);c.agent.show({summoned:true});Roamie.wake?.();});
  let seq=0;const emit=e=>page.evaluate(e=>__roamieHost({kind:'alec_visual',event:e}),{...e,epoch:'test-epoch',seq:++seq});
  const card=page.locator('#alec-visual');
  await emit({kind:'missions',missions:[{id:'mission',state:'running',total:3,verified:1,steps:[{label:'Ler ficheiro',state:'verified'},{label:'Executar comando',state:'running'},{label:'Escrever ficheiro',state:'pending'}]}]});
  await card.waitFor({state:'visible'});
  assert.equal(await card.locator('progress').getAttribute('value'),'1');
  const bounds=await card.boundingBox();assert.ok(bounds.x>=0&&bounds.y>=0&&bounds.x+bounds.width<=width+1&&bounds.y+bounds.height<=height+1,'Card outside viewport');
  const expand=card.getByRole('button',{name:'Expandir',exact:true});const b=await expand.boundingBox();assert.ok(b);
  for(const [x,y] of [[5,5],[width-4,height-4],[b.x+b.width/2,b.y+b.height/2]]){
   await page.mouse.move(x,y);await page.evaluate(([a,b])=>__roamiePtr(a,b),[x,y]);await page.waitForTimeout(150);assert.deepEqual(await expand.boundingBox(),b,'Control followed cursor');
  }
  assert.ok(await page.evaluate(()=>window.__visualIpc.some(x=>x.cmd==='set_hot'&&x.args.hot===true)),'Native hit not enabled');
  assert.ok(await page.evaluate(([x,y])=>Roamie.alecVisual.hit(x,y),[b.x+b.width/2,b.y+b.height/2]));
  assert.equal(await page.evaluate(()=>Roamie.alecVisual.hit(0,0)),false);
  await page.screenshot({path:path.join(out,tag+'-process.png'),animations:'disabled'});
  await expand.click();assert.equal(await card.getByRole('button',{name:'Reduzir',exact:true}).count(),1);
  await card.getByRole('button',{name:'Abrir missões'}).click();
  assert.ok(await page.evaluate(()=>window.__visualIpc.some(x=>x.cmd==='sidecar_send'&&x.args.msg.id==='alec_visual_missions')));
  await card.getByRole('button',{name:'Ocultar',exact:true}).click();await card.getByRole('button',{name:'ALEC · Mostrar actividade'}).click();
  await page.evaluate(()=>__roamieHost({kind:'hands',on:true}));await card.waitFor({state:'hidden'});await page.evaluate(()=>__roamieHost({kind:'hands',on:false}));await card.waitFor({state:'visible'});
  await emit({kind:'images',id:'image-result',images:[{src,title:'Imagem real de ensaio',license:'CC BY 4.0',artist:'Autor de ensaio',source:'https://commons.wikimedia.org/wiki/File:Example.png'}]});
  await card.locator('img').waitFor({state:'visible'});assert.equal(await card.locator('img').count(),1);
  await page.waitForFunction(()=>window.__visualIpc.some(x=>x.cmd==='sidecar_send'&&x.args.msg.type==='alec_visual_ack'&&x.args.msg.receipt.rendered===true));
  await page.screenshot({path:path.join(out,tag+'-image.png'),animations:'disabled'});
  await emit({kind:'capture',id:'capture',src});assert.equal(await card.locator('img').count(),1);
  await card.getByRole('button',{name:'Mostrar captura'}).click();assert.equal(await card.locator('img').count(),2);
  await card.getByRole('button',{name:'Ocultar captura'}).click();assert.equal(await card.locator('img').count(),1);
  await card.getByRole('button',{name:'Fechar',exact:true}).click();await card.waitFor({state:'hidden'});
  await emit({kind:'missions',missions:[{id:'mission',state:'running',total:3,verified:2,steps:[]}]});assert.equal(await card.isVisible(),false,'Dismissed mission reopened');
  await emit({kind:'operation',id:'operation',mode:'Live',label:'Executar comando',state:'running'});await card.getByRole('button',{name:'ALEC · Mostrar actividade'}).click();
  await emit({kind:'operation',id:'operation',mode:'Live',label:'Executar comando',state:'cancelled'});assert.ok(await card.getByText('Cancelado',{exact:true}).isVisible());
  assert.deepEqual(runtime,[],'Uncaught runtime errors');results.push({tag,status:'pass'});
 }catch(e){results.push({tag,status:'fail',error:String(e),runtime});await page.screenshot({path:path.join(out,tag+'-failure.png')}).catch(()=>{});throw e;}finally{await page.close();}
}
try{browser=await chromium.launch({channel:'msedge',headless:true});for(const size of [[1280,720,1],[640,480,1.25],[380,470,1.5]])await audit(...size);}finally{fs.writeFileSync(path.join(out,'live-visual-report.json'),JSON.stringify(results,null,2)+'\n');await browser?.close();server.close();}
