import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { createCapabilityGaps } from './alec-capability-gaps.mjs';
import { createApplicationCatalog } from './alec-installed-apps.mjs';
import { createMissionEngine, normalizeMission } from './alec-mission-engine.mjs';
import { createSecurityJournal } from './alec-security-journal.mjs';
import { createDocumentMissionOperations } from './alec-document-mission.mjs';
import { createDemonstrationRecorder } from './alec-demonstration.mjs';
import { createIntentContext } from './alec-intent-context.mjs';
import { createMissionSkills } from './alec-mission-skills.mjs';
import { createMissionOperations } from './alec-mission-operations.mjs';
import { classifyLiveProviderError, discoverCompatibleLiveModel } from './alec-live-provider-error.mjs';
import { localIntent } from './alec-local-intent.mjs';

const fixture = (id = 'first', operation = 'inspect', args = {}, dependsOn = []) => ({ id, operation, args, dependsOn });
function workspace(t) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'alec-mission-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

test('mission validates DAGs and preserves dependency order', () => {
  const operations = { inspect: { normalize: () => ({}) } };
  const graph = normalizeMission('Check', [fixture('second', 'inspect', {}, ['first']), fixture()], operations);
  assert.deepEqual(graph.steps.map(step => step.id), ['first', 'second']);
  assert.throws(() => normalizeMission('Check', [fixture('first', 'inspect', {}, ['first'])], operations), /dependencies/);
  assert.throws(() => normalizeMission('Check', [fixture('first', 'run_command')], operations), /invalid_mission_step/);
  assert.throws(() => normalizeMission('Check', [fixture(), fixture()], operations), /invalid_mission_step/);
});

test('actual filesystem checkpoint, failure, repair, and restart', async t => {
  const root = workspace(t);
  const file = path.join(root, 'state.json');
  const input = path.join(root, 'data.txt');
  writeFileSync(input, 'expected');
  const config = {
    file, authorize: () => true,
    operations: { inspect: { effect: false, normalize: value => ({ name: value.name }),
      verify: async value => readFileSync(input, 'utf8') === value.name } },
  };
  let engine = createMissionEngine(config);
  const created = engine.create('Check', [
    fixture('first', 'inspect', { name: 'expected' }),
    fixture('second', 'inspect', { name: 'mismatch' }, ['first']),
  ]);
  await engine.start(created.id).finished;
  assert.deepEqual(engine.status(created.id).steps.map(step => step.state), ['verified','failed']);
  engine = createMissionEngine(config);
  const result = engine.replan(created.id, [fixture('second', 'inspect', { name: 'expected' }, ['first'])]);
  assert.equal(result.revision, 2);
  await engine.start(created.id).finished;
  assert.equal(createMissionEngine(config).status(created.id).state, 'completed');
});

test('recovering an in-flight effect verifies without issuing the action a second time', async t => {
  const file = path.join(workspace(t), 'state.json');
  let launches = 0;
  const config = { file, authorize: () => true, operations: { effect: {
    effect: true, normalize: () => ({}), execute: async () => { launches++; }, verify: async () => true,
  } } };
  const created = createMissionEngine(config).create('Open', [fixture('first', 'effect')]);
  const checkpoint = JSON.parse(readFileSync(file, 'utf8'));
  checkpoint.missions[0].state = 'running';
  checkpoint.missions[0].steps[0].state = 'running';
  writeFileSync(file, JSON.stringify(checkpoint));
  const engine = createMissionEngine(config);
  assert.equal(engine.status(created.id).steps[0].state, 'uncertain');
  await engine.start(created.id).finished;
  assert.equal(engine.status(created.id).state, 'completed');
  assert.equal(launches, 0);
});

test('cancel propagates to an active action and keeps an effect uncertain', async t => {
  const file = path.join(workspace(t), 'state.json');
  let entered;
  const waiting = new Promise(resolve => { entered = resolve; });
  const engine = createMissionEngine({ file, authorize: () => true, operations: { effect: {
    effect: true, normalize: () => ({}),
    execute: async (_, signal) => {
      entered();
      await new Promise(resolve => signal.addEventListener('abort', resolve, { once: true }));
      signal.throwIfAborted();
    },
    verify: async () => { assert.fail('cancelled action must not verify'); },
  } } });
  const { id } = engine.create('Open', [fixture('first', 'effect')]);
  const { finished } = engine.start(id);
  await waiting;
  assert.equal(engine.cancel(id).cancellationRequested, true);
  await finished;
  assert.equal(engine.status(id).state, 'cancelled');
  assert.equal(engine.status(id).steps[0].state, 'uncertain');
});

test('operations verify independently of launch receipts and avoid duplicate launches', async () => {
  let launches = 0;
  let window = false;
  const registry = () => [
    { name: 'open', parameters: { safeParse: data => ({ success: true, data }) }, execute: async () => { launches++; } },
    { name: 'list_windows', parameters: { safeParse: data => ({ success: true, data }) },
      execute: async () => window ? 'Workspace 1:\n  window:10  VLC — Movie' : 'No windows open.' },
  ];
  const { open_application: op } = createMissionOperations({ registry, evidence: () => 'observed', authorize: () => true });
  const target = op.normalize({ app: 'VLC' });
  const signal = new AbortController().signal;
  await op.execute(target, signal);
  assert.equal(await op.verify(target, signal), false);
  window = true;
  await op.execute(target, signal);
  assert.equal(await op.verify(target, signal), true);
  assert.equal(launches, 1);
  assert.equal(localIntent('abre o Paint').args.target, 'mspaint.exe');
  assert.equal(localIntent('abre o Gestor de Tarefas').args.target, 'taskmgr.exe');
});

