import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createTurnEvidence,planProviderHandoff,resolveProviderHandoff,localMissionStatusRequest,localMissionStatus,localCognitiveStatusRequest,localCognitiveStatus,localAutoHealStatusRequest,localAutoHealStatus,adaptNormalToolResults} from './alec-unified-intelligence.mjs';
import {createMissionEngine} from './alec-mission-engine.mjs';
import {mkdtempSync,rmSync,writeFileSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
const route=(provider,model,slot)=>({provider,model,slot,spec:provider+':'+model});
const a=route('provider-a','main','default'),b=route('provider-b','backup','backup1'),c=route('local','chat-only','backup2');
const env=()=>({enabled:true,evidence:createTurnEvidence(),kind:'limit',current:a,defaultRoute:a,chain:[a,b,c],sessionId:'local-session',available:r=>r!==c,limited:r=>r===a,now:1000});
test('selects only an approved capable alternative, at most once, and pins the route',()=>{
 const x=env(),t=planProviderHandoff(x);assert.equal(t.target,b.spec);
 assert.equal(resolveProviderHandoff(t,x),b);
 for(const patch of [{enabled:false},{retryCount:1},{aborted:true},{unsafe:true},{kind:'unknown'},{chain:[a,c]},{available:()=>false}])assert.equal(planProviderHandoff({...x,...patch}),null);
 for(const patch of [{enabled:false},{sessionId:'another'},{defaultRoute:b},{now:61001},{chain:[a,c]},{available:()=>false},{limited:()=>true},{unsafe:true}])assert.equal(resolveProviderHandoff(t,{...x,...patch}),null);
});
test('no replay after text, completed model turn, tool arguments, tool dispatch or result',()=>{
 for(const type of ['text_delta','turn_end','toolcall_delta','tool_call_start','tool_call_end']){
  const x=env();x.evidence.observe({type});assert.equal(planProviderHandoff(x),null,type);
 }
});
test('local mission status parses only explicit requests and never claims fresh external verification',()=>{
 assert.equal(localMissionStatusRequest('Estado das missões?'),true);
 assert.equal(localMissionStatusRequest('Abre as missões e executa tudo'),false);
 assert.match(localMissionStatus([{state:'paused',steps:[{state:'uncertain'}]}]),/1 passos por confirmar/);
 assert.match(localMissionStatus([]),/0 no histórico/);
 assert.throws(()=>localMissionStatus([{state:'invented',steps:[]}]),/unavailable/);
});
test('real local file mission resumes from persisted checkpoint without any provider adapter',async t=>{
 const root=mkdtempSync(join(tmpdir(),'alec-offline-mission-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const input=join(root,'fixture.txt'),file=join(root,'mission.json');writeFileSync(input,'verified');
 let calls=0;const options={file,authorize:()=>true,operations:{verify_text_file:{effect:false,normalize:a=>({expected:a.expected}),verify:async a=>{calls++;return readFileSync(input,'utf8')===a.expected;}}}};
 let engine=createMissionEngine(options);
 const m=engine.create('Local file',[{id:'one',operation:'verify_text_file',args:{expected:'verified'},dependsOn:[]}]);
 await engine.start(m.id).finished;assert.equal(calls,1);
 engine=createMissionEngine(options);assert.match(localMissionStatus(engine.list()),/1 concluídas/);assert.equal(calls,1);
});


test('provider handoff invalidates a changed configured chain without dispatching any operation',()=>{
 const x=env(),ticket=planProviderHandoff(x);
 assert.equal(resolveProviderHandoff(ticket,{...x,chain:[a,c,b]}),null);
 assert.equal(resolveProviderHandoff(ticket,{...x,chain:[a,b]}),null);
 assert.equal(resolveProviderHandoff(ticket,x),b);
});
test('local cognitive status is explicit, aggregate-only and advises reconciliation rather than replay',()=>{
 assert.equal(localCognitiveStatusRequest('O que aprendeste com as missões?'),true);
 assert.equal(localCognitiveStatusRequest('Repete tudo e mostra o estado cognitivo'),false);
 const view={available:true,version:1,identity:{name:'ALEC',id:'PRIVATE_ID'},policy:{learn:true},
  lessons:[{operation:'verify_text_file',verified:1,failed:2,uncertain:1}],episodes:[{goal:'PRIVATE_GOAL'}],sourceAvailability:{missions:true}};
 const result=localCognitiveStatus(view);
 assert.match(result,/1 verificações, 2 falhas e 1 efeitos incertos/);
 assert.match(result,/Reconciliar/);
 assert.ok(!result.includes('PRIVATE')&&!result.includes('verify_text_file'));
 assert.throws(()=>localCognitiveStatus({...view,available:false}),/unavailable/);
});

test('local Auto-Heal status requires observed monitoring and never claims general repair',()=>{
 for(const text of ['O Auto-Heal está a funcionar?','Estado do auto heal','Auto-heal status'])assert.equal(localAutoHealStatusRequest(text),true);
 assert.equal(localAutoHealStatusRequest('Activa o Auto-Heal e corrige tudo'),false);
 const view={scope:'approved_restricted_data_programs',generalCodeRepair:false,enabled:true,configured:1,active:1,unavailable:0,authorized:true,auditAvailable:true,sandboxIntegrity:true,dispatchEnabled:true,monitor:{running:true,last:{status:'blocked'},lastFailure:{reason:'sandbox_unavailable',id:'PRIVATE_ID'}},state:'monitoring'};
 const result=localAutoHealStatus(view);
 assert.match(result,/monitorização activa/);assert.match(result,/sandbox indisponível/);assert.match(result,/não está implementada integralmente/);assert.ok(!result.includes('PRIVATE_ID'));
 assert.throws(()=>localAutoHealStatus({...view,monitor:{running:false}}),/unavailable/);
 assert.match(localAutoHealStatus({...view,configured:0,active:0,state:'no_approved_contracts',monitor:null}),/sem contratos autorizados/);
});


test('local status accepts the integrated runtime shape without claiming inactive modules are active',()=>{
 const ids=['mission_health','cognitive_health','skill_health'];
 const modules=ids.map(id=>({id,state:'initializing',digest:null}));
 const view={scope:'approved_restricted_data_programs_and_javascript_modules',generalCodeRepair:false,enabled:true,configured:0,active:0,unavailable:0,authorized:true,auditAvailable:true,sandboxIntegrity:true,dispatchEnabled:true,monitor:null,state:'initializing',javascriptModules:{configured:3,active:0,unavailable:0,state:'initializing',modules,monitor:{running:true,pendingFaults:3}}};
 assert.match(localAutoHealStatus(view),/0 activos/);assert.match(localAutoHealStatus(view),/cognitive_health: por inicializar/);
 const suspended={...view,state:'suspended',javascriptModules:{...view.javascriptModules,state:'suspended',unavailable:3,modules:ids.map(id=>({id,state:'suspended',digest:null}))}};
 assert.match(localAutoHealStatus(suspended),/3 indisponíveis/);assert.match(localAutoHealStatus(suspended),/cognitive_health: suspenso/);
 const ready={...view,state:'monitoring',javascriptModules:{...view.javascriptModules,state:'monitoring',active:3,modules:ids.map(id=>({id,state:'active',digest:'a'.repeat(64)}))}};
 assert.match(localAutoHealStatus(ready),/3 activos/);assert.match(localAutoHealStatus(ready),/Sandbox \(integridade\): verificada/);assert.match(localAutoHealStatus(ready),/skill_health: activo/);
 assert.throws(()=>localAutoHealStatus({...ready,sandboxIntegrity:false}),/unavailable/);
 assert.throws(()=>localAutoHealStatus({...ready,javascriptModules:{...ready.javascriptModules,active:2}}),/unavailable/);
 assert.equal(localAutoHealStatusRequest('Apresenta o estado real do Auto-Heal.'),true);
 assert.equal(localAutoHealStatusRequest('Apresenta o estado real do Auto-Heal e altera o código'),false);
});


test('Normal conversation tool envelope preserves structured receipts, errors and original blocks',async()=>{
 const receipt={status:'observed',module:'cognitive_health',counts:{verified:2},digest:'a'.repeat(64)};
 const pending={status:'pending',reason:'js_repair_not_active'};
 const image={content:[{type:'text',text:'screenshot'},{type:'image',mediaType:'image/jpeg',data:'abc'}]};
 const args={action:'status'},ctx={signal:new AbortController().signal,toolCallId:'normal'};
 let calls=0;
 const original={name:'alec_js_repair',parameters:{},execute:async(a,c)=>{calls++;assert.equal(a,args);assert.equal(c,ctx);return receipt;}};
 const [tool]=adaptNormalToolResults([original]);
 const result=await tool.execute(args,ctx);
 assert.equal(calls,1);assert.equal(tool.name,original.name);assert.equal(tool.parameters,original.parameters);
 assert.deepEqual(JSON.parse(result.content.map(b=>b.text).join('')),receipt);
 assert.equal(await original.execute(args,ctx),receipt);
 const run=async value=>adaptNormalToolResults([{execute:async()=>value}])[0].execute();
 assert.deepEqual(JSON.parse((await run(pending)).content[0].text),pending);
 assert.equal(await run(image),image);
 assert.equal(await run('plain'), 'plain');
 assert.equal((await run({success:false,reason:'blocked'})).isError,true);
 await assert.rejects(run(undefined),/normal_tool_result_invalid/);
 await assert.rejects(run({content:undefined}),/normal_tool_result_invalid/);
 await assert.rejects(adaptNormalToolResults([{execute:async()=>{throw Error('permission_revoked');}}])[0].execute(),/permission_revoked/);
});
