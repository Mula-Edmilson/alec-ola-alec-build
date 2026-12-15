// Execute locally on Windows, with Node 24, only from the trusted host.
// Usage: node cloud-intelligence/tools/provision-desktop.mjs <config-dir> <worker-origin> <device-uuid>
import {resolve} from 'node:path';
import {createWindowsMcpCredentialStore} from '../../desktop-redesign/native/releases/1.0.0/alec-mcp-credential.mjs';
import {provisionDesktop,enrollmentStatements} from '../src/enrollment.mjs';
if(process.platform!=='win32'||process.argv.length!==5)throw Error('Windows config directory, endpoint and device UUID required');
const [configDir,endpoint,deviceId]=process.argv.slice(2);
const vault=createWindowsMcpCredentialStore(resolve(configDir,'alec-cloud-credentials'));
const result=await provisionDesktop({endpoint,deviceId,credentialStore:vault,authorize:()=>true});
// The explicit local invocation authorizes provisioning only, NOT network sync.
// No token or key is printed. Keep this receipt private; admin applies statements.
console.log(JSON.stringify({profile:result.profile,enrollment:result,statements:enrollmentStatements(result)},null,2));