test('provider failures distinguish transient availability, quota and unavailable models', () => {
  assert.equal(classifyLiveProviderError({ code: 503 }), 'provider_overloaded');
  assert.equal(classifyLiveProviderError({ status: 'RESOURCE_EXHAUSTED' }), 'policy_or_quota');
  assert.equal(classifyLiveProviderError({ code: 404 }), 'provider_model_unavailable');
  assert.equal(classifyLiveProviderError({ code: 401 }), 'provider_authorization');
  assert.equal(classifyLiveProviderError({ message: 'Sensitive provider data' }), 'provider_rejected_request');
});

test('learning, exact read-only laboratory, replay, and rollback of a capability recipe', async t => {
  const root = workspace(t);
  let executions = 0;
  let observed = 'one';
  const operations = {
    open_application: { effect: true, normalize: args => ({ app: args.app }),
      execute: async args => { executions++; observed = args.app; },
      verify: async args => observed === args.app },
    verify_application: { effect: false, normalize: args => ({ app: args.app }),
      verify: async args => observed === args.app },
  };
  const missions = createMissionEngine({ file: path.join(root, 'missions.json'), operations, authorize: () => true });
  const args = { file: path.join(root, 'skills.json'), operations, missions };
  let skills = createMissionSkills(args);
  const original = missions.create('Demonstration', [fixture('open', 'open_application', { app: 'one' })]);
  assert.throws(() => skills.learn('Observed workflow', original.id), /unverified/);
  await missions.start(original.id).finished;
  const recipe = skills.learn('Observed workflow', original.id);
  assert.throws(() => skills.activate(recipe.id), /validation_required/);
  const lab = skills.laboratory(recipe.id);
  await missions.start(lab.id).finished;
  assert.equal(executions, 1);
  assert.equal(skills.activate(recipe.id).status, 'active');
  const next = missions.create('Demonstration', [fixture('open', 'open_application', { app: 'two' })]);
  await missions.start(next.id).finished;
  const version = skills.learn('Observed workflow', next.id);
  const nextLab = skills.laboratory(version.id);
  await missions.start(nextLab.id).finished;
  assert.equal(executions, 2);
  skills.activate(version.id);
  skills = createMissionSkills(args);
  assert.equal(skills.list().find(item => item.id === recipe.id).status, 'disabled');
  skills.activate(recipe.id);
  const replay = skills.replay(recipe.id);
  await missions.start(replay.id).finished;
  assert.equal(observed, 'one');
  assert.equal(executions, 3);
  assert.equal(skills.list().find(item => item.id === version.id).status, 'disabled');
});

test('a modified laboratory plan cannot authorize a learned skill', async t => {
  const root = workspace(t);
  const operation = { effect: false, normalize: args => ({ app: args.app }), verify: async () => true };
  const operations = { verify_application: operation };
  const missions = createMissionEngine({ file: path.join(root, 'missions.json'), operations, authorize: () => true });
  const source = missions.create('Original', [fixture('first','verify_application',{app:'A'})]);
  await missions.start(source.id).finished;
  const skills = createMissionSkills({ file: path.join(root,'skills.json'), operations, missions });
  const recipe = skills.learn('Proof',source.id);
  const lab = skills.laboratory(recipe.id);
  missions.replan(lab.id,[fixture('first','verify_application',{app:'B'})]);
  await missions.start(lab.id).finished;
  assert.throws(() => skills.activate(recipe.id), /lab_invalid/);
});

test('model discovery selects only an advertised bidirectional alternative and never sends the key in the URL', async () => {
  const signal = new AbortController().signal;
  const request = async (url, options) => {
    assert.equal(new URL(url).hostname, 'generativelanguage.googleapis.com');
    assert.equal(new URL(url).searchParams.has('key'), false);
    assert.equal(options.headers['x-goog-api-key'], 'test');
    assert.equal(options.redirect, 'error');
    return new Response(JSON.stringify({ models: [
      { name: 'models/gemini-text', supportedGenerationMethods: ['generateContent'] },
      { name: 'models/gemini-current', supportedGenerationMethods: ['bidiGenerateContent'] },
      { name: 'models/gemini-alternative', supportedGenerationMethods: ['bidiGenerateContent'] },
    ] }));
  };
  assert.equal(await discoverCompatibleLiveModel({ apiKey: 'test', current: 'gemini-current', signal, request }), 'gemini-alternative');
  assert.equal(await discoverCompatibleLiveModel({ apiKey: 'test', current: 'gemini-current', signal,
    request: async () => new Response('quota', { status: 429 }) }), null);
});

test('context and learned aliases require a verified opening and stay bounded to explicit requests', t => {
  const file = path.join(workspace(t), 'intents.json');
  let time = 1000;
  let engine = createIntentContext(file, () => time);
  assert.throws(() => engine.learn('Editor rápido'), /unavailable/);
  assert.equal(engine.resolve('abre a última aplicação que abriste'), null);
  engine.verified(localIntent('abre o Bloco de Notas'));
  assert.equal(engine.resolve('abre a última aplicação que abriste').args.target, 'notepad.exe');
  engine.learn('Editor rápido');
  engine = createIntentContext(file, () => time);
  assert.equal(engine.resolve('abre o Editor rápido').args.target, 'notepad.exe');
  assert.equal(engine.resolve('porque abrir o Editor rápido'), null);
  assert.equal(engine.resolve('abre Editor rápido e escreve'), null);
  assert.equal(engine.resolve('abre a última aplicação que abriste'), null);
  engine.verified(localIntent('abre o Paint'));
  time += 10 * 60_000;
  assert.equal(engine.resolve('abre a última aplicação que abriste'), null);
  engine.remove('Editor rápido');
  assert.equal(createIntentContext(file).resolve('abre o Editor rápido'), null);
});

