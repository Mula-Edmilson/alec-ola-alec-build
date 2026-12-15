import { appendFileSync, copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(process.argv[2] ?? 'upstream', 'showcase/tauri/sidecar');
const path = resolve(root, 'sidekick.mjs');
const transport = resolve(root, 'alec-live-transport.mjs');
const source = readFileSync(path, 'utf8');
const importAnchor = 'import {createReliableRegistry,restrictedConversationRequest,';
const promptAnchor = "  const handoff = routeForTurn(turnWords || '(system)');";
function replaceOnce(text, anchor, replacement) {
  if (text.split(anchor).length !== 2) throw Error('Unexpected ALEC 0.8.5 integration point: ' + anchor);
  return text.replace(anchor, replacement);
}

const guard = `  if (process.platform === 'win32' && !busy && !intro && !news && !image && !note &&
      !retrying && !alecLiveLocked && !alecContext.getStore() && config.allowActions) {
    const intent = localIntent(turnWords);
    if (intent) {
      const localController = new AbortController();
      const previousController = controller;
      controller = localController;
      busy = true;
      let result;
      try {
        menu();
        result = await runLocalIntent(intent, alecSharedTools, operationEvidence, localController.signal);
      } finally {
        busy = false;
        if (controller === localController) controller = previousController;
        menu();
      }
      if (result) {
        logLine('alec_local_intent', { id: result.id, tool: intent.tool, state: result.state });
        return say(localIntentMessage(intent.label, result.state), result.state === 'COMPLETED' ? undefined : 'concerned');
      }
    }
  }
`;

let updated = replaceOnce(source, importAnchor,
  "import { localIntent, runLocalIntent, localIntentMessage } from './alec-local-intent.mjs';\n" +
  'import {operationEvidence,createReliableRegistry,restrictedConversationRequest,');
updated = replaceOnce(updated, promptAnchor, guard + promptAnchor);
updated = replaceOnce(updated,
  "alecMemory().propose(p.category,p.text);",
  "alecMemory().propose(p.category,p.text,byVoice?'voice_request':'typed_request');");
updated = replaceOnce(updated,
  "mem.propose(m.category,m.text);",
  "mem.propose(m.category,m.text,'panel');");
const memoryReview = "else if(m.type==='alec_adaptive_review')mem.review(m.id,m.action);";
updated = replaceOnce(updated, memoryReview, memoryReview +
  "else if(m.type==='alec_adaptive_correct')mem.correct(m.id,m.text);" +
  "else if(m.type==='alec_adaptive_retention')mem.setRetention(m.days);");
// Keep the signed 0.8.5 transformation unchanged; schedule only in the 1.0 development overlay.
const pressureTimer = "setInterval(()=>{void alecProactive.tick();},60000).unref?.();";
updated = replaceOnce(updated, pressureTimer, pressureTimer + "\nsetInterval(()=>{void alecProactive.tickPressure();},5000).unref?.();");
// Explicit system alert voice and quiet controls; never send process names to TTS.
updated = replaceOnce(updated, "import {createProactive,createConnections,", "import {monitorNotice,resolveLiveNotice,liveMonitorKind,createProactive,createConnections,");
updated = replaceOnce(updated, "if(alecLiveLocalAlerts.length){const text=alecLiveLocalAlerts.shift();send({type:'ui',msg:{kind:'say',text,mood:'concerned'}});alecLiveLastAudio=now;return;}", "if(alecLiveLocalAlerts.length){const entry=alecLiveLocalAlerts.shift();const text=resolveLiveNotice(entry,config.alecProactive,now);if(text){send({type:'ui',msg:{kind:'say',text,mood:'concerned'}});const kind=liveMonitorKind(entry,config.alecProactive,now);if(kind&&alecLiveTurnEnded&&!alecLiveCoreInFlight&&!alecLiveActions?.pending&&alecLiveSession?.announceMonitor(kind)){alecLiveTurnEnded=false;alecLiveMode='think';alecNativeEvent({type:'thinking'});}alecLiveLastAudio=now;}return;}");

updated = replaceOnce(updated, 'notify:alecLiveProactiveNotice});', `notify:(text,meta)=>{
  if(alecLiveLocked&&meta?.system){
    if(alecLiveLocalAlerts.length<5)alecLiveLocalAlerts.push(monitorNotice(text,{kind:meta.kind,voice:meta.voice}));
    return;
  }
  alecLiveProactiveNotice(text);
  if(meta?.voice&&!alecLiveLocked&&!proactiveSettings(config.alecProactive).quiet){
    try{void Promise.resolve(speakLine(meta.voiceText,'concerned')).catch(()=>{});}catch{}
  }
}});`);
updated = replaceOnce(updated, "'alerts','social','socialVoice','socialHistory'].includes(key)", "'alerts','social','socialVoice','socialHistory','systemVoice','quiet','meetingQuiet'].includes(key)");
updated = replaceOnce(updated, "}else if(m.type==='alec_proactive_clear'){", `}else if(m.type==='alec_proactive_pressure'){
      const key=m.key,value=m.value;
      if(!['cpuThreshold','ramThreshold','cpuSeconds','ramSeconds'].includes(key)||!Number.isInteger(value)||(key.endsWith('Threshold')?(value<1||value>=100):(value<5||value>3600)))return;
      config.alecProactive=proactiveSettings({...proactiveSettings(config.alecProactive),[key]:value});
      saveConfig();alecProactive.configure(config.alecProactive);panel();
    }else if(m.type==='alec_proactive_clear'){`);
const panelPath = resolve(root, '../../panel/panel.js');
let panelSource = readFileSync(panelPath, 'utf8');
panelSource = replaceOnce(panelSource, 'Amostragem a cada minuto quando o ALEC está livre.', 'CPU e RAM a cada 5 segundos para alertas; outros indicadores a cada minuto.');
panelSource = replaceOnce(panelSource, "alerts:['Alertas discretos','Notificações locais com intervalo mínimo; sem chamadas ao modelo.']",
 "alerts:['Alertas discretos','Notificações locais com intervalo mínimo; sem chamadas ao modelo.'],systemVoice:['Voz dos alertas de sistema','Usa o TTS configurado no Normal e a sessão de voz existente no Live. Pode consumir créditos. Não envia nomes dos processos.'],quiet:['Modo silencioso','Regista alertas no painel sem interromper reuniões ou chamadas.'],meetingQuiet:['Silêncio em possíveis reuniões','Verifica apenas o nome da aplicação activa quando há pressão de CPU/RAM. Pode silenciar mesmo sem chamada; não detecta reuniões no navegador.']");
panelSource = replaceOnce(panelSource, "['enabled','foreground','clipboard','alerts'].includes(key)", "['enabled','foreground','clipboard','alerts','systemVoice','meetingQuiet'].includes(key)");
panelSource = replaceOnce(panelSource, "...toggles,el('div',{className:'row-btns'},btn(p.running?", `...toggles,
      ...[['cpuThreshold','Limite CPU (%)',1,99],['ramThreshold','Limite RAM (%)',1,99],['cpuSeconds','Duração CPU (s)',5,3600],['ramSeconds','Duração RAM (s)',5,3600]].map(([key,label,min,max])=>
        el('label',{},label,el('input',{type:'number',min,max,step:1,value:s[key],disabled,'aria-label':label,on:{change:e=>{
          const value=Number(e.target.value);if(!Number.isInteger(value)||value<min||value>max){e.target.value=String(s[key]);return;}
          send({type:'alec_proactive_pressure',key,value});
        }}}))),
      el('div',{className:'row-btns'},btn(p.running?`);

const memoryList = "const list=el('div',{className:'alec-memory-list'});";
panelSource = replaceOnce(panelSource, memoryList, memoryList +
  "\n    let editingMemory = null;");
const memoryRow = "el('p',{textContent:e.text}),el('div',{className:'row-btns'},btn(e.status==='approved'";
panelSource = replaceOnce(panelSource, memoryRow, `editingMemory===e.id ? editMemory(e) : el('p',{textContent:e.text}),
      el('small',{textContent:({panel:'Painel local',typed_request:'Pedido escrito',voice_request:'Pedido por voz'})[e.provenance?.source]||'Origem por registar'}),
      m.conflictIds?.includes(e.id)?el('p',{textContent:'Preferência contraditória em revisão. Desactiva a que deixou de se aplicar.'}):
        m.replacementIds?.includes(e.id)?el('p',{textContent:'A aprovação desactiva a preferência contraditória.'}):null,
      el('div',{className:'row-btns'},
      btn('Corrigir',()=>{editingMemory=e.id;renderList();list.querySelector('textarea')?.focus();},{disabled:blocked}),
      btn(e.status==='approved'`);
const memorySearch = "el('input',{type:'search',value:alecMemoryFilter,";
panelSource = replaceOnce(panelSource, memorySearch, `el('label',{},'Prazo de retenção ',el('select',{
      'aria-label':'Prazo de retenção',disabled:blocked,
      on:{change:e=>{const days=Number(e.target.value);e.target.value=String(m.retentionDays);
        if(days===m.retentionDays)return;
        const update=()=>send({type:'alec_adaptive_retention',days});
        if(days)alecConfirm('Aplicar o novo prazo a partir de hoje às memórias guardadas?',update);
        else update();}
      }},...[[0,'Sem prazo'],[30,'30 dias'],[90,'90 dias'],[365,'365 dias']].map(([value,label])=>
        el('option',{value,textContent:label,selected:m.retentionDays===value})))),` + memorySearch);
const memoryCount = "el('small',{textContent:m.entries.length+' / 100 memórias'}),list);";
panelSource = replaceOnce(panelSource, memoryCount, `btn('Exportar memórias',()=>{
      const entries=m.entries.filter(entry=>!entry.expiresAt||entry.expiresAt>Date.now());
      if(!entries.length)return;
      const payload=JSON.stringify({version:1,exportedAt:new Date().toISOString(),entries},null,2);
      const url=URL.createObjectURL(new Blob([payload],{type:'application/json'}));
      const link=el('a',{href:url,download:'ALEC-memorias.json'});
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
    },{disabled:!!m.problem||!m.entries.length}),` + memoryCount);
const memoryRender = 'const renderList=()=>{list.replaceChildren(...m.entries';
panelSource = replaceOnce(panelSource, memoryRender, `function editMemory(entry) {
      const draft = el('textarea',{rows:2,maxLength:240,value:entry.text,'aria-label':'Corrigir memória'});
      return el('div',{},draft,el('div',{className:'row-btns'},
        btn('Guardar correcção',()=>{const text=draft.value.trim();if(!text)return;editingMemory=null;send({type:'alec_adaptive_correct',id:entry.id,text});},{disabled:blocked}),
        btn('Cancelar',()=>{editingMemory=null;renderList();})));
    }
    ` + memoryRender);
const transportSource = readFileSync(transport, 'utf8');
const openKeyAnchor = " if(name==='open'&&typeof args.target==='string'){";
const openKey = " if(name==='open'&&process.platform==='win32')args=windowsOpenOperation(args);\n";
const transportUpdated = "import { windowsOpenOperation } from './alec-local-intent.mjs';\n" +
  replaceOnce(transportSource, openKeyAnchor, openKey + openKeyAnchor);
copyFileSync(new URL('./alec-local-intent.mjs', import.meta.url), resolve(root, 'alec-local-intent.mjs'));
writeFileSync(path, updated);
writeFileSync(transport, transportUpdated);
writeFileSync(panelPath, panelSource);

appendFileSync(resolve(root, 'test/operational-precision.test.mjs'), `
test('Windows app aliases cannot issue a second launch in the same objective', { skip: process.platform !== 'win32' }, async () => {
  let calls = 0;
  const tool = {
    name: 'open', parameters: z.object({ target: z.string(), app: z.string().optional() }),
    execute: async () => { calls++; return 'Windows accepted the launch request.'; },
  };
  const registry = createReliableRegistry({ registry: () => [tool] });
  const signal = new AbortController().signal;
  const normal = registry.tools()[0];
  await normal.execute({ target: 'VLC' }, { signal, toolCallId: 'normal-open' });
  await assert.rejects(normal.execute({ target: 'vlc.exe' }, { signal, toolCallId: 'normal-duplicate' }), /repeated_operation/);
  const core = createLiveCore({ registry: registry.tools, nativePolicy: true, schema: () => ({ type: 'object' }) });
  const live = createDirectLiveActions({ core, authorize: () => true });
  try {
    await live.call({ id: 'live-open', name: 'open', args: { target: 'VLC' } });
    const duplicate = await live.call({ id: 'live-duplicate', name: 'open', args: { target: 'https://vlc.exe' } });
    assert.equal(duplicate.error, 'repeated_operation');
    assert.equal(calls, 2);
  } finally {
    live.close();
  }
});
`);
