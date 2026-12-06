import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { test } from 'node:test';
import { z } from 'zod';
import { createTools } from '../tools.mjs';
import { createDirectLiveActions, createLiveCore, createReliableRegistry, operationEvidence } from '../alec-live-transport.mjs';
import { createMissionEngine } from '../alec-mission-engine.mjs';
import { createMissionOperations } from '../alec-mission-operations.mjs';
import { localIntent, localIntentMessage, runLocalIntent } from '../alec-local-intent.mjs';

test('same mission verifies a real local file through the Normal and Live native registries', { skip: process.platform !== 'win32' }, async () => {
  const root = await mkdtemp(path.join(os.homedir(), 'alec-mission-e2e-'));
  try {
    const file = path.join(root, 'evidence.txt');
    const text = 'ALEC native filesystem verification';
    await writeFile(file, text);
    const sha256 = createHash('sha256').update(text).digest('hex');
    const generated = await readFile(new URL('../sidekick.mjs', import.meta.url), 'utf8');
    const begin = generated.indexOf('let alecMissionStore, alecCognitiveTools;');
    const end = generated.indexOf('async function alecExtensionPermission', begin);
    assert.ok(begin >= 0 && end > begin);
    const { tools } = createTools({ allowActions: () => true, skipAllow: () => true,
      workdir: root, userName: 'fixture', ui: () => {}, ask: async () => 'Allow', openUrl: () => {},
      onCommitments: () => {}, showList: () => {}, fmtWhen: () => '', commitmentsText: () => '' });
    const expose = vm.runInThisContext('(scope) => { const { process, alecContext, config, update, alecPath, CONFIG_PATH, z, createMissionEngine, createMissionOperations, operationEvidence, alecSharedTools, panel, panelNote, alecExtensionPermission, localIntent, localIntentMessage, runLocalIntent } = scope; ' +
      generated.slice(begin, end) + '\nreturn { alecCognitiveToolList, alecMissions }; }');
    const scope = { process, alecContext: { getStore: () => undefined }, config: { allowActions: true },
      update: { installing: false }, alecPath: path, CONFIG_PATH: path.join(root, 'config.json'), z,
      createMissionEngine, createMissionOperations, operationEvidence, localIntent, localIntentMessage, runLocalIntent,
      panel: () => {}, panelNote: () => {}, alecExtensionPermission: async () => {},
      alecSharedTools: () => wrapped.tools() };
    const { alecCognitiveToolList, alecMissions } = expose(scope);
    const wrapped = createReliableRegistry({ registry: () => [...tools, ...alecCognitiveToolList()] });
    const normal = wrapped.tools().find(tool => tool.name === 'alec_mission');
    const ctx = { signal: new AbortController().signal, toolCallId: 'normal-1' };
    const missionArgs = {
      action: 'create', goal: 'Verify the native text fixture',
      steps: [{ id: 'verify', operation: 'verify_text_file', args: { path: file, sha256 }, dependsOn: [] }],
    };
    const normalCreated = await normal.execute(missionArgs, ctx);
    await normal.execute({ action: 'start', id: normalCreated.mission.id }, ctx);

    const core = createLiveCore({ registry: wrapped.tools, nativePolicy: true, schema: t => z.toJSONSchema(t.parameters) });
    const live = createDirectLiveActions({ core, authorize: () => true });
    try {
      async function complete(id) {
        for (let attempt = 0; attempt < 50; attempt++) {
          const item = alecMissions().status(id);
          if (item.state === 'completed') return item;
          if (item.state === 'failed' || item.state === 'paused') throw Error('Native mission did not verify: ' + item.state);
          await new Promise(resolve => setTimeout(resolve, 25));
        }
        throw Error('Native mission timeout');
      }
      assert.equal((await complete(normalCreated.mission.id)).steps[0].state, 'verified');
      const submitted = await live.call({ id: 'live-create', name: 'alec_mission', args: missionArgs });
      assert.equal(submitted.status, 'native_result');
      const mission = JSON.parse(submitted.result.output).mission;
      const started = await live.call({ id: 'live-start', name: 'alec_mission', args: { action: 'start', id: mission.id } });
      assert.equal(started.status, 'native_result');
      assert.equal((await complete(mission.id)).steps[0].state, 'verified');
      await writeFile(file, 'changed');
      const nextCtx = { signal: new AbortController().signal, toolCallId: 'normal-2' };
      const changed = await normal.execute(missionArgs, nextCtx);
      await normal.execute({ action: 'start', id: changed.mission.id }, nextCtx);
      await assert.rejects(complete(changed.mission.id), /did not verify/);
    } finally { live.close(); }
  } finally { await rm(root, { recursive: true, force: true }); }
});