test('a real process exit leaves a durable checkpoint that another process can complete', async t => {
  const root = workspace(t);
  const store = path.join(root, 'missions.json');
  const evidence = path.join(root, 'readback.txt');
  writeFileSync(evidence, 'verified across process shutdown');
  const source = [
    'import { readFile } from "node:fs/promises";',
    'import { createMissionEngine } from ' + JSON.stringify(new URL('./alec-mission-engine.mjs', import.meta.url).href) + ';',
    'const [file,evidence,mode,id]=process.argv.slice(1);',
    'const engine=createMissionEngine({file,authorize:()=>true,operations:{inspect:{effect:false,normalize:()=>({}),',
    'verify:async()=>{if(mode==="initial"){process.stdout.write("checkpoint\\n");await new Promise(()=>{});} return await readFile(evidence,"utf8")==="verified across process shutdown";}}}});',
    'if(mode==="initial"){const mission=engine.create("Read evidence",[{id:"check",operation:"inspect",args:{},dependsOn:[]}]);',
    'engine.start(mission.id);setInterval(()=>{},1000);}else{await engine.start(id).finished;process.stdout.write(engine.status(id).state);}',
  ].join('\n');
  const run = (...args) => spawn(process.execPath, ['--input-type=module', '--eval', source, store, evidence, ...args], {
    stdio: ['ignore','pipe','pipe'], windowsHide: true,
  });
  const worker = run('initial');
  try {
    const signal = AbortSignal.timeout(5000);
    const checkpoint = Promise.race([
      once(worker.stdout, 'data', { signal }).then(([data]) => data.toString()),
      once(worker, 'exit', { signal }).then(() => { throw Error('worker exited before creating a checkpoint'); }),
    ]);
    assert.match(await checkpoint, /checkpoint/);
    const interrupted = JSON.parse(readFileSync(store, 'utf8')).missions[0];
    assert.equal(interrupted.steps[0].state, 'running');
    const stopped = once(worker, 'exit');
    worker.kill();
    await stopped;
    const resumed = run('resume', interrupted.id);
    let output = '';
    resumed.stdout.setEncoding('utf8').on('data', chunk => { output += chunk; });
    const [exitCode] = await once(resumed, 'close', { signal: AbortSignal.timeout(5000) });
    assert.equal(exitCode, 0);
    assert.equal(output, 'completed');
  } finally {
    if (worker.exitCode === null && worker.signalCode === null) worker.kill();
  }
});

test('focused and maximized receipts use an exact unambiguous window and a fresh state read', async () => {
  let duplicates = false;
  let focused = false;
  const calls = [];
  const registry = () => [
    { name: 'list_windows', parameters: { safeParse: data => ({ success: true, data }) },
      execute: async () => 'Workspace 1:\n  window:10  VLC — Movie' + (duplicates ? '\n  window:22  VLC — Other' : '') },
    { name: 'window_control', parameters: { safeParse: data => ({ success: true, data }) },
      execute: async ({ action, window }) => {
        calls.push([action, window]);
        if (action === 'focus') focused = true;
        return { state: { id: window, visible: true, foreground: focused } };
      } },
  ];
  const { focus_application: op } = createMissionOperations({ registry, evidence: () => 'observed', authorize: () => true });
  const args = op.normalize({ app: 'VLC' });
  const signal = new AbortController().signal;
  await op.execute(args, signal);
  assert.equal(await op.verify(args, signal), true);
  assert.deepEqual(calls, [['status',10],['focus',10],['status',10]]);
  duplicates = true;
  await assert.rejects(op.execute(args, signal), /ambiguous/);
  assert.equal(await op.verify(args, signal), false);
  assert.equal(calls.length, 3);
});

test('a locally started demonstration retains only verified allowed app openings', t => {
  let now = 1;
  const recorder = createDemonstrationRecorder({ clock: () => now });
  recorder.record({ tool: 'open', application: 'notepad.exe', state: 'verified' });
  assert.throws(() => recorder.stop(), /no_verified/);
  recorder.start('Demo');
  recorder.record({ tool: 'open', application: 'vlc.exe', state: 'effect_unknown' });
  recorder.record({ tool: 'read_file', application: 'vlc.exe', state: 'verified' });
  recorder.record({ tool: 'open', application: 'C:\\Private\\notepad.exe', state: 'verified' });
  recorder.record({ tool: 'open', application: 'notepad.exe', state: 'verified' });
  recorder.record({ tool: 'open', application: 'notepad.exe', state: 'verified' });
  recorder.record({ tool: 'open', application: 'vlc.exe', state: 'verified' });
  assert.deepEqual(recorder.snapshot(), { recording: true, count: 2 });
  const demo = recorder.stop();
  assert.deepEqual(demo, { name: 'Demo', apps: ['notepad.exe','vlc.exe'] });
  const operations = { open_application: { normalize: args => ({ app: args.app }), effect: true } };
  const mission = createMissionEngine({ file: path.join(workspace(t), 'missions.json'), operations, authorize: () => true });
  const recorded = mission.recordDemonstration(demo.name, demo.apps);
  assert.equal(recorded.state, 'completed');
  assert.deepEqual(mission.demonstration(recorded.id).steps[1].dependsOn, ['step-1']);
  recorder.start('Expiry');
  now += 5 * 60_000;
  assert.equal(recorder.snapshot().recording, false);
});

