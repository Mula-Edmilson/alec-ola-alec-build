export function applyVisionCapture(source) {
  function replace(anchor, value) {
    if (source.split(anchor).length !== 2) throw Error('Unexpected vision source: ' + anchor);
    source = source.replace(anchor, () => value);
  }

  source = "import { randomUUID as alecCaptureId } from 'node:crypto';\n" + source;
  replace('  let lastShot = null;', '  let captureGeneration = 0;\n  let lastShot = null;');
  replace('  async function handsShot(file, t) {', '  async function handsShot(file, t, signal, commit) {');
  replace("const res = await hands('capture', file, spec, '1568');", "const res = await handsWithSignal(signal, 'capture', file, spec, '1568');");
  replace('    lastShot = !size || !bounds', '    const frame = !size || !bounds');
  replace('    const dims = lastShot?.unmapped ?', '    const dims = frame?.unmapped ?');
  replace("    return { content: [{ type: 'text', text: `Screenshot of ${what}${dims}.` }, await imageBlock(file, 'image/jpeg')] };",
    "    const image = await imageBlock(file, 'image/jpeg');\n" +
    "    commit(frame);\n" +
    "    return { content: [{ type: 'text', text: `Screenshot of ${what}${dims}.` }, image] };");

  const start = source.indexOf("  async function screenshot({ target = 'screen' } = {}, ctx) {");
  const end = source.indexOf('  // ---------- drawing on screen', start);
  if (start < 0 || end <= start) throw Error('Expected screenshot entry point');
  const old = source.slice(start, end);
  const next = old.replace(
    '    const file = path.join(os.tmpdir(), `sidekick-${Date.now()}.jpg`);',
    [
      '    const signal = ctx?.signal;',
      '    signal?.throwIfAborted();',
      '    const generation = ++captureGeneration;',
      '    const sourceTurn = turn;',
      '    lastShot = null;',
      '    const commit = frame => {',
      '      signal?.throwIfAborted();',
      "      if (generation !== captureGeneration || sourceTurn !== turn) throw Error('Screenshot was superseded by a new capture or request.');",
      '      lastShot = frame;',
      '    };',
      '    const file = path.join(os.tmpdir(), `sidekick-${alecCaptureId()}.jpg`);',
      '    try {',
    ].join('\n'))
    .replace("await handsShot(file, t).catch((e) => { if (process.platform === 'win32' && t === 'screen') return null; throw e; })",
      "await handsShot(file, t, signal, commit).catch((e) => {\n      if (signal?.aborted || generation !== captureGeneration || sourceTurn !== turn) throw e;\n      if (process.platform === 'win32' && t === 'screen') return null;\n      throw e;\n    })")
    .replace("{ env: { ...process.env, ROAMIES_SHOT: file } });", "{ cancelSignal: signal, env: { ...process.env, ROAMIES_SHOT: file } });")
    .replace(/"Write-Output \('\{0\} \{1\} \{2\} \{3\} \{4\}'[^\n]+/,
      "'ConvertTo-Json -Compress -InputObject @($b.X,$b.Y,$b.Width,$b.Height,$o.Width,$o.Height,([System.Drawing.Graphics]::FromHwnd([IntPtr]::Zero).DpiX/96))',")
    .replace("const [pw, ph, iw, ih, sc] = r.stdout.trim().split(/\\s+/).map(Number);",
      'const [x, y, pw, ph, iw, ih, sc] = JSON.parse(r.stdout);')
    .replace(/      lastShot = pw[^\n]+\n      const data = \(await fs\.readFile\(file\)\)\.toString\('base64'\);\n      fs\.unlink\(file\)\.catch\(\(\) => \{\}\);/,
      "      const bounds = [x / sc, y / sc, pw / sc, ph / sc];\n" +
      "      const frame = pw && iw && sc && shotFits(bounds, iw, ih)\n" +
      "        ? { ...shotMap(bounds, iw, ih, scale), capturedAt: Date.now(), bounds, win: null, spec: 'screen', turn } : null;\n" +
      "      const data = (await fs.readFile(file)).toString('base64');\n" +
      "      commit(frame);")
    .replace("    lastShot = iw && ih && b ?", "    const frame = iw && ih && b && shotFits(b, iw, ih) ?")
    .replace("    return { content: [{ type: 'text', text: `Screenshot of the whole desktop${whole}${iw ? shotUnits(iw, ih, scale, 'draw') : ''}.` }, await imageBlock(file, 'image/jpeg')] };",
      "    const image = await imageBlock(file, 'image/jpeg');\n" +
      "    commit(frame);\n" +
      "    return { content: [{ type: 'text', text: `Screenshot of the whole desktop${whole}${iw ? shotUnits(iw, ih, scale, 'draw') : ''}.` }, image] };")
    .replace(/\n  }\n\n$/, "\n    } finally {\n      await fs.unlink(file).catch(() => {});\n    }\n  }\n\n");
  if ((next.match(/commit\(frame\)/g) ?? []).length !== 2 || !next.includes('} finally {') || !next.includes('const [x, y, pw, ph, iw, ih, sc] = JSON.parse(r.stdout);') ||
      (next.match(/lastShot\s*=/g) ?? []).length !== 2) throw Error('Incomplete screenshot integration');
  const [before, body] = next.split('    try {\n');
  const finalAt = body.lastIndexOf('    } finally {');
  replace(old, before + '    try {\n' + body.slice(0, finalAt).split('\n')
    .map(line => line ? '  ' + line : line).join('\n') + body.slice(finalAt));

  const stale = "throw new Error('Capture changed during coordinate verification. Take a new screenshot first.');";
  replace('  async function shotPoint(x, y) {\n    if (!inShot(lastShot, x, y))',
    '  async function shotPoint(x, y, shot = lastShot) {\n    if (shot !== lastShot) ' + stale + '\n    if (!inShot(shot, x, y))');
  const pointStart = source.indexOf('  async function shotPoint(');
  const pointEnd = source.indexOf('  // The control that read_window', pointStart);
  const oldPoint = source.slice(pointStart, pointEnd);
  const nextPoint = oldPoint.replace('shotProblem(lastShot, turn)', 'shotProblem(shot, turn)')
    .replaceAll('lastShot.win', 'shot.win').replace('lastShot.bounds', 'shot.bounds')
    .replace('    return toScreen(lastShot, x, y);',
      '    if (shot !== lastShot || shot.turn !== turn) ' + stale + '\n    return toScreen(shot, x, y);');
  replace(oldPoint, nextPoint);

  replace('          if (wantsPoint) {\n            let targetWin', '          const pointSource = lastShot;\n          if (wantsPoint) {\n            let targetWin');
  replace('            const wrong = lastShot && targetWin', '            if (pointSource !== lastShot) ' + stale + '\n            const wrong = lastShot && targetWin');
  replace('await shotPoint(s.x, s.y); mapped.push(', 'await shotPoint(s.x, s.y, pointSource); mapped.push(');
  replace("          const act = () => scopedHands('act', JSON.stringify(plan));",
    "          const act = () => {\n            if (wantsPoint && (pointSource !== lastShot || pointSource.turn !== turn)) " + stale +
    "\n            return scopedHands('act', JSON.stringify(plan));\n          };");

  replace('    let live = null, shotOk = null, controls = null, fitQueue = null, wins = null;',
    '    let live = null, shotOk = null, controls = null, fitQueue = null, wins = null;\n    const pointSource = lastShot;');
  replace('      async pixel(x, y) {\n        if (!shotOk)',
    '      async pixel(x, y) {\n        if (pointSource !== lastShot) ' + stale + '\n        if (!shotOk)');
  replace('          shotOk = true;\n        }\n        const [w, h] = lastShot.size ?? [];',
    '          if (pointSource !== lastShot || pointSource.turn !== turn) ' + stale + '\n' +
    '          shotOk = true;\n        }\n        const [w, h] = pointSource.size ?? [];');
  replace('        return toScreen(lastShot, x, y);', '        if (pointSource.turn !== turn) ' + stale + '\n        return toScreen(pointSource, x, y);');
  return source;
}
