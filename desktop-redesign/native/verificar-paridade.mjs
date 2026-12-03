// Fail closed: all native functionality modules remain byte-identical to the pinned upstream.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import path from 'node:path';
const root=path.resolve(process.argv[2]||'upstream');
const git=(...a)=>execFileSync('git',['-C',root,...a],{encoding:'utf8',maxBuffer:16*1024*1024});
assert.equal(git('rev-parse','HEAD').trim(),'362645466349f4c520ad453d94a94c2481776c2f');
const allowed=new Set([
 "showcase/tauri/src-tauri/hands-win/src/win.rs",
 "showcase/tauri/src-tauri/hands-win/src/main.rs",
 'showcase/tauri/sidecar/tools.mjs',
 'showcase/tauri/sidecar/safety.mjs',
 'showcase/tauri/sidecar/test/fish.test.mjs',
 'showcase/tauri/src-tauri/build.rs',
 'showcase/tauri/src-tauri/Cargo.toml',
 "showcase/tauri/src-tauri/icons/icon.ico","showcase/tauri/src-tauri/icons/32x32.png","showcase/tauri/src-tauri/icons/128x128.png","showcase/tauri/src-tauri/icons/128x128@2x.png","showcase/tauri/src-tauri/icons/icon.png","showcase/tauri/src-tauri/icons/icon.icns",
 'showcase/tauri/sidecar/sidekick.mjs','showcase/tauri/sidecar/speaker.mjs',
 'showcase/tauri/sidecar/test/prompt.test.mjs',
 'showcase/tauri/sidecar/test/snooze.test.mjs',
 'showcase/tauri/sidecar/fish.mjs','showcase/tauri/sidecar/local.mjs',
 'showcase/panel/index.html','showcase/panel/panel.js','showcase/panel/panel.css',
 "showcase/roamies/glass.js","showcase/roamies/agent.js","showcase/roamies/agent-cards.js","showcase/roamies/agent-panel.js","showcase/roamies/ink.js","showcase/roamies/sidebar.js","showcase/roamies/notch.js",
 'showcase/roamies/12-sidekick.js','showcase/roamies/jarvis.js','showcase/roamies/10-dither.js','showcase/roamies/ask-bar.js','showcase/roamies/core.js','showcase/roamies/host.js','showcase/desktop.html','showcase/onboarding/onboarding.js','showcase/onboarding/index.html',
 'showcase/tauri/src-tauri/tauri.conf.json','showcase/tauri/src-tauri/src/main.rs',
 'showcase/tauri/src-tauri/src/voice.rs',
 'showcase/tauri/src-tauri/voice-win/src/main.rs','showcase/tauri/src-tauri/voice-win/src/wake.rs'
]);
const drawReceiptFixtures=['cardsize','deep','hands','listcard'].map(name=>'showcase/tauri/sidecar/test/'+name+'.test.mjs');
for(const filename of drawReceiptFixtures)allowed.add(filename);
for(const line of git('diff','--name-status','HEAD').trim().split('\n').filter(Boolean)){
 const [status,file]=line.trimEnd().split('\t');
 assert.equal(status,'M','No native source deletion, rename or replacement allowed: '+line);
 assert.ok(allowed.has(file),'Unexpected modification: '+file);
}
const newAllowed=new Set(['showcase/tauri/sidecar/alec-qr-runtime.mjs','showcase/tauri/sidecar/alec-qrcode.cjs','showcase/tauri/sidecar/alec-local-context.mjs','showcase/tauri/sidecar/alec-voice-preference.mjs','showcase/panel/alec-theme.css','showcase/tauri/sidecar/alec-bridge-supervisor.mjs','showcase/tauri/sidecar/alec-skill-hub.mjs','showcase/tauri/sidecar/alec-legacy-profile.mjs','showcase/tauri/sidecar/alec-wake-phrase.mjs','showcase/tauri/sidecar/test/alec-wake-phrase.test.mjs']);
newAllowed.add('showcase/tauri/sidecar/alec-sigma-vision.mjs');
newAllowed.add('showcase/tauri/sidecar/alec-sigma-supervisor.mjs');
newAllowed.add('showcase/tauri/sidecar/alec-update.mjs');
newAllowed.add('showcase/tauri/sidecar/alec-trust.mjs');
newAllowed.add('showcase/tauri/sidecar/alec-folder-access.mjs');
newAllowed.add('showcase/tauri/sidecar/alec-document-engine.mjs');
newAllowed.add('showcase/tauri/sidecar/alec-learn.mjs');
for(const n of ['alec-cloud.mjs','alec-cloud-local.mjs','alec-evolution.mjs'])newAllowed.add('showcase/tauri/sidecar/'+n);
newAllowed.add('showcase/tauri/sidecar/alec-adaptive-memory.mjs');
newAllowed.add('showcase/tauri/sidecar/alec-proactive.mjs');
newAllowed.add('showcase/tauri/sidecar/alec-spotify.mjs');
newAllowed.add('showcase/tauri/sidecar/alec-google.mjs');
newAllowed.add('showcase/tauri/sidecar/alec-microsoft.mjs');
newAllowed.add('showcase/tauri/sidecar/alec-windows-notifications.mjs');
newAllowed.add('showcase/tauri/sidecar/alec-universal.mjs');
for(const n of ['alec-agent-plans.mjs','alec-browser-adapter.mjs','alec-developer-adapter.mjs','alec-native-agents.mjs'])newAllowed.add('showcase/tauri/sidecar/'+n);
newAllowed.add('showcase/tauri/sidecar/alec-conversation.mjs');
newAllowed.add('showcase/roamies/alec-native-live.js');
newAllowed.add('showcase/roamies/alec-live-capture.js');
for(const n of ['alec-live-transport.mjs'])newAllowed.add('showcase/tauri/sidecar/'+n);
newAllowed.add('showcase/tauri/src-tauri/voice-win/src/alec_conversation.rs');
for(const f of git('ls-files','--others','--exclude-standard').trim().split('\n').filter(Boolean))assert.ok(newAllowed.has(f),'Unexpected added source: '+f);
const before=f=>git('show','HEAD:'+f).replace(/\r\n/g,'\n');
const after=f=>readFileSync(path.join(root,f),'utf8').replace(/\r\n/g,'\n');
// Only the pinned native folder-dialog dependency may change the upstream manifest.
const manifest='showcase/tauri/src-tauri/Cargo.toml';
const manifestAnchor='tauri-plugin-updater = "=2.14.1"';
assert.equal(before(manifest).split(manifestAnchor).length,2,'Expected unique upstream updater dependency');
assert.equal(after(manifest),before(manifest).replace(manifestAnchor,manifestAnchor+'\ntauri-plugin-dialog = "=2.8.4"'),'Only the pinned folder-dialog dependency is permitted in Cargo.toml');
const refs=s=>[...s.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)].map(m=>m[1]);
// Desktop adds exactly one reviewed local script after the original host. Keep the complete
// original sequence (including order), and reject duplicates, remote scripts or other additions.
for(const file of ['showcase/desktop.html','showcase/panel/index.html','showcase/onboarding/index.html']){
 const expected=refs(before(file));
 if(file==='showcase/desktop.html'){
  const host=expected.indexOf('roamies/host.js');
  assert.ok(host>=0 && expected.lastIndexOf('roamies/host.js')===host,'Unique native host script required');
  expected.splice(host+1,0,'roamies/alec-native-live.js');
 }
 assert.deepEqual(refs(after(file)),expected,file+': native script chain');
}
const core='showcase/tauri/sidecar/';
const protectedPaths=git('ls-files','showcase/roamies',core,'showcase/tauri/src-tauri/hands-win','showcase/tauri/src-tauri/voice-win').trim().split('\n').filter(f=>!allowed.has(f));
assert.ok(protectedPaths.length>30,'Native module inventory incomplete');
const tools=after(core+'tools.mjs');
const expectedTools=before(core+'tools.mjs')
  .replace("  async function hands(...args) {","  function hands(...args) { return handsWithSignal(undefined, ...args); }\n  async function handsWithSignal(signal, ...args) {\n    if (signal?.aborted) throw new Error('cancelled');")
  .replace("    try { r = await runHands(args, { timeout: 120_000, onLine }); } finally { if (acting) ui({ kind: 'hands', on: false }); }","    try { r = await runHands(args, { timeout: 120_000, onLine, signal }); } finally { if (acting) ui({ kind: 'hands', on: false }); }\n    if (signal?.aborted) throw new Error('cancelled');\n    if (signal && r.err && !r.stdout.trim()) throw new Error('hands_helper_failed');")
  .replace("          const act = () => hands('act', JSON.stringify(plan));","          const scopedHands = (...args) => handsWithSignal(ctx?.signal, ...args);\n          const act = () => scopedHands('act', JSON.stringify(plan));")
  .replace("              if (plan.app && /No matching window/.test(String(err?.message ?? err)) && await launchApp(plan.app, hands)) { res = await act(); return finish(res); }\n              // The window read earlier closed (a date picker or popup): use the app's front window instead.\n              if (!plan.window || !/No matching window/.test(String(err?.message ?? err))) throw err;\n              delete plan.window;\n              if (asked !== 'front' && lastRead?.app) plan.app = lastRead.app;\n              res = await act();","              if (!ctx?.signal?.aborted && plan.app && /No matching window/.test(String(err?.message ?? err)) && await launchApp(plan.app, scopedHands)) { res = await act(); return finish(res); }\n              // The original window can disappear. Never redirect its controls or coordinates.\n              throw err;")
  .replace("          function finish(res) {\n            // A helper without accessibility reports no controls: still say what happened, and never assume a window.","          function finish(res) {\n            if (res.cancelled || ctx?.signal?.aborted) throw new Error('cancelled');\n            if (!res.window?.id && !res.done?.length) throw new Error('effect_unverified');\n            // A helper without accessibility reports no controls: still say what happened, and never assume a window.")
  .replace('const drawn = [], shut = [];','const drawn = [], shut = [], voicedCaptions = [];').replace('said.push(...out.map((b) => b.caption));','said.push(...out.map((b) => b.caption));voicedCaptions.push(...out.filter(b=>b.voiced).map(b=>b.caption));').replace('const spoken = said.filter(Boolean);','const spoken = voicedCaptions.filter(Boolean);');
