import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { applyVisionCapture } from './apply-vision-capture.mjs';
import { applyNativeMcpDependencies } from './apply-native-mcp-dependencies.mjs';
import { applyLocalWritePolicy } from './apply-local-write-policy.mjs';

const root = resolve(process.argv[2] ?? 'upstream', 'showcase/tauri/sidecar');
applyNativeMcpDependencies(root);
function replaceOnce(source, anchor, replacement) {
  if (source.split(anchor).length !== 2) throw Error('Unexpected ALEC mission integration point: ' + anchor);
  return source.replace(anchor, () => replacement);
}

const side = resolve(root, 'sidekick.mjs');
const live = resolve(root, 'alec-live-transport.mjs');
const panel = resolve(root, '../../panel/panel.js');
const rust = resolve(root, '../src-tauri/src/main.rs');
const native = resolve(root, 'tools.mjs');
let source = readFileSync(side, 'utf8');
let transport = readFileSync(live, 'utf8');
let dashboard = readFileSync(panel, 'utf8');
let shell = readFileSync(rust, 'utf8');
const nativeSource = readFileSync(native, 'utf8');
// Wait for the actual terminal notification (record() is asynchronous).
// Preserve both original assertions and the upstream bounded wait helper.
const agentTest=resolve(root,'test/agents.test.mjs');
const agentTestSource=readFileSync(agentTest,'utf8');
writeFileSync(agentTest,replaceOnce(agentTestSource,
  "  assert.equal(lastOf('gone').agent.id, b.id);",
  "  await until(() => lastOf('gone')?.agent.id === b.id);\n  assert.equal(lastOf('gone').agent.id, b.id);"));
const glue = readFileSync(new URL('./mission-sidekick.inc', import.meta.url), 'utf8');
source = "import { createApprovedGitHubReader } from './alec-github-reader.mjs';\n" +
  "import { createPersistentCognitiveProfile } from './alec-cognitive-profile.mjs';\n" +
  "import { reflectAuthorized } from './alec-cloud-reflection.mjs';\n" +
  "import { parseBackupProfile } from './alec-cloud/memory-backup.mjs';\n" +
  "import { createDesktopCloudSync, requireSnapshotSource } from './alec-cloud/desktop-sync.mjs';\n" +
  "import { createCloudRecallCache } from './alec-cloud/recall-cache.mjs';\n" +
  "import { createLocalCloudEmbedder } from './alec-cloud/local-cloud-embeddings.mjs';\n" +
  "import { recallSavedConversations, normalConversationContext } from './alec-conversation-store.mjs';\nimport { captureConversationMemory, saveExplicitConversationMemory } from './alec-conversation-learning.mjs';\n" +
  "import { createTurnEvidence, planProviderHandoff, resolveProviderHandoff, localMissionStatusRequest, localMissionStatus, localCognitiveStatusRequest, localCognitiveStatus, localAutoHealStatusRequest, localAutoHealStatus, adaptNormalToolResults } from './alec-unified-intelligence.mjs';\n" +
  "import { createGitHubWorkBroker, readGitHubWriteProfile, gitHubWriteCredentialTarget } from './alec-github-work.mjs';\n" +
  "import { readApprovedMcpProfile } from './alec-mcp-client.mjs';\n" +
  "import { createMcpGateway } from './alec-mcp-gateway.mjs';\n" +
  "import { createWindowsMcpCredentialStore } from './alec-mcp-credential.mjs';\n" +
  "import { createNativeMcpEndpoint, createNativeMcpReadTools, createNativeMcpTransformTools, createNativeMcpConnectorTools } from './alec-native-mcp-server.mjs';\n" +
  "import { createPlaywrightMcpObserver } from './alec-playwright-mcp.mjs';\n" +
  "import { createMissionEngine } from './alec-mission-engine.mjs';\n" +
  "import { createDemonstrationRecorder } from './alec-demonstration.mjs';\n" +
  "import { createCapabilityGaps } from './alec-capability-gaps.mjs';\n" +
  "import { createTransformSkills, readTransformContracts } from './alec-transform-skills.mjs';\n" +
  "import { createJavaScriptRepair, provisionJavaScriptContracts, readMissionHealth, readCognitiveHealth, readSkillHealth, readProviderErrorPolicy, isBuildOwnedJavaScript } from './alec-js-repair.mjs';\n" +
  "import { createTransformMaintenance, transformMaintenanceEnabled } from './alec-transform-repair.mjs';\n" +
  "import { createWindowsTransformSandbox } from './alec-transform-sandbox.mjs';\n" +
  "import { createInstalledSandbox, createScopedApproval, mediateCognitiveTools, mediateInheritedTools, mediatePanelMission, mediatePanelConfiguration, authorizeBridgeControl, runAuditedBridgeStart, authorizeInheritedPanelControl } from './alec-evolution-boundary.mjs';\n" +
  "import { createAdministrativeExecutor } from './alec-administrative-executor.mjs';\n" +
  "import { createSecurityJournal } from './alec-security-journal.mjs';\n" +
  "import { readGuardianClient } from './alec-guardian-transport.mjs';\n" +
  "import { sandboxReference } from './alec-sandbox-reference.mjs';\n" +
  "import { observeManualFocus } from './alec-manual-focus.mjs';\n" +
  "import { createApplicationCatalog } from './alec-installed-apps.mjs';\n" +
  "import { createIntentContext } from './alec-intent-context.mjs';\n" +
  "import { createMissionSkills } from './alec-mission-skills.mjs';\n" +
  "import { createMissionOperations } from './alec-mission-operations.mjs';\n" + source;