test('application discovery resolves exact unique aliases and rejects ambiguous names and paths', async () => {
  let runs = 0;
  const catalog = createApplicationCatalog({
    inventory: async () => (++runs, [
      { name:'Editor.exe', path:'C:\\Apps\\Editor.exe' },
      { name:'Suite Launcher.exe', path:'C:\\Apps\\REPORTER.EXE' },
      { name:'Player.exe', path:'C:\\Apps\\Player.exe' },
      { name:'Player.exe', path:'C:\\Other\\Player.exe' },
      { name:'Ignored.exe', path:'C:\\Apps\\Ignored.exe --flag' },
    ]),
    canonical: async value => value, inspect: async () => ({ isFile: () => true }),
  });
  assert.equal((await catalog.resolve('abre o Editor')).args.target, 'C:\\Apps\\Editor.exe');
  assert.equal((await catalog.resolve('abre Reporter')).args.target, 'C:\\Apps\\REPORTER.EXE');
  assert.equal(await catalog.resolve('abre o Player'), null);
  assert.equal(await catalog.resolve('abre C:\\Apps\\Editor.exe'), null);
  assert.equal(await catalog.resolve('abre Editor e fecha o VLC'), null);
  assert.equal(runs, 1);
});

test('a mission cancelled before dispatch persists cancelled without running a tool', async t => {
  const file = path.join(workspace(t), 'state.json');
  const engine = createMissionEngine({ file, authorize: () => true, operations: {
    inspect: { effect:false, normalize:()=>({}), verify:async()=>assert.fail('tool dispatched after cancel') },
  }});
  const {id}=engine.create('Cancel before start',[fixture()]);
  const {finished}=engine.start(id);
  engine.cancel(id);
  await finished;
  assert.equal(engine.status(id).state,'cancelled');
});

test('only typed explicit dependencies can supply checkpoint results and replanning preserves them', async t => {
  const file=path.join(workspace(t),'typed.json');
  const operations={
    inspect:{ effect:false,normalize:()=>({}),checkpoint:data=>{
      if(data?.key!==123)throw Error('bad proof');return {key:123};
    }, verify:async()=>({key:123}) },
    verify:{effect:false,normalize:args=>args,inputs:args=>[args.from],inputOperation:'inspect',
      verify:async(args,signal,previous)=>previous[args.from]?.key===123 && args.matches},
  };
  let engine=createMissionEngine({file,authorize:()=>true,operations});
  assert.throws(()=>engine.create('Invalid',[fixture(),fixture('second','verify',{from:'first'})]),/invalid_mission_input_reference/);
  const {id}=engine.create('Verify',[fixture(),fixture('second','verify',{from:'first'},['first'])]);
  await engine.start(id).finished;
  assert.equal(engine.status(id).state,'failed');
  engine=createMissionEngine({file,authorize:()=>true,operations});
  engine.replan(id,[fixture('second','verify',{from:'first',matches:true},['first'])]);
  await engine.start(id).finished;
  assert.equal(engine.status(id).state,'completed');
});

test('unsupported capability specs are versioned as inert quarantined records', t => {
  const file=path.join(workspace(t),'gaps.json');
  const options={file,getOperations:()=>({locate_pdf:{}})};
  const gaps=createCapabilityGaps(options);
  assert.deepEqual(gaps.inspect(['locate_pdf','draft_spreadsheet']),{available:['locate_pdf'],missing:['draft_spreadsheet']});
  const spec={title:'Spreadsheet draft',description:'Build tables from non-sensitive input',permissions:['write_documents'],
    positive:['fixture produces a table'],negative:['out-of-scope paths are rejected'],source:'throw new Error("must never execute")'};
  assert.throws(()=>gaps.quarantine(['locate_pdf'],spec),/capability_exists/);
  const recorded=gaps.quarantine(['locate_pdf','draft_spreadsheet'],spec);
  assert.equal(recorded.state,'quarantined');
  assert.equal(recorded.sourcePresent,true);
  assert.equal(recorded.source,undefined);
  assert.equal(createCapabilityGaps(options).list()[0].digest,recorded.digest);
  assert.throws(()=>gaps.quarantine(['draft_spreadsheet'],spec),/duplicate/);
  assert.equal(gaps.discard(recorded.id),true);
});

test('pause checkpoints the in-flight effect and resumes only remaining steps after reopening', async t => {
  const file = path.join(workspace(t), 'state.json');
  const entered = Promise.withResolvers();
  const release = Promise.withResolvers();
  const writes = [];
  const config = {
    file, authorize: () => true,
    operations: { effect: {
      effect: true, normalize: args => ({ name: args.name }),
      async execute({ name }, signal) {
        const output = path.join(path.dirname(file), name);
        writeFileSync(output, name, { flag: 'wx' });
        writes.push(name);
        if (name === 'first') {
          entered.resolve();
          await release.promise;
        }
        signal.throwIfAborted();
      },
      async verify({ name }) {
        return readFileSync(path.join(path.dirname(file), name), 'utf8') === name;
      },
    } },
  };
  const engine = createMissionEngine(config);
  const { id } = engine.create('Write both files', [
    fixture('first', 'effect', { name: 'first' }),
    fixture('second', 'effect', { name: 'second' }, ['first']),
  ]);
  const { finished } = engine.start(id);
  await entered.promise;
  try {
    assert.equal(engine.pause(id).pauseRequested, true);
    assert.equal(engine.list()[0].pauseRequested, true);
  } finally {
    release.resolve();
  }
  await finished;
  const resumed = createMissionEngine(config);
  assert.equal(resumed.status(id).state, 'paused');
  assert.deepEqual(resumed.status(id).steps.map(step => step.state), ['verified', 'pending']);
  assert.deepEqual(writes, ['first']);
  await resumed.start(id).finished;
  assert.equal(resumed.status(id).state, 'completed');
  assert.deepEqual(writes, ['first', 'second']);
});

