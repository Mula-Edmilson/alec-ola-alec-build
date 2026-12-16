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
{"path":"showcase/panel/panel.js","from":"    // Search once there's more than a page: it looks through all of them, and the pages follow the matches.\n    const search = f.length > (ui.per.facts ?? 8) || q ?","to":"    // Search all memories without relying on the removed fixed-row page size.\n    const search = f.length > 0 || q ?","rule":"restore_memory_search_with_measured_pagination"},
{"path":"showcase/tauri/sidecar/sidekick.mjs","from":"const alecGuide=()=>\"\\n\\nProduct identity: you are a character within ALEC Desktop, not the original Roamies app. Default to European Portuguese. Use the current ALEC navigation and never invent unavailable features.\\n\"+aboutAlec({name:lookName(),looks:LOOKS.map(([,label])=>label),voice:VOICE_OK,wake:WAKE_OK,snap:SNAP_OK});","to":"const alecGuide=()=>\"\\n\\nALEC Desktop, not Roamies. Default to European Portuguese. For ALEC settings, capabilities or limitations, call about_roamies before answering. Never invent features.\";","rule":"keep_lite_context_compact_with_full_manual_available_as_tool"},
{"path":"showcase/panel/panel.js","rule":"track_measured_page_geometry","from":"  function fit() {\n    const area = $('pane-' + tab).querySelector('.page-body');\n    const box = area?.querySelector('.pagebox'), list = box?.querySelector('.list');","to":"  const alecPageMeasurements = new WeakMap();\n  const alecPageGeometry = area => [area.clientWidth, area.clientHeight];\n  function alecPageLayoutChanged(area) {\n    const prior = alecPageMeasurements.get(area);\n    const [width, height] = alecPageGeometry(area);\n    return !prior || prior[0] !== width || prior[1] !== height;\n  }\n  function fit() {\n    const area = $('pane-' + tab).querySelector('.page-body');\n    const box = area?.querySelector('.pagebox'), list = box?.querySelector('.list');\n    if (area) alecPageMeasurements.set(area, alecPageGeometry(area));"},
{"path":"showcase/panel/panel.js","rule":"refit_changed_geometry_on_identical_state","from":"      if(!first&&key===alecPanelStateKey&&(!target||target===tab))return;","to":"      if(!first&&key===alecPanelStateKey&&(!target||target===tab)){\n        // Equal data does not imply equal layout: zoom, font metrics and the\n        // available page-body space can change without a sidecar state change.\n        const area=$('pane-'+tab)?.querySelector('.page-body');\n        if(area&&alecPageLayoutChanged(area)){deferredPanelState=true;alecApplyPanelState();}\n        return;\n      }"}
];
export function replaceReviewed(text,change){
 const s=text.replace(/\r\n/g,'\n');if(s.split(change.from).length!==2)throw Error('runtime_repair_anchor:'+change.path+':'+change.rule);
 return s.replace(change.from,()=>change.to);
}
export function repairRuntime(root){
 const grouped=new Map();
 for(const c of replacements){const list=grouped.get(c.path)??[];list.push(c);grouped.set(c.path,list);}
 const planned=[...grouped].map(([path,changes])=>{const file=join(root,path),before=readFileSync(file,'utf8');let after=before;for(const c of changes)after=replaceReviewed(after,c);return {path,file,before,after,rule:changes.map(c=>c.rule).join('+')};});
 for(const p of planned)writeFileSync(p.file,p.after);
 const sha=s=>createHash('sha256').update(s).digest('hex');
 return planned.map(p=>({path:p.path,rule:p.rule,before:sha(p.before),after:sha(p.after)}));
}
export {replacements};
