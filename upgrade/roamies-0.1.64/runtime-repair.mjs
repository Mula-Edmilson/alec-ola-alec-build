// Address confirmed behavior problems and restore product guidance while
// retaining the pinned upstream APIs. Never relax an existing audit guard.
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
const oldModel = "      if (!P.models.includes(m) || m === P.freeModel || m === pref) return;\n      pref = m; beats = new Map();\n      if (model !== P.freeModel) model = m;\n      if (key) warm();";
const newModel = "      if (!P.models.includes(m) || m === pref) return;\n      pref = m; beats = new Map(); dropPrewarm();\n      // Selecting the free tier is a real choice, not just an account fallback.\n      // Never keep a paid socket running after the user selects free.\n      if (m === P.freeModel) {\n        model = m; if (key) { stopAll(); warm(); } return;\n      }\n      if (model !== P.freeModel || !key) { model = m; if (key) warm(); }\n      else void check(); // explicit paid selection; account check restores the pick only with credit";
const replacements=[
 {path:'showcase/tauri/sidecar/speaker.mjs',from:oldModel,to:newModel,rule:'honor_explicit_free_selection_and_drop_paid_socket'},
 {path:'showcase/tauri/sidecar/sidekick.mjs',from:'For any ALEC product question call about_roamies (the internal ALEC manual) first. Never describe unverified features of the original Roamies as installed ALEC functions. Answer from it; never invent features or settings.',to:"Questions about ALEC itself (where things are, settings, updates, something not working, who made it): call about_roamies (the internal ALEC manual tool) and answer from what it says. Never describe the original Roamies UI as the current ALEC interface. Don't invent features or settings it doesn't list.",rule:'retain_ALEC_manual_identity_contract'},
 {path:'showcase/panel/panel.js',from:"alecPanelStateKey=key;state=m.state;",to:"alecPanelStateKey=key;state=m.state;\n      // Admission changes immediately even when DOM reconstruction is deferred\n      // to protect typing, pointer gestures, scrolling and selection.\n      const submit=document.querySelector('.ask-box button[type=submit]');\n      if(submit)submit.disabled=!!state.busy||!!pending;",rule:'reflect_busy_immediately_without_replacing_input'},
];
export function replaceReviewed(text,change){
 const s=text.replace(/\r\n/g,'\n');if(s.split(change.from).length!==2)throw Error('runtime_repair_anchor:'+change.path+':'+change.rule);
 return s.replace(change.from,()=>change.to);
}
export function repairRuntime(root){
 const planned=replacements.map(c=>{const file=join(root,c.path),before=readFileSync(file,'utf8'),after=replaceReviewed(before,c);return {...c,file,before,after};});
 for(const p of planned)writeFileSync(p.file,p.after);
 const sha=s=>createHash('sha256').update(s).digest('hex');
 return planned.map(p=>({path:p.path,rule:p.rule,before:sha(p.before),after:sha(p.after)}));
}
export {replacements};