// Adapt only the tools supplied to the conversation engine. Keep the shared
// registry and direct Live, mission and MCP callers on their native receipts.
source = replaceOnce(source, 'tools: textChat ? [] : alecSharedTools(),', 'tools: textChat ? [] : adaptNormalToolResults(alecSharedTools()),');
const raw = ' const raw=()=>tools.filter(';
source = replaceOnce(source, raw, ' const raw=()=>[...alecAuditInherited(tools),...alecCognitiveToolList()].filter(');
const lite = 'const raw=()=>[...alecAuditInherited(tools),...alecCognitiveToolList()].filter(t=>(!config.lite||LITE_TOOLS.has(t.name)';
source = replaceOnce(source, lite, lite + "||t.name==='alec_mission'||t.name==='alec_local_reflex'||t.name==='alec_mission_skill'||t.name==='alec_capability_review'||t.name==='alec_transform_skill'||t.name==='alec_js_repair'||t.name==='alec_mcp_catalog'||t.name==='alec_mcp_read_receipt'||t.name==='alec_github_mcp_file'||t.name==='alec_playwright_mcp_observe'||t.name==='alec_github_inspect'||t.name==='alec_github_work'||t.name==='alec_cognitive_context'||t.name==='alec_administrative_operation'");
const liteWindows = "['open','read_file','list_files','search_files','write_file','run_command','act_in_app'].includes(t.name)";
source = replaceOnce(source, liteWindows, "['open','read_file','list_files','search_files','write_file','run_command','act_in_app','list_windows','window_control'].includes(t.name)");
// Desktop full-path access does not override the explicit native-action switch.
source = replaceOnce(source, 'registry:raw,allowed:()=>alecLocalFiles.local()||!!config.allowActions,', 'registry:raw,allowed:()=>!!config.allowActions,');
source = replaceOnce(source, 'actionsAllowed:()=>alecLocalFiles.local()||!!config.allowActions,redact:value=>redact(value)', 'actionsAllowed:()=>!!config.allowActions,redact:value=>redact(value)');
source = replaceOnce(source, 'allowActions: () => alecLocalFiles.local() || config.allowActions,', 'allowActions: () => !!config.allowActions,');
source = replaceOnce(source, " local:()=>process.platform==='win32'&&!alecContext.getStore()&&!alecCurrent", " enabled:()=>!!config.allowActions,\n local:()=>process.platform==='win32'&&!alecContext.getStore()&&!alecCurrent");
const localAccessPath=resolve(root,'alec-folder-access.mjs');
writeFileSync(localAccessPath,applyLocalWritePolicy(readFileSync(localAccessPath,'utf8')));
const nativePermission = 'async function alecExtensionPermission(label,args,signal){';
source = "import { setLiveProviderErrorObserver } from './alec-live-provider-error.mjs';\n" + source;
source = replaceOnce(source, nativePermission, 'setLiveProviderErrorObserver(alecObserveProviderError);\n' + glue + 'async function alecExtensionPermission(label,args,signal,reserved=false){');
source = replaceOnce(source,"if(!config.skipAllow&&!isYes(await ask({placeholder:label+", "if((reserved||!config.skipAllow)&&!isYes(await ask({placeholder:label+");
// The pinned upstream retry handler previously referenced use.tools from
// outside its try-block scope. Track effects independently, before dispatch.
source = replaceOnce(source, '  const retrying = retryInfo?.text === text ? retryInfo : null, retryCount = retrying?.count ?? 0;', [
  "  const retrying = retryInfo?.text === text ? retryInfo : null, retryCount = retrying?.count ?? 0;",
  "  const alecTurnEvidence=createTurnEvidence();",
  "  const alecHandoffAvailable=p=>canRun(p.provider,p.model)&&!!getModel(p.model)&&!alecConversationOnly(p.provider,getModel(p.model));",
  "  const alecHandoffLimited=p=>!!limits.infoFor(p);",
  "  const alecHandoffUnsafe=()=>!!(intro||news||image||note||alecContext.getStore()||!turnWords);",
  "  const alecHandoffEnv=()=>({enabled:!singleMode(config)&&config.backups===true,current:pickOf(config.provider,config.model,null),defaultRoute:defaultSpecPick(),chain:chainOrder(),sessionId:session?.id,available:alecHandoffAvailable,limited:alecHandoffLimited,unsafe:alecHandoffUnsafe()});",
  "  if(retrying&&!resolveProviderHandoff(retrying.ticket,alecHandoffEnv())){retryInfo=null;return say('O fornecedor alternativo deixou de estar disponível ou autorizado. Não repeti o pedido.','concerned');}",
].join('\n'));
source = replaceOnce(source, "  const handoff = routeForTurn(turnWords || '(system)');", [
  "  if(!retrying&&!alecHandoffUnsafe()&&localAutoHealStatusRequest(turnWords)){",
  "    try{if(process.platform!=='win32'||alecContext.getStore()||update.installing)throw Error('not_authorized');return say(localAutoHealStatus(alecAutoHealStatus()));}catch{return say('O estado local do Auto-Heal está indisponível. Nenhuma reparação foi confirmada.','concerned');}",
  "  }",
  "  if(!retrying&&!alecHandoffUnsafe()&&localCognitiveStatusRequest(turnWords)){",
  "    try{if(!alecMissionAuthorized())throw Error('not_authorized');return say(localCognitiveStatus(alecCognitiveProfile().snapshot()));}catch{return say('O perfil cognitivo local está indisponível ou não autorizado. Nenhuma operação executada.','concerned');}",
  "  }",
  "  if(!retrying&&!alecHandoffUnsafe()&&localMissionStatusRequest(turnWords)){",
  "    try{if(process.platform!=='win32'||alecContext.getStore()||update.installing)throw Error('not_authorized');return say(localMissionStatus(alecMissions().list()));}catch{return say('O estado local das missões está indisponível. Nenhuma operação foi repetida.','concerned');}",
  "  }",
  "  let handoff;",
  "  if(retrying){",
  "    const next=resolveProviderHandoff(retrying.ticket,alecHandoffEnv());",
  "    if(!next){retryInfo=null;return say('Não foi possível confirmar a alternativa configurada. Não repeti o pedido.','concerned');}",
  "    if(next.spec===defaultSpecPick().spec)routeBack();else routeTo(next);",
  "    handoff=isQuota(retrying.kind)?{reason:'limit',from:retrying.from,untilText:retrying.untilText,fix:retrying.fix}:{reason:'unavailable',from:retrying.from,untilText:retrying.untilText,because:becauseOf(retrying.kind)};",
  "  }else handoff=routeForTurn(turnWords || '(system)');",
].join('\n'));
source = replaceOnce(source, "  desk.started(news);", [
  "  if(retrying&&(config.provider+':'+config.model!==retrying.ticket.target||!alecHandoffAvailable(pickOf(config.provider,config.model,null))))return say('A alternativa configurada mudou. Não repeti o pedido.','concerned');",
  "  desk.started(news);",
].join('\n'));
source = replaceOnce(source, '      watch.event(e);', '      alecTurnEvidence.observe(e);\n      watch.event(e);');
source = replaceOnce(source, "if (!singleMode(config) && retryCount < 2 && use.tools===0 && firstFree(chainOrder(), limits).pick) {", [
  "const ticket=planProviderHandoff({...alecHandoffEnv(),evidence:alecTurnEvidence,kind:lim.kind,retryCount,aborted:controller.signal.aborted||stalled});",
  "      if(ticket){",
].join('\n'));
source = replaceOnce(source, "count: retryCount + 1, fix }", "count: retryCount + 1, fix, ticket }");
source = replaceOnce(source, "const msg = stalled ? stallMessage() : controller.signal.aborted ? 'Okay, stopping.' : aloud(problem('reply', err, { who: PROVIDER_LABELS[config.provider] }));", [
  "const msg = stalled ? stallMessage() : controller.signal.aborted ? 'Okay, stopping.' : lim&&!alecTurnEvidence.safeToRetry?'O fornecedor de IA falhou depois de iniciar a resposta ou operações. Não repeti o pedido; verifica o estado das missões e os efeitos antes de retomar.':aloud(problem('reply', err, { who: PROVIDER_LABELS[config.provider] }));",
].join('\n'));
source = replaceOnce(source, "  let notReady;try{notReady=await readyAgent();}", "  if(alecMemoryQuery&&!image&&!note&&!retrying&&!alecUnifiedTask)alecLearnConversation([{role:'user',content:alecMemoryQuery}],byVoice?'conversation_voice':'conversation_typed');\n  let notReady;try{notReady=await readyAgent();}");
// Learn at local input finalization, independently of model output, tool calls or history flush.
source = replaceOnce(source, "createLiveTranscript({commit:alecLiveRecord})", "createLiveTranscript({commit:alecLiveRecord,learn:(text,source)=>alecLearnConversation([{role:'user',content:text}],source)})");
source = replaceOnce(source, "alecMemory().propose(p.category,p.text,byVoice?'voice_request':'typed_request');", "if(config.alecUnifiedMemory===true){const receipt=saveExplicitConversationMemory({request:text,source:byVoice?'voice_request':'typed_request',allowed:()=>config.alecUnifiedMemory===true&&!alecContext.getStore()&&!update.installing&&!alecUnifiedTask,store:alecMemory(),automatic:true});panel();return say(receipt.saved?'Memória guardada e activa.':receipt.reason==='already_exists'&&receipt.memoryStatus==='approved'?'Essa memória já está activa.':'Não foi possível activar esta memória; verifica o painel.',receipt.saved?'happy':'concerned');}if(config.alecUnifiedMemory===false)return say('A política de memória unificada está desactivada.','concerned');alecMemory().propose(p.category,p.text,byVoice?'voice_request':'typed_request');");
const normalRecallAnchor = "cc:!!cc});\n  if(adaptive!==alecMemoryContext)";
source = replaceOnce(source, normalRecallAnchor, "cc:!!cc})+await alecNormalRecall(alecMemoryQuery,cc);\n  if(adaptive!==alecMemoryContext)");
const agents = 'alecAgents:alecNativeAgents.snapshot(),';
source = replaceOnce(source, agents, 'alecMissions:alecMissionPanelData(), alecCognitiveProfile:alecCognitivePanelData(), alecIntentAliases:alecIntentPanelData(), alecMcpGateway:alecMcpPanelData(), alecGitHubWrite:alecGitHubWriteProfile&&process.env.ALEC_GITHUB_WRITE_ENABLED===\'1\'?{repository:alecGitHubWriteProfile.repository}:null, ' + agents);
const ipc = "} else if(typeof m.type==='string'&&m.type.startsWith('alec_agents_')){";
source = replaceOnce(source, ipc, [
  "} else if(m.type==='alec_demo_start'||m.type==='alec_demo_manual'||m.type==='alec_demo_stop'||m.type==='alec_demo_cancel'){",
  "    if(m.alecLocalPanel!==true||alecContext.getStore())return;",
  "    try{alecPanelConfiguration(m,()=>{",
  "      if(m.type==='alec_demo_start'){if(alecFocusDemonstration.snapshot().recording)throw Error('demonstration_already_recording');alecDemonstration.start(m.name);}",
  "      if(m.type==='alec_demo_manual')alecStartFocusDemonstration(m.name);",
  "      if(m.type==='alec_demo_cancel'){alecStopFocusObserver();alecFocusDemonstration.cancel();alecDemonstration.cancel();}",
  "      if(m.type==='alec_demo_stop'){",
  "        const manual=alecFocusDemonstration.snapshot().recording;",
  "        const demo=manual?alecFocusDemonstration.stop():alecDemonstration.stop();",
  "        if(manual)alecStopFocusObserver();",
  "        const observed=alecMissions().recordDemonstration(demo.name,demo.apps,manual?'focus_application':'open_application');",
  "        alecMissionSkills().learn(demo.name,observed.id);",
  "        panelNote('Demonstração registada. Valida a competência no laboratório antes de a usar.');",
  "      }",
  "    });panel();",
  "    }catch{panelNote('Não foi possível confirmar a demonstração. Consulta o estado antes de repetir.',true);}",
  "  } else if(m.type==='alec_intent_learn'||m.type==='alec_intent_forget'){",
  "    if(m.alecLocalPanel!==true||alecContext.getStore()||!alecMissionAuthorized())return;",
  "    try{alecPanelConfiguration(m,()=>{if(m.type==='alec_intent_learn')alecIntentContext().learn(m.name);else alecIntentContext().remove(m.name);});panel();}",
  "    catch{panelNote('Não foi possível guardar a expressão.',true);}",
  "  } else if(m.type==='alec_conversation_learning_policy'){",
  "    if(m.alecLocalPanel!==true||alecContext.getStore()||typeof m.enabled!=='boolean')return;",
  "    const enabled=m.enabled;",
  "    void Promise.resolve().then(()=>alecPanelConfiguration(m,async()=>{",
  "      if(enabled&&alecMemory().snapshot().problem)throw Error('local_memory_unavailable');",
  "      const keys=['alecUnifiedMemory','alecConversationLearning','alecConversationRecall','alecConversationRecallNormal','alecConversationRecallLiveConsent','alecConversationRecallNormalConsent'];",
  "      for(const key of keys)config[key]=enabled;",
  "      agent=null;alecMemoryContext='';",
  "      try{await saveConfig();}catch(e){for(const key of keys)config[key]=false;throw e;}",
  "    },()=>!update.installing&&!busy&&!queued)).then(()=>panelNote('Política de memória unificada guardada.'),()=>{config.alecUnifiedMemory=false;agent=null;alecMemoryContext='';panelNote('Não foi possível confirmar a política de memória unificada.',true);}).finally(()=>panel());",
  "  } else if(m.type==='alec_conversation_recall_policy'||m.type==='alec_conversation_recall_normal_policy'){",
  "    if(m.alecLocalPanel!==true||alecContext.getStore()||typeof m.enabled!=='boolean')return;",
  "    const enabled=m.enabled,key=m.type==='alec_conversation_recall_normal_policy'?'alecConversationRecallNormal':'alecConversationRecall';",
  "    void Promise.resolve().then(()=>alecPanelConfiguration(m,async()=>{",
  "      if(alecMemory().snapshot().problem&&enabled)throw Error('local_memory_unavailable');",
  "      const consent=key==='alecConversationRecallNormal'?'alecConversationRecallNormalConsent':'alecConversationRecallLiveConsent';",
  "      config[key]=enabled;config[consent]=enabled;agent=null;alecMemoryContext='';",
  "      try{await saveConfig();}catch(e){config[key]=false;config[consent]=false;throw e;}",
  "    },()=>!update.installing&&!busy&&!queued)).then(()=>panelNote('Política de recordação de conversas guardada.'),()=>{if(enabled){config[key]=false;config[key==='alecConversationRecallNormal'?'alecConversationRecallNormalConsent':'alecConversationRecallLiveConsent']=false;}agent=null;alecMemoryContext='';panelNote('Não foi possível confirmar a política de recordação.',true);}).finally(()=>panel());",
  "  } else if(m.type==='alec_cognitive_policy'){",
  "    if(m.alecLocalPanel!==true||alecContext.getStore()||busy||queued)return;",
  "    try{alecPanelConfiguration(m,()=>alecCognitiveProfile().setPolicy({learn:m.learn,share:m.share}),()=>!update.installing&&!busy&&!queued);panelNote('Política cognitiva guardada.');}",
  "    catch{panelNote('Não foi possível alterar a política cognitiva. Confirma a autorização cloud na Memória.',true);}panel();",
  "  } else if(m.type==='alec_github_write_credential'){",
  "    const token=m.credential;delete m.credential;",
  "    if(m.alecLocalPanel!==true||!alecGitHubWriteProfile||process.env.ALEC_GITHUB_WRITE_ENABLED!=='1')return;",
  "    void Promise.resolve().then(()=>alecPanelConfiguration(m,()=>alecGitHubWriteCredentials().save('github-write',gitHubWriteCredentialTarget(alecGitHubWriteProfile),token))).then(()=>panelNote('Credencial GitHub de escrita guardada.'),()=>panelNote('Não foi possível confirmar a gravação da credencial GitHub.',true)).finally(()=>panel());",
  "  } else if(m.type==='alec_mcp_save'||m.type==='alec_mcp_enable'||m.type==='alec_mcp_diagnose'||m.type==='alec_mcp_credential'){",
  "    const credential=m.credential;delete m.credential;",
  "    if(m.alecLocalPanel!==true||alecContext.getStore())return;",
  "    try{",
  "      if(m.type==='alec_mcp_save')alecPanelConfiguration(m,()=>alecMcpGateway().save(readApprovedMcpProfile(m.profile)));",
  "      else if(m.type==='alec_mcp_enable')alecPanelConfiguration(m,()=>alecMcpGateway().setEnabled(m.id,m.enabled));",
  "      else if(m.type==='alec_mcp_credential'){",
  "        void Promise.resolve().then(()=>alecPanelConfiguration(m,()=>alecMcpGateway().saveCredential(m.id,credential))).then(()=>panelNote('Credencial MCP guardada.'),()=>panelNote('Não foi possível confirmar a gravação da credencial MCP.',true)).finally(()=>panel());",
  "        return;",
  "      }",
  "      else{",
  "        void Promise.resolve().then(()=>alecPanelConfiguration(m,()=>alecMcpGateway().discover(m.id))).then(()=>panelNote('Ligação MCP verificada.'),()=>panelNote('A ligação MCP ficou por verificar.',true)).finally(()=>panel());",
  "        return;",
  "      }",
  "      panelNote('Configuração MCP guardada.');",
  "    }catch{panelNote('A configuração ou ligação MCP ficou por verificar.',true);}",
  "    panel();",
  "  } else if(m.type==='alec_mission_dispatch'){",
  "    if(m.alecLocalPanel!==true||alecContext.getStore())return;",
  "    try{",
  "      const dispatch=alecPanelMission(m,()=>alecMissions().setDispatchEnabled(m.enabled));",
  "      panelNote(dispatch.enabled?'Despacho de missões reactivado. Retoma a missão em pausa quando quiseres.':'Despacho suspenso. O passo em curso termina antes de pausar.');",
  "    }catch{panelNote('O registo do despacho está indisponível. Consulta o estado antes de sair.',true);}",
  "    panel();",
  "  } else if(m.type==='alec_mission_prepare_document'){",
  "    if(m.alecLocalPanel!==true||!alecMissionAuthorized())return;",
  "    try{",
  "      const plan=alecPlanDocumentSummary(m.source,m.destination,m.review);",
  "      alecPanelMission(m,()=>alecMissions().create(plan.goal,plan.steps));",
  "      panelNote('Missão pronta. Selecciona Iniciar missão quando quiseres executá-la.');",
  "      panel();",
  "    }catch{panelNote('Não foi possível criar a missão. Indica um documento suportado e um novo caminho DOCX.',true);}",
  "  } else if(['alec_mission_start','alec_mission_pause','alec_mission_resume','alec_mission_cancel'].includes(m.type)){",
  "    if(m.alecLocalPanel!==true||alecContext.getStore())return;",
  "    try{",
  "      const missions=alecMissions();",
  "      if(m.type==='alec_mission_pause')alecPanelMission(m,()=>missions.pause(m.id));",
  "      else if(m.type==='alec_mission_cancel')alecPanelMission(m,()=>missions.cancel(m.id));",
  "      else{",
  "        const expected=m.type==='alec_mission_start'?'ready':'paused';",
  "        if(missions.status(m.id).state!==expected)throw Error('invalid_mission_state');",
  "        alecPanelMission(m,()=>alecStartMission(m.id));",
  "      }",
  "      panel();",
  "    }catch{panelNote('Não foi possível alterar o estado da missão.',true);}",
  "  " + ipc,
].join('\n'));
// Bridge administrative IPC is attested by Rust, never by caller fields.
source = replaceOnce(source, "  if (m.type === 'menu') onMenu(m.id, m.via).catch((e) => console.error('menu', e));", [
  "  if(!alecAuthorizeBridgeControl(m))return;",
  "  if (m.type === 'menu') onMenu(m.id, m.via).catch((e) => console.error('menu', e));",
].join('\n'));
source = replaceOnce(source, "const alecBridge = createBridgeSupervisor({", "const alecBridge = createBridgeSupervisor({\n  audit:event=>alecSecurityJournal().append(event),");
source = replaceOnce(source, "function startAlecBridge(settings){", "async function startAlecBridge(settings){\n  const auditGeneration=alecTailnetGeneration;\n  await alecBridge.prepareAudit();\n  if(auditGeneration!==alecTailnetGeneration)throw Error('Bridge start cancelled');");
source = replaceOnce(source, "const saved=alecBridge.start(valid);", "const saved=alecAuditedBridgeStart(()=>alecBridge.start(valid));");
source = replaceOnce(source, "startAlecBridge({...settings,bind,tailnet:true});", "await startAlecBridge({...settings,bind,tailnet:true});");
source = replaceOnce(source, "if(m.type==='alec_bridge_start')startAlecBridge(settings);", "if(m.type==='alec_bridge_start')void startAlecBridge(settings).catch(()=>panelNote('Bridge não iniciado: auditoria indisponível.',true));");
source = replaceOnce(source, "else try{startAlecBridge(config.alecBridge);}catch(e){panelNote('Bridge não iniciado: '+String(e.message).slice(0,300),true);}", "else void startAlecBridge(config.alecBridge).catch(()=>panelNote('Bridge não iniciado: auditoria indisponível.',true));");
source = replaceOnce(source, "config.alecRemoteEnabled=settings.ask; saveConfig();", "config.alecRemoteEnabled=settings.ask&&alecSecurityAvailable(); saveConfig();");
source = replaceOnce(source, "  if(typeof m.type==='string'&&m.type.startsWith('alec_folder_')){", [
  "  if(!alecAuthorizeInheritedPanel(m))return;",
  "  if(typeof m.type==='string'&&m.type.startsWith('alec_folder_')){",
].join('\n'));
const localMark = 't.starts_with("alec_adaptive_")';
shell = replaceOnce(shell, localMark, localMark + ' || t.starts_with("alec_bridge_") || t == "alec_remote_access" || t == "alec_mcp_save" || t == "alec_mcp_enable" || t == "alec_mcp_diagnose" || t == "alec_mcp_credential" || t == "alec_github_write_credential" || t == "alec_cognitive_policy" || t == "alec_conversation_recall_policy" || t == "alec_conversation_recall_normal_policy" || t == "alec_conversation_learning_policy" || t == "alec_mission_dispatch" || t == "alec_mission_prepare_document" || t == "alec_mission_start" || t == "alec_mission_cancel" || t == "alec_mission_pause" || t == "alec_mission_resume" || t == "alec_intent_learn" || t == "alec_intent_forget" || t == "alec_demo_start" || t == "alec_demo_manual" || t == "alec_demo_stop" || t == "alec_demo_cancel"');

