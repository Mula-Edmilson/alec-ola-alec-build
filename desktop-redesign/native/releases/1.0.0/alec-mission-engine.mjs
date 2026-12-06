import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const STEP_STATES = new Set(['pending', 'running', 'verified', 'failed', 'uncertain']);
const MISSION_STATES = new Set(['ready', 'running', 'paused', 'failed', 'completed', 'cancelled']);
const ID = /^[a-z][a-z0-9_-]{0,39}$/i;
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const LIMIT = 16;
const RETAIN = 12;
const MAX_FILE = 192 * 1024;

export function normalizeMission(goal, plan, operations) {
  if (typeof goal !== 'string' || !goal.trim() || goal.length > 240 || /[\p{C}]/u.test(goal)) throw Error('invalid_mission_goal');
  if (!Array.isArray(plan) || !plan.length || plan.length > LIMIT) throw Error('invalid_mission_steps');
  const ids = new Set();
  const steps = plan.map(step => {
    if (!step || typeof step.id !== 'string' || !ID.test(step.id) || ids.has(step.id) ||
        !Object.hasOwn(operations, step.operation) || !Array.isArray(step.dependsOn) ||
        step.dependsOn.some(id => typeof id !== 'string' || !ID.test(id)) ||
        new Set(step.dependsOn).size !== step.dependsOn.length) throw Error('invalid_mission_step');
    ids.add(step.id);
    return { id: step.id, operation: step.operation, args: operations[step.operation].normalize(step.args), dependsOn: [...step.dependsOn] };
  });
  const remaining = new Map(steps.map(step => [step.id, step]));
  const sorted = [];
  while (remaining.size) {
    const next = [...remaining.values()].find(step => step.dependsOn.every(id => ids.has(id) && !remaining.has(id)));
    if (!next) throw Error('invalid_mission_dependencies');
    remaining.delete(next.id);
    sorted.push(next);
  }
  return { goal: goal.trim(), steps: sorted };
}