test('Word review requires authorisation and proof for the exact document path', async () => {
  const target = 'C:\\Approved\\Resumo.docx';
  const observed = [];
  let allowed = false;
  let visibleFile = 'C:\\Other\\Resumo.docx';
  const { open_word_review: operation } = createDocumentMissionOperations(async (tool, args) => {
    assert.equal(tool, 'alec_document_access');
    assert.equal(args.path, target);
    return { authorized: allowed };
  }, {
    async observeWord(file) {
      observed.push(file);
      return file === visibleFile;
    },
  });
  const signal = new AbortController().signal;
  const args = { from: 'summary' };
  const previous = { summary: { path: target } };
  assert.equal(await operation.verify(args, signal, previous), false);
  assert.equal(observed.length, 0);
  allowed = true;
  assert.equal(await operation.verify(args, signal, previous), false);
  assert.deepEqual(observed, [target, target, target]);
  visibleFile = target;
  assert.equal(await operation.verify(args, signal, previous), true);
});

test('independent application observations run in pairs before an effect or dependent step', async t => {
  const file = path.join(workspace(t), 'state.json');
  const started = [];
  const completed = [];
  const releases = [];
  const waitForPair = Promise.withResolvers();
  const operations = {
    inspect: { effect: false, parallelRead: true, normalize: args => args,
      async verify({ name }) {
        started.push(name);
        if (started.length <= 2) {
          const release = Promise.withResolvers();
          releases.push(release.resolve);
          if (releases.length === 2) waitForPair.resolve();
          await release.promise;
        }
        completed.push(name);
        return true;
      },
    },
    effect: { effect: true, parallelRead: true, normalize: args => args,
      async execute() { started.push('write'); },
      async verify() { completed.push('write'); return true; },
    },
  };
  const engine = createMissionEngine({ file, operations, authorize: () => true });
  const { id } = engine.create('Work', [
    fixture('first', 'inspect', { name: 'first' }),
    fixture('second', 'inspect', { name: 'second' }),
    fixture('write', 'effect', {}, ['first']),
    fixture('after', 'inspect', { name: 'after' }),
  ]);
  const { finished } = engine.start(id);
  let deadline;
  try {
    await Promise.race([waitForPair.promise, new Promise((_, reject) => {
      deadline = setTimeout(() => reject(Error('two observations did not start')), 1500);
    })]);
    assert.deepEqual(engine.status(id).steps.map(step => step.state), ['running', 'running', 'pending', 'pending']);
    assert.equal(engine.pause(id).pauseRequested, true);
  } finally {
    clearTimeout(deadline);
    for (const release of releases) release();
  }
  await finished;
  const reopened = createMissionEngine({ file, operations, authorize: () => true });
  assert.equal(reopened.status(id).state, 'paused');
  assert.deepEqual(reopened.status(id).steps.map(step => step.state), ['verified', 'verified', 'pending', 'pending']);
  await reopened.start(id).finished;
  assert.deepEqual(started, ['first', 'second', 'write', 'after']);
  assert.deepEqual(completed, started);
  assert.equal(reopened.status(id).state, 'completed');
});

test('parallel check failure persists an independent success without running later effects', async t => {
  const file = path.join(workspace(t), 'state.json');
  let effects = 0;
  const operations = {
    inspect: { effect: false, parallelRead: true, normalize: args => args, async verify({ ok }) { return ok; } },
    effect: { effect: true, normalize: args => args, async execute() { effects++; }, async verify() { return true; } },
  };
  const config = { file, operations, authorize: () => true };
  const engine = createMissionEngine(config);
  const { id } = engine.create('Work', [
    fixture('first', 'inspect', { ok: false }),
    fixture('second', 'inspect', { ok: true }),
    fixture('write', 'effect'),
  ]);
  await engine.start(id).finished;
  const reopened = createMissionEngine(config);
  assert.equal(reopened.status(id).state, 'failed');
  assert.deepEqual(reopened.status(id).steps.map(step => step.state), ['failed', 'verified', 'pending']);
  reopened.replan(id, [fixture('first', 'inspect', { ok: true }), fixture('write', 'effect', {}, ['first','second'])]);
  await reopened.start(id).finished;
  assert.equal(effects, 1);
  assert.equal(reopened.status(id).state, 'completed');
});

test('cancelling a batch interrupts its observers and leaves later effects pending', async t => {
  const file = path.join(workspace(t), 'state.json');
  const observing = Promise.withResolvers();
  let reads = 0;
  let effects = 0;
  const operations = {
    inspect: { effect: false, parallelRead: true, normalize: args => args,
      async verify(_, signal) {
        await new Promise(resolve => {
          signal.addEventListener('abort', resolve, { once: true });
          if (++reads === 2) observing.resolve();
        });
        return true;
      },
    },
    effect: { effect: true, normalize: args => args, async execute() { effects++; }, async verify() { return true; } },
  };
  const config = { file, operations, authorize: () => true };
  const engine = createMissionEngine(config);
  const { id } = engine.create('Work', [fixture(), fixture('second'), fixture('write', 'effect')]);
  const { finished } = engine.start(id);
  let deadline;
  try {
    await Promise.race([observing.promise, new Promise((_, reject) => {
      deadline = setTimeout(() => reject(Error('two observations did not start')), 1500);
    })]);
  } finally {
    clearTimeout(deadline);
    engine.cancel(id);
    await finished;
  }
  const reopened = createMissionEngine(config);
  assert.equal(reopened.status(id).state, 'cancelled');
  assert.deepEqual(reopened.status(id).steps.map(step => step.state), ['pending', 'pending', 'pending']);
  assert.equal(effects, 0);
});

