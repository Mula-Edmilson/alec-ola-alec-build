import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const upstream = resolve(process.argv[2] ?? 'upstream');
const expected = '362645466349f4c520ad453d94a94c2481776c2f';
const git = (...args) => execFileSync('git', ['-C', upstream, ...args], { encoding: 'utf8' });
if (git('rev-parse', 'HEAD').trim() !== expected) throw new Error('Expected pinned Roamies v0.1.51');
const patch = fileURLToPath(new URL('./generated-0.8.5.patch', import.meta.url));
git('apply', '--check', patch);
git('apply', patch);

const manifest = JSON.parse(readFileSync(new URL('./generated-0.8.5.json', import.meta.url), 'utf8'));
for (const [name, expectedHash] of manifest) {
  const content = readFileSync(resolve(upstream, name), 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  if (createHash('sha256').update(content).digest('hex') !== expectedHash) throw new Error('Generated source mismatch: ' + name);
}
console.log('Verified ' + manifest.length + ' release source files.');

