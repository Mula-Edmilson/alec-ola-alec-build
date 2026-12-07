import { randomUUID } from 'node:crypto';
import { closeSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const STEP_STATES = new Set(['pending', 'running', 'verified', 'failed', 'uncertain']);
const MISSION_STATES = new Set(['ready', 'running', 'paused', 'failed', 'completed', 'cancelled']);
const ID = /^[a-z][a-z0-9_-]{0,39}$/i;
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const LIMIT = 16;
const RETAIN = 12;
const MAX_PARALLEL_READS = 2;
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
    const operation = operations[step.operation];
    const args = operation.normalize(step.args);
    if (operation.inputs && operation.inputs(args).some(id => !step.dependsOn.includes(id))) {
      throw Error('invalid_mission_input_reference');
    }
    return { id: step.id, operation: step.operation, args, dependsOn: [...step.dependsOn] };
  });
  const remaining = new Map(steps.map(step => [step.id, step]));
  const sorted = [];
  while (remaining.size) {
    const next = [...remaining.values()].find(step => step.dependsOn.every(id => ids.has(id) && !remaining.has(id)));
    if (!next) throw Error('invalid_mission_dependencies');
    remaining.delete(next.id);
    sorted.push(next);
  }
  for (const step of sorted) {
    const operation = operations[step.operation];
    for (const input of operation.inputs?.(step.args) ?? []) {
      const inputOperation = sorted.find(parent => parent.id === input)?.operation;
      if (![operation.inputOperation].flat().includes(inputOperation)) {
        throw Error('invalid_mission_input_type');
      }
    }
  }
  return { goal: goal.trim(), steps: sorted };
}

function writeCheckpoint(file, data) {
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const temp = file + '.' + randomUUID() + '.tmp';
  let fd;
  try {
    fd=openSync(temp,'wx',0o600);
    writeFileSync(fd,data,'utf8');
    fsyncSync(fd);
    closeSync(fd);fd=undefined;
    renameSync(temp,file);
  } finally {
    if(fd!==undefined)closeSync(fd);
    rmSync(temp,{force:true});
  }
}