test('Office summary reads Excel units and refuses to write after the analysed contents change', async () => {
  const source = 'C:\\Docs\\Finances.xlsx';
  const target = 'C:\\Docs\\Review.docx';
  let value = 'Original figure';
  let saved;
  const signal = new AbortController().signal;
  const operations = createDocumentMissionOperations(async (name, args) => {
    if (name === 'list_files') return 'Finances.xlsx';
    if (name === 'alec_document_access') return { authorized: args.path === source };
    if (name === 'alec_document_create') {
      assert.equal(args.path, target);
      assert.equal(args.exclusive, true);
      saved = args.sections;
      return { verified: true };
    }
    assert.equal(name, 'alec_document_read');
    assert.equal(args.path, source);
    const chunks = ['A1: ', value];
    return { kind: 'worksheet', unit: 1, totalUnits: 1, sheet: 'Forecast', offset: args.offset,
      text: chunks[args.offset ? 1 : 0], nextOffset: args.offset ? null : chunks[0].length };
  });
  assert.throws(() => operations.locate_office.normalize({ folder: 'C:\\Docs', name: 'Workbook.xlsm' }), /office_format/);
  const located = await operations.locate_office.verify({ folder: 'C:\\Docs', name: 'Finances.xlsx' }, signal);
  assert.deepEqual(located, { path: source });
  const proof = await operations.analyze_office.verify({ from: 'located' }, signal, { located });
  assert.equal(proof.units, 1);
  assert.equal(proof.path, source);
  assert.equal(JSON.stringify(proof).includes(value), false);
  const summaryArgs = { from: 'analysed', path: target };
  value = 'Changed figure';
  await assert.rejects(operations.create_word_summary.execute(summaryArgs, signal, { analysed: proof }), /source_changed/);
  assert.equal(saved, undefined);
  value = 'Original figure';
  await operations.create_word_summary.execute(summaryArgs, signal, { analysed: proof });
  assert.ok(saved.includes('Forecast — A1: Original figure'));
});

test('a cancellation received before abrupt process exit is durable', async t => {
  const root = workspace(t);
  const state = path.join(root, 'missions.json');
  const evidence = path.join(root, 'effect.txt');
  const moduleURL = new URL('./alec-mission-engine.mjs', import.meta.url).href;
  const original = [
    'import { appendFileSync } from "node:fs";',
    'import { createMissionEngine } from ' + JSON.stringify(moduleURL),
    'const [file,evidence]=process.argv.slice(1);',
    'const operations={write:{effect:true,normalize:()=>({}),execute:async()=>{',
    'appendFileSync(evidence,"written\\n");engine.cancel(id);process.stdout.write("cancelled\\n");',
    'await new Promise(()=>{});},verify:async()=>true}};',
    'const engine=createMissionEngine({file,operations,authorize:()=>true});',
    'const {id}=engine.create("Write once",[{id:"write",operation:"write",args:{},dependsOn:[]}]);',
    'engine.start(id);setInterval(()=>{},1000);',
  ].join('\n');
  const worker = spawn(process.execPath, ['--input-type=module', '--eval', original, state, evidence], {
    stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
  });
  try {
    const deadline = AbortSignal.timeout(5000);
    const notification = await Promise.race([
      once(worker.stdout, 'data', { signal: deadline }).then(([data]) => String(data)),
      once(worker, 'exit', { signal: deadline }).then(() => { throw Error('Worker exited before cancellation checkpoint'); }),
    ]);
    assert.match(notification, /cancelled/);
    const pending = JSON.parse(readFileSync(state, 'utf8')).missions[0];
    assert.equal(pending.cancellationRequested, true);
    assert.equal(pending.steps[0].state, 'running');
    const exit = once(worker, 'exit');
    worker.kill();
    await exit;
    const reopened = createMissionEngine({ file: state, authorize: () => true,
      operations: { write: { effect: true, normalize: () => ({}), verify: async () => true } } });
    assert.equal(reopened.status(pending.id).state, 'cancelled');
    assert.equal(reopened.status(pending.id).steps[0].state, 'uncertain');
    assert.throws(() => reopened.start(pending.id), /mission_not_authorized/);
    assert.equal(readFileSync(evidence, 'utf8'), 'written\n');
  } finally {
    if (worker.exitCode === null && worker.signalCode === null) worker.kill();
  }
});

test('window receipts use the executable identity and support legacy hyphen-separated titles', async () => {
  const signal = new AbortController().signal;
  let inventory = { windows: [
    { id: 1, app: 'VLC', exe: 'other.exe' },
    { id: 2, app: 'Reprodutor multimédia', exe: 'vlc.exe' },
  ] };
  let touched;
  const registry = () => [
    { name: 'list_windows', parameters: { safeParse: data => ({ success: true, data }) },
      execute: async args => { assert.equal(args.structured, true); return inventory; } },
    { name: 'window_control', parameters: { safeParse: data => ({ success: true, data }) },
      execute: async ({ action, window }) => {
        if (action === 'focus') touched = window;
        return { state: { id: window, visible: true, foreground: touched === window } };
      } },
  ];
  const operation = createMissionOperations({ registry, evidence: () => 'observed', authorize: () => true }).focus_application;
  const args = operation.normalize({ app: 'VLC' });
  await operation.execute(args, signal);
  assert.equal(touched, 2);
  assert.equal(await operation.verify(args, signal), true);
  inventory = 'Workspace 1:\n  window:2  VLC - A title with - punctuation';
  assert.equal(await operation.verify(args, signal), true);
});

