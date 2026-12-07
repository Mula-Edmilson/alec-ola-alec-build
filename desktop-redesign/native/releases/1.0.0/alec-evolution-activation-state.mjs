// Trusted-host metadata only. No code loading, sandboxing or permission grants.
import { createHash, randomUUID } from 'node:crypto';
import { closeSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const HASH = /^[a-f0-9]{64}$/u;
const ID = /^[a-z][a-z0-9_]{0,47}$/u;
const MAX_BYTES = 16_384;
const sha = text => createHash('sha256').update(text).digest('hex');
const empty = () => ({ schema: 1, generation: 0, active: null, previous: null, pending: null });
const exactKeys = (object, fields) => object && typeof object === 'object' && !Array.isArray(object) &&
  Object.keys(object).length === fields.length && fields.every(key => Object.hasOwn(object, key));
function version(value) {
  if (!exactKeys(value, ['id', 'digest']) || typeof value.id !== 'string' || !ID.test(value.id) ||
      typeof value.digest !== 'string' || !HASH.test(value.digest)) throw Error('invalid_evolution_version');
  return { id: value.id, digest: value.digest };
}
const same = (a, b) => a !== null && b !== null && a.id === b.id && a.digest === b.digest;
function normalize(state) {
  if (!exactKeys(state, ['schema', 'generation', 'active', 'previous', 'pending']) || state.schema !== 1 ||
      !Number.isSafeInteger(state.generation) || state.generation < 0) throw Error('invalid_evolution_state');
  const active = state.active === null ? null : version(state.active);
  const previous = state.previous === null ? null : version(state.previous);
  const pending = state.pending === null ? null : version(state.pending);
  if (previous && (!active || previous.id !== active.id || same(previous, active)) ||
      pending && active && (pending.id !== active.id || same(pending, active))) throw Error('invalid_evolution_transition');
  return { schema: 1, generation: state.generation, active, previous, pending };
}

/** One ledger per capability, owned by a single trusted host in a protected directory.
 * verifyVersion must independently validate the manifest, bytes, authorization and sandbox gate.
 * verifyTrial must independently attest the completed trial. Neither callback may come from generated code.
 * The checksum detects corruption, NOT hostile writes. The host must enforce filesystem isolation.
 */
export function createEvolutionActivationState({ file, verifyVersion, verifyTrial }) {
  if (typeof file !== 'string' || !file || typeof verifyVersion !== 'function' || typeof verifyTrial !== 'function') {
    throw Error('trusted_activation_host_required');
  }
  function read() {
    let bytes;
    try { bytes = readFileSync(file); }
    catch (error) { if (error.code === 'ENOENT') return empty(); throw error; }
    try {
      if (bytes.length > MAX_BYTES) throw Error('size');
      const envelope = JSON.parse(bytes.toString('utf8'));
      if (!exactKeys(envelope, ['state', 'checksum'])) throw Error('envelope');
      const state = normalize(envelope.state);
      if (sha(JSON.stringify(state)) !== envelope.checksum) throw Error('checksum');
      return state;
    } catch (error) { throw Error('evolution_state_integrity_failed', { cause: error }); }
  }
  function write(state, changes) {
    const next = normalize({ ...state, ...changes, generation: state.generation + 1 });
    const payload = JSON.stringify({ state: next, checksum: sha(JSON.stringify(next)) });
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
    const temp = file + '.' + randomUUID() + '.tmp';
    let fd;
    try {
      fd = openSync(temp, 'wx', 0o600);
      writeFileSync(fd, payload, 'utf8');
      fsyncSync(fd);
      closeSync(fd); fd = undefined;
      renameSync(temp, file);
    } finally {
      if (fd !== undefined) closeSync(fd);
      rmSync(temp, { force: true });
    }
    return structuredClone(next);
  }
  function verify(value) {
    if (value !== null && verifyVersion(Object.freeze({ ...value })) !== true) throw Error('evolution_version_not_verified');
  }
  function begin(candidate) {
    const state = read();
    const next = version(candidate);
    if (state.pending) throw Error('evolution_trial_already_pending');
    if (state.active && (next.id !== state.active.id || same(next, state.active))) throw Error('invalid_evolution_transition');
    verify(state.active); verify(next);
    // Stable pointer remains unchanged during trial. Host runs trial only in its verified isolation.
    return write(state, { pending: next });
  }
  function confirm(candidate) {
    const state = read(); const next = version(candidate);
    if (!same(state.pending, next)) throw Error('evolution_trial_mismatch');
    verify(state.active); verify(next);
    if (verifyTrial(Object.freeze({ ...next }), state.generation) !== true) throw Error('evolution_trial_not_verified');
    return write(state, { active: next, previous: state.active, pending: null });
  }
  function recoverInterrupted() {
    const state = read(); verify(state.active);
    // Never resume or run pending code automatically after a process interruption.
    return state.pending ? write(state, { pending: null }) : structuredClone(state);
  }
  function rollback() {
    const state = read();
    if (state.pending) return recoverInterrupted();
    if (!state.previous) throw Error('evolution_rollback_unavailable');
    // Deliberately do not invoke or verify the faulty active version to recover.
    verify(state.previous);
    return write(state, { active: state.previous, previous: null, pending: null });
  }
  // The caller has just independently verified the previous version in its
  // isolation boundary. A stale proof must never change the stable pointer.
  // Unlike rollback(), this also discards an interrupted candidate without
  // loading it or trying to verify the faulty active version.
  function restorePrevious(expectedGeneration) {
    const state = read();
    if (state.generation !== expectedGeneration) throw Error('evolution_recovery_stale_state');
    if (!state.previous) throw Error('evolution_rollback_unavailable');
    verify(state.previous);
    if (verifyTrial(Object.freeze({ ...state.previous }), state.generation) !== true) throw Error('evolution_recovery_not_verified');
    return write(state, { active: state.previous, previous: null, pending: null });
  }
  // Recovery may replace a damaged version only after the host has proved
  // the new candidate in its independent isolation boundary. Prefer rollback
  // if any previously approved version is still healthy.
  function restoreGenerated(candidate,expectedGeneration,expectedActive){
    const state=read(),next=version(candidate);
    if(state.generation!==expectedGeneration||state.active?.digest!==expectedActive)throw Error('evolution_recovery_stale_state');
    if(!state.active||state.active.id!==next.id||same(state.active,next)||same(state.pending,next))throw Error('invalid_evolution_transition');
    const healthy=v=>v!==null&&verifyVersion(Object.freeze({...v}))===true&&verifyTrial(Object.freeze({...v}),state.generation)===true;
    if(healthy(state.active)||healthy(state.previous))throw Error('evolution_verified_recovery_exists');
    verify(next);
    if(verifyTrial(Object.freeze({...next}),state.generation)!==true)throw Error('evolution_recovery_not_verified');
    return write(state,{active:next,previous:null,pending:null});
  }
  // Explicit trusted-host revocation: do not load or verify the revoked code.
  function deactivate() {
    const state = read();
    if (!state.active && !state.pending) return structuredClone(state);
    return write(state, { active: null, previous: null, pending: null });
  }
  function stable() { const state = read(); verify(state.active); return structuredClone(state.active); }
  return Object.freeze({ inspect: () => structuredClone(read()), stable, begin, confirm, recoverInterrupted, rollback, restorePrevious, restoreGenerated, deactivate });
}
