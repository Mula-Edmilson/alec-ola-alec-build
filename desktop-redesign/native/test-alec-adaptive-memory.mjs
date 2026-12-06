import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createMemory,explicitMemory} from './alec-adaptive-memory.mjs';
function lab(fn){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'alec-mem-'));try{fn(path.join(dir,'memory.json'));}finally{fs.rmSync(dir,{recursive:true,force:true});}}
test('review, persistence, dedup, disable and delete',()=>lab(file=>{let m=createMemory(file);m.propose('project','Aerion usa mapas');m.propose('project','Aerion usa mapas');assert.equal(m.snapshot().entries.length,1);const id=m.snapshot().entries[0].id;assert.equal(m.context('Aerion',{provider:'local'}),'');m.review(id,'approved');m=createMemory(file);assert.match(m.context('Aerion',{provider:'local'}),/Aerion/);assert.equal(m.context('outro assunto',{provider:'local'}),'');m.review(id,'disabled');assert.equal(m.context('Aerion',{provider:'local'}),'');m.review(id,'delete');assert.equal(createMemory(file).snapshot().entries.length,0);}));
test('cloud opt-in, remote exclusion, explicit request, bounded context and secret filter',()=>lab(file=>{const m=createMemory(file);const p=explicitMemory('ALEC, memoriza que prefiro português');assert.equal(p.category,'preference');m.propose(p.category,p.text);m.review(m.snapshot().entries[0].id,'approved');assert.equal(m.context('ola',{provider:'gemini'}),'');m.setCloud(true);assert.match(m.context('ola',{provider:'gemini'}),/português/);assert.equal(m.context('ola',{provider:'local',remote:true}),'');assert.equal(m.context('ola',{provider:'local',cc:true}),'');assert.equal(explicitMemory('Olá'),null);assert.equal(explicitMemory('remember how to do this'),null);assert.equal(explicitMemory('recorda como fizemos isto'),null);assert.throws(()=>m.propose('note','password: abc'));assert.ok(m.context('ola',{provider:'local'}).length<420);m.setTraits([0,20,40,60,80,100]);assert.match(createMemory(file).style(),/brevity 100/);assert.throws(()=>m.setTraits([101]));}));
test('corrupt store is never overwritten',()=>lab(file=>{fs.writeFileSync(file,'broken');const m=createMemory(file);assert.ok(m.snapshot().problem);assert.throws(()=>m.propose('note','teste'));assert.equal(fs.readFileSync(file,'utf8'),'broken');}));

test('a correction keeps identity and is withheld until reviewed again', () => lab(file => {
  const m = createMemory(file);
  m.propose('project', 'Resolve usa a versão anterior');
  const original = m.snapshot().entries[0];
  m.review(original.id, 'approved');
  m.propose('project', 'Resolve usa uma variante');
  assert.throws(() => m.correct(original.id, 'Resolve usa uma variante'), /Já existe/);
  assert.throws(() => m.correct(original.id, 'senha: segredo'), /sensível/);
  m.correct(original.id, 'Resolve usa a versão actual');
  const reloaded = createMemory(file);
  assert.deepEqual(reloaded.snapshot().entries[0], {
    id: original.id, category: 'project', text: 'Resolve usa a versão actual', status: 'pending',
  });
  assert.equal(reloaded.context('Resolve', { provider: 'local' }), '');
  reloaded.review(original.id, 'approved');
  assert.match(reloaded.context('Resolve', { provider: 'local' }), /actual/);
}));

