import assert from 'node:assert/strict';
import { access, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';

test('a late or failed capture cannot restore coordinates from a previous capture', async () => {
  const folder = await mkdtemp(path.join(os.tmpdir(), 'alec-vision-order-'));
  const entered = path.join(folder, 'entered');
  const release = path.join(folder, 'release');
  const helper = path.join(folder, 'hands.mjs');
  const prior = process.env.ROAMIES_HANDS;
  let pending;
  try {
    const build = [
      'import { writeFile, access } from "node:fs/promises";',
      'import { setTimeout as delay } from "node:timers/promises";',
      'const [command,file,spec]=process.argv.slice(2);',
      'const entered=' + JSON.stringify(entered) + ', release=' + JSON.stringify(release) + ';',
      'const window = {id:7,bounds:[0,0,800,600],app:"Fixture"};',
      'if(command==="capture"){',
      ' if(spec==="app:slow"){await writeFile(entered,"ready");',
      '  for(let i=0;i<160;i++){if(await access(release).then(()=>true,()=>false))break;await delay(25);}}',
      ' if(spec==="app:missing"){console.log(JSON.stringify({ok:false,error:"capture failed"}));process.exit(0);}',
      ' await writeFile(file,spec);console.log(JSON.stringify({ok:true,window,pixels:[800,600]}));',
      '} else {console.log(JSON.stringify({ok:true,window,done:["click_at"]}));}',
    ].join('\n');
    await writeFile(helper, build);
    process.env.ROAMIES_HANDS = helper;
    const { createTools } = await import('../tools.mjs');
    const { tools } = createTools({ allowActions: () => true, skipAllow: () => true, ui: () => {},
      ask: async () => true, userName: 'fixture', openUrl: () => {}, onCommitments: () => {},
      showList: () => {}, fmtWhen: String, commitmentsText: () => '' });
    const capture = tools.find(tool => tool.name === 'take_screenshot');
    const click = tools.find(tool => tool.name === 'act_in_app');
    const ctx = { toolCallId: 'vision-order' };
    pending = capture.execute({ target: 'slow' }, ctx).then(
      value => ({ value }), error => ({ error }));
    const signal = AbortSignal.timeout(4000);
    while (!await access(entered).then(() => true, () => false)) await delay(25, undefined, { signal });
    const fresh = await capture.execute({ target: 'fresh' }, ctx);
    assert.equal(Buffer.from(fresh.content[1].data, 'base64').toString(), 'app:fresh');
    await writeFile(release, 'advance');
    assert.match((await pending).error?.message ?? '', /superseded/);
    await assert.rejects(capture.execute({ target: 'missing' }, ctx), /capture failed/);
    await assert.rejects(click.execute({ target: 'window:7', steps: [{ do: 'click_at', x: 32, y: 20 }] }, ctx),
      /fresh screenshot of this exact window/);
  } finally {
    if (pending) {
      await writeFile(release, 'advance').catch(() => {});
      await pending;
    }
    if (prior === undefined) delete process.env.ROAMIES_HANDS;
    else process.env.ROAMIES_HANDS = prior;
    await rm(folder, { recursive: true, force: true });
  }
});
