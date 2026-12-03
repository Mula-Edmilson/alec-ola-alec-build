import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const upstream = resolve(process.argv[2] ?? 'upstream');
const expected = '362645466349f4c520ad453d94a94c2481776c2f';
const git = (...args) => execFileSync('git', ['-C', upstream, '-c', 'core.autocrlf=false', ...args], { encoding: 'utf8' });
if (git('rev-parse', 'HEAD').trim() !== expected) throw new Error('Expected pinned Roamies v0.1.51');
const patch = fileURLToPath(new URL('./generated-0.8.5.patch', import.meta.url));
const manifest = JSON.parse(readFileSync(new URL('./generated-0.8.5.json', import.meta.url), 'utf8'));
const lf = content => content.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');

// The source preparation may preserve CRLF in tracked files on a fresh Windows runner.
for (const [name] of manifest) {
  const file = resolve(upstream, name);
  if (!existsSync(file)) continue;
  const before = readFileSync(file, 'utf8');
  const normalized = lf(before);
  if (before !== normalized) writeFileSync(file, normalized);
}
const regressionPatch = new URL('./windows-open-contract.patch', import.meta.url);
const patchContent = lf(readFileSync(patch, 'utf8')) + lf(readFileSync(regressionPatch, 'utf8'));
const apply = (...flags) => execFileSync('git', ['-C', upstream, '-c', 'core.autocrlf=false', 'apply', ...flags, '-'], { input: patchContent });
apply('--check');
apply();

for (const [name, expectedHash] of manifest) {
  const content = lf(readFileSync(resolve(upstream, name), 'utf8'));
  if (createHash('sha256').update(content).digest('hex') !== expectedHash) throw new Error('Generated source mismatch: ' + name);
}
console.log('Verified ' + manifest.length + ' release source files.');
