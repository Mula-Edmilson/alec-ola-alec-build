import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { test } from 'node:test';
import { z } from 'zod';
import { createTools } from '../tools.mjs';
import { createDirectLiveActions, createLiveCore, createReliableRegistry, createResilientLiveSession, createLiveSession, operationEvidence } from '../alec-live-transport.mjs';
import { observeManualFocus } from '../alec-manual-focus.mjs';
import { createCapabilityGaps } from '../alec-capability-gaps.mjs';
import { createApplicationCatalog } from '../alec-installed-apps.mjs';
import { createDemonstrationRecorder } from '../alec-demonstration.mjs';
import { createIntentContext } from '../alec-intent-context.mjs';
import { createMissionSkills } from '../alec-mission-skills.mjs';
import { createTransformSkills, readTransformContracts } from '../alec-transform-skills.mjs';
import { createJavaScriptRepair, provisionJavaScriptContracts, readMissionHealth, readCognitiveHealth, readSkillHealth, isBuildOwnedJavaScript, BUILTIN_MISSION_HEALTH } from '../alec-js-repair.mjs';
import { transformMaintenanceEnabled, createTransformMaintenance } from '../alec-transform-repair.mjs';
import { localAutoHealStatus, adaptNormalToolResults } from '../alec-unified-intelligence.mjs';
import { createMissionEngine } from '../alec-mission-engine.mjs';
import { createScopedApproval, mediateCognitiveTools } from '../alec-evolution-boundary.mjs';
import { createSecurityJournal } from '../alec-security-journal.mjs';
import { createAdministrativeExecutor } from '../alec-administrative-executor.mjs';
import { createTrust } from '../alec-trust.mjs';
import { compileTransform } from '../alec-transform-runtime.mjs';
import { createPersistentCognitiveProfile } from '../alec-cognitive-profile.mjs';
import { createMissionOperations } from '../alec-mission-operations.mjs';
import { localIntent, localIntentMessage, runLocalIntent } from '../alec-local-intent.mjs';

