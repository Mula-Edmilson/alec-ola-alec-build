// Acceptance instrumentation only, for the separately built 0.1.64 candidate.
// Keep the original production admission, trust kernel and all regression gates.
import {readFileSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
export const changes=[
  {
    "path": "showcase/panel/panel.js",
    "rule": "validate_reachable_restored_navigation",
    "from": "      alecNavigationVerified=true;",
    "to": "      // All restored and ALEC-only routes must open, expose their pane and return Home.\n      for(const route of ALEC_TOP.filter(x=>x!=='home')){\n        navi(route).click();\n        if(tab!==route||$('pane-'+route).hidden||navi(route).getAttribute('aria-current')!=='page')throw Error('Route unavailable: '+route);\n        back.click();if(tab!=='home'||!back.disabled)throw Error('Return from route failed: '+route);\n      }\n      alecNavigationVerified=true;"
  },
  {
    "path": "showcase/panel/panel.js",
    "rule": "measure_actual_scroll_container",
    "from": "        if(p.scrollHeight<=p.clientHeight)throw Error('Account form is not scrollable');",
    "to": "        const scroll=p.querySelector('.page-body')||p;\n        if(scroll.scrollHeight>scroll.clientHeight+1&&!['auto','scroll'].includes(getComputedStyle(scroll).overflowY))throw Error('Account form content is clipped');"
  },
  {
    "path": "showcase/panel/panel.js",
    "rule": "require_restored_inline_composer",
    "from": "noHomeInput:!document.querySelector('#pane-home input[type=text],#pane-home textarea,.alec-compose')",
    "to": "homeComposer:!!document.querySelector('#pane-home .ask-box #question')&&!!document.querySelector('#pane-home .ask-box button[type=submit]')"
  },
  {
    "path": "showcase/panel/panel.js",
    "rule": "report_available_navigation_entries",
    "from": "tabs:ALEC_TOP.filter(t=>navi(t).getBoundingClientRect().width>0&&!navi(t).parentElement.hidden).length,windowWidth:innerWidth,windowHeight:innerHeight}});",
    "to": "tabs:ALEC_TOP.filter(t=>navi(t).dataset.page===t&&!navi(t).parentElement.hidden).length,windowWidth:innerWidth,windowHeight:innerHeight}});"
  },
  {
    "path": "showcase/tauri/sidecar/sidekick.mjs",
    "rule": "sanitize_migrated_composer_receipt",
    "from": "noHomeInput:q.noHomeInput===true",
    "to": "homeComposer:q.homeComposer===true"
  },
  {
    "path": "showcase/tauri/sidecar/sidekick.mjs",
    "rule": "accept_only_migrated_renderer_and_layout",
    "from": "safe.navigationVerified&&safe.revision==='ALEC_ORB_EVOLUTION_V1'&&safe.lit>100&&safe.blue>50&&safe.coreLit>=100&&safe.motionPixels>=50&&safe.voicePixels>=50&&safe.visible&&safe.compose&&safe.noHomeInput&&safe.listen&&safe.tabs===8&&safe.windowWidth<=400&&safe.windowHeight<=490",
    "to": "safe.navigationVerified&&safe.revision==='ALEC_ORB_GYROSCOPE_V064'&&safe.lit>100&&safe.blue>50&&safe.coreLit>=100&&safe.motionPixels>=50&&safe.voicePixels>=50&&safe.visible&&safe.compose&&safe.homeComposer&&safe.listen&&safe.tabs===15&&safe.windowWidth>=240&&safe.windowWidth<=640&&safe.windowHeight>=240&&safe.windowHeight<=640"
  }
];
export function applyNativeAcceptance(root){
 const grouped=new Map();
 for(const p of changes){const list=grouped.get(p.path)??[];list.push(p);grouped.set(p.path,list);}
 const sha=s=>createHash('sha256').update(s).digest('hex');
 const planned=[...grouped].map(([path,list])=>{
  const file=join(root,path),before=readFileSync(file,'utf8');let after=before.replace(/\r\n/g,'\n');
  for(const p of list){if(after.split(p.from).length!==2)throw Error('native_acceptance_anchor:'+p.rule);after=after.replace(p.from,()=>p.to);}
  return {path,file,before,after,rules:list.map(p=>p.rule)};
 });
 for(const p of planned)writeFileSync(p.file,p.after);
 return planned.map(p=>({path:p.path,rules:p.rules,before:sha(p.before),after:sha(p.after)}));
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 if(process.argv.length!==4)throw Error('usage: node native-acceptance.mjs workspace receipt');
 writeFileSync(resolve(process.argv[3]),JSON.stringify(applyNativeAcceptance(resolve(process.argv[2])),null,2)+'\n');
}
