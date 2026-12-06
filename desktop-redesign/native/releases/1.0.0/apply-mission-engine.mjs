import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(process.argv[2] ?? 'upstream', 'showcase/tauri/sidecar');
function replaceOnce(source, anchor, replacement) {
  if (source.split(anchor).length !== 2) throw Error('Unexpected ALEC mission integration point: ' + anchor);
  return source.replace(anchor, () => replacement);
}

const side = resolve(root, 'sidekick.mjs');
const live = resolve(root, 'alec-live-transport.mjs');
const panel = resolve(root, '../../panel/panel.js');
const rust = resolve(root, '../src-tauri/src/main.rs');
let source = readFileSync(side, 'utf8');
let transport = readFileSync(live, 'utf8');
let dashboard = readFileSync(panel, 'utf8');
let shell = readFileSync(rust, 'utf8');
const glue = readFileSync(new URL('./mission-sidekick.inc', import.meta.url), 'utf8');
source = "import { createMissionEngine } from './alec-mission-engine.mjs';\n" +
  "import { createMissionOperations } from './alec-mission-operations.mjs';\n" + source;
const raw = ' const raw=()=>tools.filter(';
source = replaceOnce(source, raw, ' const raw=()=>[...tools,...alecCognitiveToolList()].filter(');
const lite = 'const raw=()=>[...tools,...alecCognitiveToolList()].filter(t=>(!config.lite||LITE_TOOLS.has(t.name)';
source = replaceOnce(source, lite, lite + "||t.name==='alec_mission'||t.name==='alec_local_reflex'");
const nativePermission = 'async function alecExtensionPermission(label,args,signal){';
source = replaceOnce(source, nativePermission, glue + nativePermission);
const agents = 'alecAgents:alecNativeAgents.snapshot(),';
source = replaceOnce(source, agents, 'alecMissions:alecMissionPanelData(), ' + agents);
const ipc = "} else if(typeof m.type==='string'&&m.type.startsWith('alec_agents_')){";
source = replaceOnce(source, ipc, [
  "} else if(m.type==='alec_mission_cancel'){",
  "    if(m.alecLocalPanel!==true||alecContext.getStore())return;",
  "    try{alecMissions().cancel(m.id);panel();}catch{panelNote('Não foi possível cancelar a missão.',true);}",
  "  " + ipc,
].join('\n'));
const localMark = 't.starts_with("alec_adaptive_")';
shell = replaceOnce(shell, localMark, localMark + ' || t == "alec_mission_cancel"');

const liveTyped = 'function alecLiveTyped(text){';
source = replaceOnce(source, liveTyped, [
  liveTyped,
  " const intent=localIntent(text);",
  " if(intent&&alecLiveState==='ready'&&alecLiveTurnEnded&&!alecLivePlayback&&!alecLiveTranscript?.pending&&",
  "     !alecLiveActions?.pending&&!alecLiveCoreInFlight&&alecMissionAuthorized()&&alecLiveActions){",
  "  const generation=alecLiveGeneration;",
  "  alecLiveActions.beginObjective();",
  "  void alecLiveActions.call({id:alecLiveUUID(),name:'alec_local_reflex',args:{request:text}}).then(response=>{",
  "   if(generation!==alecLiveGeneration||!alecLiveLocked)return;",
  "   const message=alecLiveLocalReply(response);",
  "   alecLiveRecord([{role:'user',content:text},{role:'assistant',content:[{type:'text',text:message}]}]);",
  "   panelNote(message,response.result?.status!=='verified');",
  "  }).catch(()=>{if(generation===alecLiveGeneration&&alecLiveLocked)panelNote('O resultado da operação local ficou por confirmar.',true);});",
  "  return true;",
  " }",
].join('\n'));
source += "\nfunction alecLiveLocalReply(response){\n" +
  " try { const output=JSON.parse(response.result?.output??''); if(typeof output.message==='string')return output.message; } catch {}\n" +
  " return 'O resultado da operação local ficou por confirmar.';\n}\n";

const renderer = '  function alecRecipeCard(){';
dashboard = replaceOnce(dashboard, renderer, [
  "  function alecMissionsCard(){",
  "    const data=state.alecMissions;if(!data)return null;",
  "    const labels={ready:'Pronta',running:'Em execução',paused:'Em revisão',failed:'Falhou',completed:'Verificada',cancelled:'Cancelada'};",
  "    return el('div',{className:'group'},el('h2',{textContent:'Missões'}),",
  "      data.unavailable?el('p',{textContent:'Histórico indisponível.'}):null,",
  "      ...data.items.map(item=>el('div',{className:'alec-memory-entry'},",
  "        el('p',{textContent:item.goal}),",
  "        el('small',{textContent:labels[item.state]+' · '+item.steps.filter(s=>s.state==='verified').length+'/'+item.steps.length+' verificadas'}),",
  "        ['ready','running','paused','failed'].includes(item.state)?btn('Cancelar missão',()=>send({type:'alec_mission_cancel',id:item.id})):null)));",
  "  }",
  renderer,
].join('\n'));
dashboard = replaceOnce(dashboard, 'body: [alecAgentsCard(),alecRecipeCard()', 'body: [alecMissionsCard(),alecAgentsCard(),alecRecipeCard()');

transport = replaceOnce(transport, '  if(m.setupComplete!==undefined', [
  "  if(m.error&&typeof m.error==='object'){",
  "   const kind=classifyLiveProviderError(m.error);",
  "   close(kind);return;",
  "  }",
  "  if(m.setupComplete!==undefined",
].join('\n'));
transport = "import { classifyLiveProviderError } from './alec-live-provider-error.mjs';\n" + transport;
const operationKey = 'function operationKey(name,args={}){';
transport = replaceOnce(transport, operationKey, operationKey + "\n if(name==='alec_local_reflex'){const intent=localIntent(args.request);if(intent){name=intent.tool;args=intent.args;}}");
transport = replaceOnce(transport, 'import { windowsOpenOperation }', 'import { localIntent, windowsOpenOperation }');
const retry = "  state='connecting';current=null;attempts++;emit(";
transport = replaceOnce(transport, retry, "  ++epoch;state='connecting';current=null;attempts++;emit(");
transport = replaceOnce(transport, "És ALEC. Fala português natural e mantém a conversa fluida. Tens ferramentas nativas reais:", "És ALEC. Fala português natural e mantém a conversa fluida. Usa alec_local_reflex para pedidos explícitos de abertura simples, sem repetir com open. Usa alec_mission para missões locais solicitadas e continua a conversar enquanto correm. Só confirma passos verificados. Tens ferramentas nativas reais:");

for (const file of ['alec-mission-engine.mjs','alec-mission-operations.mjs','alec-live-provider-error.mjs']) {
  copyFileSync(new URL('./'+file, import.meta.url), resolve(root, file));
}
copyFileSync(new URL('./alec-mission-native.test.mjs', import.meta.url), resolve(root, 'test/alec-mission-native.test.mjs'));
for (const [file, content] of [[side,source],[live,transport],[panel,dashboard],[rust,shell]]) writeFileSync(file,content);