export function createMissionEngine({ file, operations, authorize, clock = Date.now, changed = () => {}, observed = () => {}, audit = () => {}, diagnostic = () => {} }) {
  if (typeof authorize !== 'function') throw Error('missing_mission_authorizer');
  let missions = [];
  let active = null;
  const switchFile = file + '.dispatch.json';
  let dispatchEnabled = true;
  let dispatchStoreUnavailable = false,dispatchSeen=false;
  function refreshDispatch(){
    if(dispatchStoreUnavailable)return;
    try {
    const input = readFileSync(switchFile);
    if (input.length > 128) throw Error('mission_dispatch_store_limit');
    const saved = JSON.parse(input.toString('utf8'));
    if (saved?.version !== 1 || typeof saved.enabled !== 'boolean') throw Error('invalid_mission_dispatch_store');
      dispatchEnabled=saved.enabled;dispatchSeen=true;
    }catch(error){
      if(error.code!=='ENOENT'||dispatchSeen){dispatchStoreUnavailable=true;dispatchEnabled=false;}
    }
    if(!dispatchEnabled&&active)active.pauseRequested=true;
  }
  refreshDispatch();
  const dispatchStatus=()=>{refreshDispatch();return {enabled:dispatchEnabled,available:!dispatchStoreUnavailable};};
  const notify = () => { try { changed(); } catch {} };
  function save(next) {
    const data = JSON.stringify({ version: 1, missions: next });
    if (Buffer.byteLength(data) > MAX_FILE) throw Error('mission_store_limit');
    writeCheckpoint(file, data);
    missions = next;
    // Auxiliary cognitive observation can never change a verified mission outcome.
    try { observed(missions.map(view)); } catch {}
    notify();
  }
  try {
    const content = readFileSync(file);
    if (content.length > MAX_FILE) throw Error('mission_store_limit');
    const data = JSON.parse(content.toString('utf8'));
    if (data.version !== 1 || !Array.isArray(data.missions) || data.missions.length > RETAIN) throw Error('invalid_mission_store');
    const seen = new Set();
    let interrupted=false;
    missions = data.missions.map(item => {
      if (!UUID.test(item.id) || seen.has(item.id) || !MISSION_STATES.has(item.state) ||
          !Number.isSafeInteger(item.updated) || !Number.isSafeInteger(item.revision) || item.revision < 1 ||
          !Array.isArray(item.steps) || item.steps.some(step => !STEP_STATES.has(step.state))) throw Error('invalid_mission_checkpoint');
      if (item.cancellationRequested !== undefined &&
          (item.cancellationRequested !== true || item.state !== 'running')) throw Error('invalid_mission_cancellation');
      seen.add(item.id);
      const plan = normalizeMission(item.goal, item.steps, operations);
      const saved = new Map(item.steps.map(step => [step.id, step]));
      const states = new Map(item.steps.map(step => [step.id, step.state]));
      const steps = plan.steps.map(step => {
        const record = saved.get(step.id);
        const operation = operations[step.operation];
        const checkpoint = record.state === 'verified' && operation.checkpoint
          ? operation.checkpoint(record.checkpoint) : undefined;
        return { ...step, state: record.state, ...(checkpoint ? { checkpoint } : {}) };
      });
      for (const step of steps) {
        if (step.state !== 'pending' && step.dependsOn.some(id => states.get(id) !== 'verified')) throw Error('invalid_checkpoint_dependency');
        if (step.state === 'running') { interrupted=true; step.state = operations[step.operation].effect ? 'uncertain' : 'pending'; }
      }
      if(item.state==='running'||item.cancellationRequested)interrupted=true;
      return { id: item.id, goal: plan.goal, revision: item.revision, updated: item.updated,
        state: item.cancellationRequested ? 'cancelled' : item.state === 'running' ? 'paused' : item.state, steps };
    });
    // Persist conservative recovery before exposing the engine or permitting
    // dispatch. Do not invoke panel/observation callbacks during construction.
    if(interrupted){
      const recovered=JSON.stringify({version:1,missions});
      if(Buffer.byteLength(recovered)>MAX_FILE)throw Error('mission_store_limit');
      writeCheckpoint(file,recovered);
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw Error('mission_store_unavailable', { cause: error });
  }
  const get = id => {
    const item = missions.find(entry => entry.id === id);
    if (!item) throw Error('mission_not_found');
    return item;
  };
  const view = ({ id, goal, state, revision, updated, steps, cancellationRequested }) => ({
    id, goal, state, revision, updated,
    ...(cancellationRequested ? { cancellationRequested: true } : {}),
    steps: steps.map(({ id, operation, state, dependsOn }) => ({ id, operation, state, dependsOn: [...dependsOn] })),
  });
  function put(item) {
    const next = { ...item, updated: clock() };
    if (next.state !== 'running') delete next.cancellationRequested;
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
  function stepState(item, id, state, checkpoint) {
    return { ...item, steps: item.steps.map(step => step.id === id
      ? { ...step, state, ...(checkpoint ? { checkpoint } : {}) } : step) };
  }
  function readyBatch(item, first) {
    const isParallelRead = step => {
      const operation = operations[step.operation];
      return step.state === 'pending' && operation.parallelRead === true &&
        operation.effect === false && !operation.execute;
    };
    if (!isParallelRead(first)) return [first];
    const verified = new Set(item.steps.filter(step => step.state === 'verified').map(step => step.id));
    const batch = [];
    for (const step of item.steps) {
      if (verified.has(step.id)) continue;
      if (!isParallelRead(step) || !step.dependsOn.every(id => verified.has(id))) break;
      batch.push(step);
      if (batch.length === MAX_PARALLEL_READS) break;
    }
    return batch.length ? batch : [first];
  }
  async function runStep(item, step, signal) {
    const operation = operations[step.operation];
    const recovering = step.state === 'uncertain';
    let uncertain = recovering;
    let checkpoint;
    let verified = false,deferred=false;
    let started = false,stage='admission';
    const report=reason=>{try{diagnostic({operation:step.operation,stage,reason});}catch{}};
    const correlation=randomUUID();
    const record=outcome=>audit({action:'mission_step',resource:step.operation,correlation,outcome});
    const bounded = AbortSignal.any([signal, AbortSignal.timeout(operation.timeout ?? 25_000)]);
    const previous = Object.fromEntries(item.steps
      .filter(parent => step.dependsOn.includes(parent.id) && parent.state === 'verified' && parent.checkpoint)
      .map(parent => [parent.id, structuredClone(parent.checkpoint)]));
    try {
      bounded.throwIfAborted();
      if(!dispatchStatus().enabled)return {id:step.id,state:recovering?'uncertain':'pending'};
      if (authorize() !== true) throw Error('mission_not_authorized');
      stage='audit_start';record('started');started=true;
      if(!dispatchStatus().enabled){deferred=true;throw Error('mission_dispatch_suspended');}
      // The durable admission may itself coincide with cancellation or revocation.
      // Recheck before marking an effect uncertain or invoking any handler.
      bounded.throwIfAborted();
      if(authorize()!==true)throw Error('mission_not_authorized');
      stage='execute';
      let execution;
      if (!recovering) {
        uncertain = operation.effect;
        if (operation.execute) execution = await operation.execute(step.args, bounded, previous);
      }
      bounded.throwIfAborted();
      if (authorize() !== true) throw Error('mission_not_authorized');
      stage='verify';
      const result = await operation.verify(step.args, bounded, previous, execution);
      if (operation.checkpoint && result) checkpoint = operation.checkpoint(result);
      bounded.throwIfAborted();
      verified = authorize() === true && (operation.checkpoint ? !!checkpoint : result === true);
      if(!verified)report('verification_not_confirmed');
    } catch(error) {
      // Fixed codes only: never log arbitrary provider errors or paths.
      const allowed=new Set(['mission_not_authorized','mission_tool_unavailable','security_audit_blocked','security_audit_write_unconfirmed','security_audit_writer_busy_or_interrupted','security_audit_outcome_unconfirmed','permission_revoked']);
      report(bounded.aborted?(signal.aborted?'cancelled':'timeout'):allowed.has(error?.message)?error.message:'operation_error');
      verified = false;
    }
    if(started){
      try{
        record(verified?'completed':deferred?'blocked':'failed_or_uncertain');
        // A persisted receipt is not authority to expose a result after a
        // concurrent revocation or cancellation. Preserve possible effects for
        // verification-only recovery, never dispatch them a second time.
        if(verified&&(bounded.aborted||authorize()!==true)){
          verified=false;
          stage='audit_finish';
          report('authorization_or_cancel_after_audit');
          record('failed_or_uncertain');
        }
      }catch{stage='audit_finish';report('audit_unconfirmed');verified=false;deferred=false;}
    }
    const state = verified ? 'verified' : uncertain ? 'uncertain' : signal.aborted||deferred ? 'pending' : 'failed';
    return { id: step.id, state, checkpoint: verified ? checkpoint : undefined };
  }
  async function work(id, run) {
    const { signal } = run.controller;
    while (true) {
      const item = get(id);
      if (signal.aborted) return put({ ...item, state: 'cancelled' });
      const step = item.steps.find(candidate => candidate.state !== 'verified');
      if (!step) return put({ ...item, state: 'completed' });
      if (run.pauseRequested || !dispatchStatus().enabled || step.state === 'failed' || authorize() !== true) {
        return put({ ...item, state: 'paused' });
      }
      const batch = readyBatch(item, step);
      if (step.state !== 'uncertain') {
        put(batch.reduce((next, candidate) => stepState(next, candidate.id, 'running'), item));
      }
      const results = await Promise.all(batch.map(candidate => runStep(item, candidate, signal)));
      const next = results.reduce((current, result) =>
        stepState(current, result.id, result.state, result.checkpoint), get(id));
      let state = 'running';
      if (signal.aborted) state = 'cancelled';
      else if (results.some(result => result.state === 'uncertain')) state = 'paused';
      else if (results.some(result => result.state === 'failed')) state = 'failed';
      put({ ...next, state });
      if (state !== 'running') return;
    }
  }
  function setDispatchEnabled(enabled) {
    refreshDispatch();
    if (typeof enabled !== 'boolean' || dispatchStoreUnavailable) throw Error('mission_dispatch_store_unavailable');
    if (dispatchEnabled === enabled) return dispatchStatus();
    try {
      writeCheckpoint(switchFile, JSON.stringify({ version: 1, enabled }));
    } catch (error) {
      dispatchEnabled = false;
      dispatchStoreUnavailable = true;
      if (active) active.pauseRequested = true;
      notify();
      throw Error('mission_dispatch_store_unavailable', { cause: error });
    }
    dispatchEnabled = enabled;dispatchSeen=true;
    if (!enabled && active) active.pauseRequested = true;
    notify();
    return dispatchStatus();
  }
  function start(id) {
    if (!dispatchStatus().enabled) throw Error('mission_dispatch_suspended');
    if (active) throw Error('mission_busy');
    const item = get(id);
    if (!['ready', 'paused', 'failed'].includes(item.state) || authorize() !== true) throw Error('mission_not_authorized');
    if (item.steps.some(step => step.state === 'failed')) throw Error('mission_replan_required');
    const run = { id, controller: new AbortController(), pauseRequested: false };
    active = run;
    let receipt;
    try {
      receipt = put({ ...item, state: 'running' });
    } catch (error) {
      active = null;
      throw error;
    }
    const finished = Promise.resolve().then(() => work(id, run)).finally(() => {
      active = null;
      notify();
    });
    return { receipt, finished };
  }
  function pause(id) {
    const item = get(id);
    if (active?.id !== id || active.controller.signal.aborted || item.state !== 'running') {
      throw Error('mission_not_pausable');
    }
    if (!active.pauseRequested) {
      active.pauseRequested = true;
      notify();
    }
    return status(item.id);
  }
  function status(id) {
    const item = get(id);
    const current = view(item);
    return active?.id === id && active.pauseRequested && !active.controller.signal.aborted && item.state === 'running'
      ? { ...current, pauseRequested: true }
      : current;
  }
  function cancel(id) {
    const item = get(id);
    if (active?.id === id) {
      if (item.state !== 'running' || item.cancellationRequested) return view(item);
      const receipt = put({ ...item, cancellationRequested: true });
      active.controller.abort();
      return receipt;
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
    const byId = new Map(completed.map(step => [step.id, step]));
    return put({ ...item, state: 'ready', revision: item.revision + 1,
      steps: normalized.steps.map(step => byId.get(step.id) ?? { ...step, state: 'pending' }) });
  }
  function forget(id) {
    const item = get(id);
    if (active?.id === id || !['completed', 'cancelled'].includes(item.state)) throw Error('mission_not_removable');
    save(missions.filter(entry => entry.id !== id));
    return true;
  }
  function recordDemonstration(goal, verifiedOpenings, operation = 'open_application') {
    if (!['open_application', 'focus_application'].includes(operation)) throw Error('invalid_demonstration_operation');
    if (!Array.isArray(verifiedOpenings) || !verifiedOpenings.length || verifiedOpenings.length > LIMIT) throw Error('invalid_demonstration');
    if (missions.length >= RETAIN) throw Error('mission_history_full');
    const steps = verifiedOpenings.map((app, index) => ({
      id: 'step-' + (index + 1), operation, args: { app },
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
  return Object.freeze({ create, start, pause, cancel, replan, forget, demonstration, recordDemonstration,
    list: () => missions.map(item => status(item.id)), status, dispatchStatus, setDispatchEnabled, get active() { return active?.id ?? null; } });
}