test('same mission verifies a real local file through the Normal and Live native registries', { skip: process.platform !== 'win32' }, async () => {
  const root = await mkdtemp(path.join(os.homedir(), 'alec-mission-e2e-'));
  try {
    const file = path.join(root, 'evidence.txt');
    const text = 'ALEC native filesystem verification';
    await writeFile(file, text);
    const sha256 = createHash('sha256').update(text).digest('hex');
    const generated = await readFile(new URL('../sidekick.mjs', import.meta.url), 'utf8');
    const begin = generated.indexOf('let alecMissionStore, alecCognitiveTools, alecMissionSkillStore, alecIntentStore;');
    const end = generated.indexOf('async function alecExtensionPermission', begin);
    assert.ok(begin >= 0 && end > begin);
    assert.ok(generated.includes('tools: textChat ? [] : adaptNormalToolResults(alecSharedTools()),'));
    const { tools } = createTools({ allowActions: () => true, skipAllow: () => true,
      workdir: root, userName: 'fixture', ui: () => {}, ask: async () => 'Allow', openUrl: () => {},
      onCommitments: () => {}, showList: () => {}, fmtWhen: () => '', commitmentsText: () => '' });
    let pauseAfterRead = null;
    const readTool = tools.find(tool => tool.name === 'read_file');
    const nativeRead = readTool.execute;
    readTool.execute = async (args, ctx) => {
      const result = await nativeRead(args, ctx);
      if (pauseAfterRead?.path === args.path) {
        const { entered, release } = pauseAfterRead;
        pauseAfterRead = null;
        entered.resolve();
        await release.promise;
      }
      return result;
    };
    const fixture=(input,expected)=>({input:JSON.stringify([{name:input}]),expected:JSON.stringify([{name:expected}])});
    const contractsFile=path.join(root,'transform-contracts.json');
    await writeFile(contractsFile,JSON.stringify({version:1,contracts:[{id:'clean',training:[fixture(' Ana ','ANA'),fixture(' b ','B')],gate:[fixture(' c ','C'),fixture('d ','D')],trial:[fixture(' é ','É'),fixture(' f ','F')]}]}));
    const expose = vm.runInThisContext('(scope) => { const { process, alecContext, config, update, alecPath, CONFIG_PATH, z, createSecurityJournal, createAdministrativeExecutor, createInstalledSandbox, createScopedApproval, mediateCognitiveTools, createWindowsTransformSandbox, sandboxReference, alecTrust, alecLocalOrigin, createPersistentCognitiveProfile, alecMemory, createMissionEngine, createMissionOperations, createMissionSkills, createIntentContext, createDemonstrationRecorder, createApplicationCatalog, createCapabilityGaps, createTransformSkills, readTransformContracts, createJavaScriptRepair, provisionJavaScriptContracts, readMissionHealth, readCognitiveHealth, readSkillHealth, isBuildOwnedJavaScript, transformMaintenanceEnabled, createTransformMaintenance, logLine, observeManualFocus, operationEvidence, alecSharedTools, panel, panelNote, alecExtensionPermission, localIntent, localIntentMessage, runLocalIntent } = scope; ' +
      generated.slice(begin, end) + '\nreturn { alecCognitiveToolList, alecMissions, alecMissionSkills, alecPlanDocumentSummary, alecCognitiveProfile }; }');
    const reservedConfirmations=[],missionDiagnostics=[];
    let denyReserved=false;
    const scope = { process: {platform:process.platform,execPath:process.execPath,env:{ALEC_TRANSFORM_CONTRACTS_FILE:contractsFile,ALEC_TRANSFORM_MODEL_FORGE:'1'}}, alecContext: { getStore: () => undefined }, config: { allowActions: true },
      update: { installing: false }, alecPath: path, CONFIG_PATH: path.join(root, 'config.json'), z,
      // Explicit controlled isolation adapter in the extracted registry test only.
      // Actual OS isolation is independently required by the standard-user workflow.
      createInstalledSandbox:()=>({check:()=>true,sandbox:{async verify(source,inputs){const p=compileTransform(source);return {digest:p.digest,outputs:inputs.map(i=>p.run(i))};},async verifyCode(source,inputs){return {digest:createHash('sha256').update(source).digest('hex'),outputs:inputs.map(input=>({ok:true,value:new vm.Script('JSON.stringify(('+source+')(JSON.parse('+JSON.stringify(input)+')))').runInNewContext(Object.create(null),{timeout:100,contextCodeGeneration:{strings:false,wasm:false}})}))};}}}),
      createSecurityJournal, createAdministrativeExecutor, createScopedApproval, mediateCognitiveTools, createWindowsTransformSandbox:()=>{throw Error('not used in controlled registry test');}, sandboxReference:null,
      alecTrust:createTrust(),alecLocalOrigin:{kind:'desktop',id:'local',verified:true},
      createPersistentCognitiveProfile, alecMemory:()=>({snapshot:()=>({cloud:true,entries:[]})}),
      createMissionEngine, createMissionOperations, createMissionSkills, createIntentContext, createDemonstrationRecorder, createApplicationCatalog, createCapabilityGaps, observeManualFocus, operationEvidence, localIntent, localIntentMessage, runLocalIntent,
      createTransformSkills, readTransformContracts, createJavaScriptRepair, provisionJavaScriptContracts, readMissionHealth, readCognitiveHealth, readSkillHealth, isBuildOwnedJavaScript, transformMaintenanceEnabled, createTransformMaintenance, logLine:(kind,entry)=>{if(kind==='mission_diagnostic')missionDiagnostics.push(entry);}, panel: () => {}, panelNote: () => {}, alecExtensionPermission: async (label,args,signal,reserved) => {if(reserved){reservedConfirmations.push({label,args});if(denyReserved)throw Error('fixture_reserved_denied');}},
      alecSharedTools: () => wrapped.tools() };
    const { alecCognitiveToolList, alecMissions, alecMissionSkills, alecPlanDocumentSummary, alecCognitiveProfile } = expose(scope);
    alecCognitiveProfile().setPolicy({learn:true,share:true});
    const summaryInput = path.join(root, 'Report.xlsx');
    const summaryOutput = path.join(root, 'Review.docx');
    const summary = alecPlanDocumentSummary(summaryInput, summaryOutput, true);
    assert.equal(summary.goal, 'Resumo de Report.xlsx');
    assert.deepEqual(summary.steps.map(step => step.operation),
      ['locate_office', 'analyze_office', 'create_word_summary', 'open_word_review']);
    assert.equal(alecMissions().create(summary.goal, summary.steps).state, 'ready');
    assert.throws(() => alecPlanDocumentSummary(summaryInput, summaryInput, false), /destination/);
    assert.throws(() => alecPlanDocumentSummary('relative.pdf', summaryOutput, false), /source/);
    const wrapped = createReliableRegistry({ registry: () => [...tools, ...alecCognitiveToolList()] });
    const normal = wrapped.tools().find(tool => tool.name === 'alec_mission');
    const ctx = { signal: new AbortController().signal, toolCallId: 'normal-1' };
    // Verify that the shared tool schema preserves the exact GitHub file commit in both modes.
    const exactCommit='a'.repeat(40);
    const gitMission={action:'create',goal:'Verify scoped GitHub file',steps:[{id:'github',operation:'verify_github_mcp_file',args:{repository:'owner/repo',path:'README.md',commit:exactCommit,sha256:'b'.repeat(64)},dependsOn:[]}]};
    assert.equal(normal.parameters.parse(gitMission).steps[0].args.commit,exactCommit);
    assert.ok(z.toJSONSchema(normal.parameters).properties.steps.items.properties.args.properties.commit);
    const missionArgs = {
      action: 'create', goal: 'Verify the native text fixture',
      steps: [{ id: 'verify', operation: 'verify_text_file', args: { path: file, sha256 }, dependsOn: [] }],
    };
    const normalCreated = await normal.execute(missionArgs, ctx);
    await normal.execute({ action: 'start', id: normalCreated.mission.id }, ctx);

    const core = createLiveCore({ registry: wrapped.tools, nativePolicy: true, schema: t => z.toJSONSchema(t.parameters) });
    const live = createDirectLiveActions({ core, authorize: () => true });
    try {
      // Exercise the real administrative status path through both generated
      // registries, not a stub; maintenance effects are tested separately.
      const admin=wrapped.tools().find(t=>t.name==='alec_administrative_operation');
      assert.ok(admin);
      const adminNormal=await admin.execute({action:'status'},{signal:new AbortController().signal,toolCallId:'normal-admin-status'});
      assert.equal(adminNormal.status,'observed');
      assert.ok(['administrator','standard'].includes(adminNormal.effectiveToken));
      const adminLive=await live.call({id:'live-admin-status',name:'alec_administrative_operation',args:{action:'status'}});
      assert.equal(adminLive.status,'native_result');
      assert.deepEqual(JSON.parse(adminLive.result.output),adminNormal);
      live.beginObjective();
      const forge=wrapped.tools().find(t=>t.name==='alec_transform_skill');
      assert.ok(forge);
      const startupStatus=await forge.execute({action:'status'},{...ctx,toolCallId:'startup-autoheal-status'});
      assert.deepEqual(startupStatus.autoHeal.javascriptModules.modules.map(v=>[v.id,v.state]),[['mission_health','initializing'],['cognitive_health','initializing'],['skill_health','initializing'],['provider_error_policy','initializing']]);
      const createdSkill=await forge.execute({action:'forge',id:'clean'},{...ctx,toolCallId:'normal-forge'});
      assert.equal(createdSkill.generated,true);
      const sharedSkill=await live.call({id:'live-skill-run',name:'alec_transform_skill',args:{action:'run',id:'clean',input:'[{"name":" Mula "}]'}});
      assert.equal(sharedSkill.status,'native_result');
      const skillResult=JSON.parse(sharedSkill.result.output);
      assert.equal(skillResult.output,'[{"name":"MULA"}]');
      assert.equal(skillResult.digest,createdSkill.digest);
      live.beginObjective();
      // A supplied candidate exercises the active-provider tool protocol. No
      // remote model call is claimed in this credential-free acceptance.
      const modelRequest=await forge.execute({action:'forge_model_prepare',id:'clean'},{...ctx,toolCallId:'normal-model-prepare'});
      assert.equal(modelRequest.training.length,2);
      assert.equal(Object.hasOwn(modelRequest,'gate'),false);
      assert.equal(Object.hasOwn(modelRequest,'trial'),false);
      const source=JSON.stringify({version:1,columns:[{name:'name',expr:{op:'trim',arg:{op:'upper',arg:{op:'field',name:'name'}}}}]});
      const modelSubmission=await live.call({id:'live-model-submit',name:'alec_transform_skill',args:{action:'forge_model_submit',id:'clean',ticket:modelRequest.ticket,source}});
      assert.equal(modelSubmission.status,'native_result');
      const accepted=JSON.parse(modelSubmission.result.output);
      assert.equal(accepted.generationMethod,'model_candidate');
      assert.equal(accepted.changed,true);
      const journal=createSecurityJournal({root:path.join(root,'alec-security-audit-v1')});
      assert.equal(journal.status().available,true);assert.ok(journal.status().count>=12);
      const auditText=await readFile(path.join(root,'alec-security-audit-v1','events.jsonl'),'utf8');
      assert.ok(!auditText.includes(source));
      assert.ok(auditText.includes('"outcome":"completed"'));
      live.beginObjective();
      async function complete(id) {
        for (let attempt = 0; attempt < 50; attempt++) {
          const item = alecMissions().status(id);
          if (item.state === 'completed') return item;
          if (item.state === 'failed' || item.state === 'paused') throw Error('Native mission did not verify: ' + item.state + ' ' + JSON.stringify(missionDiagnostics.slice(-8)));
          await new Promise(resolve => setTimeout(resolve, 25));
        }
        throw Error('Native mission timeout');
      }
      assert.equal((await complete(normalCreated.mission.id)).steps[0].state, 'verified');
      const submitted = await live.call({ id: 'live-create', name: 'alec_mission', args: missionArgs });
      assert.equal(submitted.status, 'native_result');
      const mission = JSON.parse(submitted.result.output).mission;
      const started = await live.call({ id: 'live-start', name: 'alec_mission', args: { action: 'start', id: mission.id } });
      assert.equal(started.status, 'native_result');
      assert.equal((await complete(mission.id)).steps[0].state, 'verified');
      // Exercise actual product glue through both registries; real OS
      // isolation is independently tested in the standard-user workflow.
      live.beginObjective();
      const jsTool=wrapped.tools().find(t=>t.name==='alec_js_repair');
      assert.ok(jsTool);
      const budgetFile=path.join(root,'alec-js-maintenance-budget-v1.json');
      await writeFile(budgetFile,JSON.stringify({version:1,entries:[{key:BUILTIN_MISSION_HEALTH,count:3,retryAt:1}]}));
      const installed=await jsTool.execute({action:'repair',id:BUILTIN_MISSION_HEALTH},{...ctx,toolCallId:'normal-js-repair'});
      assert.equal(installed.repair.status,'healthy');
      assert.equal(installed.repair.maintenanceRearmed,true);
      assert.equal(installed.repair.previousAttempts,3);
      assert.deepEqual(JSON.parse(await readFile(budgetFile,'utf8')).entries,[]);
      assert.ok(reservedConfirmations.some(e=>e.args?.id===BUILTIN_MISSION_HEALTH&&e.args.previousAttempts===3));
      const health=await jsTool.execute({action:'mission_health'},{...ctx,toolCallId:'normal-js-health'});
      assert.equal(health.counts.completed,2);
      const liveHealth=await live.call({id:'live-js-health',name:'alec_js_repair',args:{action:'mission_health'}});
      assert.equal(liveHealth.status,'native_result');
      assert.deepEqual(JSON.parse(liveHealth.result.output),health);
      live.beginObjective();
      const cognition=wrapped.tools().find(t=>t.name==='alec_cognitive_context');
      const localContext=await cognition.execute({},{...ctx,toolCallId:'normal-cognitive-context'});
      assert.equal(localContext.identity,'ALEC');
      assert.equal(localContext.lessons.find(x=>x.operation==='verify_text_file').verified,2);
      const liveContext=await live.call({id:'live-cognitive-context',name:'alec_cognitive_context',args:{}});
      assert.equal(liveContext.status,'native_result');
      assert.deepEqual(JSON.parse(liveContext.result.output),localContext);
      assert.ok(!JSON.stringify(localContext).includes(file));
      live.beginObjective();
      await jsTool.execute({action:'repair',id:'cognitive_health'},{...ctx,toolCallId:'normal-cognitive-repair'});
      const cognitiveHealth=await jsTool.execute({action:'cognitive_health'},{...ctx,toolCallId:'normal-cognitive-health'});
      assert.equal(cognitiveHealth.counts.verified,2);
      const liveCognitiveHealth=await live.call({id:'live-cognitive-health',name:'alec_js_repair',args:{action:'cognitive_health'}});
      assert.equal(liveCognitiveHealth.status,'native_result');
      assert.deepEqual(JSON.parse(liveCognitiveHealth.result.output),cognitiveHealth);
      alecCognitiveProfile().setPolicy({learn:false,share:false});
      live.beginObjective();
      const recipe = alecMissionSkills().learn('Verified local document', mission.id);
      const lab = alecMissionSkills().laboratory(recipe.id);
      await alecMissions().start(lab.id).finished;
      assert.equal((await complete(lab.id)).steps[0].state, 'verified');
      alecMissionSkills().activate(recipe.id);
      live.beginObjective();
      await jsTool.execute({action:'repair',id:'skill_health'},{...ctx,toolCallId:'normal-skill-repair'});
      const skillHealth=await jsTool.execute({action:'skill_health'},{...ctx,toolCallId:'normal-skill-health'});
      assert.deepEqual(skillHealth.counts,{total:1,draft:0,active:1,disabled:0});
      const liveSkillHealth=await live.call({id:'live-skill-health',name:'alec_js_repair',args:{action:'skill_health'}});
      assert.equal(liveSkillHealth.status,'native_result');
      assert.deepEqual(JSON.parse(liveSkillHealth.result.output),skillHealth);
      live.beginObjective();
      // The startup and post-activation queries represent independent Normal
      // user objectives. Keep same-objective deduplication enforced, then
      // use a fresh objective signal for a new observation after state changed.
      await assert.rejects(forge.execute({action:'status'},{...ctx,toolCallId:'duplicate-autoheal-status'}),/repeated_operation/);
      await jsTool.execute({action:'repair',id:'provider_error_policy'},{...ctx,signal:new AbortController().signal,toolCallId:'normal-provider-policy-repair'});
      const activeStatus=await forge.execute({action:'status'},{...ctx,signal:new AbortController().signal,toolCallId:'verified-autoheal-status'});
      assert.equal(activeStatus.autoHeal.javascriptModules.active,4);
      assert.match(localAutoHealStatus(startupStatus.autoHeal),/0 activos/);
      assert.match(localAutoHealStatus(activeStatus.autoHeal),/4 activos/);
      assert.match(localAutoHealStatus(activeStatus.autoHeal),/cognitive_health: activo/);
      assert.ok(activeStatus.autoHeal.javascriptModules.modules.every(v=>v.state==='active'&&/^[a-f0-9]{64}$/.test(v.digest)));
      // Actual native results must cross the Normal model tool protocol, not
      // only the internal registry or the direct Live test transport.
      const adapted=adaptNormalToolResults(wrapped.tools());
      for(const action of ['mission_health','cognitive_health','skill_health','status']){
        const tool=adapted.find(t=>t.name===(action==='status'?'alec_transform_skill':'alec_js_repair'));
        const envelope=await tool.execute({action},{signal:new AbortController().signal,toolCallId:'normal-envelope-'+action});
        assert.equal(envelope.isError,undefined);
        const decoded=JSON.parse(envelope.content.map(b=>b.text).join(''));
        assert.equal(decoded.status,'observed');
        if(action==='status')assert.equal(decoded.autoHeal.javascriptModules.active,4);
        else {
          const fresh=await jsTool.execute({action},{signal:new AbortController().signal,toolCallId:'native-envelope-reference-'+action});
          assert.deepEqual(decoded,fresh);
        }
      }
      live.beginObjective();
      const replay = alecMissionSkills().replay(recipe.id);
      await alecMissions().start(replay.id).finished;
      assert.equal((await complete(replay.id)).steps[0].state, 'verified');
      // Keep the original direct store rehearsal test; exercise the generated shared
      // tool routes separately with explicit confirmation and persisted audit evidence.
      const skillTool=alecCognitiveToolList().find(t=>t.name==='alec_mission_skill');
      denyReserved=true;
      await assert.rejects(skillTool.execute({action:'disable',id:recipe.id},ctx),/fixture_reserved_denied/);
      assert.equal(alecMissionSkills().list().find(x=>x.id===recipe.id).status,'active');
      denyReserved=false;
      assert.equal((await skillTool.execute({action:'disable',id:recipe.id},ctx)).result.status,'disabled');
      live.beginObjective();
      const restored=await live.call({id:'live-recipe-restore-reserved',name:'alec_mission_skill',args:{action:'restore',id:recipe.id}});
      assert.equal(restored.status,'native_result');
      assert.equal(alecMissionSkills().list().find(x=>x.id===recipe.id).status,'active');
      const missionTool=alecCognitiveToolList().find(t=>t.name==='alec_mission');
      denyReserved=true;
      await assert.rejects(missionTool.execute({action:'forget',id:replay.id},ctx),/fixture_reserved_denied/);
      assert.equal(alecMissions().status(replay.id).state,'completed');
      denyReserved=false;
      assert.ok(reservedConfirmations.some(e=>e.args?.action==='restore'&&e.args.id===recipe.id));
      const auditPath=path.join(root,'alec-security-audit-v1','events.jsonl');
      const auditRecords=(await readFile(auditPath,'utf8')).trimEnd().split('\n').map(line=>JSON.parse(line).body);
      assert.ok(auditRecords.some(e=>e.action==='recipe_disable'&&e.outcome==='denied'));
      assert.ok(auditRecords.some(e=>e.action==='recipe_activate'&&e.outcome==='completed'));
      assert.ok(auditRecords.some(e=>e.action==='mission_forget'&&e.outcome==='denied'));
      const nextFile = path.join(root, 'second-evidence.txt');
      await writeFile(nextFile, text);
      const checkpointed = alecMissions().create('Pause between real file reads', [
        missionArgs.steps[0],
        { id: 'verify-next', operation: 'verify_text_file', args: { path: nextFile, sha256 }, dependsOn: ['verify'] },
      ]);
      const entered = Promise.withResolvers();
      const release = Promise.withResolvers();
      pauseAfterRead = { path: file, entered, release };
      const run = alecMissions().start(checkpointed.id);
      try {
        await Promise.race([entered.promise, run.finished.then(() => { throw Error('Read completed before pause'); })]);
        live.beginObjective();
        const paused = await live.call({ id: 'live-pause', name: 'alec_mission', args: { action: 'pause', id: checkpointed.id } });
        assert.equal(paused.status, 'native_result');
        assert.equal(JSON.parse(paused.result.output).mission.pauseRequested, true);
      } finally {
        release.resolve();
      }
      await run.finished;
      const pausedState = alecMissions().status(checkpointed.id);
      assert.equal(pausedState.state, 'paused');
      assert.deepEqual(pausedState.steps.map(step => step.state), ['verified', 'pending']);
      await normal.execute({ action: 'start', id: checkpointed.id }, { ...ctx, toolCallId: 'normal-resume' });
      assert.deepEqual((await complete(checkpointed.id)).steps.map(step => step.state), ['verified', 'verified']);
      // Cancel through Live while a real native file read is in-flight; the
      // dependent native read must not start, including after reopening.
      const cancelling=alecMissions().create('Cancel between real file reads',[
        missionArgs.steps[0],{id:'verify-next',operation:'verify_text_file',args:{path:nextFile,sha256},dependsOn:['verify']}
      ]);
      const cancelEntered=Promise.withResolvers(),cancelRelease=Promise.withResolvers();
      pauseAfterRead={path:file,entered:cancelEntered,release:cancelRelease};
      const cancelRun=alecMissions().start(cancelling.id);
      try{
        await Promise.race([cancelEntered.promise,cancelRun.finished.then(()=>{throw Error('Read completed before cancellation');})]);
        live.beginObjective();
        const cancelled=await live.call({id:'live-cancel',name:'alec_mission',args:{action:'cancel',id:cancelling.id}});
        assert.equal(cancelled.status,'native_result');
      }finally{cancelRelease.resolve();}
      await cancelRun.finished;
      const cancelledState=alecMissions().status(cancelling.id);
      assert.equal(cancelledState.state,'cancelled');assert.equal(cancelledState.steps[1].state,'pending');
      const persisted=JSON.parse(await readFile(path.join(root,'alec-missions-v1.json'),'utf8')).missions.find(m=>m.id===cancelling.id);
      assert.equal(persisted.state,'cancelled');assert.equal(persisted.steps[1].state,'pending');
      await writeFile(file, 'changed');
      const nextCtx = { signal: new AbortController().signal, toolCallId: 'normal-2' };
      const changed = await normal.execute(missionArgs, nextCtx);
      await normal.execute({ action: 'start', id: changed.mission.id }, nextCtx);
      await assert.rejects(complete(changed.mission.id), /did not verify/);
    } finally { live.close(); }
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('Live transport switches once to a discovered model after a structured unavailable-model error', async () => {
  const sockets = [];
  const events = [];
  const closed = [];
  let discoveries = 0;
  class FixtureSocket extends EventTarget {
    readyState = 1;
    bufferedAmount = 0;
    sent = [];
    send(value) { this.sent.push(JSON.parse(value)); }
    close() {}
    receive(value) {
      this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(value) }));
    }
  }
  const session = createResilientLiveSession({
    apiKey: 'fixture', model: 'gemini-current',
    socket: () => { const socket = new FixtureSocket(); sockets.push(socket); return socket; },
    resolveFallback: async ({ current }) => {
      assert.equal(current, 'gemini-current');
      discoveries++;
      return 'gemini-alternative';
    },
    emit: event => events.push(event), onClose: reason => closed.push(reason),
  });
  try {
    sockets[0].dispatchEvent(new Event('open'));
    sockets[0].receive({ error: { code: 404, status: 'NOT_FOUND', message: 'unavailable' } });
    for (let i = 0; i < 25 && sockets.length < 2; i++) await new Promise(resolve => setTimeout(resolve, 5));
    assert.equal(sockets.length, 2);
    assert.equal(discoveries, 1);
    assert.equal(events.some(event => event.reason === 'provider_model_discovery'), true);
    sockets[1].dispatchEvent(new Event('open'));
    const setup = sockets[1].sent[0].setup;
    assert.equal(setup.model, 'models/gemini-alternative');
    assert.equal('handle' in setup.sessionResumption, false);
    sockets[1].receive({ setupComplete: {} });
    for (let i = 0; i < 25 && session.state !== 'ready'; i++) await new Promise(resolve => setTimeout(resolve, 5));
    assert.equal(session.state, 'ready');
    assert.equal(session.audio(Buffer.alloc(160)), true);
    assert.ok(sockets[1].sent.some(message => message.realtimeInput?.audio));
    sockets[1].receive({ error: { code: 404 } });
    for (let i = 0; i < 25 && session.state !== 'closed'; i++) await new Promise(resolve => setTimeout(resolve, 5));
    assert.equal(session.state, 'closed');
    assert.equal(discoveries, 1);
    assert.deepEqual(closed, ['provider_model_unavailable']);
  } finally { session.close(); }
});

