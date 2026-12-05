import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(process.argv[2] ?? 'upstream', 'showcase/tauri/sidecar');
const path = resolve(root, 'sidekick.mjs');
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
copyFileSync(new URL('./alec-local-intent.mjs', import.meta.url), resolve(root, 'alec-local-intent.mjs'));
writeFileSync(path, updated);
