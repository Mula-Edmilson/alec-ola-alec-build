import { appendFileSync, copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(process.argv[2] ?? 'upstream', 'showcase/tauri/sidecar');
const path = resolve(root, 'sidekick.mjs');
const transport = resolve(root, 'alec-live-transport.mjs');
const source = readFileSync(path, 'utf8');
const importAnchor = 'import {createReliableRegistry,restrictedConversationRequest,';
const promptAnchor = "  const handoff = routeForTurn(turnWords || '(system)');";
function replaceOnce(text, anchor, replacement) {
  if (text.split(anchor).length !== 2) throw Error('Unexpected ALEC 0.8.5 integration point: ' + anchor);
  return text.replace(anchor, replacement);
}

const guard = `  if (process.platform === 'win32' && !busy && !intro && !news && !image && !note &&
      !retrying && !alecLiveLocked && !alecContext.getStore() && config.allowActions) {
    const intent = localIntent(turnWords);
    if (intent) {
      const localController = new AbortController();
      const previousController = controller;
      controller = localController;
      busy = true;
      let result;
      try {
        menu();
        result = await runLocalIntent(intent, alecSharedTools, operationEvidence, localController.signal);
      } finally {
        busy = false;
        if (controller === localController) controller = previousController;
        menu();
      }
      if (result) {
        logLine('alec_local_intent', { id: result.id, tool: intent.tool, state: result.state });
        return say(localIntentMessage(intent.label, result.state), result.state === 'COMPLETED' ? undefined : 'concerned');
      }
    }
  }
`;

let updated = replaceOnce(source, importAnchor,
  "import { localIntent, runLocalIntent, localIntentMessage } from './alec-local-intent.mjs';\n" +
  'import {operationEvidence,createReliableRegistry,restrictedConversationRequest,');
updated = replaceOnce(updated, promptAnchor, guard + promptAnchor);
const transportSource = readFileSync(transport, 'utf8');
const openKeyAnchor = " if(name==='open'&&typeof args.target==='string'){";
const openKey = " if(name==='open'&&process.platform==='win32')args=windowsOpenOperation(args);\n";
const transportUpdated = "import { windowsOpenOperation } from './alec-local-intent.mjs';\n" +
  replaceOnce(transportSource, openKeyAnchor, openKey + openKeyAnchor);
copyFileSync(new URL('./alec-local-intent.mjs', import.meta.url), resolve(root, 'alec-local-intent.mjs'));
writeFileSync(path, updated);
writeFileSync(transport, transportUpdated);

appendFileSync(resolve(root, 'test/operational-precision.test.mjs'), `
test('Windows app aliases cannot issue a second launch in the same objective', { skip: process.platform !== 'win32' }, async () => {
  let calls = 0;
  const tool = {
    name: 'open', parameters: z.object({ target: z.string(), app: z.string().optional() }),
    execute: async () => { calls++; return 'Windows accepted the launch request.'; },
  };
  const registry = createReliableRegistry({ registry: () => [tool] });
  const signal = new AbortController().signal;
  const normal = registry.tools()[0];
  await normal.execute({ target: 'VLC' }, { signal, toolCallId: 'normal-open' });
  await assert.rejects(normal.execute({ target: 'vlc.exe' }, { signal, toolCallId: 'normal-duplicate' }), /repeated_operation/);
  const core = createLiveCore({ registry: registry.tools, nativePolicy: true, schema: () => ({ type: 'object' }) });
  const live = createDirectLiveActions({ core, authorize: () => true });
  try {
    await live.call({ id: 'live-open', name: 'open', args: { target: 'VLC' } });
    const duplicate = await live.call({ id: 'live-duplicate', name: 'open', args: { target: 'https://vlc.exe' } });
    assert.equal(duplicate.error, 'repeated_operation');
    assert.equal(calls, 2);
  } finally {
    live.close();
  }
});
`);