test('suspending dispatch preserves the active effect, prevents the next write and persists across restart', async t => {
  const root = workspace(t);
  const file = path.join(root, 'missions.json');
  const entered = Promise.withResolvers();
  const release = Promise.withResolvers();
  const first = path.join(root, 'first.txt');
  const second = path.join(root, 'second.txt');
  const operations = { write: {
    effect: true,
    normalize: args => args,
    execute: async ({ target }) => {
      writeFileSync(target, 'effect', { flag: 'wx' });
      if (target === first) { entered.resolve(); await release.promise; }
    },
    verify: async ({ target }) => readFileSync(target, 'utf8') === 'effect',
  } };
  const loadEngine = () => createMissionEngine({ file, operations, authorize: () => true });
  const engine = loadEngine();
  const { id } = engine.create('Two effects', [
    fixture('first', 'write', { target: first }),
    fixture('second', 'write', { target: second }, ['first']),
  ]);
  const { finished } = engine.start(id);
  await entered.promise;
  try {
    assert.deepEqual(engine.setDispatchEnabled(false), { enabled: false, available: true });
    assert.throws(() => engine.start(id), /mission_dispatch_suspended/);
  } finally { release.resolve(); }
  await finished;
  const restored = loadEngine();
  assert.equal(restored.dispatchStatus().enabled, false);
  assert.equal(restored.status(id).state, 'paused');
  assert.deepEqual(restored.status(id).steps.map(step => step.state), ['verified', 'pending']);
  assert.throws(() => readFileSync(second), { code: 'ENOENT' });
  restored.setDispatchEnabled(true);
  await restored.start(id).finished;
  assert.equal(loadEngine().status(id).state, 'completed');
  assert.equal(readFileSync(second, 'utf8'), 'effect');
});

test('an unreadable dispatch record keeps new work suspended and preserves the record', t => {
  const file = path.join(workspace(t), 'missions.json');
  const marker = file + '.dispatch.json';
  writeFileSync(marker, 'invalid');
  const engine = createMissionEngine({ file, authorize: () => true,
    operations: { inspect: { effect: false, normalize: () => ({}), verify: async () => true } } });
  const { id } = engine.create('Observe', [fixture()]);
  assert.deepEqual(engine.dispatchStatus(), { enabled: false, available: false });
  assert.throws(() => engine.start(id), /mission_dispatch_suspended/);
  assert.throws(() => engine.setDispatchEnabled(true), /mission_dispatch_store_unavailable/);
  assert.equal(readFileSync(marker, 'utf8'), 'invalid');
});


test('startup writes conservative recovery durably and idempotently without dispatch or callbacks',t=>{
  const file=path.join(workspace(t),'state.json');
  let calls=0;
  const options={file,authorize:()=>true,changed:()=>calls++,observed:()=>calls++,operations:{
    effect:{effect:true,normalize:()=>({}),execute:async()=>{throw Error('must never execute on startup');},verify:async()=>false},
    inspect:{effect:false,normalize:()=>({}),verify:async()=>false}
  }};
  const initial=createMissionEngine(options);
  const first=initial.create('Interrupted effect',[fixture('one','effect')]);
  const second=initial.create('Interrupted read',[fixture('one','inspect')]);
  const original=JSON.parse(readFileSync(file,'utf8'));
  for(const item of original.missions){item.state='running';item.steps[0].state='running';}
  writeFileSync(file,JSON.stringify(original));
  const baseline=calls;
  const reopened=createMissionEngine(options);
  assert.equal(reopened.status(first.id).state,'paused');
  assert.equal(reopened.status(first.id).steps[0].state,'uncertain');
  assert.equal(reopened.status(second.id).steps[0].state,'pending');
  assert.equal(calls,baseline);
  const persisted=readFileSync(file,'utf8'),saved=JSON.parse(persisted);
  assert.deepEqual(saved.missions.map(m=>[m.state,m.steps[0].state]),[['paused','pending'],['paused','uncertain']]);
  createMissionEngine(options);
  assert.equal(readFileSync(file,'utf8'),persisted);assert.equal(calls,baseline);
});

test('mission step requires durable audit before a real effect and does not repeat an uncertain write',async t=>{
 const root=workspace(t),file=path.join(root,'missions.json'),target=path.join(root,'actual.txt'),auditRoot=path.join(root,'audit');
 const journal=createSecurityJournal({root:auditRoot});let writes=0,damageAfterWrite=false;
 const config={file,authorize:()=>true,audit:event=>journal.append(event),operations:{effect:{
  effect:true,normalize:()=>({}),execute:async()=>{writes++;writeFileSync(target,'verified output');if(damageAfterWrite)writeFileSync(path.join(auditRoot,'checkpoint.json'),'invalid');},
  verify:async()=>readFileSync(target,'utf8')==='verified output'
 }}};
 const engine=createMissionEngine(config);
 const first=engine.create('First audited effect',[fixture('first','effect')]);
 await engine.start(first.id).finished;assert.equal(engine.status(first.id).state,'completed');
 const rows=readFileSync(path.join(auditRoot,'events.jsonl'),'utf8').trimEnd().split('\n').map(l=>JSON.parse(l).body);
 assert.deepEqual(rows.map(r=>r.outcome),['started','completed']);assert.equal(rows[0].correlation,rows[1].correlation);
 damageAfterWrite=true;
 const second=engine.create('Second audited effect',[fixture('first','effect')]);
 await engine.start(second.id).finished;assert.equal(engine.status(second.id).steps[0].state,'uncertain');
 assert.equal(writes,2);
 await engine.start(second.id).finished;assert.equal(engine.status(second.id).steps[0].state,'uncertain');assert.equal(writes,2);
 const third=engine.create('Blocked effect',[fixture('first','effect')]);
 await engine.start(third.id).finished;assert.equal(engine.status(third.id).steps[0].state,'failed');assert.equal(writes,2);
});


