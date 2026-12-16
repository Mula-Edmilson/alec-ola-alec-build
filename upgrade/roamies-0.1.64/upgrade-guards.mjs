// Apply narrowly scoped additions after preservation of the original generated
// ALEC-only files is proven. Do not modify the 0.1.51 baseline generator.
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
const rep=(s,a,b)=>{if(s.split(a).length!==2)throw Error('upgrade_guard_anchor_changed');return s.replace(a,()=>b);};
export function extendPanelPolicy(source){
 return rep(rep(source,"'alec_mcp_diagnose','alec_mcp_credential']);","'alec_mcp_diagnose','alec_mcp_credential','panel_local_models','panel_fishvoice']);"),"'alec_update_install','alec_update_now','alec_skill_approve','panel_local_add',","'alec_update_install','alec_update_now','alec_skill_approve','panel_local_add','panel_local_models','panel_fishvoice','panel_ask',");
}
export function applyUpgradeGuards(root){
 const rel='showcase/tauri/sidecar/alec-evolution-boundary.mjs',file=join(root,rel);
 const old=readFileSync(file,'utf8'),next=extendPanelPolicy(old);
 writeFileSync(file,next);
 const sha=s=>createHash('sha256').update(s).digest('hex');
 return [{path:rel,rule:'extend_existing_local_panel_audit_allowlists',before:sha(old),after:sha(next)}];
}
