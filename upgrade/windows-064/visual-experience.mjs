// Corrections layered over the previously certified generator. Exact anchors, fail closed.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const [root,receipt]=process.argv.slice(2);
if(!root||!receipt)throw Error('Usage: visual-experience.mjs <upstream> <receipt>');
const here=path.dirname(fileURLToPath(import.meta.url)),staged=new Map();
const get=f=>{if(!staged.has(f))staged.set(f,fs.readFileSync(path.join(root,f),'utf8').replaceAll('\r\n','\n'));return staged.get(f);};
function replace(f,a,b){const s=get(f);if(s.split(a).length!==2)throw Error('Expected exactly one anchor '+f+': '+a.slice(0,150));staged.set(f,s.replace(a,b));}
const host='showcase/roamies/host.js',side='showcase/tauri/sidecar/sidekick.mjs',rust='showcase/tauri/src-tauri/src/main.rs';
replace(host,"Roamie.alecVisual.openMissions=()=>send({type:", "Roamie.alecVisual.orbPosition=()=>getAgent()?.pos;Roamie.alecVisual.pauseMission=id=>send({type:'alec_visual_pause',id});Roamie.alecVisual.openMissions=()=>send({type:");
const h=get(host),old='Roamie.alecVisual?.suspend(handsBusy||Roamie.game||!!ask)';if(h.split(old).length!==7)throw Error('Unexpected suspend anchors');staged.set(host,h.replaceAll(old,'Roamie.alecVisual?.suspend(Roamie.game||!!ask, handsBusy)'));
replace(side,"import {createVisualFeed,searchVisualImages}","import {createVisualFeed,searchVisualImages,publicImageIntent}");
replace(side,'function alecSharedTools(){',fs.readFileSync(path.join(here,'visual-experience-sidecar.inc'),'utf8')+'\nfunction alecSharedTools(){');
const s=get(side),begin=s.indexOf('// Explicitly requested public image search, shared by Normal and Live.'),end=s.indexOf("// The app's own manual,",begin);
if(begin<0||end<begin)throw Error('Missing old model tool');
staged.set(side,s.slice(0,begin)+s.slice(end));
replace(side,' if(alecApprovalConsume(text,\'local_text\'))return true;',' if(alecApprovalConsume(text,\'local_text\'))return true;\n if(alecLiveState===\'ready\'&&alecLiveTurnEnded&&!alecUnifiedTask&&!alecNativeAgents.active()&&publicImageIntent(text)){if(!alecVisualLiveSearch(text))panelNote(\'Pesquisa pública indisponível ou não autorizada.\',true);return true;}');
replace(side,"function alecRestoreLocal(reason='stopped'){","function alecRestoreLocal(reason='stopped'){\n alecVisualLocalSearch?.abort();");
replace(side,'    alecLiveTranscript?.event(event);','    const completedVisualText=event.type===\'turn_complete\'?alecLiveTranscript?.currentUserText:null;\n    if(event.type===\'interrupt\'||event.type===\'input\'&&alecLiveNewVoice)alecVisualLocalSearch?.abort();\n    alecLiveTranscript?.event(event);\n    if(completedVisualText&&!alecUnifiedTask&&!alecNativeAgents.active())alecVisualLiveSearch(completedVisualText);');
replace(side,'  skillsUsed.clear();\n  // Retrying','  skillsUsed.clear();\n  if(!busy&&!intro&&!news&&!image&&!note&&!alecUnifiedTask&&!alecLiveLocked&&publicImageIntent(turnWords)&&!alecContext.getStore()){\n    if(!alecVisualPublicAuthorized())return say(\'Pesquisa pública indisponível ou não autorizada.\',\'concerned\');\n    const ac=new AbortController(),previous=controller;controller=ac;busy=true;requestNo=nextTurn();menu();\n    let count=0;try{count=await alecVisualRunPublic(turnWords,\'Normal\',ac.signal);}finally{busy=false;if(controller===ac)controller=previous;menu();}\n    return say(count?\'Mostrei \'+count+\' imagens reais.\':\'Não consegui mostrar imagens desta pesquisa.\',count?undefined:\'concerned\');\n  }\n  // Retrying');
replace(side,"alecVisual().start('Live',id,name)","alecVisual().start('Live',id,name,args)");
replace(side,"e.toolCallId,e.name);\n        if(alecUnifiedTask)","e.toolCallId,e.name,e.args);\n        if(alecUnifiedTask)");
replace(side,"'uncertain':'completed');\n          alecNormalReceipts.delete","'uncertain':'completed',e.result);\n          alecNormalReceipts.delete");
replace(rust,'    if let Some(obj) = msg.as_object_mut() { obj.remove("alecLocalPanel"); }','    if let Some(obj) = msg.as_object_mut() { obj.remove("alecLocalPanel"); obj.remove("alecLocalVisual"); }\n    if msg.get("type").and_then(Value::as_str).is_some_and(|t| t=="alec_visual_pause" || t=="alec_visual_ack") {\n        if !is_overlay(window.label()) || msg.to_string().len()>1024 { return; }\n        if let Some(obj) = msg.as_object_mut() { obj.insert("alecLocalVisual".into(), Value::Bool(true)); }\n        to_sidecar(&app, &msg); return;\n    }');
replace(side,"  else if (m.type === 'alec_visual_ack') {if(alecVisualLocal())alecVisual().ack(m.receipt); }","  else if (m.type === 'alec_visual_ack') {if(m.alecLocalVisual===true&&alecVisualLocal())alecVisual().ack(m.receipt); }\n  else if (m.type === 'alec_visual_pause') {if(m.alecLocalVisual===true&&alecVisualLocal()&&alecMissionAuthorized()&&typeof m.id==='string'&&/^[0-9a-f-]{36}$/i.test(m.id)){try{const missions=alecMissions();if(missions.status(m.id).state==='running')mediatePanelMission({message:{type:'alec_mission_pause',id:m.id},local:true,authorized:alecMissionAuthorized,audit:event=>alecSecurityJournal().append(event),operation:()=>missions.pause(m.id)});panel();alecQueueVisualMissions();}catch{panelNote('A pausa não foi confirmada. Consulta a missão.',true);}} }");
for(const [dest,src] of [['showcase/roamies/alec-live-visual.js','live-visual-overlay.js'],['showcase/roamies/alec-live-visual.css','live-visual-overlay.css'],['showcase/tauri/sidecar/alec-live-visual.mjs','live-visual-runtime.mjs']])staged.set(dest,fs.readFileSync(path.join(here,src),'utf8'));
const hashes={};for(const [f,content] of staged){fs.writeFileSync(path.join(root,f),content);hashes[f]=createHash('sha256').update(content).digest('hex');}
fs.mkdirSync(path.dirname(receipt),{recursive:true});fs.writeFileSync(receipt,JSON.stringify({schema:1,adapter:'visual-experience',files:hashes},null,2)+'\n');
console.log('ALEC visual corrections: '+staged.size+' exact files integrated');
