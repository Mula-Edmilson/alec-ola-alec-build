import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { createPlaywrightMcpObserver } from '../alec-playwright-mcp.mjs';

test('official Microsoft MCP serves a real Chromium page through stdio', { timeout: 35_000 }, async () => {
  const marker = 'ALEC Playwright observed marker 1759';
  const requests = [];
  const local = createServer((request, response) => {
    requests.push(request.url);
    response.writeHead(200, { 'Content-Security-Policy': "default-src 'none'", 'Content-Type': 'text/html; charset=utf-8' })
      .end('<html><head><title>ALEC Playwright fixture</title></head><body><h1>' + marker + '</h1></body></html>');
  });
  await new Promise((resolve, reject) => {
    local.once('error', reject);
    local.listen(0, '127.0.0.1', resolve);
  });
  try {
    const origin = 'http://127.0.0.1:' + local.address().port;
    const config = { cli: process.env.ALEC_PLAYWRIGHT_MCP_CLI, browser: process.env.ALEC_PLAYWRIGHT_MCP_BROWSER,
      bundled: process.env.ALEC_PLAYWRIGHT_MCP_BUNDLED === '1' };
    assert.throws(() => createPlaywrightMcpObserver({ ...config, page: 'https://example.invalid/' }), /invalid_playwright_mcp_page/);
    const observer = createPlaywrightMcpObserver({ ...config, page: origin + '/proof' });
    const types = await observer.discover();
    assert.deepEqual(types.tools, ['browser_navigate', 'browser_snapshot']);
    const observed = await observer.observe();
    assert.ok(requests.includes('/proof'));
    assert.ok(observed.snapshot.includes(marker));
    assert.equal(observed.sha256, createHash('sha256').update(observed.snapshot).digest('hex'));
  } finally {
    local.closeAllConnections();
    await new Promise(resolve => local.close(resolve));
  }
});
