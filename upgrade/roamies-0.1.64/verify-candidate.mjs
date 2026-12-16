// Source-level gate, not a claim of full runtime certification.
import {readFileSync,readdirSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {execFileSync} from 'node:child_process';
const root=resolve(process.argv[2]);
// Syntax-check every generated JS/MJS source in the affected application trees,
// not merely the two main files. The checks run before dependency installation.
function checkTree(dir){
 for(const ent of readdirSync(dir,{withFileTypes:true})){
  if(['node_modules','dist','.git'].includes(ent.name))continue;
  const p=join(dir,ent.name);
  if(ent.isDirectory())checkTree(p);
  else if(ent.isFile()&&/\.(?:js|mjs|cjs)$/.test(ent.name))execFileSync(process.execPath,['--check',p],{stdio:'inherit'});
 }
}
for(const dir of ['showcase/tauri/sidecar','showcase/panel','showcase/roamies'])checkTree(join(root,dir));
for(const p of ['showcase/tauri/sidecar/sidekick.mjs','showcase/tauri/sidecar/mcp.mjs','showcase/panel/panel.js','showcase/roamies/jarvis.js','showcase/tauri/sidecar/alec-live-transport.mjs']){
 const path=join(root,p),s=readFileSync(path,'utf8');
 if(/^(?:<{7}|={7}|>{7}) /m.test(s))throw Error('conflict_marker: '+p);
 execFileSync(process.execPath,['--check',path],{stdio:'inherit'});
}
const panel=readFileSync(join(root,'showcase/panel/index.html'),'utf8'),js=readFileSync(join(root,'showcase/panel/panel.js'),'utf8');
if(!panel.includes('id="model-picker"')||!panel.includes('id="head-model"')||!js.includes('alecDashboard'))throw Error('panel_layout_contract_requires_reconciliation');
const mcp=readFileSync(join(root,'showcase/tauri/sidecar/mcp.mjs'),'utf8');
if(!mcp.includes('https://gmailmcp.googleapis.com/mcp/v1')||!mcp.includes('https://www.googleapis.com/auth/gmail.readonly'))throw Error('gmail_readonly_contract_missing');
const config=JSON.parse(readFileSync(join(root,'showcase/tauri/src-tauri/tauri.conf.json'),'utf8'));
if(config.version!=='1.0.0'||config.bundle?.createUpdaterArtifacts!==false||config.plugins?.updater?.pubkey!=='')throw Error('alec_internal_identity_requires_reconciliation');
console.log('Source checks passed; full Windows regression and visual review still mandatory.');