test('retention preserves old profiles by default and removes expired entries from persistence and context', () => lab(file => {
  let now = Date.UTC(2026, 0, 1);
  const clock = () => now;
  const memory = createMemory(file, { clock });
  memory.propose('project', 'Resolve usa mapas');
  const oldProfile = JSON.parse(fs.readFileSync(file, 'utf8'));
  delete oldProfile.retentionDays;
  fs.writeFileSync(file, JSON.stringify(oldProfile));
  let loaded = createMemory(file, { clock });
  assert.equal(loaded.snapshot().retentionDays, 0);
  const { id } = loaded.snapshot().entries[0];
  loaded.review(id, 'approved');
  loaded.setRetention(30);
  now += 29 * 86_400_000;
  loaded.propose('project', 'Resolve usa imagens');
  assert.match(loaded.context('Resolve', { provider: 'local' }), /mapas/);
  now += 86_400_000;
  loaded = createMemory(file, { clock });
  assert.doesNotMatch(loaded.context('Resolve', { provider: 'local' }), /mapas/);
  assert.deepEqual(loaded.snapshot().entries.map(entry => entry.text), ['Resolve usa imagens']);
  assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /mapas/);
  loaded.setRetention(0);
  now += 365 * 86_400_000;
  assert.equal(createMemory(file, { clock }).snapshot().entries.length, 1);
}));

test('memory provenance survives restart and correction awaits fresh approval', () => lab(file => {
  let now = 1000;
  const config = { clock: () => now };
  let mem = createMemory(file, config);
  mem.propose('project', 'Resolve usa React', 'voice_request');
  const { id } = mem.snapshot().entries[0];
  assert.deepEqual(mem.snapshot().entries[0].provenance, { source: 'voice_request', createdAt: 1000 });
  now = 2000;
  mem.review(id, 'approved');
  mem = createMemory(file, config);
  assert.deepEqual(mem.snapshot().entries[0].provenance,
    { source: 'voice_request', createdAt: 1000, reviewedAt: 2000 });
  assert.doesNotMatch(mem.context('Resolve', { provider: 'local' }), /voice_request|reviewedAt/);
  assert.throws(() => mem.propose('project', 'Outro projecto usa React', 'model'), /Origem/);
  now = 3000;
  mem.correct(id, 'Resolve usa Svelte');
  assert.deepEqual(mem.snapshot().entries[0].provenance, { source: 'panel', createdAt: 3000 });
  assert.equal(mem.context('Resolve', { provider: 'local' }), '');
  mem.propose('project', 'AERION usa mapas', 'typed_request');
  mem.propose('note', 'Legacy entry');
  mem = createMemory(file, config);
  assert.equal(mem.snapshot().problem, '');
  assert.equal(mem.snapshot().entries[1].provenance.source, 'typed_request');
  assert.equal(mem.snapshot().entries[2].provenance, undefined);
}));
test('opposite approved preferences are withheld until the user decides and stay resolved after restart', () => lab(file => {
  const context = { provider: 'local' };
  const store = createMemory(file);
  const original = store.propose('preference', 'Gosto de interfaces escuras.', 'panel').entries[0];
  store.review(original.id, 'approved');
  const request = explicitMemory('memoriza que não gosto de interfaces escuras');
  const snapshot = store.propose(request.category, request.text, 'typed_request');
  const later = snapshot.entries[1];
  assert.deepEqual(snapshot.replacementIds, [later.id]);
  assert.match(store.context('interfaces', context), /Gosto de interfaces escuras/);
  const legacy = JSON.parse(fs.readFileSync(file, 'utf8'));
  legacy.entries[1].status = 'approved';
  fs.writeFileSync(file, JSON.stringify(legacy));
  const reopened = createMemory(file);
  assert.deepEqual(reopened.snapshot().conflictIds, [original.id, later.id]);
  assert.equal(reopened.context('interfaces', context), '');
  reopened.review(later.id, 'approved');
  const after = createMemory(file);
  assert.equal(after.snapshot().entries[0].status, 'disabled');
  assert.equal(after.snapshot().entries[0].text, original.text);
  assert.equal(after.snapshot().conflictIds, undefined);
  assert.match(after.context('interfaces', context), /não gosto de interfaces escuras/);
  assert.doesNotMatch(after.context('interfaces', context), /Gosto de interfaces escuras/);
}));
