import { existsSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApprovedMcpClient } from './alec-mcp-client.mjs';

export function createPlaywrightMcpObserver({ cli, browser, bundled = false, page }) {
  if (!cli && bundled) {
    cli = fileURLToPath(new URL('../agent-runtime/node_modules/playwright-core/cli.js', import.meta.url));
  }
  if (browser === undefined && process.platform === 'win32') {
    browser = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles].filter(Boolean)
      .map(root => join(root, 'Microsoft', 'Edge', 'Application', 'msedge.exe')).find(existsSync);
  }
  if (typeof cli !== 'string' || !isAbsolute(cli) || (browser !== undefined && (typeof browser !== 'string' || !isAbsolute(browser))) ||
      typeof page !== 'string' || page.length > 400) throw Error('invalid_playwright_mcp_profile');
  const url = new URL(page);
  if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1' || !url.port ||
      url.username || url.password || url.hash || url.search) throw Error('invalid_playwright_mcp_page');
  const client = createApprovedMcpClient({
    id: 'playwright', transport: 'stdio', command: process.execPath,
    args: [cli, ...(bundled ? ['mcp'] : []), '--headless', '--sandbox', '--isolated', '--block-service-workers',
      '--browser', 'msedge', ...(browser ? ['--executable-path', browser] : []), '--allowed-origins', url.origin],
    readTools: ['browser_navigate', 'browser_snapshot'],
  });
  return Object.freeze({
    discover: signal => client.discover(signal),
    observe: signal => client.observePlaywrightPage(url.href, signal),
  });
}
