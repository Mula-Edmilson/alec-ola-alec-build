// Build-time reference embedded in the host bundle, never generated at runtime.
import {writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {SANDBOX_FILES,hashRegularFile} from './alec-evolution-boundary.mjs';
const root=resolve(process.argv[2]??'upstream','showcase/tauri');
const reference=Object.fromEntries(SANDBOX_FILES.map(name=>[name,hashRegularFile(join(root,'sandbox-runtime',name))]));
writeFileSync(join(root,'sidecar','alec-sandbox-reference.mjs'),'export const sandboxReference=Object.freeze('+JSON.stringify(reference)+');\n');
console.log('Generated build-pinned sandbox reference (3 components)');