const expectedDesktopTools=expectedTools.replace("saveAvatarPin = () => {} }) {","saveAvatarPin = () => {}, folderWrite = () => null }) {").replace("        const exists = await fs.stat(expand(p)).then(() => true, () => false);\n        const v = checkWrite(p, HOME, { exists, own });","        const scoped = folderWrite(expand(p), content, ctx);\n        if (scoped !== null) return scoped;\n        const exists = await fs.stat(expand(p)).then(() => true, () => false);\n        const v = checkWrite(p, HOME, { exists, own });")
 .replace("folderWrite = () => null }) {","folderWrite = () => null, localFiles = null }) {")
 .replace("  const where = workdir === HOME","  const readPath=(value,options)=>localFiles?.local()?expand(at(value)):allowed(checkRead(at(value),HOME,options));\n  const where = workdir === HOME")
 .replace("allowed(checkRead(at(p), HOME))","readPath(p)")
 .replace("allowed(checkRead(at(dir), HOME))","readPath(dir)")
 .replace("allowed(checkRead(at(dir), HOME, { recursive: true }))","readPath(dir,{recursive:true})")
 .replaceAll("allowed(checkOpen(t, HOME, { executable: isFile }));","if(!localFiles?.local())allowed(checkOpen(t, HOME, { executable: isFile }));")
 .replace("      execute: async ({ path: p, content }, ctx) => {","      execute: async ({ path: p, content }, ctx) => {\n        if(localFiles?.local())return localFiles.writeFile(expand(at(p)),Buffer.from(content),ctx);")
 .replace("const v = classifyCommand(command, HOME, { exists: existsSync, cwd: workdir, own });","const v = localFiles?.local() ? null : classifyCommand(command, HOME, { exists: existsSync, cwd: workdir, own });")
 .replace("if (v.level === BLOCK) throw new Error(\`Blocked for safety: \${v.reason} Don't try","if (v?.level === BLOCK) throw new Error(\`Blocked for safety: \${v.reason} Don't try")
 .replace("if (v.level === ASK && !(await confirm(\`Run ","if (v?.level === ASK && !(await confirm(\`Run ")
 .replace("        const r = await run(sh, shArgs, { ...shOpts, cwd: workdir, env: { ...process.env, ...GIT_SAFE } });",`        const signal = ctx?.signal;
        signal?.throwIfAborted();
        const r = await run(sh, shArgs, {
          ...shOpts, cwd: workdir, env: { ...process.env, ...GIT_SAFE }, cancelSignal: signal
        });
        signal?.throwIfAborted();`)
 .replace("export const run = (cmd, args, { onLine, ...opts } = {}) => new Promise((res) => {","export const run = (cmd, args, { onLine, cancelSignal, ...opts } = {}) => new Promise((res) => {")
 .replace("  const child = execFile(cmd, args, { maxBuffer: 8 << 20, timeout: 60_000, windowsHide: true, ...opts, shell: false }, (err, stdout, stderr) => res({ err, stdout: String(stdout), stderr: String(stderr) }));",`  let termination;
  const child = execFile(cmd, args, { maxBuffer: 8 << 20, timeout: 60_000, windowsHide: true, ...opts, shell: false }, (err, stdout, stderr) => {
    cancelSignal?.removeEventListener('abort', abort);
    Promise.resolve(termination).then(() => res({ err, stdout: String(stdout), stderr: String(stderr) }));
  });
  function abort() {
    if (!child.pid || child.exitCode !== null || child.signalCode !== null) return;
    if (process.platform !== 'win32') {
      child.kill();
      return;
    }
    termination = new Promise(resolve => {
      execFile(path.join(process.env.SystemRoot || 'C:/Windows', 'System32', 'taskkill.exe'),
        ['/PID', String(child.pid), '/T', '/F'], { timeout: 5000, windowsHide: true }, error => {
          if (error && child.exitCode === null && child.signalCode === null) child.kill();
          resolve();
        });
    });
  }
  cancelSignal?.addEventListener('abort', abort, { once: true });
  if (cancelSignal?.aborted) abort();`)
 .replace("        drawn.push(...ids.map((p) => [p, parts.get(p)]));","")
 .replace("        ui({ kind: 'agent', e: { type: 'draw', id, seg: k, beats: out,",`        const receipt = inkWait(\`\${id}:render:\${k}\`, 30_000, ctx?.signal);
        ui({ kind: 'agent', e: { type: 'draw', id, seg: k, beats: out,`)
 .replace(`        // The first beat must show; later ones queue behind it on the overlay without holding this up.
        if (!k) {
          const started = await inkWait(\`\${id}:start:0\`, 15_000, ctx?.signal);
          if (started === 'stopped') return stopped();
          if (started === 'timeout') throw new Error("The drawing didn't show (the overlay isn't responding).");
        }`,`        const result = await receipt;
        if (result === 'stopped') return stopped();
        if (result !== 'rendered') {
          for (const part of ids) inkEvents.closed(part);
          const message = result === 'timeout'
            ? 'Overlay did not confirm rendering.'
            : 'Overlay reported a render failure. Some marks may have appeared.';
          if (!drawn.length) throw new Error(message);
          notes.push(\`Stopped at beat \${sg.from + 1}: \${message}\`);
          break;
        }
        drawn.push(...ids.map((p) => [p, parts.get(p)]));`)
 .replace("    waitDone: (id, beat, result)","    rendered: (id, seg, ok) => ink.waits.get(\`\${id}:render:\${seg}\`)?.(ok ? 'rendered' : 'render_failed'),\n    waitDone: (id, beat, result)")
 .replace("export const winOpen = (target, app = '') => run('powershell', ['-NoProfile', '-NonInteractive', '-Command', WIN_OPEN], { env:", "export const winOpen = (target, app = '', signal) => run('powershell', ['-NoProfile', '-NonInteractive', '-Command', WIN_OPEN], { timeout: 8000, cancelSignal: signal, env:")
 .replace("  // The helper's screenshot: one window or app (even behind others), or the screen; shrunk by the helper itself.",`  // Track exact paths only when their opening yielded an identifiable window.
  const openedWindows = new Map();
  const windowsName = value => path.win32.basename(String(value ?? '')).trim().replace(/\\.exe$/i, '').toLowerCase();
  async function openingHelper(signal, ...args) {
    if (!CAN_RUN || signal?.aborted) return null;
    const result = await runHands(args, { timeout: 1200, signal });
    if (result.err) return null;
    try { return JSON.parse(result.stdout); } catch { return null; }
  }
  async function openWindows(target, isUrl, isPath, app, signal) {
    const eligible = !isUrl && !/\\.(?:lnk|url)$/i.test(target);
    const localDocument = isPath && !/\\.exe$/i.test(target);
    const name = windowsName(target);
    const requestedApp = windowsName(app);
    const sameApp = w => [w.exe, w.app].some(s => windowsName(s) === name);
    const sameDocumentApp = w => !requestedApp || [w.exe,w.app].some(s=>windowsName(s)===requestedApp);
    const file = localDocument ? path.win32.basename(target).toLowerCase() : '';
    const fileStem = localDocument ? path.win32.parse(file).name : '';
    const titleMatches = w => {
      const title = String(w.title || '').trim().toLowerCase().replace(/^\\*/, '');
      return [file, fileStem].some(part => part && (title === part || [' - ', ' – ', ' — ', ' | '].some(separator => title.startsWith(part + separator))));
    };
    const key = target.toLowerCase();
    const previous = openedWindows.get(key);
    const before = eligible ? (await openingHelper(signal,'windows'))?.windows : null;
    signal?.throwIfAborted();
    const found = before?.find(w => localDocument
      ? sameDocumentApp(w) && (String(w.title||'').toLowerCase().includes(key) ||
        (previous?.id === w.id && previous.pid === w.pid && titleMatches(w)))
      : sameApp(w));
    if (found) {
      const focused = await openingHelper(signal,'focus-window','window:'+found.id);
      signal?.throwIfAborted();
      if (focused?.ok) return 'Reused verified window for ' + target + '.';
      throw new Error('The window is already open, but Windows did not bring it forward.');
    }
    const result = await winOpen(target, app, signal);
    signal?.throwIfAborted();
    if (result.err) throw new Error(result.stderr.trim() || 'Windows did not confirm the launch request.');
    // One bounded verification pass. Never launch again when the observation is inconclusive.
    const after = eligible ? (await openingHelper(signal,'windows'))?.windows : null;
    signal?.throwIfAborted();
    const verified = localDocument
      ? after?.filter(w => before && sameDocumentApp(w) && titleMatches(w) &&
          !before.some(old=>old.id===w.id&&old.pid===w.pid&&old.title===w.title))
      : after?.filter(sameApp);
    if (verified?.length === 1) {
      if (localDocument) {
        openedWindows.set(key,{id:verified[0].id,pid:verified[0].pid});
        if (openedWindows.size > 64) openedWindows.delete(openedWindows.keys().next().value);
      }
      return 'Opened and verified window for ' + target + '.';
    }
    return 'Windows accepted the launch request for ' + target + '. Window not verified yet.';
  }
  // The helper's screenshot: one window or app (even behind others), or the screen; shrunk by the helper itself.`)
 .replace('      execute: async ({ target, app }) => {','      execute: async ({ target, app }, ctx) => {')
 .replace('        let t = String(target).trim();',`        let t = String(target).trim();
        if (process.platform === 'win32') {
          // Correct the common mistaken URL only for an executable-shaped host with no path.
          const malformed = /^https?:\\/\\/([a-z0-9_-]+\\.exe)\\/?$/i.exec(t);
          if (malformed) t=malformed[1];
          if (!/^[a-z][a-z0-9+.-]*:\\/\\//i.test(t) && !/^mailto:/i.test(t)) {
            const local = expand(at(t));
            if (!/^[a-z]:[\\\\/]/i.test(t) && !/^[~/.\\\\]/.test(t) &&
                (/[/\\\\]/.test(t) || /\\.(?:pdf|docx?|xlsx?|pptx?|txt|csv|jpe?g|png|mp[34]|mkv|zip|lnk)$/i.test(t) ||
                 (/\\./.test(t) && await fs.stat(local).then(()=>true,()=>false)))) t=local;
          }
        }`)
 .replace('&& !/\\.app$/i.test(t)) t =','&& !/\\.app$/i.test(t) && !(process.platform === "win32" && /\\.exe$/i.test(t))) t =')
 .replace('\n        const isFile = /^[~/.]/.test(t) && await fs.stat(expand(t)).then((s)', '\n        const isFile = (/^[~/.]/.test(t) || /^[a-z]:[\\/\\\\]/i.test(t) || /^\\\\\\\\/.test(t)) && await fs.stat(expand(t)).then((s)')
 .replace('isPath = /^[~/.]/.test(t) || /^[a-z]:[\\\\/]/i.test(t);','isPath = /^[~/.]/.test(t) || /^[a-z]:[\\\\/]/i.test(t) || /^\\\\\\\\/.test(t);')
 .replace("        else if (process.platform === 'win32') r = await winOpen(isPath ? expand(t) : t, app && (isUrl || isPath) ? String(app) : '');",`        else if (process.platform === 'win32') {
          const result = await openWindows(isPath ? expand(t) : t, isUrl, isPath, app && (isUrl || isPath) ? String(app) : '', ctx?.signal);
          if (lastShot) lastShot.used = true;
          return result;
        }`)
 .replace("Open things with open, and make or edit files with write_file","Use open directly for applications, folders and documents. Do not launch them via start or Start-Process. Make or edit files with write_file")
 .replace("bounds, win: res.window?.id ?? null, turn }","bounds, win: res.window?.id ?? null, spec, turn }")
 .replace("  function lookups(spec, retry) {",`  function lookups(spec, retry) {
    // Keep UIA, OCR and snapping on the window that supplied the screenshot.
    const drawSpec = lastShot?.turn === turn && lastShot.win != null &&
      (spec === 'front' || lastShot.spec === spec) ? 'window:' + lastShot.win : spec;`)
 .replace("const where = lastShot?.turn === turn && lastShot.win != null ? \`window:\${lastShot.win}\` : spec;","const where = drawSpec;")
 .replace("hands('find-text', spec, find, 'scroll')","hands('find-text', drawSpec, find, 'scroll')")
 .replace("hands('ui', spec, 'controls').then((r) => (r.controls ?? []).filter","hands('ui', drawSpec, 'controls').then((r) => (r.controls ?? []).filter")
 .replace("        const [sh, shArgs, shOpts] = shellFor(command);",`        if (process.platform === 'win32') {
          const start = /^start\\s+""\\s+"([^"\\r\\n]+)"\\s*$/i.exec(command)
            ?? /^start\\s+([^\\s"/&|<>%!^]+)\\s*$/i.exec(command);
          if (start && !/[&|<>%!^]/.test(start[1])) {
            return tools.find(tool=>tool.name==='open').execute({target:start[1]},ctx);
          }
        }
        const [sh, shArgs, shOpts] = shellFor(command);`)
 .replace("$n = $env:ROAMIES_OPEN; $a = $null;",() => "$n = $env:ROAMIES_OPEN -replace '[.]exe$', ''; $a = $null;")
 .replace("  const windowsName = value => path.win32.basename(String(value ?? '')).trim().replace(/\\.exe$/i, '').toLowerCase();",`  const windowsName = value => {
    const name = path.win32.basename(String(value ?? '')).trim().replace(/\\.exe$/i, '').toLowerCase();
    return name === 'vlc media player' || name === 'videolan vlc' ? 'vlc' : name;
  };`)
 .replace("    const result = await runHands(args, { timeout: 1200, signal });","    const result = await runHands(args, { timeout: 2500, signal });")
 .replace("    const before = eligible ? (await openingHelper(signal,'windows'))?.windows : null;\n    signal?.throwIfAborted();",`    const before = eligible ? (await openingHelper(signal,'opening-windows'))?.windows : null;
    signal?.throwIfAborted();
    if (eligible && !localDocument && CAN_RUN && !Array.isArray(before)) {
      throw new Error('Could not verify existing Windows app windows. Do not launch a duplicate; report the failed window check.');
    }`)
 .replace("    const after = eligible ? (await openingHelper(signal,'windows'))?.windows : null;","    const after = eligible ? (await openingHelper(signal,'opening-windows'))?.windows : null;")
 .replace("          if (malformed) t=malformed[1];",`          if (malformed) t=malformed[1];
          const fileSuffix = /\\.(?:mkv|mp[34]|m4[av]|webm|wav|flac|avi|mov|wmv|mpe?g|srt|ass|pdf|docx?|xlsx?|pptx?|txt|csv|jpe?g|png|zip|7z|rar|lnk)$/i;
          const urlHost = /^https?:\\/\\/([^/?#:]+)(?:[/?#]|$)/i.exec(t)?.[1];
          if (urlHost && fileSuffix.test(urlHost)) {
            throw new Error('This is a filename presented as a website. Do not open it in a browser. Use its exact local path only if the user asked to open the file.');
          }`)
 .replace("/\\.(?:pdf|docx?|xlsx?|pptx?|txt|csv|jpe?g|png|mp[34]|mkv|zip|lnk)$/i.test(t)","fileSuffix.test(t)")
 .replace("Open a website, a file or folder, or an app by name","Open only the requested target. For an app request, pass the app name (e.g. VLC); never use the title or media filename of an existing window as the target. For a local file use its exact path. Open a website, a file or folder, or an app by name")
 .replace("const WIN_OPEN = \"try { if ($env:ROAMIES_OPEN_APP)",() => "const WIN_OPEN = \"if ($env:ROAMIES_REUSE_VLC -eq '1' -and (Get-Process -Name vlc -ErrorAction SilentlyContinue)) { [Console]::Error.WriteLine('VLC is already running. Could not confirm an existing window; no new instance was started.'); exit 3 }; try { if ($env:ROAMIES_OPEN_APP)")
 .replace("ROAMIES_OPEN: target, ROAMIES_OPEN_APP: app } });",() => "ROAMIES_OPEN: target, ROAMIES_OPEN_APP: app, ROAMIES_REUSE_VLC: !app && /^(?:vlc(?: media player)?|videolan vlc)(?:\\.exe)?$/i.test(path.win32.basename(target)) ? '1' : '0' } });")
 .replace("// Windows \"open\": Start-Process",() => "export async function searchText(pattern, dir, runner = run) {\n  // -e and -- keep a pattern like \"--pre=cmd\" from being read as an option (rg --pre runs programs).\n  let r = await runner('rg', ['-n', '--max-count', '5', '--max-columns', '200', '-e', pattern, '--', dir]);\n  // A string code is a spawn failure (ENOENT, EACCES); a number is the exit status.\n  if (typeof r.err?.code === 'string' && r.err.code !== 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER') r = await runner('grep', ['-rnI', '-m', '5', '-E', '-e', pattern, '--', dir]);\n  if (r.stdout) return r.stdout;\n  if (!r.err || r.err.code === 1) return 'No matches.';\n  if (r.err.code === 'ENOENT') throw new Error('Search failed: neither rg nor grep is installed here. Use run_command instead.');\n  throw new Error(`Search failed: ${(r.stderr || r.err.message || String(r.err)).trim().slice(0, 2000)}`);\n}\n// Windows \"open\": Start-Process")
 .replace("        // -e and -- keep a pattern like \"--pre=cmd\" from being read as an option (rg --pre runs programs).\n        let r = await run('rg', ['-n', '--max-count', '5', '--max-columns', '200', '-e', pattern, '--', d]);\n        if (r.err?.code === 'ENOENT') r = await run('grep', ['-rnI', '-m', '5', '-E', '-e', pattern, '--', d]);\n        return clip(r.stdout || 'No matches.', 12_000);",() => "        return clip(await searchText(pattern, d), 12_000);")
 .replace("  const openedWindows = new Map();",() => "  const openedWindows = new Map();\n  const openingTargets = new Set();")
 .replace("          const urlHost = /^https?:\\/\\/([^/?#:]+)(?:[/?#]|$)/i.exec(t)?.[1];\n          if (urlHost && fileSuffix.test(urlHost)) {",() => "          const urlHost = /^https?:\\/\\//i.test(t) ? new URL(t).hostname.replace(/\\.$/, '') : '';\n          if (urlHost && fileSuffix.test(urlHost)) {")
 .replace("            const local = expand(at(t));\n            if (!/^[a-z]:[\\\\/]/i.test(t) && !/^[~/.\\\\]/.test(t) &&\n                (/[/\\\\]/.test(t) || fileSuffix.test(t) ||\n                 (/\\./.test(t) && await fs.stat(local).then(()=>true,()=>false)))) t=local;",() => "            const local = expand(at(t));\n            const host = t.split(/[/?#]/, 1)[0];\n            const bareWeb = /^(?:[a-z0-9-]+\\.)+[a-z]{2,}(?::\\d+)?$/i.test(host) &&\n              !fileSuffix.test(host) && !/\\.(?:app|exe)$/i.test(host) && !t.includes('\\\\');\n            if (!/^[a-z]:[\\\\/]/i.test(t) && !/^[~/.\\\\]/.test(t)) {\n              const exists = /[./\\\\]/.test(t) && await fs.stat(local).then(()=>true,()=>false);\n              if (exists || (!bareWeb && (/[/\\\\]/.test(t) || fileSuffix.test(t)))) t=local;\n            }")
 .replace("          const result = await openWindows(isPath ? expand(t) : t, isUrl, isPath, app && (isUrl || isPath) ? String(app) : '', ctx?.signal);\n          if (lastShot) lastShot.used = true;\n          return result;",() => "          const target = isPath ? expand(t) : t;\n          const application = app && (isUrl || isPath) ? String(app) : '';\n          const key = isUrl ? target : isPath && !/\\.exe$/i.test(target)\n            ? target.toLowerCase() : windowsName(target);\n          if (openingTargets.has(key)) throw new Error('Opening is already in progress for this target.');\n          openingTargets.add(key);\n          try {\n            const result = await openWindows(target, isUrl, isPath, application, ctx?.signal);\n            if (lastShot) lastShot.used = true;\n            return result;\n          } finally {\n            openingTargets.delete(key);\n          }")
 .replace("    if (result.err) throw new Error(result.stderr.trim() || 'Windows did not confirm the launch request.');",() => "    if (result.err && /Unable to find application/i.test(result.stderr) && (app || (eligible && !localDocument))) {\n      throw new Error('There\\'s no app called \"' + (app || target) + '\" on this computer. Check its installed name.');\n    }\n    if (result.err) throw new Error(result.stderr.trim() || 'Windows did not confirm the launch request.');")
 .replace("const WIN_OPEN = \"if ($env:ROAMIES_REUSE_VLC -eq '1' -and (Get-Process -Name vlc -ErrorAction SilentlyContinue)) { [Console]::Error.WriteLine('VLC is already running. Could not confirm an existing window; no new instance was started.'); exit 3 }; try { if ($env:ROAMIES_OPEN_APP) { Start-Process -FilePath $env:ROAMIES_OPEN_APP -ArgumentList ('\\\"' + $env:ROAMIES_OPEN + '\\\"') -ErrorAction Stop } else { Start-Process -FilePath $env:ROAMIES_OPEN -ErrorAction Stop } } catch { $e = $_; $n = $env:ROAMIES_OPEN -replace '[.]exe$', ''; $a = $null; if (-not $env:ROAMIES_OPEN_APP -and $n -notmatch '[\\\\\\\\/:]') { $w = [WildcardPattern]::Escape($n); $all = @(Get-StartApps -ErrorAction SilentlyContinue); $a = $all | Where-Object { $_.Name -eq $n } | Select-Object -First 1; if (-not $a) { $a = $all | Where-Object { $_.Name -like ($w + '*') } | Select-Object -First 1 }; if (-not $a) { $a = $all | Where-Object { $_.Name -like ('*' + $w + '*') } | Select-Object -First 1 } }; if ($a) { Start-Process -FilePath ('shell:AppsFolder\\\\' + $a.AppID) } else { [Console]::Error.WriteLine('Unable to find application: ' + $e.Exception.Message); exit 1 } }\";",() => "const WIN_OPEN = \"if ($env:ROAMIES_OPEN_KIND -eq 'app') {\\n  $requested = $env:ROAMIES_OPEN\\n  $explicit = [IO.Path]::IsPathRooted($requested)\\n  $processName = [IO.Path]::GetFileNameWithoutExtension($requested)\\n  $running = if ($explicit) {\\n    Get-Process -Name $processName -ErrorAction SilentlyContinue |\\n      Where-Object { $_.Path -eq $requested }\\n  } else {\\n    $resolved = Get-Command -Name $requested -CommandType Application -ErrorAction SilentlyContinue\\n    if ($resolved) {\\n      $resolved = $resolved | Select-Object -First 1\\n      Get-Process -Name ([IO.Path]::GetFileNameWithoutExtension($resolved.Source)) -ErrorAction SilentlyContinue |\\n        Where-Object { !$_.Path -or $_.Path -eq $resolved.Source }\\n    } else {\\n      Get-Process | Where-Object {\\n        $_.ProcessName -eq $processName -or $_.Description -eq $requested\\n      }\\n    }\\n  }\\n  if ($running) {\\n    [Console]::Error.WriteLine('The application is already running, but its window was not confirmed. No new instance was started.')\\n    exit 3\\n  }\\n}\\ntry {\\n  if ($env:ROAMIES_OPEN_APP) {\\n    Start-Process -FilePath $env:ROAMIES_OPEN_APP -ArgumentList ('\\\"' + $env:ROAMIES_OPEN + '\\\"') -ErrorAction Stop\\n  } else {\\n    Start-Process -FilePath $env:ROAMIES_OPEN -ErrorAction Stop\\n  }\\n} catch {\\n  $originalError = $_\\n  if ($env:ROAMIES_OPEN_KIND -eq 'app' -and $requested -notmatch '[\\\\\\\\/:]') {\\n    $matches = @(Get-StartApps -ErrorAction SilentlyContinue | Where-Object {\\n      $_.Name -eq $requested -or $_.AppID -eq $requested\\n    })\\n    if ($matches.Count -gt 1) {\\n      [Console]::Error.WriteLine('Several installed applications match this name. Specify the executable or the exact application ID.')\\n      exit 4\\n    }\\n    if ($matches.Count -eq 1) {\\n      try {\\n        Start-Process -FilePath ('shell:AppsFolder\\\\' + $matches[0].AppID) -ErrorAction Stop\\n        exit 0\\n      } catch {\\n        [Console]::Error.WriteLine('Windows could not start the selected application: ' + $_.Exception.Message)\\n        exit 1\\n      }\\n    }\\n  }\\n  $message = if ($env:ROAMIES_OPEN_KIND -eq 'app' -or $env:ROAMIES_OPEN_APP) { 'Unable to find application: ' } else { 'Unable to open target: ' }\\n  [Console]::Error.WriteLine($message + $originalError.Exception.Message)\\n  exit 1\\n}\";")
 .replace("export const winOpen = (target, app = '', signal) => run('powershell', ['-NoProfile', '-NonInteractive', '-Command', WIN_OPEN], { timeout: 8000, cancelSignal: signal, env: { ...process.env, ROAMIES_OPEN: target, ROAMIES_OPEN_APP: app, ROAMIES_REUSE_VLC: !app && /^(?:vlc(?: media player)?|videolan vlc)(?:\\.exe)?$/i.test(path.win32.basename(target)) ? '1' : '0' } });",() => "let windowsLaunchTail = Promise.resolve();\nexport function winOpen(target, app = '', signal, kind = 'target') {\n  const start = () => {\n    signal?.throwIfAborted();\n    return run('powershell', ['-NoProfile', '-NonInteractive', '-Command', WIN_OPEN], {\n      timeout: 8000, cancelSignal: signal,\n      env: { ...process.env, ROAMIES_OPEN: target, ROAMIES_OPEN_APP: app, ROAMIES_OPEN_KIND: kind },\n    });\n  };\n  if (kind !== 'app') return start();\n  // Check again when this application launch reaches the front of the queue.\n  const pending = windowsLaunchTail.then(start);\n  windowsLaunchTail = pending.catch(() => {});\n  return pending;\n}")
 .replace("await winOpen(n) :",() => "await winOpen(n, '', undefined, 'app') :")
 .replace("await winOpen(target, app, signal);",() => "await winOpen(target, app, signal, eligible && !localDocument ? 'app' : 'target');")
 .replace("  const windowsName = value => {\n    const name = path.win32.basename(String(value ?? '')).trim().replace(/\\.exe$/i, '').toLowerCase();\n    return name === 'vlc media player' || name === 'videolan vlc' ? 'vlc' : name;\n  };\n",() => "  const windowsName = value => path.win32.basename(String(value ?? '')).trim().replace(/\\.exe$/i, '').toLowerCase();\n")
 .replace("    const sameApp = w => [w.exe, w.app].some(s => windowsName(s) === name);",() => "    const sameApp = w => isPath && !localDocument\n      ? typeof w.exePath === 'string' && path.win32.normalize(w.exePath).toLowerCase() === path.win32.normalize(target).toLowerCase()\n      : [w.exe, w.app].some(s => windowsName(s) === name);")
 .replace("    const found = before?.find(w => localDocument",() => "    const appMatches = !localDocument && before ? before.filter(sameApp) : [];\n    const appIdentities = new Set(appMatches.map(w => String(w.exePath || w.exe || w.app).toLowerCase()));\n    if (appIdentities.size > 1) throw new Error('Several running applications have this name. Specify the executable path.');\n    const found = localDocument ? before?.find(w => localDocument")
 .replace("      : sameApp(w));\n    if (found) {",() => "      : sameApp(w)) : appMatches[0];\n    if (found) {");