source = replaceOnce(source, 'const intent = localIntent(turnWords);', 'const intent = await alecResolveIntentAsync(turnWords);');
source = replaceOnce(source, "logLine('alec_local_intent',", "if(result.state==='COMPLETED')alecRecordVerifiedIntent(intent);\n        logLine('alec_local_intent',");
const direct = 'createDirectLiveActions({core,context,authorize:authorized,requireUserInput:true,';
source = replaceOnce(source, direct, 'createDirectLiveActions({core,context:{...context,memory:(query,signal)=>alecLiveRecall(context,query,authorized,signal),memoryRequest:()=>alecLiveTranscript?.currentUserText??"",saveMemory:(request,signal)=>alecLiveSaveMemory(request,authorized,signal)},authorize:authorized,requireUserInput:true,resolveIntent:alecResolveIntent,');
const liveTyped = 'function alecLiveTyped(text){';
source = replaceOnce(source, liveTyped, [
  liveTyped,
  " if((localAutoHealStatusRequest(text)||localCognitiveStatusRequest(text)||localMissionStatusRequest(text))&&alecLiveState==='ready'&&alecLiveTurnEnded&&!alecLivePlayback&&!alecLiveTranscript?.pending&&!alecLiveActions?.pending&&!alecLiveCoreInFlight){",
  "  try{if(process.platform!=='win32'||alecContext.getStore()||update.installing||localCognitiveStatusRequest(text)&&!alecMissionAuthorized())throw Error('not_authorized');panelNote(localAutoHealStatusRequest(text)?localAutoHealStatus(alecAutoHealStatus()):localCognitiveStatusRequest(text)?localCognitiveStatus(alecCognitiveProfile().snapshot()):localMissionStatus(alecMissions().list()));}",
  "  catch{panelNote('O estado local está indisponível ou não autorizado. Nenhuma operação executada.',true);}",
  "  return true;",
  " }",
  " const intent=alecResolveIntent(text);",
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

const receiptLog = "function alecRecordReceipt(receipt){";
source = replaceOnce(source, receiptLog, receiptLog + "\n if(alecMissionAuthorized())alecDemonstration.record(receipt);");
const pendingAlerts = '(!alecLiveAnnouncements.size&&!alecLiveLocalAlerts.length)';
source = replaceOnce(source, pendingAlerts, '(!alecLiveAnnouncements.size&&!alecLiveLocalAlerts.length&&!alecMissionAnnouncements.size)');
const liveNow = " const now=Date.now();if(now-alecLiveLastPing>4500||now-alecLiveLastVoice<2500||now-alecLiveLastAudio<3500)return;";
source = replaceOnce(source, liveNow, liveNow + [
  "",
  " if(alecMissionAnnouncements.size){",
  "  const [id,state]=alecMissionAnnouncements.entries().next().value;",
  "  if(alecLiveSession?.text('ALEC_INTERNAL_MISSION_EVENT: id='+id+'; state='+state+'; consulta alec_mission e comunica o estado verificado.')){",
  "   alecMissionAnnouncements.delete(id);alecLiveLastAudio=now;",
  "  }",
  "  return;",
  " }",
].join('\n'));
source = replaceOnce(source, 'alecLiveAnnouncements.clear();clearInterval', 'alecLiveAnnouncements.clear();alecMissionAnnouncements.clear();clearInterval');
const livePing = "alecLivePlayback=m.playing===true;alecNativeEvent({type:'pong'});";
source = replaceOnce(source, livePing, "alecLivePlayback=m.playing===true;" +
  "if(!alecLivePlayback&&alecLiveMode==='talk'&&Date.now()-alecLiveLastAudio>8000){" +
  "alecLiveMode='listen';menu();}" +
  "alecNativeEvent({type:'pong'});");
const renderer = '  function alecRecipeCard(){';
dashboard = replaceOnce(dashboard, renderer, [
  "  let alecMcpDraft='', alecMcpOpen=false;",
  "  function alecMcpCredentialForm(item){",
  "    const input=el('input',{type:'password',autoComplete:'off',maxLength:4096,'aria-label':'Credencial MCP de '+item.id});",
  "    return el('details',{},el('summary',{textContent:'Autenticação'}),input,btn('Guardar credencial',()=>{",
  "      if(!input.value.trim())return;",
  "      send({type:'alec_mcp_credential',id:item.id,credential:input.value.trim()});",
  "      input.value='';",
  "    }));",
  "  }",
  "  function alecMcpGatewayCard(){",
  "    const data=state.alecMcpGateway;if(!data)return null;",
  "    const profile=el('textarea',{rows:5,maxLength:16384,'aria-label':'Perfil MCP em JSON',placeholder:'Perfil MCP em JSON'});",
  "    profile.value=alecMcpDraft;profile.addEventListener('input',()=>{alecMcpDraft=profile.value;});",
  "    const labels={available:'Ligação verificada',credentials_required:'Credencial em falta',unavailable:'Ligação por verificar'};",
  "    return el('details',{className:'group',open:alecMcpOpen,on:{toggle:event=>{alecMcpOpen=event.target.open;}}},",
  "      el('summary',{textContent:'Servidores MCP'}),",
  "      state.alecGitHubWrite?(()=>{const input=el('input',{type:'password',autoComplete:'off',maxLength:4096,'aria-label':'Credencial GitHub de escrita'});return el('details',{},el('summary',{textContent:'GitHub Intelligence · '+state.alecGitHubWrite.repository}),input,btn('Guardar credencial de escrita',()=>{if(input.value.trim())send({type:'alec_github_write_credential',credential:input.value.trim()});input.value='';}));})():null,",
  "      data.unavailable?el('p',{textContent:'Configuração MCP indisponível.'}):null,",
  "      ...data.servers.map(item=>el('div',{className:'alec-memory-entry'},",
  "        el('p',{textContent:item.id+' · '+item.transport+' · '+(item.enabled?'Activo':'Desactivado')}),",
  "        item.diagnostic?el('p',{textContent:labels[item.diagnostic.state]}):null,",
  "        btn(item.enabled?'Desactivar':'Activar',()=>send({type:'alec_mcp_enable',id:item.id,enabled:!item.enabled})),",
  "        item.enabled?btn('Diagnosticar',()=>send({type:'alec_mcp_diagnose',id:item.id})):null,",
  "        item.requiresBearer?alecMcpCredentialForm(item):null)),",
  "      el('p',{textContent:'Guarda o perfil sem credenciais. O servidor fica desactivado até o aprovares.'}),",
  "      profile,btn('Guardar perfil MCP',()=>{if(profile.value.trim())send({type:'alec_mcp_save',profile:profile.value.trim()});}),",
  "      !data.servers.some(item=>item.id==='github')?btn('Adicionar GitHub MCP',()=>send({type:'alec_mcp_save',profile:JSON.stringify({",
  "        id:'github',transport:'http',url:'https://api.githubcopilot.com/mcp/',requiresBearer:true,readTools:['get_file_contents','list_branches']",
  "      })})):null);",
  "  }",
  "  function alecIntentAliasesCard(){",
  "    const data=state.alecIntentAliases;if(!data||data.unavailable)return null;",
  "    const alias=el('input',{type:'text',maxLength:36,placeholder:'Nome curto', 'aria-label':'Nova expressão para abrir aplicação'});",
  "    return el('div',{className:'group'},el('h2',{textContent:'Nomes de aplicações'}),",
  "      data.last?el('p',{textContent:'Última abertura confirmada · '+data.last}):null,",
  "      data.last?alias:null,data.last?btn('Associar nome',()=>{if(alias.value.trim())send({type:'alec_intent_learn',name:alias.value.trim()});}):null,",
  "      ...data.aliases.map(item=>el('div',{className:'alec-memory-entry'},el('p',{textContent:item.name+' · '+item.app}),",
  "        btn('Eliminar nome',()=>send({type:'alec_intent_forget',name:item.name})))));",
  "  }",
  "  function alecDemonstrationCard(){",
  "    const demo=state.alecMissions?.demonstration;if(!demo)return null;",
  "    const name=el('input',{type:'text',maxLength:80,placeholder:'Nome da demonstração','aria-label':'Nome da demonstração'});",
  "    return el('div',{className:'group'},el('h2',{textContent:'Demonstração'}),",
  "      demo.recording?el('p',{textContent:demo.count+(demo.manual?' focos observados':' aberturas confirmadas')}):name,",
  "      demo.recording?btn('Guardar demonstração',()=>send({type:'alec_demo_stop'}),{disabled:!demo.count}):",
  "        btn('Registar aberturas assistidas',()=>{if(name.value.trim())send({type:'alec_demo_start',name:name.value.trim()});}),",
  "      !demo.recording?btn('Observar foco manual',()=>{if(name.value.trim())send({type:'alec_demo_manual',name:name.value.trim()});}):null,",
  "      demo.recording?btn('Cancelar demonstração',()=>send({type:'alec_demo_cancel'})):null);",
  "  }",
  "  let alecDocumentDraft={source:'',destination:'',review:false,open:false};",
  "  function alecDocumentMissionForm(){",
  "    const source=el('input',{type:'text',maxLength:1024,value:alecDocumentDraft.source,'aria-label':'Caminho do documento de origem',placeholder:'Caminho completo do documento'});",
  "    const destination=el('input',{type:'text',maxLength:1024,value:alecDocumentDraft.destination,'aria-label':'Caminho do novo resumo Word',placeholder:'Caminho completo do novo DOCX'});",
  "    const review=el('input',{type:'checkbox',checked:alecDocumentDraft.review});",
  "    const submit=btn('Criar missão',()=>{",
  "      if(!source.value.trim()||!destination.value.trim())return;",
  "      send({type:'alec_mission_prepare_document',source:source.value.trim(),destination:destination.value.trim(),review:review.checked});",
  "      submit.disabled=true;",
  "    },{disabled:!source.value.trim()||!destination.value.trim()});",
  "    const update=()=>{alecDocumentDraft.source=source.value;alecDocumentDraft.destination=destination.value;",
  "      alecDocumentDraft.review=review.checked;submit.disabled=!source.value.trim()||!destination.value.trim();};",
  "    source.addEventListener('input',update);destination.addEventListener('input',update);review.addEventListener('change',update);",
  "    return el('details',{open:alecDocumentDraft.open,on:{toggle:event=>{alecDocumentDraft.open=event.target.open;}}},",
  "      el('summary',{textContent:'Criar resumo de documento'}),",
  "      el('p',{textContent:'Usa um PDF, Word, Excel ou PowerPoint de uma pasta autorizada.'}),",
  "      source,destination,el('label',{},review,' Abrir no Word para revisão'),submit);",
  "  }",
  "  function alecCognitiveProfileCard(){",
  "    const d=state.alecCognitiveProfile;if(!d)return null;",
  "    if(!d.available)return el('div',{className:'group'},el('h2',{textContent:'Núcleo cognitivo'}),el('p',{textContent:'Perfil indisponível. O original foi preservado.'}));",
  "    const p=d.policy,cloud=d.semantic?.cloud===true;",
  "    const policy=(learn,share)=>send({type:'alec_cognitive_policy',learn,share});",
  "    const exportIndex=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(d,null,2)],{type:'application/json'}));const link=el('a',{href:url,download:'ALEC-indice-cognitivo.json'});document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);};",
  "    return el('div',{className:'group'},el('h2',{textContent:'Núcleo cognitivo persistente'}),",
  "      el('p',{textContent:'Identidade ALEC · '+d.identity.id.slice(0,8)}),",
  "      el('small',{textContent:'Memórias aprovadas: '+(d.semantic?.approved??'indisponível')+' · Competências activas: '+(d.procedural.recipes??'—')+' / '+(d.procedural.transforms??'—')+' · Experiências: '+d.episodes.length}),",
  "      el('p',{textContent:'Aprendizagem operacional local, sem conversas, nomes de documentos ou segredos. Retenção: 30 dias.'}),",
  "      el('h3',{textContent:'Memória unificada Normal e Live'}),",
  "      el('p',{textContent:'Aprende preferências e factos declarados naturalmente, guarda-os localmente e recorda-os nos dois modos. Não exige comandos nem aprovações individuais de novas declarações elegíveis. Pode enviar excertos relevantes ao fornecedor activo, sem activar contexto geral cloud. Podes revogar a política e corrigir ou apagar registos no painel.'}),",
  "      btn(d.unifiedMemory?'Desactivar memória unificada':'Activar memória unificada',()=>alecConfirm(d.unifiedMemory?'Suspender aprendizagem e recordação unificadas? Os dados existentes ficam guardados.':'Autorizar de forma persistente a aprendizagem local automática de declarações elegíveis e a recordação Normal e Live, incluindo o envio de excertos relevantes ao fornecedor de IA seleccionado? Podes revogar esta opção a qualquer momento.',()=>send({type:'alec_conversation_learning_policy',enabled:!d.unifiedMemory})),{disabled:!!d.semantic?.problem}),",
  "      btn(p.learn?'Desactivar e limpar experiências':'Activar aprendizagem operacional',()=>alecConfirm(p.learn?'Desactivar e eliminar o registo de experiências? As missões e memórias existentes são preservadas.':'Guardar apenas resultados operacionais das missões a partir de agora?',()=>policy(!p.learn,false))),",
  "      p.learn?btn(p.share?'Suspender partilha cognitiva':'Autorizar estatísticas ao modelo',()=>alecConfirm(p.share?'Suspender partilha de estatísticas?':'Enviar apenas contagens e resultados por tipo de operação ao modelo activo?',()=>policy(true,!p.share)),{disabled:!p.share&&!cloud}):null,",
  "      !cloud?el('small',{textContent:'A partilha de estatísticas operacionais exige autorização geral cloud. A recordação de conversas tem autorização própria.'}):null,",
  "      ...d.lessons.map(x=>el('small',{textContent:x.operation+' · '+x.verified+' verificadas / '+x.failed+' falhas / '+x.uncertain+' por confirmar'})),",
  "      el('h3',{textContent:'Backup cifrado Cloud Intelligence'}),",
  "      el('small',{textContent:({disabled:'Desactivado',configuration_required:'Perfil cloud necessário',not_started:'A aguardar primeira sincronização',running:'A sincronizar',current:'Backup actualizado',backed_up:'Backup confirmado',empty:'Sem memórias elegíveis',unverified:'Sincronização por confirmar',review_required:'Revisão necessária',source_changed:'Memória alterada; nova verificação necessária',idle:'A aguardar nova tentativa',conflict:'Conflito de revisão',reconcile:'Reconciliação necessária'})[d.cloudBackup?.status]||'Indisponível'}),",
  "      el('small',{textContent:'Missões: '+(({disabled:'Desactivado',configuration_required:'Perfil cloud necessário',not_started:'A aguardar primeira sincronização',running:'A sincronizar',current:'Backup actualizado',backed_up:'Backup confirmado',empty:'Sem memórias elegíveis',unverified:'Sincronização por confirmar',review_required:'Revisão necessária',source_changed:'Memória alterada; nova verificação necessária',idle:'A aguardar nova tentativa',conflict:'Conflito de revisão',reconcile:'Reconciliação necessária'})[d.cloudBackup?.mission]||'Indisponível')+' · Auto-Heal: '+(({disabled:'Desactivado',configuration_required:'Perfil cloud necessário',not_started:'A aguardar primeira sincronização',running:'A sincronizar',current:'Backup actualizado',backed_up:'Backup confirmado',empty:'Sem memórias elegíveis',unverified:'Sincronização por confirmar',review_required:'Revisão necessária',source_changed:'Memória alterada; nova verificação necessária',idle:'A aguardar nova tentativa',conflict:'Conflito de revisão',reconcile:'Reconciliação necessária'})[d.cloudBackup?.heal]||'Indisponível')}),",
  "      el('small',{textContent:'O backup necessita de configuração local própria. A memória local continua a ser a fonte principal; não restaura automaticamente.'}),",
  "      d.reflection?.available?el('h3',{textContent:'Sugestões do ALEC'}):null,",
  "      d.reflection?.available&&!d.reflection.items.length?el('small',{textContent:'Nenhuma sugestão baseada em evidência neste momento.'}):null,",
  "      ...(d.reflection?.available?d.reflection.items:[]).map(x=>el('p',{textContent:x.message})),",
  "      btn('Exportar índice local',exportIndex),",
  "      el('details',{},el('summary',{textContent:'Localização dos dados'}),...Object.entries(d.paths||{}).map(([k,v])=>el('p',{textContent:k+': '+v}))));",
  "  }",
  "  function alecMissionsCard(){",
  "    const data=state.alecMissions;if(!data)return null;",
  "    const labels={ready:'Pronta',running:'Em execução',paused:'Em pausa',failed:'Falhou',completed:'Verificada',cancelled:'Cancelada'};",
  "    return el('div',{className:'group'},el('h2',{textContent:'Missões'}),",
  "      data.unavailable?el('p',{textContent:'Histórico indisponível.'}):null,",
  "      data.sandboxIntegrity===false?el('p',{textContent:'Integridade da Sandbox não confirmada. Evolução restrita bloqueada; reinstala uma versão verificada.'}):null,",
  "      data.securityAudit?el('p',{textContent:data.securityAudit.available?'Auditoria de segurança: '+data.securityAudit.count+' / '+data.securityAudit.capacity+' registos verificados.':'Auditoria de segurança indisponível. Evolução e escrita GitHub bloqueadas; preserva os registos para diagnóstico.'}):null,",
  "      data.dispatch?.available?btn(data.dispatch.enabled?'Suspender novas etapas':'Reactivar despacho',()=>send({type:'alec_mission_dispatch',enabled:!data.dispatch.enabled})):null,",
  "      data.dispatch&&!data.dispatch.enabled?el('p',{textContent:data.dispatch.available?'Despacho de missões suspenso.':'Registo de despacho indisponível.'}):null,",
  "      data.authorized&&!data.unavailable?alecDocumentMissionForm():null,",
  "      ...(data.skills||[]).map(skill=>el('small',{textContent:skill.name+' · v'+skill.version+' · '+({draft:'Em validação',active:'Activa',disabled:'Desactivada'}[skill.status])})),",
  "      ...data.items.map(item=>el('div',{className:'alec-memory-entry'},",
  "        el('p',{textContent:item.goal}),",
  "        el('small',{textContent:(item.pauseRequested?'A concluir o passo antes de pausar':item.state==='paused'&&item.steps.some(step=>step.state==='uncertain')?'Em revisão':labels[item.state])+' · '+item.steps.filter(s=>s.state==='verified').length+'/'+item.steps.length+' verificadas'}),",
  "        el('ul',{},...item.steps.map(step=>el('li',{textContent:step.id+' · '+({pending:'Por iniciar',running:'Em execução',verified:'Verificado',failed:'Falhou',uncertain:'Por confirmar'}[step.state])}))),",
  "        item.state==='ready'?btn('Iniciar missão',()=>send({type:'alec_mission_start',id:item.id}),{disabled:!data.authorized||!!data.active||data.dispatch?.enabled===false}):null,",
  "        item.state==='running'?btn('Pausar missão',()=>send({type:'alec_mission_pause',id:item.id}),{disabled:!!item.pauseRequested}):null,",
  "        item.state==='paused'&&!item.steps.some(step=>step.state==='failed')?btn('Retomar missão',()=>send({type:'alec_mission_resume',id:item.id}),{disabled:data.dispatch?.enabled===false||!!data.active}):null,",
  "        ['ready','running','paused','failed'].includes(item.state)?btn('Cancelar missão',()=>send({type:'alec_mission_cancel',id:item.id})):null)));",
  "  }",
  renderer,
].join('\n'));
dashboard = replaceOnce(dashboard, 'body: [alecAgentsCard(),alecRecipeCard()', 'body: [alecMissionsCard(),alecCognitiveProfileCard(),alecDemonstrationCard(),alecIntentAliasesCard(),alecMcpGatewayCard(),alecAgentsCard(),alecRecipeCard()');

transport = replaceOnce(transport, '  if(m.setupComplete!==undefined', [
  "  if(m.error&&typeof m.error==='object'){",
  "   const kind=observeLiveProviderError(m.error);",
  "   close(kind);return;",
  "  }",
  "  if(m.setupComplete!==undefined",
].join('\n'));
transport = "import { observeLiveProviderError, discoverCompatibleLiveModel } from './alec-live-provider-error.mjs';\n" + transport;
transport = replaceOnce(transport, 'result=await context.memory(args.query);', 'result=await context.memory(args.query,signal);');
// Apply Live memory changes only after the pinned 0.8.5 source has been verified.
transport = replaceOnce(transport, "export function createLiveTranscript({commit=()=>{}}={}){\n let user='',assistant='';\n const append=(a,b)=>{const x=String(b??'');return (x.startsWith(a)&&a?x:a+x).slice(0,8000);};\n function flush(complete=false){\n  const u=user.trim(),a=assistant.trim();user='';assistant='';\n  if(!u)return;\n  const messages=[{role:'user',content:u}];\n  if(complete&&a)messages.push({role:'assistant',content:[{type:'text',text:a}]});\n  commit(messages);\n }\n return Object.freeze({\n  typed(text){if(assistant)flush(false);user=(user?user+'\\n':'')+String(text).slice(0,8000);user=user.slice(0,8000);},\n  event(e){if(e.type==='input'){user=append(user,e.text);}else if(e.type==='output')assistant=append(assistant,e.text);else if(e.type==='turn_complete')flush(true);else if(['interrupt','reconnecting','context_reset','closed'].includes(e.type))flush(false);},\n  finish(){flush(false);},\n  get pending(){return !!user||!!assistant;}\n });\n}", "export function createLiveTranscript({commit=()=>{},learn=()=>{}}={}){\n let user='',assistant='',voice='',learnedVoice='';\n const append=(a,b)=>{const x=String(b??'');return (x.startsWith(a)&&a?x:a+x).slice(0,8000);};\n const learnVoice=()=>{const text=voice.trim();if(text&&text!==learnedVoice){learnedVoice=text;learn(text,'conversation_voice');}};\n function flush(complete=false){\n  if(complete)learnVoice();\n  voice='';learnedVoice='';\n  const u=user.trim(),a=assistant.trim();user='';assistant='';\n  if(!u)return;\n  const messages=[{role:'user',content:u}];\n  if(complete&&a)messages.push({role:'assistant',content:[{type:'text',text:a}]});\n  commit(messages);\n }\n return Object.freeze({\n  typed(text){if(assistant)flush(false);const raw=String(text).slice(0,8000);user=(user?user+'\\n':'')+raw;user=user.slice(0,8000);if(raw.trim())learn(raw,'conversation_typed');},\n  event(e){if(e.type==='input'){user=append(user,e.text);voice=append(voice,e.text);if(e.final===true)learnVoice();}else if(e.type==='output')assistant=append(assistant,e.text);else if(e.type==='turn_complete')flush(true);else if(['interrupt','reconnecting','context_reset','closed'].includes(e.type))flush(false);},\n  finish(){flush(false);},\n  get currentUserText(){return user.trim();},\n  get pending(){return !!user||!!assistant;}\n });\n}");
transport = replaceOnce(transport, "Se memória cloud estiver desactivada, explica que não tens autorização para a consultar nesta sessão.", "A memória persistente é local. A autorização de envio de contexto geral cloud e a autorização específica de recordação são distintas. Nunca deduzas uma recusa a partir da opção cloud: consulta alec_core_memory e relata o resultado real. Com a política unificada activa, o host aprende automaticamente declarações elegíveis da conversa, sem palavras obrigatórias. Para pedidos naturais de guardar ou confirmar uma memória, usa alec_core_memory_save com a transcrição real do utilizador. Nunca exijas uma frase exacta. Confirma apenas recibos saved=true; explica revisão apenas se memoryStatus for pending. Para preferências e pedidos dependentes do contexto pessoal, consulta alec_core_memory antes de responder. Não confundas a ausência de informação com uma recusa.");
transport = replaceOnce(transport, "Search authorised ALEC personal memory for the current question. No access when cloud memory is off.", "Search authorised ALEC local memory for the current question. Scoped recall permission is distinct from general cloud context. Use the returned reason; never assume lack of memory.");
transport = replaceOnce(transport, "  declarations.push({name:'alec_core_skills',description:'List installed ALEC skills.',parametersJsonSchema:{type:'object',properties:{},additionalProperties:false},behavior:'NON_BLOCKING'});", "  declarations.push({name:'alec_core_skills',description:'List installed ALEC skills.',parametersJsonSchema:{type:'object',properties:{},additionalProperties:false},behavior:'NON_BLOCKING'});\n  if(typeof context.saveMemory==='function'&&typeof context.memoryRequest==='function')declarations.push({name:'alec_core_memory_save',description:'Save an eligible direct user declaration or explicit memory request from the actual current transcript. The local persistent policy controls approval. Takes no model-authored text. Confirm only saved=true and report memoryStatus.',parametersJsonSchema:{type:'object',properties:{},additionalProperties:false},behavior:'NON_BLOCKING'});");
transport = replaceOnce(transport, "  const turn=objective;\n  if(turn.calls>=maxCalls)", "  const turn=objective;\n  const capturedMemoryRequest=c.name==='alec_core_memory_save'?context.memoryRequest():null;\n  if(turn.calls>=maxCalls)");
transport = replaceOnce(transport, "     result=await context.memory(args.query,signal);\n    }else if(c.name==='alec_core_skills'){", "     result=await context.memory(args.query,signal);\n    }else if(c.name==='alec_core_memory_save'){\n     if(Object.keys(args).length||turn!==objective||capturedMemoryRequest!==context.memoryRequest())throw Error('invalid_native_arguments');\n     result=await context.saveMemory(capturedMemoryRequest,signal);\n    }else if(c.name==='alec_core_skills'){");
transport = replaceOnce(transport, 'Consulta alec_core_memory para perguntas pessoais e alec_core_skills quando necessário.', 'Consulta alec_core_memory também para referências a conversas anteriores, decisões, projectos e datas relativas, antes de responder. Distingue ausência de resultados, cobertura limitada e acesso não autorizado; nunca inventes recordações. Consulta alec_core_skills quando necessário.');
// Preserve structured native write evidence in the shared Normal registry.
transport = replaceOnce(transport, "  const ready=()=>{if(signal?.aborted)throw Error('cancelled');if(!available(tool))throw Error('permission_revoked');};", "  const ready=()=>{if(signal?.aborted)throw Error('cancelled');if(!available(tool)||(tool==='write_file'&&!allowed()))throw Error('permission_revoked');};");
transport = replaceOnce(transport, 'export function createReliableRegistry({registry,allowed=', 'export function createReliableRegistry({registry,requestActions,allowed=');
transport = replaceOnce(transport, "  ready();\n  let result;", "  if(tool==='write_file'&&!allowed()){\n   if(signal?.aborted||!available(tool)||typeof requestActions!=='function')throw Error('permission_revoked');\n   const parsed=t.parameters?.safeParse(args);\n   if(!parsed?.success)throw Error('invalid_native_arguments');\n   if(await requestActions(tool,parsed.data,ctx)!==true||signal?.aborted||!available(tool)||!allowed())throw Error('permission_revoked');\n  }\n  ready();\n  let result;");
transport = replaceOnce(transport, "   return verified?'Escrita verificada por leitura independente do conteúdo exacto.':'Escrita solicitada; leitura independente não confirmou o conteúdo. '+evidenceNote;", [
 "   return {tool,status:verified?'verified':'effect_unknown',fileVerified:verified,output:verified?",
 "     'Escrita verificada por leitura independente do conteúdo exacto.':",
 "     'Escrita solicitada; leitura independente não confirmou o conteúdo. '+evidenceNote};",
].join('\n'));
transport = replaceOnce(transport, 'export function createLiveCore({registry,available=', 'export function createLiveCore({registry,requestActions,available=');
transport = replaceOnce(transport, "  if(mode==='action'&&!actionsAllowed())throw Error('native_actions_disabled');", "  if((mode==='action'||name==='write_file')&&!actionsAllowed()){\n   if(name!=='write_file'||!nativePolicy||typeof requestActions!=='function'||!available(name)||signal.aborted)throw Error('permission_revoked');\n   if(await requestActions(name,valid.data,{signal,toolCallId,toolName:name,objectiveManaged})!==true||signal.aborted||!available(name)||!actionsAllowed())throw Error('permission_revoked');\n  }");
transport = replaceOnce(transport, "if(signal.aborted||!available(name)||(mode==='action'&&!actionsAllowed()))throw Error('permission_revoked');", "if(signal.aborted||!available(name)||((mode==='action'||name==='write_file')&&!actionsAllowed()))throw Error('permission_revoked');");
transport = replaceOnce(transport, "  if(name==='write_file'){\n   // Independent native readback of the exact locally approved path.", [
 "  if(name==='write_file'){",
 "   // A post-dispatch revocation cannot be represented as a verified write.",
 "   if(!actionsAllowed()||!available(name))throw Error('permission_revoked');",
 "   // Independent native readback of the exact locally approved path.",
].join('\n'));
transport = replaceOnce(transport, "   return {tool:name,status:verified?'file_verified':'write_requested',fileVerified:verified,output:verified?'Native readback matched the exact approved content.':'Write returned, but exact readback could not be verified. Never claim a verified write.'};", [
 "   if(signal.aborted||!actionsAllowed()||!available(name))throw Error('permission_revoked');",
 "   // The shared wrapper also verified the write. Never promote its unknown",
 "   // receipt to success by a second read; a raw adapter still uses readback.",
 "   if(result?.fileVerified===false)verified=false;",
 "   return {tool:name,status:verified?'file_verified':'effect_unknown',fileVerified:verified,output:verified?'Native readback matched the exact approved content.':'Write returned, but exact readback could not be verified. Never claim a verified write.'};",
].join('\n'));
const openReceipt = "   report({tool,id,state});\n   if(state==='verified')return result;";
transport = replaceOnce(transport, openReceipt, [
  "   const application=state==='verified'?localIntent('abre '+windowsOpenOperation(args)?.target)?.args.target:undefined;",
  "   report({tool,id,state,...(application?{application}:{})});",
  "   if(state==='verified')return result;",
].join('\n'));
const operationKey = 'function operationKey(name,args={}){';
transport = replaceOnce(transport, operationKey, operationKey + "\n if(name==='alec_local_reflex'){const intent=localIntent(args.request);if(intent){name=intent.tool;args=intent.args;}}");
transport = replaceOnce(transport, 'import { windowsOpenOperation }', 'import { localIntent, windowsOpenOperation }');
const recoveryState = " function retry(reason){";
transport = replaceOnce(transport, recoveryState, [
  " let selectedModel=opts.model,fallbackRequested=false;",
  " const fallbackAbort=new AbortController();",
  recoveryState,
].join('\n'));
transport = replaceOnce(transport, "function finish(reason='stopped'){if(closed)return;", "function finish(reason='stopped'){if(closed)return;fallbackAbort.abort();");
transport = replaceOnce(transport, "  clearTimers();\n  if(!['connection_error'", [
  "  clearTimers();",
  "  if(reason==='provider_model_unavailable'&&!fallbackRequested){",
  "   fallbackRequested=true;",
  "   const selection=++epoch;",
  "   state='connecting';current=null;handle=null;",
  "   emit({type:'reconnecting',reason:'provider_model_discovery',attempt:1});",
  "   const discover=opts.resolveFallback??discoverCompatibleLiveModel;",
  "   Promise.resolve().then(()=>discover({apiKey:opts.apiKey,current:selectedModel,signal:fallbackAbort.signal})).then(model=>{",
  "    if(closed||epoch!==selection)return;",
  "    if(typeof model!=='string'||model===selectedModel||!/^gemini-[a-z0-9.-]+$/.test(model)){finish(reason);return;}",
  "    selectedModel=model;open();",
  "   }).catch(()=>{if(!closed&&epoch===selection)finish(reason);});",
  "   return;",
  "  }",
  "  if(!['connection_error'",
].join('\n'));
transport = replaceOnce(transport, "current=createLiveSession({...opts,resume:true", "current=createLiveSession({...opts,model:selectedModel,resume:true");
const liveLimits = 'clock=Date.now,requireUserInput=false}={})';
transport = replaceOnce(transport, liveLimits, 'clock=Date.now,requireUserInput=false,resolveIntent=localIntent}={})');
const liveClaim = '    attempt=claimOperation(turn,c.name,args);';
transport = replaceOnce(transport, liveClaim, "    const intent=c.name==='alec_local_reflex'?resolveIntent(args.request):null;\n    attempt=claimOperation(turn,intent?.tool??c.name,intent?.args??args);");
const retry = "  state='connecting';current=null;attempts++;emit(";
transport = replaceOnce(transport, retry, "  ++epoch;state='connecting';current=null;attempts++;emit(");
transport = replaceOnce(transport, "És ALEC. Fala português natural e mantém a conversa fluida. Tens ferramentas nativas reais:", "És ALEC. Fala português natural e mantém a conversa fluida. Usa alec_local_reflex para pedidos explícitos de abertura simples, sem repetir com open. Usa alec_mission para missões locais solicitadas e continua a conversar enquanto correm. Só confirma passos verificados. Ao receber ALEC_INTERNAL_MISSION_EVENT, consulta o estado pelo ID e comunica-o sem reexecutar a missão. Tens ferramentas nativas reais:");

for (const file of ['alec-mission-engine.mjs','alec-mission-operations.mjs','alec-live-provider-error.mjs','alec-mission-skills.mjs','alec-intent-context.mjs','alec-demonstration.mjs','alec-installed-apps.mjs','alec-document-mission.mjs','alec-manual-focus.mjs','alec-capability-gaps.mjs','alec-transform-runtime.mjs','alec-transform-skills.mjs','alec-js-repair.mjs','alec-transform-repair.mjs','alec-transform-forge.mjs','alec-transform-sandbox.mjs','alec-evolution-activation-state.mjs']) {
  copyFileSync(new URL('./'+file, import.meta.url), resolve(root, file));
}
copyFileSync(new URL('./alec-document-mission.test.mjs', import.meta.url), resolve(root, 'test/alec-document-mission.test.mjs'));
copyFileSync(new URL('./alec-mission-native.test.mjs', import.meta.url), resolve(root, 'test/alec-mission-native.test.mjs'));
copyFileSync(new URL('./alec-precision-native.test.mjs', import.meta.url), resolve(root, 'test/alec-precision-native.test.mjs'));
const windowsList = "        parameters: z.object({}),\n        execute: async () => formatWindows(await hands('windows')),";
let nativeUpdated = replaceOnce(nativeSource, windowsList, [
  "        parameters: z.object({ structured: z.boolean().optional() }),",
  "        execute: async (args,ctx) => {",
  "          const result = await handsWithSignal(ctx?.signal, 'windows');",
  "          if (!args?.structured) return formatWindows(result);",
  "          if (!Array.isArray(result?.windows)) throw Error('Could not verify available windows.');",
  "          return { windows: result.windows.map(({ id, app, exe }) => ({ id, app, exe })) };",
  "        },",
].join('\n'));
const windowsLaunchSource = /^const WIN_OPEN = "[^\r\n]*";\r?\nlet windowsLaunchTail = Promise\.resolve\(\);\r?\nexport function winOpen[\s\S]*?\r?\n}\r?\n(?=\/\/ run_command's shell)/m;
const legacyLaunch = nativeUpdated.match(windowsLaunchSource)?.[0];
if (!legacyLaunch) throw Error('Expected Windows launch adapter');
nativeUpdated = "import { createWindowsLauncher } from './alec-windows-launch.mjs';\n" +
  replaceOnce(nativeUpdated, legacyLaunch, 'export const winOpen = createWindowsLauncher(run);\n');
nativeUpdated = replaceOnce(nativeUpdated,
  '  if (r.err) return false;\n  for (let i = 0; i < 30; i++) {',
  "  if (r.err && process.platform === 'win32') throw new Error(r.stderr.trim() || 'Windows could not verify the application launch.');\n" +
  '  if (r.err) return false;\n  for (let i = 0; i < 30; i++) {');
nativeUpdated = replaceOnce(nativeUpdated, 'async function launchApp(name, hands) {', 'async function launchApp(name, hands, signal) {');
nativeUpdated = replaceOnce(nativeUpdated, "await winOpen(n, '', undefined, 'app')", "await winOpen(n, '', signal, 'app')");
nativeUpdated = replaceOnce(nativeUpdated, '  for (let i = 0; i < 30; i++) {\n    await new Promise((r) => setTimeout(r, 200));',
  '  for (let i = 0; i < 30; i++) {\n    signal?.throwIfAborted();\n    await new Promise((r) => setTimeout(r, 200));\n    signal?.throwIfAborted();');
nativeUpdated = replaceOnce(nativeUpdated, 'await launchApp(plan.app, scopedHands))', 'await launchApp(plan.app, scopedHands, ctx?.signal))');
copyFileSync(new URL('./alec-windows-launch.mjs', import.meta.url), resolve(root, 'alec-windows-launch.mjs'));
copyFileSync(new URL('./alec-windows-launch.test.mjs', import.meta.url), resolve(root, 'test/alec-windows-launch.test.mjs'));
nativeUpdated = replaceOnce(nativeUpdated, 'if(localFiles?.local())return localFiles.writeFile(expand(at(p)),Buffer.from(content),ctx);', 'if(localFiles?.local()){if(!allowActions())throw Error("permission_revoked");return localFiles.writeFile(expand(at(p)),Buffer.from(content),ctx);}');
nativeUpdated = applyVisionCapture(nativeUpdated);
copyFileSync(new URL('./alec-vision-capture.test.mjs', import.meta.url), resolve(root, 'test/alec-vision-capture.test.mjs'));
copyFileSync(new URL('./alec-mcp-client.mjs', import.meta.url), resolve(root, 'alec-mcp-client.mjs'));
copyFileSync(new URL('./alec-mcp-gateway.mjs', import.meta.url), resolve(root, 'alec-mcp-gateway.mjs'));
copyFileSync(new URL('./alec-mcp-credential.mjs', import.meta.url), resolve(root, 'alec-mcp-credential.mjs'));
copyFileSync(new URL('./alec-native-mcp-server.mjs', import.meta.url), resolve(root, 'alec-native-mcp-server.mjs'));
copyFileSync(new URL('./alec-native-mcp-server.test.mjs', import.meta.url), resolve(root, 'test/alec-native-mcp-server.test.mjs'));
copyFileSync(new URL('./alec-playwright-mcp.mjs', import.meta.url), resolve(root, 'alec-playwright-mcp.mjs'));
mkdirSync(resolve(root, 'acceptance'), { recursive: true });
copyFileSync(new URL('./alec-playwright-mcp.test.mjs', import.meta.url), resolve(root, 'acceptance/alec-playwright-mcp.test.mjs'));
copyFileSync(new URL('./alec-mcp-client.test.mjs', import.meta.url), resolve(root, 'test/alec-mcp-client.test.mjs'));
copyFileSync(new URL('./alec-github-reader.mjs', import.meta.url), resolve(root, 'alec-github-reader.mjs'));
copyFileSync(new URL('./alec-github-work.mjs', import.meta.url), resolve(root, 'alec-github-work.mjs'));
copyFileSync(new URL('./alec-cognitive-profile.mjs', import.meta.url), resolve(root, 'alec-cognitive-profile.mjs'));
// Single source of truth: the cloud project and packaged desktop use the same module.
copyFileSync(new URL('../../../../cloud-intelligence/src/reflection.mjs', import.meta.url), resolve(root,'alec-cloud-reflection.mjs'));
mkdirSync(resolve(root,'alec-cloud'),{recursive:true});
for(const file of ['client.mjs','outbox.mjs','memory-backup.mjs','checkpoint-backup.mjs','desktop-sync.mjs','cloud-recovery-review.mjs','local-cloud-embeddings.mjs','recall-cache.mjs'])
  copyFileSync(new URL('../../../../cloud-intelligence/src/'+file,import.meta.url),resolve(root,'alec-cloud',file));
for(const file of ['alec-conversation-recall','alec-conversation-store','alec-conversation-learning','alec-conversation-association','alec-conversation-consolidation','alec-conversation-embeddings']){
  copyFileSync(new URL('./'+file+'.mjs',import.meta.url),resolve(root,file+'.mjs'));
  const spec=readFileSync(new URL('./'+file+'.test.mjs',import.meta.url),'utf8');
  writeFileSync(resolve(root,'test',file+'.test.mjs'),replaceOnce(spec,"from './"+file+".mjs'","from '../"+file+".mjs'"));
}
copyFileSync(new URL('./alec-unified-intelligence.mjs', import.meta.url), resolve(root, 'alec-unified-intelligence.mjs'));
copyFileSync(new URL('./alec-evolution-boundary.mjs', import.meta.url), resolve(root, 'alec-evolution-boundary.mjs'));
copyFileSync(new URL('./alec-administrative-executor.mjs', import.meta.url), resolve(root, 'alec-administrative-executor.mjs'));
copyFileSync(new URL('./alec-security-journal.mjs', import.meta.url), resolve(root, 'alec-security-journal.mjs'));
for(const file of ['alec-guardian-anchor.mjs','alec-guardian-transport.mjs'])copyFileSync(new URL('./'+file,import.meta.url),resolve(root,file));
writeFileSync(resolve(root,'alec-sandbox-reference.mjs'),'export const sandboxReference=null;\n');
copyFileSync(new URL('./alec-github-reader.test.mjs', import.meta.url), resolve(root, 'test/alec-github-reader.test.mjs'));
copyFileSync(new URL('./alec-memory-live-local.test.mjs', import.meta.url), resolve(root, 'test/alec-memory-live-local.test.mjs'));

// Conversational consent bridges only existing local native permission prompts.
source = "import { createConversationalApproval, nativeActionSetting, applyNativeActionSetting, requestNativeActionSetting } from './alec-conversational-approval.mjs';\n" + source;
source = replaceOnce(source, "function showAsk(opts, signal) {", "const alecApprovalBroker=createConversationalApproval();\nlet alecApprovalTurn=0,alecApprovalInput='',alecApprovalCollecting=false,alecApprovalEcho=false;\nfunction alecApprovalScope(){return alecLiveLocked?'live:'+alecLiveGeneration:'normal';}\nfunction alecApprovalAllowed(){return !alecContext.getStore()&&!update.installing&&!onboarding&&!intro;}\nlet alecNativeSettingBusy=false;\nconst alecPermissionActionLabels=Object.freeze({open:'abrir aplicação, ficheiro ou página',write_file:'alterar um ficheiro',run_command:'executar um comando',act_in_app:'interagir com uma aplicação',window_control:'controlar uma janela'});\nasync function alecVerifyNativeActionSetting(value){\n try{return JSON.parse(await fs.readFile(CONFIG_PATH,'utf8')).allowActions===value;}catch{return false;}\n}\nasync function alecRequestNativeActionPermission(name,args,ctx){\n const scope=alecApprovalScope(),signal=ctx?.signal;\n const allowed=()=>Object.hasOwn(alecPermissionActionLabels,name)&&process.platform==='win32'&&alecApprovalAllowed()&&scope===alecApprovalScope()&&!signal?.aborted&&!alecUnifiedTask;\n if(!allowed()||alecNativeSettingBusy)return false;\n if(config.allowActions===true)return true;\n alecNativeSettingBusy=true;\n const correlation=alecLiveUUID();\n try{\n  return await requestNativeActionSetting({allowed,signal,\n   confirm:async()=>isYes(await ask({placeholder:'Para '+alecPermissionActionLabels[name]+', as operações nativas estão desactivadas. Autorizas activá-las de forma persistente (incluindo edição de ficheiros e execução de comandos)? As verificações específicas de cada operação mantêm-se.',choices:['Allow',\"Don't allow\"]},signal)),\n   activate:()=>applyNativeActionSetting({enabled:true,allowed,config,\n    apply:value=>{config.allowActions=value;agents.setAllow(value);agentStale=true;},\n    persist:()=>saveConfig(),verify:alecVerifyNativeActionSetting,audit:outcome=>alecSecurityJournal().append({action:'panel_configuration',resource:'native_actions_preflight:'+name,correlation,outcome})})\n  });\n }finally{alecNativeSettingBusy=false;menu();panel();}\n}\nfunction alecApprovalConsume(text,source,id,turn=0){\n if(!alecApprovalAllowed())return false;\n const scope=alecApprovalScope();\n if(alecApprovalBroker.consume(text,{scope,source,id,turn}))return true;\n if(id!==undefined||alecApprovalBroker.has(scope)||!['local_voice','local_text','live_voice'].includes(source))return false;\n const enabled=nativeActionSetting(text);\n if(enabled===null)return false;\n if(alecNativeSettingBusy){panelNote('A configuração de operações nativas está a ser actualizada.');return true;}\n alecNativeSettingBusy=true;\n const correlation=alecLiveUUID();\n void applyNativeActionSetting({enabled,config,\n  allowed:()=>alecApprovalAllowed()&&scope===alecApprovalScope(),\n  apply:value=>{config.allowActions=value;agents.setAllow(value);agentStale=true;},\n  persist:()=>saveConfig(),verify:alecVerifyNativeActionSetting,\n  audit:outcome=>alecSecurityJournal().append({action:'panel_configuration',resource:'native_actions_conversational',correlation,outcome})\n }).then(receipt=>{\n  const message=receipt.ok?(receipt.enabled?'Operações nativas activadas.':'Operações nativas desactivadas.'):'Não foi possível confirmar a configuração das operações nativas.';\n  panelNote(message,!receipt.ok);menu();panel();\n  if(alecLiveLocked&&scope===alecApprovalScope())alecLiveSession?.text('ALEC_INTERNAL_SETTINGS_RECEIPT: '+message+' Comunica apenas este resultado real.');\n  else if(!alecLiveLocked) say(message,receipt.ok?'happy':'concerned');\n }).catch(()=>panelNote('Configuração de operações nativas por verificar.',true)).finally(()=>{alecNativeSettingBusy=false;});\n return true;\n}\nfunction alecApprovalLiveEvent(event){\n if(event.type==='interrupt'||event.type==='context_reset'||event.type==='reconnecting'){\n  if(event.type!=='interrupt')alecApprovalBroker.clear();\n  alecApprovalInput='';alecApprovalCollecting=false;alecApprovalEcho=false;return;\n }\n if(event.type==='input'){\n  if(!alecApprovalCollecting){alecApprovalTurn++;alecApprovalInput='';alecApprovalCollecting=true;alecApprovalEcho=alecLivePlayback;}\n  const chunk=String(event.text??'');\n  alecApprovalInput=(chunk.startsWith(alecApprovalInput)&&alecApprovalInput?chunk:alecApprovalInput+chunk).slice(0,1000);\n  if(event.final===true&&!alecApprovalEcho&&!alecLivePlayback){if(alecApprovalConsume(alecApprovalInput,'live_voice',undefined,alecApprovalTurn))alecApprovalInput='';}\n }\n if(event.type==='turn_complete'){\n  if(alecApprovalCollecting&&!alecApprovalEcho&&!alecLivePlayback)alecApprovalConsume(alecApprovalInput,'live_voice',undefined,alecApprovalTurn);\n  alecApprovalInput='';alecApprovalCollecting=false;alecApprovalEcho=false;\n }\n}\nfunction showAsk(opts, signal) {");
source = replaceOnce(source, "    pending.set(id, resolve);\n    // Another route finished first (e.g. the OAuth callback server): close the input bubble.\n    signal?.addEventListener('abort', () => { pending.delete(id); to({ kind: 'cancel_ask', id }); resolve(null); }, { once: true });", "    const finish=value=>{alecApprovalBroker.close(id);pending.delete(id);resolve(value);};\n    pending.set(id,finish);\n    if(alecApprovalAllowed()&&alecApprovalBroker.open({id,choices:opts.choices,scope:alecApprovalScope(),turn:alecApprovalTurn,signal,settle:(value,decision,source)=>{logLine('alec_conversation_permission',{decision,source});to({kind:'cancel_ask',id});finish(value);}})){\n      panelNote('Autorização pendente: '+String(opts.placeholder??'').slice(0,350)+' — podes responder por voz ou texto.');\n    }\n    signal?.addEventListener('abort', () => { to({ kind: 'cancel_ask', id }); finish(null); }, { once: true });");
source = replaceOnce(source, "else if (m.type === 'answer') { pending.get(m.id)?.(m.text ?? null); pending.delete(m.id); }", "else if (m.type === 'answer') { if(typeof m.id!=='string'||!alecApprovalConsume(m.text,'local_text',m.id)){pending.get(m.id)?.(m.text ?? null);pending.delete(m.id);} }");
// The 0.8.5 voice path already preserves the running request on listening; do not reintroduce an interrupt.
source = replaceOnce(source, "async function onSpoken(text, area) {", "async function onSpoken(text, area) {\n  if(!area?.file&&alecApprovalConsume(text,'local_voice'))return;");
source = replaceOnce(source, "if (text?.trim()) enqueue(text.trim(), { interrupt });", "if (text?.trim()&&!alecApprovalConsume(text,'local_text')) enqueue(text.trim(), { interrupt });");
source = replaceOnce(source, "    alecLiveTranscript?.event(event);", "    alecApprovalLiveEvent(event);\n    alecLiveTranscript?.event(event);");
source = replaceOnce(source, "function alecRestoreLocal(reason='stopped'){", "function alecRestoreLocal(reason='stopped'){\n alecApprovalBroker.clear();alecApprovalInput='';alecApprovalCollecting=false;alecApprovalEcho=false;");
transport = replaceOnce(transport, "emit({type:'input',text:c.inputTranscription.text.slice(0,8000)});", "emit({type:'input',text:c.inputTranscription.text.slice(0,8000),final:c.inputTranscription.finished===true});");
source = replaceOnce(source, "function alecLiveTyped(text){", "function alecLiveTyped(text){\n if(alecApprovalConsume(text,'local_text'))return true;");
// The host callback is shared by the outer transport and inner native registry.
source = replaceOnce(source, 'createLiveCore({registry:alecSharedTools,nativePolicy:true,', 'createLiveCore({registry:alecSharedTools,requestActions:alecRequestNativeActionPermission,nativePolicy:true,');
source = replaceOnce(source, 'createReliableRegistry({registry:raw,allowed:()=>!!config.allowActions,', 'createReliableRegistry({registry:raw,requestActions:alecRequestNativeActionPermission,allowed:()=>!!config.allowActions,');
copyFileSync(new URL('./alec-conversational-approval.mjs',import.meta.url),resolve(root,'alec-conversational-approval.mjs'));
copyFileSync(new URL('./alec-conversational-approval.test.mjs',import.meta.url),resolve(root,'test/alec-conversational-approval.test.mjs'));
// Issue #9: fixed, non-user, no-tool Live announcements on the existing socket.
// Suppress input transcription during the announcement; an interruption ends it.
// Never carry a previous objective's authority into an autonomous announcement.
transport = replaceOnce(transport, "const socketCalls=new Set();", "const socketCalls=new Set();let monitorActive=false;");
transport = replaceOnce(transport, "if(c?.interrupted){actions?.endVoiceTurn?.();emit({type:'interrupt'});}", "const wasMonitor=monitorActive;if(c?.interrupted){monitorActive=false;actions?.endVoiceTurn?.();emit({type:'interrupt'});}");
transport = replaceOnce(transport, "if(typeof c?.inputTranscription?.text==='string'&&c.inputTranscription.text.trim()){", "if(!wasMonitor&&typeof c?.inputTranscription?.text==='string'&&c.inputTranscription.text.trim()){");
transport = replaceOnce(transport, "   if(actions.nativeDirect){", "   if(wasMonitor){\n    send({toolResponse:{functionResponses:calls.map(c=>({id:c.id,name:c.name,response:{error:'monitor_notice_no_tools',status:'blocked'}}))}});\n   }else if(actions.nativeDirect){");
transport = replaceOnce(transport, "if(c.turnComplete){actions?.endVoiceTurn?.();emit({type:'turn_complete'});}", "if(c.turnComplete){monitorActive=false;actions?.endVoiceTurn?.();emit({type:'turn_complete'});}");
transport = replaceOnce(transport, "text(value){if(state!=='ready'", `announceMonitor(kind){
   if(state!=='ready'||monitorActive||!actions?.nativeDirect||actions.pending||typeof actions.suspendObjective!=='function'||!['cpu','ram'].includes(kind))return false;
   const message=kind==='cpu'?'O processador tem estado sob carga elevada. Consulta o diagnóstico.':'A memória RAM tem estado sob carga elevada. Consulta o diagnóstico.';
   if(!send({realtimeInput:{text:'ALEC_INTERNAL_MONITOR_NOTICE: comunica apenas este aviso, sem ferramentas nem perguntas: '+message}}))return false;
   actions.suspendObjective();monitorActive=true;return true;
  },text(value){if(monitorActive||state!=='ready'`);
transport = replaceOnce(transport, "text:value=>state==='ready'&&!!current?.text(value),", "announceMonitor:kind=>state==='ready'&&!!current?.announceMonitor(kind),text:value=>state==='ready'&&!!current?.text(value),");
transport = replaceOnce(transport, " function endVoiceTurn(){voiceTurn=false;}", " function endVoiceTurn(){voiceTurn=false;}\n function suspendObjective(){hasUserInput=false;voiceTurn=false;resetObjective();}");
transport = replaceOnce(transport, "cancelCalls,beginObjective,noteVoiceInput,endVoiceTurn,", "cancelCalls,beginObjective,noteVoiceInput,endVoiceTurn,suspendObjective,");
source = replaceOnce(source, "turnWords=(turnWords+event.text).slice(-8000);", "turnWords=(alecLiveTranscript?.currentUserText??turnWords).slice(-8000);");

for (const [file, content] of [[side,source],[live,transport],[panel,dashboard],[rust,shell],[native,nativeUpdated]]) writeFileSync(file,content);

const isolatedRuntime=resolve(root,'../sandbox-runtime');
mkdirSync(isolatedRuntime,{recursive:true});
for(const file of ['alec-transform-worker.mjs','alec-transform-runtime.mjs'])
  copyFileSync(new URL('./'+file,import.meta.url),resolve(isolatedRuntime,file));
// Native host anchors the bundle and Node bytes independently from JavaScript.
const nativeRoot=resolve(root,'../src-tauri');
const cargoPath=resolve(nativeRoot,'Cargo.toml');
let cargo=readFileSync(cargoPath,'utf8');
cargo=replaceOnce(cargo,'[build-dependencies]\n','[build-dependencies]\nsha2 = "=0.10.9"\n');
cargo=replaceOnce(cargo,'[dependencies]\n','[dependencies]\nsha2 = "=0.10.9"\n');
writeFileSync(cargoPath,cargo);
const lockPath=resolve(nativeRoot,'Cargo.lock');
let lock=readFileSync(lockPath,'utf8');
const lockMatch=lock.match(/\[\[package\]\]\nname = "roamies"\nversion = "[^"]+"\ndependencies = \[\n[\s\S]*?\n\]/u);
if(!lockMatch||lockMatch[0].includes('"sha2 0.10.9"'))throw Error('Unexpected native lock root package');
lock=replaceOnce(lock,lockMatch[0],lockMatch[0].replace(' "serde_json",',' "serde_json",\n "sha2 0.10.9",'));
writeFileSync(lockPath,lock);
const buildRust=resolve(nativeRoot,'build.rs');
let buildSource=readFileSync(buildRust,'utf8');
buildSource=replaceOnce(buildSource,'fn main() {','fn main() {\n    alec_pin_trust_reference();');
buildSource+='\n'+readFileSync(new URL('./alec-trust-build.inc',import.meta.url),'utf8');
writeFileSync(buildRust,buildSource);
const launchRust=resolve(nativeRoot,'src/sidecar.rs');
let launch=readFileSync(launchRust,'utf8');
// Windows uses only the actual installed, independently pinned components.
// A missing executable or sidekick can now be restored before lookup.
launch=replaceOnce(launch,'pub(crate) fn spawn_sidecar(app: &AppHandle) {',[
  'pub(crate) fn spawn_sidecar(app: &AppHandle) {',
  '    #[cfg(windows)]',
  '    let (node,script,_alec_runtime_guard) = match (|| -> std::io::Result<_> {',
  '        let exe=std::env::current_exe()?;',
  '        let root=exe.parent().ok_or_else(||std::io::Error::new(std::io::ErrorKind::InvalidData,"missing ALEC root"))?;',
  '        let guard=crate::alec_native_trust::recover_installed_runtime(root)?;',
  '        Ok((root.join("roamies-node.exe"),root.join("sidecar").join("sidekick.mjs"),guard))',
  '    })(){',
  '        Ok(runtime)=>runtime,',
  '        Err(_)=>{fallback_menu(app,"ALEC: recuperação do runtime bloqueada. Reinstala a versão verificada.");return;}',
  '    };',
].join('\n'));
launch=replaceOnce(launch,'    let Some(node) = find_node() else {','    #[cfg(not(windows))]\n    let Some(node) = find_node() else {');
launch=replaceOnce(launch,'    let Some(script) = sidecar_script(app) else {','    #[cfg(not(windows))]\n    let Some(script) = sidecar_script(app) else {');
// Recovery guard replaces the old verification-only startup gate.
launch=replaceOnce(launch,'    let mut child = match cmd.spawn() {',[
  '    #[cfg(windows)]',
  '    if crate::alec_native_trust::configure_guardian_command(&mut cmd).is_err(){',
  '        fallback_menu(app,"ALEC: política Guardian inválida. Contacta o administrador.");return;',
  '    }',
  '    let mut child = match cmd.spawn() {',
].join('\n'));
writeFileSync(launchRust,launch);
let mainRust=readFileSync(rust,'utf8');
mainRust=replaceOnce(mainRust,'mod sidecar;','mod sidecar;\n#[cfg(windows)]\nmod alec_native_trust;');
mainRust=replaceOnce(mainRust,'fn main() {',[
  'fn main() {',
  '    #[cfg(windows)]',
  '    if std::env::args_os().nth(1).as_deref()==Some(std::ffi::OsStr::new("--alec-runtime-recovery-check")){',
  '        std::process::exit(alec_native_trust::installed_runtime_recovery_probe());',
  '    }',
  '    #[cfg(windows)]',
  '    if std::env::args_os().nth(1).as_deref()==Some(std::ffi::OsStr::new("--alec-guardian-policy-check")){',
  '        std::process::exit(alec_native_trust::guardian_policy_probe());',
  '    }',
].join('\n'));
writeFileSync(rust,mainRust);
copyFileSync(new URL('./alec-native-trust.rs',import.meta.url),resolve(nativeRoot,'src/alec_native_trust.rs'));
const sandboxConfigPath=resolve(root,'../src-tauri/tauri.conf.json');
const sandboxConfig=JSON.parse(readFileSync(sandboxConfigPath,'utf8'));
if(!sandboxConfig.bundle?.resources||Array.isArray(sandboxConfig.bundle.resources))throw Error('Expected resource mapping');
sandboxConfig.bundle.resources['../sandbox-runtime/']='sandbox-runtime/';
const recoveryRuntime=resolve(root,'../recovery-runtime');
mkdirSync(recoveryRuntime,{recursive:true});
writeFileSync(resolve(recoveryRuntime,'README.txt'),'Exact build-pinned recovery payload; generated by native build.rs.\n');
sandboxConfig.bundle.resources['../recovery-runtime/']='recovery-runtime/';
// Package an explicit administrative provisioner; never elevate silently.
const guardianRuntime=resolve(root,'../guardian-runtime');
mkdirSync(resolve(guardianRuntime,'guardian'),{recursive:true});
for(const file of ['alec-guardian-anchor.mjs','alec-guardian-transport.mjs','alec-guardian-server.mjs','alec-security-journal.mjs','guardian/AlecGuardianService.cs','guardian/Initialize-Guardian.mjs','guardian/Install-AlecGuardian.ps1','guardian/README.md'])
  copyFileSync(new URL('./'+file,import.meta.url),resolve(guardianRuntime,file));
// Build.rs replaces this marker with hashes of actual engineering resources.
writeFileSync(resolve(guardianRuntime,'guardian-manifest.json'),'{}\n');
sandboxConfig.bundle.resources['../guardian-runtime/']='guardian-runtime/';
writeFileSync(sandboxConfigPath,JSON.stringify(sandboxConfig,null,2)+'\n');
