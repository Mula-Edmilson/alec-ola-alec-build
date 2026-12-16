import {createHash} from 'node:crypto';
const signatures='280d3a8f0ec41792,e7cdb3050fc1a1df,68b07afbb8cca9cb,cd035024d9d0d16a,26fa9200faca77aa,402a5e0c2c10ea28,0a996f86e0a93923,76f1aef940423bbe,96d421d76cead7cb,5b8d9e9f8119cbf1,d470bf50b628f624,5143eb3bd5477c9c,59998d7b6a5137dc,c49bcacc4ea91a95,4b1809adc68d2cba,568f623d1d0f816c,6bf8a5df89ebda72,f485f67fe3b4fbda,5d4b7049c43a47c3,bb5ace017b0e6970,1054c4c94ae71ab2,498c4713a196db83,53c097d7b1e9f967'.split(',');
const rep=(s,a,b)=>{if(s.split(a).length!==2)throw Error('core_anchor:'+a.slice(0,100));return s.replace(a,()=>b);};
export function reconcileCore(path,input){
 if(path!=='showcase/tauri/sidecar/sidekick.mjs')return null;
 let n=0,valid=true;
 let text=input.replace(/\r\n/g,'\n').replace(/^<<<<<<<[^\n]*\n(.*?)^\|\|\|\|\|\|\|[^\n]*\n(.*?)^=======\n(.*?)^>>>>>>>[^\n]*\n/gms,(all,o,b,t)=>{
  const i=n++;if(createHash('sha256').update([o,b,t].join('\0')).digest('hex').slice(0,16)!==signatures[i]){valid=false;return all;}
  switch(i){
  case 0:return o.split('\n')[0]+'\n'+t.split('\n')[1]+'\n';
  case 1:return rep(o,'alecVoicePreference.get()||','alecVoicePreference.get()||config.fishVoices?.[config.look]||');
  case 2:return o.replace('MiMo UltraSpeed on API Credits','GLM 5.4 on a GLM Coding Plan key');
  case 3:return o;
  case 4:return t.replace('their desktop companion in Roamies ${VERSION} by Ken Kai (Mac, Windows, Linux)','their desktop companion in ALEC Desktop ${VERSION}, based on Roamies by Ken Kai (AGPL-3.0)').replace('For any Roamies question call about_roamies first.','For any ALEC product question call about_roamies (the internal ALEC manual) first. Never describe unverified features of the original Roamies as installed ALEC functions.');
  case 5:return t.replaceAll('Hey ${wakeName(config)}','${alecWakeDisplay()}');
  case 6:return 'let alecTextSession=null;\n'+t;
  case 7:return o.split('\n')[0]+'\n'+t;
  case 8:return '  if(alecLiveLocked)return;\n'+rep(t,'!busy && !(await readyAgent())','!busy && !alecLiveLocked && !(await readyAgent({openSetup:false}))');
  case 9:return rep(rep(t,b.trim(),o.trim()),'const liveOK = () => VOICE_OK','const liveOK = () => !alecLiveLocked && !alecLiveMicLease && VOICE_OK');
  case 10:return rep(o,"if (notReady) return say(notReady, 'concerned');",t.trim());
  case 11:return rep(t,'const voice = VOICE_ON()','const voice = alecUnifiedTask ? null : VOICE_ON()');
  case 12:return t.replace('  }) });',"  }).map(item=>item.label?{...item,label:item.label.replaceAll('Roamies','ALEC')}:item) });");
  case 13:return o.replaceAll('levels: mm.supportsThinking','thinkingOverride: mm.thinkingOverride, levels: mm.supportsThinking');
  case 14:return rep(o,'images: !!x.supportsImages, on,','images: !!x.supportsImages, models: x.models, on,');
  case 15:return rep(o,'recent: activity.recent,','recent: activity.recent, recentActivity: config.recentActivity !== false,');
  case 16:return rep(t,'    fishModel:', '    fishReference:alecVoicePreference.get(),fishReferenceProblem:alecVoicePreference.problem(),fishModel:');
  case 17:return rep(o,'autoListen: !!config.autoListen,','autoListen: !!config.autoListen, liveVoice: !!config.liveVoice,');
  case 18:return rep(t,'interruptQuietly(\'listening\'); speech.stop(); warmUp();','speech.stop(); if(config.provider!==\'local\')warmUp();');
  case 19:return o.split('\n')[0]+'\n'+t.slice(0,t.indexOf('    onSpoken('))+o.split('\n').slice(1).join('\n');
  case 20:return t;
  case 21:return rep(o,"  } else if(m.type==='alec_fish_reference_save'",`  } else if (m.type === 'panel_local_models' && typeof m.id === 'string') {
    if(m.alecLocalPanel!==true||alecContext.getStore()||busy||queued||alecLiveLocked||update.installing||typeof m.models!=='string'||m.models.length>8000)return;
    void Promise.resolve().then(()=>alecPanelConfiguration(m,()=>setServerModels(m.id,m.models),()=>!busy&&!queued&&!alecLiveLocked&&!update.installing)).catch(()=>panelNote('Não foi possível actualizar os modelos.',true));
  } else if (m.type === 'panel_fishvoice' && typeof m.id === 'string') {
    if(m.alecLocalPanel!==true||alecContext.getStore()||busy||queued||alecLiveLocked||update.installing)return;
    try{alecPanelConfiguration(m,()=>setFishVoice(m.id.slice(0,300)),()=>!busy&&!queued&&!alecLiveLocked&&!update.installing);}catch{panelNote('Não foi possível alterar a voz.',true);}
  } else if(m.type==='alec_fish_reference_save'`);
  case 22:return rep(rep(t,"{ live.last = Date.now(); if (!busy)","{ alecStopSpeech(); live.last = Date.now(); if (!busy)"),"autoTurn = null; endLive('esc');","autoTurn = null; endLive('esc');");
  default:valid=false;return all;
  }
 });
 if(!valid||n!==signatures.length||/^(?:<<<<<<<|\|\|\|\|\|\|\||>>>>>>>)/m.test(text))return null;
 // Keep both Live modes from owning the microphone at the same time.
 text=rep(text,"if(alecLiveMicLease?.phase==='releasing'||alecLiveLocked||alecLiveCoreInFlight||busy||queued", "if(live.on||alecLiveMicLease?.phase==='releasing'||alecLiveLocked||alecLiveCoreInFlight||busy||queued");
 // Refresh manual models through the ALEC conversation-compatible provider path.
 text=rep(text,'const r = await connectLocal(auth, s, { windows: local.windows }).catch(() => ({ ok: false, models: [], all: 0 }));','const r = await connectLocal(auth, s, { windows: local.windows, conversation:true }).catch(() => ({ ok: false, models: [], all: 0 }));');
 text=rep(text,"else if (m.type === 'panel_ask') panelAsk(m);","else if (m.type === 'panel_ask') { if(m.alecLocalPanel===true&&!alecContext.getStore()&&!update.installing)panelAsk(m); }");
 // Preserve the configured Fish reference as the highest-priority voice.
 // Reject competing ordinary Live microphone admission while native Live is active.
 for(const required of ['alecUnifiedTask ? null','alecApprovalConsume','alecVoiceGate.accept','alecVoiceTrace.run','alecConversationOnly','alecPanelConfiguration(m,()=>setServerModels','cloud_memory_evidence','alecLiveLocked','alecVoicePreference.get()','chatHistory(msgs)','prepareTurn(fitted, true)'])if(!text.includes(required))throw Error('core_hook_missing:'+required);
 return {text,rule:'reviewed_core_23'};
}
