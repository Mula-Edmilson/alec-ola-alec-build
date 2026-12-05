import assert from 'node:assert/strict';
import { test } from 'node:test';
import { localIntent, runLocalIntent, localIntentMessage, windowsOpenOperation } from './alec-local-intent.mjs';

test('explicit aliases resolve to canonical Windows applications', () => {
  assert.deepEqual(localIntent('ALEC, por favor, abre o Bloco de Notas!'), {
    tool: 'open', args: { target: 'notepad.exe' }, label: 'Bloco de Notas',
  });
  assert.equal(localIntent('Abre o VLC.exe.').args.target, 'vlc.exe');
  assert.equal(localIntent('Abre o Explorador de Ficheiros').args.target, 'explorer.exe');
});

test('hypothetical, second actions, paths and unrecognised targets do not run the reflex', () => {
  for (const text of [
    'Como abrir o VLC?', 'Não abras o VLC.', 'Abre o VLC e pausa o filme.',
    'Abre o VLC\nAbre o Notepad', 'Abre "VLC"', 'Abre https://vlc.exe',
    'Abre C:\\Tools\\vlc.exe', 'Estou cansado desta música', 'Abre a Calculadora',
  ]) assert.equal(localIntent(text), null, text);
});

const intent = localIntent('Abre VLC');
const signal = new AbortController().signal;
const registry = execute => () => [{ name: 'open', parameters: { safeParse: data => ({ success: true, data }) }, execute }];

test('only verified receipts report success and an uncertain launch is never repeated', async () => {
  let calls = 0;
  const tools = registry(async (args, ctx) => {
    calls++;
    assert.deepEqual(args, intent.args);
    assert.equal(ctx.signal, signal);
    return 'Windows accepted the launch request.';
  });
  const result = await runLocalIntent(intent, tools, () => 'effect_unknown', signal);
  assert.equal(result.state, 'UNVERIFIED');
  assert.equal(calls, 1);
  assert.match(localIntentMessage('VLC', result.state), /ficou por confirmar/);
  assert.equal((await runLocalIntent(intent, tools, () => 'verified', signal)).state, 'COMPLETED');
});

test('policy failures and cancellation never fall through to another executor', async () => {
  let calls = 0;
  const tools = registry(async () => { calls++; throw Error('Not approved'); });
  assert.equal((await runLocalIntent(intent, tools, () => 'verified', signal)).state, 'BLOCKED');
  assert.equal(await runLocalIntent(intent, () => [], () => 'verified', signal), null);
  const aborted = new AbortController();
  aborted.abort();
  assert.equal((await runLocalIntent(intent, tools, () => 'verified', aborted.signal)).state, 'CANCELLED');
  assert.equal(calls, 1);
});

test('known Windows app aliases share one objective key while file and website targets stay distinct', () => {
  for (const target of ['VLC', ' vlc.exe ', 'https://VLC.exe/']) {
    assert.deepEqual(windowsOpenOperation({ target, app: 'Firefox' }), { target: 'vlc.exe', app: undefined });
  }
  for (const target of ['https://vlc.exe/manual', 'https://videolan.org/', 'C:\\Media\\vlc.exe', '~/Documents']) {
    const args = { target, app: 'Firefox' };
    assert.equal(windowsOpenOperation(args), args);
  }
});
