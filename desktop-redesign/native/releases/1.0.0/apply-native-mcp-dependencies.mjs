import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dependencies = {
  "@modelcontextprotocol/server": {
    "version": "2.4.0",
    "resolved": "https://registry.npmjs.org/@modelcontextprotocol/server/-/server-2.4.0.tgz",
    "integrity": "sha512-rgR9yxSaAJ+bcsi/XroT/S2AfPiIWloXAnrdfYSCms9ivVju0ishu/wW0J21Ho6+ZOR1r7RyeRbjiRuF87ix5Q==",
    "license": "Apache-2.0",
    "dependencies": {
      "@modelcontextprotocol/core": "2.4.0",
      "zod": "^4.2.0"
    },
    "engines": {
      "node": ">=20"
    }
  },
  "@modelcontextprotocol/node": {
    "version": "2.1.2",
    "resolved": "https://registry.npmjs.org/@modelcontextprotocol/node/-/node-2.1.2.tgz",
    "integrity": "sha512-IIcIqBpr6NCQQs5DgJTgvbSOAw+3iaR/uquqg+e0nXCdudfjPg/80x0TseUnQx14AUAtE4fsJCEpJKPyb6WPVA==",
    "license": "Apache-2.0",
    "dependencies": {
      "@hono/node-server": "^1.19.9 || ^2.1.3",
      "hono": "^4.11.4"
    },
    "engines": {
      "node": ">=20"
    },
    "peerDependencies": {
      "@modelcontextprotocol/server": "^2.4.0"
    }
  }
};

export function applyNativeMcpDependencies(root) {
  const packagePath = join(root, 'package.json');
  const lockPath = join(root, 'package-lock.json');
  const manifest = JSON.parse(readFileSync(packagePath, 'utf8'));
  const lock = JSON.parse(readFileSync(lockPath, 'utf8'));
  if (lock.lockfileVersion !== 3 || !manifest.dependencies || !lock.packages?.['']?.dependencies) {
    throw Error('Unexpected ALEC MCP dependency baseline');
  }
  for (const [name, definition] of Object.entries(dependencies)) {
    const key = 'node_modules/' + name;
    if (lock.packages[key]) throw Error('Unexpected existing MCP SDK dependency: ' + name);
    lock.packages[key] = definition;
    manifest.dependencies[name] = definition.version;
    lock.packages[''].dependencies[name] = definition.version;
  }
  writeFileSync(packagePath, JSON.stringify(manifest, null, 2) + '\n');
  writeFileSync(lockPath, JSON.stringify(lock, null, 2) + '\n');
}
