import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createEvolutionActivationState } from './alec-evolution-activation-state.mjs';
const v1 = { id: 'converter', digest: 'a'.repeat(64) };
const v2 = { id: 'converter', digest: 'b'.repeat(64) };
function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'alec-evolution-state-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const file = join(root, 'state.json');
  const verified = new Set([v1.digest, v2.digest]);
  let trial = true;
  const open = () => createEvolutionActivationState({ file, verifyVersion: value => verified.has(value.digest), verifyTrial: () => trial });
  return { file, verified, open, trial: value => { trial = value; } };
}
test('version is never stable before independent gate and trial confirmation', t => {
  const f = fixture(t), ledger = f.open();
  assert.equal(ledger.stable(), null);
  f.verified.delete(v1.digest);
  assert.throws(() => ledger.begin(v1), /not_verified/);
  assert.equal(ledger.inspect().generation, 0);
  f.verified.add(v1.digest); ledger.begin(v1);
  assert.equal(ledger.stable(), null);
  f.trial(false);
  assert.throws(() => ledger.confirm(v1), /trial_not_verified/);
  f.trial(true); ledger.confirm(v1);
  assert.deepEqual(f.open().stable(), v1);
});
test('abrupt child process exit leaves pending version recoverable without running it', t => {
  const f = fixture(t), ledger = f.open(); ledger.begin(v1); ledger.confirm(v1);
  const moduleUrl = new URL('./alec-evolution-activation-state.mjs', import.meta.url).href;
  const source = 'import {createEvolutionActivationState as create} from ' + JSON.stringify(moduleUrl) + '; const ledger=create({file:' + JSON.stringify(f.file) + ',verifyVersion:()=>true,verifyTrial:()=>true}); ledger.begin(' + JSON.stringify(v2) + '); process.exit(17);';
  const child = spawnSync(process.execPath, ['--input-type=module', '-e', source], { timeout: 5000, encoding: 'utf8' });
  assert.equal(child.status, 17, child.stderr);
  const recovered = f.open(); assert.deepEqual(recovered.inspect().pending, v2); assert.deepEqual(recovered.stable(), v1);
  assert.equal(recovered.recoverInterrupted().pending, null); assert.deepEqual(f.open().stable(), v1);
});
test('rollback restores known version even when current version fails verification', t => {
  const f = fixture(t), ledger = f.open(); ledger.begin(v1); ledger.confirm(v1); ledger.begin(v2); ledger.confirm(v2);
  f.verified.delete(v2.digest); assert.throws(() => ledger.stable(), /not_verified/);
  assert.deepEqual(ledger.rollback().active, v1); assert.deepEqual(f.open().stable(), v1);
  assert.throws(() => ledger.rollback(), /unavailable/);
});
test('refuses mismatched version, concurrent trial and corrupt metadata without overwriting', t => {
  const f = fixture(t), ledger = f.open(); ledger.begin(v1);
  assert.throws(() => ledger.begin(v2), /already_pending/); assert.throws(() => ledger.confirm(v2), /mismatch/);
  const data = JSON.parse(readFileSync(f.file, 'utf8')); data.state.pending.digest = v2.digest;
  const corrupted = JSON.stringify(data); writeFileSync(f.file, corrupted);
  assert.throws(() => f.open().recoverInterrupted(), /integrity_failed/);
  assert.equal(readFileSync(f.file, 'utf8'), corrupted);
});
test('rejects failed revalidation, invalid version identifiers and untrusted async approvals', t => {
  const f = fixture(t), ledger = f.open();
  assert.throws(() => ledger.begin({ id: '../core', digest: v1.digest }), /invalid_evolution_version/);
  ledger.begin(v1); f.verified.delete(v1.digest); assert.throws(() => ledger.confirm(v1), /not_verified/);
  assert.equal(ledger.recoverInterrupted().pending, null);
  const asyncHost = createEvolutionActivationState({ file: f.file, verifyVersion: async () => true, verifyTrial: () => true });
  assert.throws(() => asyncHost.begin(v1), /not_verified/);
});

test('generated recovery cannot replace a healthy version or an interrupted candidate and requires fresh independent proof',t=>{
 const f=fixture(t),ledger=f.open(),v3={id:'converter',digest:'c'.repeat(64)};
 f.verified.add(v3.digest);
 ledger.begin(v1);ledger.confirm(v1);
 assert.throws(()=>ledger.restoreGenerated(v2,ledger.inspect().generation,v1.digest),/verified_recovery_exists/);
 ledger.begin(v2);f.verified.delete(v1.digest);
 assert.throws(()=>ledger.restoreGenerated(v2,ledger.inspect().generation,v1.digest),/invalid_evolution_transition/);
 assert.throws(()=>ledger.restoreGenerated(v3,0,v1.digest),/stale_state/);
 f.trial(false);
 assert.throws(()=>ledger.restoreGenerated(v3,ledger.inspect().generation,v1.digest),/not_verified/);
 f.trial(true);
 const generation=ledger.inspect().generation;
 assert.deepEqual(ledger.restoreGenerated(v3,generation,v1.digest).active,v3);
 assert.equal(ledger.inspect().pending,null);assert.equal(ledger.inspect().previous,null);
 assert.deepEqual(f.open().stable(),v3);
});
