// Execute locally on Windows, with Node 24, only from the trusted host.
// Usage: node cloud-intelligence/tools/provision-desktop.mjs <config-dir> <worker-origin> <device-uuid>
import {resolve} from 'node:path';
import {createWindowsMcpCredentialStore} from '../../desktop-redesign/native/releases/1.0.0/alec-mcp-credential.mjs';
import {provisionDesktop,enrollmentStatements} from '../src/enrollment.mjs';
if(process.platform!=='win32'||![5,6].includes(process.argv.length)||(process.argv.length===6&&process.argv[5]!=='--checkpoints'))throw Error('Windows config directory, endpoint, device UUID and optional --checkpoints required');
const [configDir,endpoint,deviceId]=process.argv.slice(2);
const checkpoints=process.argv[5]==='--checkpoints';
const vault=createWindowsMcpCredentialStore(resolve(configDir,'alec-cloud-credentials'));
const result=await provisionDesktop({endpoint,deviceId,credentialStore:vault,authorize:()=>true,checkpoints});
// The explicit local invocation authorizes provisioning only, NOT network sync.
// No token or key is printed. Keep this receipt private; admin applies statements.
console.log(JSON.stringify({profile:result.profile,enrollment:result,statements:enrollmentStatements(result)},null,2));
