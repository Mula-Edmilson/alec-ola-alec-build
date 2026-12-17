// Exact, fail-closed adapter for the certified upstream generated tree.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const [root,receipt]=process.argv.slice(2);
if(!root||!receipt)throw Error('Usage: live-visual.mjs <upstream> <receipt>');
const here=path.dirname(fileURLToPath(import.meta.url)), staged=new Map();
const get=f=>{if(!staged.has(f))staged.set(f,fs.readFileSync(path.join(root,f),'utf8').replaceAll('\r\n','\n'));return staged.get(f);};
function replace(f,a,b){const s=get(f);if(s.split(a).length!==2)throw Error('Expected one anchor '+f+': '+a.slice(0,150));staged.set(f,s.replace(a,b));}
const html='showcase/desktop.html',host='showcase/roamies/host.js',side='showcase/tauri/sidecar/sidekick.mjs';
replace(html,'</head>','<link rel="stylesheet" href="roamies/alec-live-visual.css">\n</head>');
replace(html,'<script src="roamies/host.js"></script>','<script src="roamies/alec-live-visual.js"></script>\n<script src="roamies/host.js"></script>');
replace(host,"  const send = (msg) => invoke('sidecar_send', { msg }).catch(() => {});", "  const send = (msg) => invoke('sidecar_send', { msg }).catch(() => {});\n  if(Roamie.alecVisual){Roamie.alecVisual.openMissions=()=>send({type:'menu',id:'alec_visual_missions'});Roamie.alecVisual.ack=receipt=>send({type:'alec_visual_ack',receipt});}");
replace(host,'    setHot(h && !handsBusy && !Roamie.game);','    Roamie.alecVisual?.suspend(handsBusy||Roamie.game||!!ask);\n    setHot((h||!!Roamie.alecVisual?.hit(x,y)) && !handsBusy && !Roamie.game);');
replace(host,'if (cursor && window.Roamie?.ptr) setHot(Roamie.ptr(cursor[0], cursor[1]) && !handsBusy && !Roamie.game);','Roamie.alecVisual?.suspend(handsBusy||Roamie.game||!!ask);\n    if (cursor && window.Roamie?.ptr) setHot((Roamie.ptr(cursor[0], cursor[1])||!!Roamie.alecVisual?.hit(cursor[0],cursor[1])) && !handsBusy && !Roamie.game);');
replace(host,'      // Acting in another app: let every click through','      Roamie.alecVisual?.suspend(handsBusy||Roamie.game||!!ask);\n      // Acting in another app: let every click through');
replace(host,'      for (const r of Roamie.inkRects?.() ?? []) grown(r);','      for (const r of Roamie.inkRects?.() ?? []) grown(r);\n      for (const r of Roamie.alecVisual?.rects() ?? []) rects.push(r.map(Math.round));');
replace(host,"    if (!getAgent()) return;\n    if (m.kind === 'avatar_pin')", "    if (!getAgent()) return;\n    if(m.kind==='alec_visual'){Roamie.alecVisual?.suspend(handsBusy||Roamie.game||!!ask);Roamie.alecVisual?.receive(m.event);return;}\n    if (m.kind === 'avatar_pin')");
replace(host,'Roamie.game = !!on; if (on) setHot(false);','Roamie.game = !!on; Roamie.alecVisual?.suspend(handsBusy||Roamie.game||!!ask); if (on) setHot(false);');
replace(host,'else { handsBusy = !!m.on; if (handsBusy) setHot(false); else hand?.end(); }','else { handsBusy = !!m.on; Roamie.alecVisual?.suspend(handsBusy||Roamie.game||!!ask); if (handsBusy) setHot(false); else hand?.end(); }');
replace(side,"import { createMissionEngine } from './alec-mission-engine.mjs';", "import { createMissionEngine } from './alec-mission-engine.mjs';\nimport {createVisualFeed,searchVisualImages} from './alec-live-visual.mjs';");
replace(side,'function alecSharedTools(){', `let alecVisualFeed,alecVisualMissionQueued=false;
function alecVisualLocal(){return process.platform==='win32'&&!alecContext.getStore()&&!update.installing&&!!config.onboarded;}
function alecVisual(){return alecVisualFeed??=createVisualFeed({allowed:alecVisualLocal,send:event=>send({type:'ui',msg:{kind:'alec_visual',event}})});}
function alecVisualMissions(sync=false){if(!alecVisualLocal()||!alecMissionStore)return;try{alecVisual().missions(alecMissionStore.list(),{sync});}catch{}}
function alecQueueVisualMissions(){if(!alecVisualLocal()||alecVisualMissionQueued)return;alecVisualMissionQueued=true;queueMicrotask(()=>{alecVisualMissionQueued=false;alecVisualMissions();});}
function alecSharedTools(){`);
replace(side,"t.name==='alec_mission'||t.name==='alec_local_reflex'","t.name==='alec_mission'||t.name==='alec_visual_search_images'||t.name==='alec_local_reflex'");
replace(side,"&&(t.name!=='alec_webcam_capture'||(alecLiveLocked&&!alecContext.getStore())));","&&(t.name!=='alec_webcam_capture'||(alecLiveLocked&&!alecContext.getStore()))&&(t.name!=='alec_visual_search_images'||alecVisualLocal()));");
replace(side,'authorize: alecMissionAuthorized, changed: () => panel(),','authorize: alecMissionAuthorized, changed: () => {panel();alecQueueVisualMissions();},');
replace(side,'function alecLiveActivity(id,name,args,start,failed=false){if(start)',"function alecLiveActivity(id,name,args,start,failed=false){if(alecVisualLocal()){if(start)alecVisual().start('Live',id,name);else alecVisual().end('Live',id,failed?'uncertain':'completed');}if(start)");
replace(side,"const ui = (msg) => {\n  if(alecUnifiedOutput(msg))return;","const ui = (msg) => {\n  if(alecVisualLocal()){if(msg.kind==='agents')alecVisual().agent(msg.e?.agent);else if(msg.kind==='agent'&&msg.e?.type==='tool_image')alecVisual().capture(msg.e.src);}\n  if(alecUnifiedOutput(msg))return;");
replace(side,"// The app's own manual, read when they ask about Roamies rather than sent with every request.",`// Explicitly requested public image search, shared by Normal and Live. No automatic network calls.
tools.push({name:'alec_visual_search_images',description:'When the local user explicitly asks to SEE, SHOW or FIND images/photos of a topic (including Portuguese "mostra imagens/fotos"), call this tool. It displays real, licensed Wikimedia Commons images in the independent ALEC visual card. Use only a public topic, never personal data, secrets or local file content. If no images are returned, report that; never claim a preview without displayed:true. Do not call automatically or for text-only answers.',parameters:z.object({query:z.string().min(1).max(160)}).strict(),execute:async({query},ctx)=>{
 const allowed=()=>alecVisualLocal()&&alecMissionAuthorized()&&alecSecurityAvailable()&&!ctx?.signal?.aborted;
 if(!allowed())throw Error('visual_not_authorized');
 await alecExtensionPermission('Pesquisar imagens públicas na Wikimedia Commons',{query},ctx?.signal,true);
 if(!allowed())throw Error('visual_not_authorized');
 const images=await searchVisualImages(query,{signal:ctx?.signal,allowed});
 if(!allowed())throw Error('visual_not_authorized');
 if(!images.length)return {displayed:false,count:0,reason:'no_usable_images'};
 const displayed=await alecVisual().images(images,ctx?.signal);
 return {displayed,count:displayed?images.length:0,images:displayed?images.map(({src,...metadata})=>metadata):[]};
}});
// The app's own manual, read when they ask about Roamies rather than sent with every request.`);
replace(side,'        toolNames.set(e.toolCallId, e.name);','        toolNames.set(e.toolCallId, e.name);\n        if(alecVisualLocal()&&!controller.signal.aborted)alecVisual().start(alecUnifiedTask?\'Live\':\'Normal\',e.toolCallId,e.name);');
replace(side,'          alecNormalReceipts.delete(e.toolCallId);',"          if(alecVisualLocal())alecVisual().end(alecUnifiedTask?'Live':'Normal',e.toolCallId,controller.signal.aborted?'cancelled':e.isError?'failed':state==='verified'?'verified':state&&!['observed','verified'].includes(state)?'uncertain':'completed');\n          alecNormalReceipts.delete(e.toolCallId);");
replace(side,'    watch?.stop();\n    if(alecUnifiedTask)',"    watch?.stop();\n    if(alecVisualLocal())alecVisual().settle(alecUnifiedTask?'Live':'Normal',controller.signal.aborted?'cancelled':'uncertain');\n    if(alecUnifiedTask)");
replace(side,"  else if (m.type === 'ui_ready') {","  else if (m.type === 'alec_visual_ack') {if(alecVisualLocal())alecVisual().ack(m.receipt); }\n  else if (m.type === 'ui_ready') {");
replace(side,"async function onMenu(id, via) {","async function onMenu(id, via) {\n  if(id==='alec_visual_missions'){if(alecVisualLocal())openPanel('abilities');return;}");
replace(side,"    ui({kind:'alec_ready_ack'});\n    agents.sync();","    ui({kind:'alec_ready_ack'});\n    alecVisualMissions(true);\n    agents.sync();");
for(const [dest,src] of [['showcase/roamies/alec-live-visual.js','live-visual-overlay.js'],['showcase/roamies/alec-live-visual.css','live-visual-overlay.css'],['showcase/tauri/sidecar/alec-live-visual.mjs','live-visual-runtime.mjs']]){if(fs.existsSync(path.join(root,dest)))throw Error('Unexpected existing file '+dest);staged.set(dest,fs.readFileSync(path.join(here,src),'utf8'));}
const hashes={};for(const [f,content] of staged){fs.writeFileSync(path.join(root,f),content);hashes[f]=createHash('sha256').update(content).digest('hex');}
fs.mkdirSync(path.dirname(receipt),{recursive:true});fs.writeFileSync(receipt,JSON.stringify({schema:1,adapter:'live-visual',files:hashes},null,2)+'\n');
console.log('ALEC Live Visual Intelligence: '+staged.size+' exact files integrated');