test('quarantine readers see other instances discard and preserve every independent proposal',t=>{
 const file=path.join(workspace(t),'gaps.json'),options={file,getOperations:()=>({})};
 const a=createCapabilityGaps(options),b=createCapabilityGaps(options);
 const spec={title:'Inert proposal',description:'Only inert data',permissions:[],positive:['valid input'],negative:['reject invalid input'],source:'throw Error("never execute")'};
 const first=a.quarantine(['first_missing'],spec);
 assert.equal(b.list()[0].id,first.id);
 const second=b.quarantine(['second_missing'],spec);
 assert.equal(a.list().length,2);
 a.discard(first.id);
 assert.deepEqual(b.list().map(x=>x.id),[second.id]);
 const lock=file+'.writer-lock';mkdirSync(lock);
 assert.throws(()=>b.discard(second.id),/writer_busy_or_interrupted/);
 assert.equal(a.list().length,1);
 rmSync(lock,{recursive:true});
 writeFileSync(file,'broken');
 assert.throws(()=>a.list(),/quarantine_unavailable/);
 assert.throws(()=>b.quarantine(['third_missing'],spec),/quarantine_unavailable/);
 assert.equal(readFileSync(file,'utf8'),'broken');
});


test('persisted dispatch suspension from a separate writer prevents the next real effect',async t=>{
 const root=workspace(t),file=path.join(root,'external-dispatch.json');
 const entered=Promise.withResolvers(),release=Promise.withResolvers(),writes=[];
 const options={file,authorize:()=>true,operations:{write:{
  effect:true,normalize:a=>({name:a.name}),async execute({name}){
   writeFileSync(path.join(root,name),name,{flag:'wx'});writes.push(name);
   if(name==='first'){entered.resolve();await release.promise;}
  },async verify({name}){return readFileSync(path.join(root,name),'utf8')===name;}
 }}};
 const engine=createMissionEngine(options);
 const mission=engine.create('Two effects',[
  {id:'first',operation:'write',args:{name:'first'},dependsOn:[]},
  {id:'second',operation:'write',args:{name:'second'},dependsOn:['first']}
 ]);
 const {finished}=engine.start(mission.id);await entered.promise;
 try{writeFileSync(file+'.dispatch.json',JSON.stringify({version:1,enabled:false}));}
 finally{release.resolve();}
 await finished;
 assert.deepEqual(writes,['first']);
 assert.equal(engine.status(mission.id).state,'paused');
 assert.deepEqual(engine.status(mission.id).steps.map(x=>x.state),['verified','pending']);
 assert.equal(engine.dispatchStatus().enabled,false);
 assert.throws(()=>engine.start(mission.id),/dispatch_suspended/);
 const restored=createMissionEngine(options);
 restored.setDispatchEnabled(true);await restored.start(mission.id).finished;
 assert.deepEqual(writes,['first','second']);assert.equal(restored.status(mission.id).state,'completed');
});

// Regression: audit admission/completion are not authorization snapshots.
// Use real filesystem effects and the persistent security journal.
for(const event of ['started','completed']){
 for(const mode of ['revoke','cancel']){
  test('mission '+mode+' during durable '+event+' receipt cannot falsely confirm or repeat an effect',async t=>{
   const root=workspace(t),file=path.join(root,'state.json'),target=path.join(root,'effect.txt'),auditRoot=path.join(root,'audit');
   const journal=createSecurityJournal({root:auditRoot});
   let allowed=true,inject=true,writes=0,engine,id;
   const config={file,authorize:()=>allowed,audit:receipt=>{
    journal.append(receipt);
    if(inject&&receipt.outcome===event){
     inject=false;
     if(mode==='revoke')allowed=false;else engine.cancel(id);
    }
   },operations:{effect:{
    effect:true,normalize:()=>({}),
    async execute(){writes++;writeFileSync(target,'exact effect',{flag:'wx'});},
    async verify(){return readFileSync(target,'utf8')==='exact effect';}
   }}};
   engine=createMissionEngine(config);
   id=engine.create('One audited effect',[fixture('first','effect')]).id;
   await engine.start(id).finished;
   const result=engine.status(id);
   assert.notEqual(result.state,'completed');
   assert.notEqual(result.steps[0].state,'verified');
   assert.equal(writes,event==='started'?0:1);
   if(event==='started')assert.throws(()=>readFileSync(target),{code:'ENOENT'});
   else assert.equal(readFileSync(target,'utf8'),'exact effect');
   const rows=readFileSync(path.join(auditRoot,'events.jsonl'),'utf8').trimEnd().split('\n').map(line=>JSON.parse(line).body);
   assert.deepEqual(rows.map(r=>r.outcome),event==='started'?['started','failed_or_uncertain']:['started','completed','failed_or_uncertain']);
   assert.equal(new Set(rows.map(r=>r.correlation)).size,1);
   allowed=true;
   engine=createMissionEngine(config);
   assert.equal(engine.status(id).steps[0].state,event==='completed'?'uncertain':mode==='cancel'?'pending':'failed');
   if(mode==='cancel'){
    assert.equal(engine.status(id).state,'cancelled');
    assert.throws(()=>engine.start(id),/mission_not_authorized/);
   }else if(event==='completed'){
    await engine.start(id).finished;
    assert.equal(engine.status(id).state,'completed');
    assert.equal(writes,1);
   }
  });
 }
}