export function createMissionEngine({ file, operations, authorize, clock = Date.now, changed = () => {} }) {
  if (typeof authorize !== 'function') throw Error('missing_mission_authorizer');
  let missions = [];
  let active = null;
  const notify = () => { try { changed(); } catch {} };
  function save(next) {
    const data = JSON.stringify({ version: 1, missions: next });
    if (Buffer.byteLength(data) > MAX_FILE) throw Error('mission_store_limit');
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
    const temp = file + '.' + randomUUID() + '.tmp';
    try {
      writeFileSync(temp, data, { flag: 'wx', mode: 0o600 });
      renameSync(temp, file);
    } finally { rmSync(temp, { force: true }); }
    missions = next;
    notify();
  }
  try {
    const content = readFileSync(file);
    if (content.length > MAX_FILE) throw Error('mission_store_limit');
    const data = JSON.parse(content.toString('utf8'));
    if (data.version !== 1 || !Array.isArray(data.missions) || data.missions.length > RETAIN) throw Error('invalid_mission_store');
    const seen = new Set();
    missions = data.missions.map(item => {
      if (!UUID.test(item.id) || seen.has(item.id) || !MISSION_STATES.has(item.state) ||
          !Number.isSafeInteger(item.updated) || !Number.isSafeInteger(item.revision) || item.revision < 1 ||
          !Array.isArray(item.steps) || item.steps.some(step => !STEP_STATES.has(step.state))) throw Error('invalid_mission_checkpoint');
      seen.add(item.id);
      const plan = normalizeMission(item.goal, item.steps, operations);
      const states = new Map(item.steps.map(step => [step.id, step.state]));
      const steps = plan.steps.map(step => ({ ...step, state: states.get(step.id) }));
      for (const step of steps) {
        if (step.state !== 'pending' && step.dependsOn.some(id => states.get(id) !== 'verified')) throw Error('invalid_checkpoint_dependency');
        if (step.state === 'running') step.state = operations[step.operation].effect ? 'uncertain' : 'pending';
      }
      return { id: item.id, goal: plan.goal, revision: item.revision, updated: item.updated,
        state: item.state === 'running' ? 'paused' : item.state, steps };
    });
  } catch (error) {
    if (error.code !== 'ENOENT') throw Error('mission_store_unavailable', { cause: error });
  }
  const get = id => {
    const item = missions.find(entry => entry.id === id);
    if (!item) throw Error('mission_not_found');
    return item;
  };
  const view = ({ id, goal, state, revision, updated, steps }) => ({
    id, goal, state, revision, updated,
    steps: steps.map(({ id, operation, state, dependsOn }) => ({ id, operation, state, dependsOn: [...dependsOn] })),
  });
  function put(item) {
    const next = { ...item, updated: clock() };
    save([next, ...missions.filter(entry => entry.id !== item.id)]);
    return view(next);
  }
  function create(goal, plan) {
    const normalized = normalizeMission(goal, plan, operations);
    const id = randomUUID();
    if (missions.length >= RETAIN) throw Error('mission_history_full');
    return put({ id, goal: normalized.goal, revision: 1, state: 'ready',
      steps: normalized.steps.map(step => ({ ...step, state: 'pending' })) });
  }
  function stepState(item, id, state) {
    return { ...item, steps: item.steps.map(step => step.id === id ? { ...step, state } : step) };
  }
  async function work(id, signal) {
    while (!signal.aborted) {
      let item = get(id);
      const step = item.steps.find(candidate => candidate.state !== 'verified');
      if (!step) return put({ ...item, state: 'completed' });
      const operation = operations[step.operation];
      if (step.state === 'failed' || authorize() !== true) return put({ ...item, state: 'paused' });
      const recovering = step.state === 'uncertain';
      if (!recovering) {
        put(stepState(item, step.id, 'running'));
        item = get(id);
      }
      let verified = false;
      let uncertain = recovering;
      const bounded = AbortSignal.any([signal, AbortSignal.timeout(25_000)]);
      try {
        bounded.throwIfAborted();
        if (authorize() !== true) throw Error('mission_not_authorized');
        if (!recovering) {
          uncertain = operation.effect;
          if (operation.execute) await operation.execute(step.args, bounded);
        }
        bounded.throwIfAborted();
        if (authorize() !== true) throw Error('mission_not_authorized');
        verified = await operation.verify(step.args, bounded) === true;
        bounded.throwIfAborted();
        if (authorize() !== true) verified = false;
      } catch { verified = false; }
      const next = verified ? 'verified' : uncertain ? 'uncertain' : signal.aborted ? 'pending' : 'failed';
      const state = signal.aborted ? 'cancelled' : verified ? 'running' : uncertain ? 'paused' : 'failed';
      put({ ...stepState(get(id), step.id, next), state });
      if (!verified || signal.aborted) return;
    }
  }
  function start(id) {
    if (active) throw Error('mission_busy');
    const item = get(id);
    if (!['ready', 'paused', 'failed'].includes(item.state) || authorize() !== true) throw Error('mission_not_authorized');
    if (item.steps.some(step => step.state === 'failed')) throw Error('mission_replan_required');
    const controller = new AbortController();
    const receipt = put({ ...item, state: 'running' });
    const finished = Promise.resolve().then(() => work(id, controller.signal)).finally(() => {
      active = null;
      notify();
    });
    active = { id, controller, finished };
    return { receipt, finished };
  }
  function cancel(id) {
    const item = get(id);
    if (active?.id === id) {
      active.controller.abort();
      return { ...view(item), cancellationRequested: true };
    }
    if (!['ready', 'paused', 'failed'].includes(item.state)) throw Error('mission_not_cancellable');
    return put({ ...item, state: 'cancelled' });
  }
  function replan(id, plan) {
    const item = get(id);
    if (!['ready', 'paused', 'failed'].includes(item.state) ||
        item.steps.some(step => step.state === 'uncertain')) throw Error('mission_not_replannable');
    const completed = item.steps.filter(step => step.state === 'verified');
    if (completed.some(step => plan.some(candidate => candidate.id === step.id))) throw Error('mission_verified_step_is_immutable');
    const normalized = normalizeMission(item.goal, [...completed, ...plan], operations);
    const ids = new Set(completed.map(step => step.id));
    return put({ ...item, state: 'ready', revision: item.revision + 1,
      steps: normalized.steps.map(step => ({ ...step, state: ids.has(step.id) ? 'verified' : 'pending' })) });
  }
  function forget(id) {
    const item = get(id);
    if (active?.id === id || !['completed', 'cancelled'].includes(item.state)) throw Error('mission_not_removable');
    save(missions.filter(entry => entry.id !== id));
    return true;
  }
  function recordDemonstration(goal, verifiedOpenings) {
    if (!Array.isArray(verifiedOpenings) || !verifiedOpenings.length || verifiedOpenings.length > LIMIT) throw Error('invalid_demonstration');
    if (missions.length >= RETAIN) throw Error('mission_history_full');
    const steps = verifiedOpenings.map((app, index) => ({
      id: 'step-' + (index + 1), operation: 'open_application', args: { app },
      dependsOn: index ? ['step-' + index] : [],
    }));
    const plan = normalizeMission(goal, steps, operations);
    return put({ id: randomUUID(), goal: plan.goal, revision: 1, state: 'completed',
      steps: plan.steps.map(step => ({ ...step, state: 'verified' })) });
  }
  function demonstration(id) {
    const item = get(id);
    if (item.state !== 'completed' || item.steps.some(step => step.state !== 'verified')) throw Error('mission_demonstration_unverified');
    return normalizeMission(item.goal, item.steps, operations);
  }
  return Object.freeze({ create, start, cancel, replan, forget, demonstration, recordDemonstration,
    list: () => missions.map(view), status: id => view(get(id)), get active() { return active?.id ?? null; } });
}
