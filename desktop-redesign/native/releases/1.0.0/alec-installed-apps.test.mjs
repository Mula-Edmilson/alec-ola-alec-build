import assert from 'node:assert/strict';
import { stat } from 'node:fs/promises';
import { win32 as path } from 'node:path';
import { test } from 'node:test';
import { createApplicationCatalog } from './alec-installed-apps.mjs';

test('resolves the installed browser from the Windows machine registry', { skip: process.platform !== 'win32' }, async () => {
  const catalog = createApplicationCatalog();
  const browser = await catalog.resolve('abre chrome.exe') ?? await catalog.resolve('abre msedge.exe');
  assert.ok(browser, 'CI requires Chrome or Edge registered in Windows App Paths');
  assert.equal(browser.tool, 'open');
  assert.ok(path.isAbsolute(browser.args.target));
  assert.match(path.basename(browser.args.target), /^(chrome|msedge)\.exe$/i);
  assert.ok((await stat(browser.args.target)).isFile());
});
