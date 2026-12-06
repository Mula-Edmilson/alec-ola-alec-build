import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { createMissionEngine, normalizeMission } from './alec-mission-engine.mjs';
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
