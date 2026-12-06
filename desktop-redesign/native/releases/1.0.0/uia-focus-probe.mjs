import fs from 'node:fs';
import { observeManualFocus } from './alec-manual-focus.mjs';

const [readyFile, resultFile] = process.argv.slice(2);
const stop = new AbortController();
const deadline = setTimeout(() => stop.abort(), 12_000);
observeManualFocus({ signal: stop.signal,
  onReady: () => fs.writeFileSync(readyFile, 'ready', { flag: 'wx' }),
  onFocus: app => {
    if (app !== 'powershell.exe') return;
    fs.writeFileSync(resultFile, JSON.stringify({ state:'verified', observation:'foreground_focus_event' }), { flag:'wx' });
    stop.abort();
  },
  onStop: ready => {
    clearTimeout(deadline);
    if (!ready || !fs.existsSync(resultFile)) process.exitCode = 1;
  },
});