test('Live audio keeps flowing during a pending tool and drops interrupted output frames', async () => {
  const sent = [];
  const events = [];
  let release, entered;
  const pending = new Promise(resolve => { release = resolve; });
  const started = new Promise(resolve => { entered = resolve; });
  const socket = new EventTarget();
  socket.readyState = 1;
  socket.bufferedAmount = 0;
  socket.close = () => {};
  socket.send = payload => sent.push(JSON.parse(payload));
  const send = message => socket.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(message) }));
  const core = {
    catalog: name => name ? { schema: { type: 'object' }, description: 'fixture' } : { tools: [{ name: 'list_windows' }] },
    execute: async () => { entered(); await pending; return { status: 'observed', output: 'fixture windows' }; },
  };
  const actions = createDirectLiveActions({ core, authorize: () => true });
  const session = createLiveSession({ apiKey: 'fixture', model: 'gemini-test-live', actions,
    socket: () => socket, emit: event => events.push(event) });
  try {
    socket.dispatchEvent(new Event('open'));
    send({ setupComplete: {} });
    send({ toolCall: { functionCalls: [{ id: 'work', name: 'list_windows', args: {} }] } });
    await Promise.race([started, new Promise((_, reject) => {
      const timer = setTimeout(() => reject(Error('live tool did not start')), 1000);
      timer.unref();
    })]);
    assert.equal(session.audio(Buffer.alloc(160)), true);
    assert.ok(sent.some(packet => packet.realtimeInput?.audio));
    assert.equal(actions.pending, 1);
    const pcm = Buffer.alloc(160).toString('base64');
    send({ serverContent: { interrupted: true, modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm', data: pcm } }] } } });
    for (let i = 0; i < 20 && !events.some(event => event.type === 'interrupt'); i++) await new Promise(resolve => setTimeout(resolve, 5));
    assert.ok(events.some(event => event.type === 'interrupt'));
    assert.equal(events.filter(event => event.type === 'audio').length, 0);
    assert.equal(session.audio(Buffer.alloc(160)), true);
    release();
    for (let i = 0; i < 20 && !sent.some(packet => packet.toolResponse); i++) await new Promise(resolve => setTimeout(resolve, 5));
    assert.ok(sent.some(packet => packet.toolResponse?.functionResponses?.[0]?.id === 'work'));
  } finally { release(); session.close(); actions.close(); }
});