for(const filename of drawReceiptFixtures){
 assert.equal(after(filename),before(filename).replaceAll('made.ink.started(m.e.id, m.e.seg)','made.ink.rendered(m.e.id, m.e.seg, true)').replace("if (a[0] === 'find-text') o =",() => filename.endsWith("/hands.test.mjs") ? "if (a[0] === 'opening-windows') o = { ok: true, windows: [win] };\nif (a[0] === 'find-text') o =" : "if (a[0] === 'find-text') o ="));
}
assert.equal(tools,expectedDesktopTools,'Only reviewed desktop filesystem and native executor changes are permitted');
for(const n of ['draw','take_screenshot','read_window','act_in_app','pointer_drag','read_file','list_files','search_files','write_file','run_command','open','use_skill','install_skill','schedule_job','remember_commitment'])assert.ok(tools.includes("name: '"+n+"'"),'Missing native tool: '+n);
assert.equal(after(core+'safety.mjs'),before(core+'safety.mjs').replace("  if (name === 'write_file') return { path: args.path, content: len(args.content) };","  if (name === 'write_file') return { path: args.path, content: len(args.content) };\n  if (name.startsWith('alec_document_')) return {path:args.path,output:args.output,unit:args.unit,offset:args.offset,paragraph:args.paragraph,cell:args.cell,content:len(JSON.stringify(args.sections??args.rows??args.replacement??''))};"),'Only document argument redaction is permitted in native safety');
const source=after(core+'sidekick.mjs');
assert.equal(after(core+'alec-document-engine.mjs'),readFileSync(new URL('./alec-document-engine.mjs',import.meta.url),'utf8').replace(/\r\n/g,'\n'));
assert.ok(source.includes('tools.push(...documentTools(z,alecDocuments))'));
assert.equal(after(core+'alec-folder-access.mjs'),readFileSync(new URL('./alec-folder-access.mjs',import.meta.url),'utf8').replace(/\r\n/g,'\n'));
assert.ok(source.includes('folderWrite:(p,content,ctx)=>alecFolderAccess.write')&&source.includes("alecFolderAccess.panelRequest(m,{verified:"));
assert.ok(after('showcase/tauri/src-tauri/src/main.rs').includes('t.starts_with("alec_folder_")'));
assert.ok(after('showcase/panel/panel.js').includes('alecFolderAccessCard()'));
const pickerShell=after('showcase/tauri/src-tauri/src/main.rs');
const pickerPanel=after('showcase/panel/panel.js');
assert.ok(pickerShell.includes('async fn alec_pick_folders(')&&pickerShell.includes('tauri_plugin_dialog::init()')&&pickerShell.includes('tauri::generate_handler![alec_pick_folders, buddy,')&&pickerShell.includes('window.label() != PANEL_LABEL || !window.is_visible().unwrap_or(false)')&&pickerShell.includes('.blocking_pick_folders()'),'Native local-only folder picker wiring is required');
assert.ok(pickerPanel.includes("invoke('alec_pick_folders')")&&pickerPanel.includes("()=>send({type:'alec_folder_grant_many',folders})")&&pickerPanel.includes("alecConfirm('Autorizar edição de texto"),'Folder selection must require a separate local confirmation');
assert.ok(pickerShell.includes('if alec_folder_picker_owns_focus() { return; }')&&pickerShell.includes('ALEC_FOLDER_PICKER_RETURNED')&&pickerShell.includes('window.set_focus()'),'Native picker must not hide its parent panel during focus transfer');
assert.ok(source.includes('onBlocked:()=>{openPanel("settings");panel();}')&&pickerPanel.includes("()=>send({type:'alec_folder_grant_pending',id})")&&pickerPanel.includes('alecPendingFolderCard()'),'Exact verified folder request must be connected to local settings');
assert.equal(after(core+'alec-conversation.mjs'),readFileSync(new URL('./alec-conversation.mjs',import.meta.url),'utf8').replace(/\r\n/g,'\n'),'Conversation module integrity mismatch');
assert.equal(after('showcase/tauri/src-tauri/voice-win/src/alec_conversation.rs'),readFileSync(new URL('./alec-conversation.rs',import.meta.url),'utf8').replace(/\r\n/g,'\n'),'Native endpoint module integrity mismatch');
assert.ok(source.includes('alecVoiceGate.accept(m.turnId)')&&source.includes('alecVoiceTrace.mark(\'model_dispatch\')'),'Final turn gate and trace must be connected');
for(const n of ['alec-agent-plans.mjs','alec-browser-adapter.mjs','alec-developer-adapter.mjs','alec-native-agents.mjs'])assert.equal(after(core+n),readFileSync(new URL('./'+n,import.meta.url),'utf8').replace(/\r\n/g,'\n'),'Agent module integrity mismatch: '+n);
assert.ok(source.includes('alecNativeAgents.handle(m)')&&source.includes('alecAgents:alecNativeAgents.snapshot()'),'Native agent integration missing');
assert.ok(after('showcase/tauri/src-tauri/src/main.rs').includes('t.starts_with("alec_agents_")'),'Missing local panel authentication');
assert.ok(after('showcase/panel/panel.js').includes('alecAgentsCard()'),'Agent panel missing');
assert.equal(after(core+'alec-universal.mjs'),readFileSync(new URL('./alec-universal.mjs',import.meta.url),'utf8').replace(/\r\n/g,'\n'),'Universal module integrity mismatch');
assert.ok(source.includes('verifyFreeModel(s,raw)')&&source.includes('if(singleMode(config)){turnNamed=null;routeBack();return null;}'),'Free model verification and exclusive route missing');
assert.equal(after(core+'alec-proactive.mjs'),readFileSync(new URL('./alec-proactive.mjs',import.meta.url),'utf8').replace(/\r\n/g,'\n'),'Proactive module integrity mismatch');
assert.equal(after(core+'alec-spotify.mjs'),readFileSync(new URL('./alec-spotify.mjs',import.meta.url),'utf8').replace(/\r\n/g,'\n'),'Spotify module integrity mismatch');
assert.equal(after(core+'alec-google.mjs'),readFileSync(new URL('./alec-google.mjs',import.meta.url),'utf8').replace(/\r\n/g,'\n'),'Google module integrity mismatch');
assert.equal(after(core+'alec-microsoft.mjs'),readFileSync(new URL('./alec-microsoft.mjs',import.meta.url),'utf8').replace(/\r\n/g,'\n'),'Microsoft module integrity mismatch');
assert.equal(after(core+'alec-windows-notifications.mjs'),readFileSync(new URL('./alec-windows-notifications.mjs',import.meta.url),'utf8').replace(/\r\n/g,'\n'),'Windows notifications module integrity mismatch');
assert.ok(source.includes('alecProactive.tick()')&&source.includes('alec_proactive_settings'),'Proactive native integration missing');
assert.equal(after(core+'alec-adaptive-memory.mjs'),readFileSync(new URL('./alec-adaptive-memory.mjs',import.meta.url),'utf8').replace(/\r\n/g,'\n'),'Adaptive memory module integrity mismatch');
assert.ok(source.includes('tools: textChat ? [] : alecSharedTools()'),'Normal tool-capable agent must use the shared catalogue');
assert.ok(source.includes('createDirectLiveActions({core,context,authorize:authorized')&&source.includes('createLiveCore({registry:alecSharedTools,nativePolicy:true'),'Live must directly invoke the shared native tool catalogue and policy');
assert.ok(!source.includes('alecLiveActions=createUnifiedLiveActions('),'Desktop Live must not delegate to a second model');
// Execute the actual transformed catalogue with synthetic tools and every relevant gate combination.
const catalogueStart=source.indexOf('function alecSharedTools(){');
const catalogueEnd=source.indexOf('\nasync function alecExtensionPermission',catalogueStart);
assert.ok(catalogueStart>=0&&catalogueEnd>catalogueStart,'Shared catalogue missing');
const names=['read_file','write_file','sigma_search','alec_agent_open','alec_agent_stage','alec_webcam_capture'];
const reliabilityEnabled=source.includes('let alecReliableRegistry=null;');
const reliability=reliabilityEnabled?await import('../live/transport.mjs'):null;
const fixture=vm.createContext({alecReliableRegistry:null,createReliableRegistry:reliability?.createReliableRegistry,logLine:()=>{},tools:names.map(name=>({name,execute:async()=>name})),config:{lite:false},LITE_TOOLS:new Set(['read_file']),SIGMA_TOOL_NAMES:new Set(['sigma_search']),alecSigma:{available:()=>fixture.sigma},alecContext:{getStore:()=>fixture.remote},alecLocalFiles:{local:()=>!fixture.remote},alecLiveLocked:false,sigma:false,remote:null});
vm.runInContext(source.slice(catalogueStart,catalogueEnd),fixture);
for(const lite of [false,true])for(const sigma of [false,true])for(const remote of [null,'fixture-device'])for(const live of [false,true]){
 fixture.config.lite=lite;fixture.sigma=sigma;fixture.remote=remote;fixture.alecLiveLocked=live;
 const expected=names.filter(n=>(!lite||n==='read_file'||(!remote&&n==='write_file'))&&(n!=='sigma_search'||sigma)&&(!n.startsWith('alec_agent_')||!remote)&&(n!=='alec_webcam_capture'||(live&&!remote)));
 assert.deepEqual(Array.from(fixture.alecSharedTools(),t=>t.name),expected,'Native catalogue gate regression');
}
assert.ok(source.includes("if(alecContext.getStore()||!config.allowActions)throw Error('native_actions_disabled')")&&source.includes("alecExtensionPermission('Captar uma fotografia da webcam'"),'Extension action permission gates required');
console.log('Shared catalogue: 16 combinations of Lite, Sigma, remote and Live availability verified');
assert.equal(after(core+'alec-sigma-vision.mjs'),readFileSync(new URL('./alec-sigma-vision.mjs',import.meta.url),'utf8').replace(/\r\n/g,'\n'),'Sigma module integrity mismatch');
assert.ok(source.includes('const textChat = alecConversationOnly(config.provider,m);'),'Text-only gate missing');
assert.ok(source.includes('const alecConversationOnly = (provider, model) => provider === \'local\''),'Text-only gating must be restricted to local-compatible models');
assert.ok(source.includes('alecContext.run(remoteDevice'),'Remote context missing');
assert.ok(after('showcase/tauri/src-tauri/voice-win/src/wake.rs').includes('fn full_phrase_custom_and_native_fallback()'),'Missing wake phrase regression test');
assert.ok(after('showcase/tauri/src-tauri/voice-win/src/wake.rs').includes('fn the_phrase_and_its_near_misses()'),'Missing original wake tests');
assert.ok(after('showcase/tauri/src-tauri/voice-win/src/main.rs').includes('Some("wake_phrase")'),'Missing helper protocol');
// Only strengthen the one known assertion; the rest of the upstream test must remain byte-identical after newline normalization.
assert.equal(after("showcase/tauri/sidecar/test/prompt.test.mjs"),before("showcase/tauri/sidecar/test/prompt.test.mjs").replace("assert.match(side, /const agentish = !intro && !news && wantsAgent\\(text\\);/, 'a news turn never hatches an agent');","assert.match(side, /const agentish = !alecConversationNow\\(\\) && !intro && !news && wantsAgent\\(text\\);/, 'neither a conversation-only model nor a news turn hatches an agent');").replace("assert.match(side, /call about_roamies and answer from what it says\\. Don't invent features or settings it doesn't list\\./, 'the prompt sends app questions to about_roamies');","assert.match(side, /Questions about ALEC itself[^]*?call about_roamies \\(the internal ALEC manual tool\\) and answer from what it says\\. Never describe the original Roamies UI as the current ALEC interface\\./, 'the prompt sends ALEC app questions to the actual ALEC manual');").replace("assert.match(side, /name: 'about_roamies',[^]*?execute: async \\(\\) => aboutRoamies\\(/, 'about_roamies is a tool');","assert.match(side, /name: 'about_roamies',[^]*?execute: async \\(\\) => aboutAlec\\(/, 'compatibility tool uses the ALEC manual, not upstream Roamies instructions');"));
assert.equal(after("showcase/tauri/sidecar/test/snooze.test.mjs"),before("showcase/tauri/sidecar/test/snooze.test.mjs").replace("const args = /running\\.then\\(\\(\\) => prompt\\(([^)]*)\\)\\)/.exec(side)[1].split(',').map((a) => a.trim());","const call = /running\\.then\\(\\(\\) => alecContext\\.run\\(remoteDevice, async \\(\\) => \\{ alecBegin\\(remoteId\\); try \\{ return await prompt\\(([^)]*)\\); \\} catch\\(e\\) \\{ if\\(remoteId\\) alecFailed=true; throw e; \\} finally \\{ alecFinish\\(remoteId\\); \\} \\}\\)\\)/.exec(side);\n  assert.ok(call, 'enqueue calls prompt inside the remote context and finalizes the receipt');\n  const args = call[1].split(',').map((a) => a.trim());"));
const panelSource=after('showcase/panel/panel.js'),orbSource=after('showcase/roamies/jarvis.js'),desktopSource=after('showcase/roamies/10-dither.js');
assert.ok(orbSource.includes("revision:'ALEC_ORB_EVOLUTION_V1'"),'Approved Orb Evolution renderer is required');
assert.ok(panelSource.includes("id:'alec-main-orb'")&&panelSource.includes('return [alecDashboard()];')&&panelSource.includes("id:'alec-ask-launch'")&&panelSource.includes("act('ask',true)")&&panelSource.includes("type:'alec_panel_listen'"),'Dashboard must render orb and real native Ask launcher and voice controls');
assert.ok(desktopSource.includes('window.Roamie.alecOrb.paint(ctx'),'Floating desktop renderer must use smooth orb');
assert.ok(source.includes("kind:'alec_live'")&&source.includes("m.type==='alec_panel_ask'")&&source.includes("m.type==='alec_panel_listen'"),'Native event routes are required');
assert.ok(panelSource.includes("const ALEC_TOP=['home','conversations','vision','memory','remote','abilities','settings','about']"),'Approved navigation required');
assert.ok(panelSource.includes("id:'alec-ask-launch'")&&panelSource.includes("act('ask',true)")&&panelSource.includes("type:'alec_visual_report'")&&!panelSource.includes("id:'alec-ask-input'"),'Single native Ask bar: no duplicate Home composer');
const shell=after('showcase/tauri/src-tauri/src/main.rs');
assert.ok(shell.includes('const PANEL_W: f64 = 400.0;')&&shell.includes('const PANEL_H: f64 = 470.0;')&&!shell.includes('fn alec_panel_compact('),'One compact window, no expanded alternative');
assert.ok(shell.includes('.skip_taskbar(true)')&&shell.includes('hide_panel(&app2, "blur")'),'Popup closes on loss of focus');
assert.ok(source.includes('if(!config.alecCursorV4){delete config.avatarPin;config.alecCursorV4=true;}')&&!source.includes("config.avatarPin={corner:'bottom-right'"),'Do not force pin on cursor-follow avatar');
assert.ok(!source.includes("send({ type: 'update', install: false })")&&!source.includes("send({ type: 'update', install: true })")&&source.includes('await checkAlecRelease(VERSION)')&&!source.includes('alec_update_channel')&&!after('showcase/panel/panel.js').includes('Canal de actualizações'),'Only ALEC release discovery may run');
assert.equal(after(core+'alec-update.mjs'),readFileSync(new URL('./alec-update.mjs',import.meta.url),'utf8').replace(/\r\n/g,'\n'),'ALEC update module integrity mismatch');
assert.ok(after('showcase/panel/alec-theme.css').includes('.alec-bridge-check input[type=checkbox]'),'Remote checkbox layout fix required');
assert.ok(panelSource.includes('Edmilson Mula')&&!panelSource.includes('Digital Reach Out')&&!after('showcase/panel/index.html').includes('By Ken Kai'),'Restore ALEC author only in About');
assert.ok(shell.includes('KEY, "/v", "ALEC"')&&!shell.includes('KEY, "/v", "Roamies"'),'Independent Windows startup registration');
assert.ok(source.includes('fitLocalText(alecConversationHistory(msgs)')&&source.includes('alecTextSession.base,...received.slice(at)'),'Bound local context, preserve saved history');
assert.ok(after('showcase/panel/alec-theme.css').includes('#pane-conversations .alec-history{overflow:visible!important'),'Use same scrolling surface');
assert.ok(panelSource.includes('Baseado em Roamies (AGPL-3.0)')&&!panelSource.includes("group('Help'"),'Minimal About and no Help');
assert.ok(orbSource.includes('ctx.clip()')&&orbSource.includes('const strands=Array.from')&&orbSource.includes('const project='),'Transparent projected-3D filament shell');
assert.equal(readFileSync(path.join(root,'showcase/tauri/src-tauri/icons/icon.ico')).readUInt16LE(4),9,'Official multi-size ICO');
assert.ok(after('showcase/roamies/ask-bar.js').includes("submit.addEventListener('click'"),'Cursor ask send control missing');
assert.ok(after('showcase/roamies/core.js').includes("R.alecOrbOpen(true)")&&after('showcase/roamies/host.js').includes("invoke('alec_orb_open'"),'Floating orb must open native compact dashboard');
assert.ok(after('showcase/roamies/ask-bar.js').includes("type:'alec_panel_listen'"),'Floating Ask microphone must use real voice route');
assert.ok(desktopSource.includes('ALEC_NATIVE_SINGLE_BODY')&&!desktopSource.includes('}else J.body(k, bx / P, by / P, R / P, jst);'),'Legacy orb fallback must be absent');
assert.ok(orbSource.includes("mode==='talk'||mode==='listen'?level:0")&&orbSource.includes('st.reduced?0:')&&desktopSource.includes("look==='jarvis'?72:140"),'Audio-reactive compact renderer and reduced motion are required');
assert.ok(after('showcase/roamies/notch.js').includes('R.alecOrb.paint(gctx'),'Notch uses the same ALEC orb');
assert.ok(panelSource.includes('alec-official-logo')&&!panelSource.includes('https://github.com/Mula-Edmilson'),'Official logo and no personal/product GitHub links in About');
assert.ok(shell.includes('voice_owner.as_deref()==Some(label.as_str())'),'Only one overlay receives speech');
assert.ok(after(core+'speaker.mjs').includes('generation!==tries'),'Ignore stale speech-provider callbacks');
for(const f of ['glass.js','agent.js','agent-cards.js','agent-panel.js','ink.js','sidebar.js','notch.js','ask-bar.js'])assert.ok(!/#78ffe2\b|rgba?\(\s*120\s*,\s*255\s*,\s*226\b/i.test(after('showcase/roamies/'+f)),'Legacy brand accent in '+f);
assert.ok(source.includes("async function startAlecTailnet")&&source.includes("await detectTailnet()")&&source.includes("alecTailnetGeneration"),'Cancellable Tailscale discovery and managed start');
assert.ok(panelSource.includes("role:'switch'")&&panelSource.includes("alec_bridge_tailnet_start")&&panelSource.includes("alec_bridge_stop"),'Native Bridge toggle');
assert.ok(after(core+'alec-bridge-supervisor.mjs').includes("status','--json'")&&after(core+'alec-bridge-supervisor.mjs').includes("settings.tailnet?'100.64.0.0/10'"),'Authenticated tailnet state and private bind');
assert.ok(after('showcase/tauri/src-tauri/build.rs').includes('window_icon_path("icons/icon.ico")'),'PE icon explicitly bound');
assert.ok(source.includes('alecVoicePreference.get()')&&source.includes("alec_fish_reference_save")&&source.includes("execute: async () => aboutAlec("),'Independent voice settings and actual ALEC manual');
assert.ok(panelSource.includes('Voz personalizada · Fish Audio')&&panelSource.includes("alec_fish_reference_save"),'Editable Fish Audio reference field');
assert.ok(source.includes("['ultren', 'Amilcar',")&&!source.includes('your name is Ultren'),'Rename character without changing internal key');
assert.equal(after("showcase/tauri/sidecar/test/fish.test.mjs"),before("showcase/tauri/sidecar/test/fish.test.mjs").replace("assert.deepEqual(FISH_CHOICES.map((c) => c.id), ['drama-3', 's2.1-pro']);","assert.deepEqual(FISH_CHOICES.map((c) => c.id), ['s2.1-pro-free', 'drama-3', 's2.1-pro']);").replace("for (const c of FISH_CHOICES) { assert.ok(FISH_MODELS.includes(c.id) && c.id !== FREE_MODEL, c.id); assert.ok(c.perM > 0 && c.name, c.id); }","for (const c of FISH_CHOICES) { assert.ok(FISH_MODELS.includes(c.id) && c.name, c.id); assert.ok(c.id === FREE_MODEL ? c.perM === 0 : c.perM > 0, c.id); }\n  assert.equal(FISH_CHOICES[0].id, FREE_MODEL, 'ALEC defaults to the free model; paid models remain opt-in');").replace("Date.parse(FISH_CHOICES[0].promo.until)","Date.parse(FISH_CHOICES.find(c=>c.id==='drama-3').promo.until)"));
assert.ok(source.includes('alec_bridge_qr_renew')&&panelSource.includes('alecPairingCard')&&panelSource.includes('Código QR temporário'),'Native QR pairing controls');
assert.ok(after(core+'alec-qr-runtime.mjs').includes("'/api/pair/qr'")&&after(core+'alec-qr-runtime.mjs').includes('self.until=self.clock()+120')&&after(core+'alec-qr-runtime.mjs').includes('hmac.compare_digest'),'One-use private pairing endpoint');
assert.ok(after(core+'alec-qrcode.cjs').includes('MIT License'),'QR dependency license retained');
assert.ok(source.includes("if(l!=='jarvis')return;")&&source.includes("looks: LOOKS.filter(([id])=>id==='jarvis')"),'Only ALEC is selectable');
assert.ok(after('showcase/onboarding/onboarding.js').includes("look.radios('looks', LOOKS.filter(([id])=>id==='jarvis'), 'jarvis'")&&after('showcase/onboarding/index.html').includes('Bem-vindo ao ALEC'),'ALEC first-run identity');
for(const file of ['alec-trust.mjs','alec-learn.mjs','alec-cloud.mjs','alec-cloud-local.mjs','alec-evolution.mjs'])assert.equal(after(core+file),readFileSync(new URL('./'+file,import.meta.url),'utf8').replace(/\r\n/g,'\n'),'Trust/Learn integrity');
assert.ok(shell.includes('if window.label() != PANEL_LABEL { return; }')&&source.includes('m.alecLocalPanel!==true'),'Local panel approval boundary required');
const updaterConfig=JSON.parse(after('showcase/tauri/src-tauri/tauri.conf.json'));
assert.equal(updaterConfig.version,JSON.parse(readFileSync(new URL('./alec-version.json',import.meta.url),'utf8')).version);
assert.deepEqual(updaterConfig.plugins.updater.endpoints,['https://github.com/Mula-Edmilson/alec-ola-alec-build/releases/latest/download/latest.json']);
assert.equal(updaterConfig.plugins.updater.pubkey,(process.env.ALEC_UPDATER_PUBLIC_KEY||'').trim());
assert.equal(updaterConfig.bundle.createUpdaterArtifacts,!!updaterConfig.plugins.updater.pubkey);
assert.ok(shell.indexOf('#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]')>=0&&shell.indexOf('#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]')<shell.indexOf('const ALEC_SIGNED_UPDATE: bool'),'Rust crate attribute must precede updater declaration');
assert.ok(shell.includes('update.download_and_install')&&shell.includes('update.version!=expected')&&shell.includes('!ALEC_SIGNED_UPDATE'),'Native signed installer gate');
console.log('Parity source gate OK: '+protectedPaths.length+' original tracked paths protected; all native script references preserved. Runtime behavior still requires tests.');

assert.equal(after('showcase/roamies/alec-native-live.js'),readFileSync(new URL('./alec-native-live.js',import.meta.url),'utf8').replace(/\r\n/g,'\n'),'Native Live client integrity mismatch');
assert.ok(!source.includes('openUrl(host.url)'),'External browser Live launch prohibited');
assert.ok(source.includes('!alecLiveLocked && VOICE_OK'),'Native microphone lock missing');

assert.equal(after('showcase/roamies/alec-live-capture.js'),readFileSync(new URL('../live/capture.js',import.meta.url),'utf8').replace(/\r\n/g,'\n'),'Native capture worklet integrity mismatch');
assert.equal(after(core+'alec-live-transport.mjs'),readFileSync(new URL('../live/transport.mjs',import.meta.url),'utf8').replace(/\r\n/g,'\n'),'Live transport integrity mismatch');
assert.ok(shell.includes('sidecar_send, alec_native_live_send, set_typing')&&shell.includes('ALEC_LIVE_WINDOW.lock().unwrap().as_deref() != Some(window.label())')&&shell.includes('starts_with("alec_native_live_") { return; }'),'Live IPC must stay exclusive to the selected native overlay');
